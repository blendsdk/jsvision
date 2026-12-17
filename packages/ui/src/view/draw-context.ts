/**
 * The stateless, view-local, auto-clipped paint facade. `makeDrawContext` builds the object handed
 * to `View.draw(ctx)` for one compose pass, from the shared screen buffer, the view's absolute rect,
 * the absolute clip rect (view rect ∩ ancestor clip), and the active theme.
 *
 * Every coordinate a widget passes is view-local: `(0, 0)` is the view's top-left. Each writer
 * translates to absolute coordinates, drops cells outside the clip, and routes the survivors through
 * the screen buffer — which also clips to the screen edge and sanitizes text so no control sequence
 * can be injected. Widgets never emit raw escape sequences.
 */
import {
  Attr,
  graphemeSegments,
  graphemeWidth,
  resolveTextWidthPolicy,
  sanitize,
  sanitizeHyperlinkUrl,
  stringWidth as coreStringWidth,
} from '@jsvision/core';
import type { Cell, Style, Theme, ScreenBuffer, CapabilityProfile, ResolvedTextWidthPolicy } from '@jsvision/core';
import type { Rect, Size2D } from '../layout/index.js';
import type { DrawContext, ThemeRoleName } from './types.js';
import { themeRoleToStyle } from './theme-style.js';
import { intersect } from './geometry.js';

/** Style used when a writer's `style` argument is omitted (terminal default fg/bg). */
const DEFAULT_STYLE: Style = { fg: 'default', bg: 'default' };

/** Single-cell chrome policy: one column per glyph regardless of width/emoji mode. */
const SINGLE_CELL_POLICY: ResolvedTextWidthPolicy = resolveTextWidthPolicy('wcwidth');

/** Sum of the display widths of a string's grapheme clusters under the resolved policy. */
function displayWidth(str: string, policy: ResolvedTextWidthPolicy): number {
  return coreStringWidth(str, policy);
}

/** Clip `str` to at most `maxWidth` display columns without splitting a grapheme cluster. */
function clipToWidth(str: string, maxWidth: number, policy: ResolvedTextWidthPolicy): string {
  if (maxWidth <= 0) return '';
  let out = '';
  let used = 0;
  for (const { segment } of graphemeSegments(str)) {
    const width = graphemeWidth(segment, policy);
    if (width === 0) {
      if (out.length > 0) out += segment;
      continue;
    }
    if (used + width > maxWidth) break;
    out += segment;
    used += width;
  }
  return out;
}

/**
 * Internal paint operations for single-cell UI chrome (box borders, icons, blocks, bars). Chrome
 * geometry allocates one cell per glyph even when the active width mode classifies those ambiguous
 * symbols as double-width, so these writers always emit one-cell glyphs.
 */
interface ChromeOps {
  text(x: number, y: number, str: string, style?: Style): void;
  fillRect(x: number, y: number, w: number, h: number, char: string, style?: Style): void;
}

const chromeRegistry = new WeakMap<DrawContext, ChromeOps>();

/**
 * Internal accessor for the single-cell chrome writers associated with a draw context.
 *
 * @param ctx The draw context produced by `makeDrawContext` (or wrapped by `Surface`).
 * @returns The chrome operations, or `undefined` for an unrelated context.
 */
export function chromeOpsOf(ctx: DrawContext): ChromeOps | undefined {
  return chromeRegistry.get(ctx);
}

/**
 * Internal helper that lets a wrapper draw context delegate chrome operations to its source.
 * When `onMutate` is supplied, every delegated chrome write is followed by that callback (used by
 * `Surface` to bump its reactive version for chrome-only paints).
 *
 * @param source The original context from `makeDrawContext`.
 * @param target The wrapper context returned to callers.
 * @param onMutate Optional callback invoked after each delegated chrome write.
 */
export function inheritChromeOps(source: DrawContext, target: DrawContext, onMutate?: () => void): void {
  const ops = chromeRegistry.get(source);
  if (ops === undefined) return;
  if (onMutate === undefined) {
    chromeRegistry.set(target, ops);
    return;
  }
  chromeRegistry.set(target, {
    text: (x, y, str, style) => {
      ops.text(x, y, str, style);
      onMutate();
    },
    fillRect: (x, y, w, h, char, style) => {
      ops.fillRect(x, y, w, h, char, style);
      onMutate();
    },
  });
}

/**
 * Single-line box glyphs. Core's `BOX` table is not exported, so this small set is duplicated here
 * so `box()` can clip per cell; the serializer still substitutes ASCII when `boxDrawing` is off.
 */
const BOX_SINGLE = { tl: '\u250C', tr: '\u2510', bl: '\u2514', br: '\u2518', h: '\u2500', v: '\u2502' } as const; // ┌┐└┘─│

/** A list of absolute rect regions whose cells may be mutated by masked painting. */
export type WriteMask = readonly Rect[];

/**
 * Whether `(x, y)` lies inside the write mask. A `null` mask allows every cell.
 *
 * @param mask The mask rect list, or `null` for an unmasked context.
 * @param x Absolute column.
 * @param y Absolute row.
 * @returns `true` when the cell may be written.
 */
export function maskContains(mask: WriteMask | null, x: number, y: number): boolean {
  if (mask === null) return true;
  for (const rect of mask) {
    if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) return true;
  }
  return false;
}

/** Overwrite one live cell's fields, mirroring `ScreenBuffer.write`. */
function writeMaskedCell(cell: Cell, char: string, style: Style, width: 0 | 1 | 2, link: string | undefined): void {
  cell.char = char;
  cell.fg = style.fg;
  cell.bg = style.bg;
  cell.attrs = style.attrs ?? Attr.none;
  cell.width = width;
  cell.link = link;
}

/**
 * Clear wide-glyph orphans around `(x, y)`, mutating only cells inside the mask. Reads the live
 * buffer cells so a write at the mask/clip boundary can still blank an adjacent masked cell.
 * Blanked partners also lose their link so stale clickable cells cannot remain.
 */
function clearOrphanMasked(buffer: ScreenBuffer, x: number, y: number, mask: WriteMask): void {
  const cell = buffer.get(x, y);
  if (cell === undefined) return;
  if (cell.width === 2) {
    const cont = buffer.get(x + 1, y);
    if (cont !== undefined && cont.width === 0 && maskContains(mask, x + 1, y)) {
      cont.char = ' ';
      cont.width = 1;
      cont.link = undefined;
    }
  } else if (cell.width === 0) {
    const lead = buffer.get(x - 1, y);
    if (lead !== undefined && lead.width === 2 && maskContains(mask, x - 1, y)) {
      lead.char = ' ';
      lead.width = 1;
      lead.link = undefined;
    }
  }
}

/**
 * Write one glyph with a precomputed display width through a write mask, reproducing
 * `ScreenBuffer.set` cell semantics for the cells inside the mask and repairing orphans only in
 * masked cells.
 */
function maskedWriteKnown(
  buffer: ScreenBuffer,
  x: number,
  y: number,
  glyph: string,
  style: Style,
  width: 1 | 2,
  mask: WriteMask,
  onBoundaryCross: (() => void) | undefined,
  link: string | undefined,
): void {
  if (mask.length === 0) return;
  const cell = buffer.get(x, y);
  if (cell === undefined) return;
  clearOrphanMasked(buffer, x, y, mask);
  if (width === 2) {
    const cont = buffer.get(x + 1, y);
    if (cont !== undefined) {
      clearOrphanMasked(buffer, x + 1, y, mask);
      const leadIn = maskContains(mask, x, y);
      const contIn = maskContains(mask, x + 1, y);
      if (leadIn !== contIn) onBoundaryCross?.();
      if (leadIn) writeMaskedCell(cell, glyph, style, 2, link);
      if (contIn) writeMaskedCell(cont, '', style, 0, link);
    } else if (maskContains(mask, x, y)) {
      writeMaskedCell(cell, ' ', style, 1, link);
    }
  } else if (maskContains(mask, x, y)) {
    writeMaskedCell(cell, glyph, style, 1, link);
  }
}

/**
 * Write one glyph through a write mask, reproducing `ScreenBuffer.set` cell semantics for the
 * cells inside the mask: sanitize controls to spaces, drop width-0 clusters, split width-2 pairs
 * across mask edges, and repair orphans only in masked cells.
 */
function maskedSet(
  buffer: ScreenBuffer,
  x: number,
  y: number,
  char: string,
  style: Style,
  policy: ResolvedTextWidthPolicy,
  mask: WriteMask,
  onBoundaryCross: (() => void) | undefined,
  link: string | undefined,
): void {
  if (mask.length === 0) return;
  const cp = char.codePointAt(0) ?? 0x20;
  if (cp < 0x20 || cp === 0x7f) {
    maskedWriteKnown(buffer, x, y, ' ', style, 1, mask, onBoundaryCross, link);
    return;
  }
  const width = graphemeWidth(char, policy);
  if (width === 0) return;
  maskedWriteKnown(buffer, x, y, char, style, width === 2 ? 2 : 1, mask, onBoundaryCross, link);
}

/**
 * Build a clipped, view-local `DrawContext` over the shared buffer for one view's compose pass.
 *
 * @param buffer   The shared screen buffer (the single compose target).
 * @param viewRect The view's **absolute** rect (origin + content size).
 * @param clip     The **absolute** clip rect (view rect ∩ ancestor clip); out-of-clip writes drop.
 * @param theme    The active theme, for `color(role)` resolution.
 * @param caps     The resolved terminal capabilities for this frame — surfaced on the context so a
 *                 widget can pick its ASCII vs. Unicode glyph form at draw time; the render root
 *                 passes the same profile it encodes the frame with. Its `unicode.widthMode` and
 *                 `unicode.emoji` drive cluster widths, clipping, and box-title centering.
 * @param revealAccelerators Whether the hotkey overlay is revealed for this view this frame.
 *                 Optional, default `false`, so callers that don't reveal accelerators (and bare
 *                 test-constructed contexts) are unaffected.
 * @returns A `DrawContext` whose writes are offset to `viewRect` and clipped to `clip`.
 */
export function makeDrawContext(
  buffer: ScreenBuffer,
  viewRect: Rect,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  revealAccelerators = false,
): DrawContext {
  return buildDrawContext(buffer, viewRect, clip, theme, caps, revealAccelerators, null);
}

/**
 * Package-internal builder shared by the public `makeDrawContext` and dirty-frame replay. Adds an
 * optional write mask: clip/geometry decisions still use `clip`, while cell mutations are limited
 * to masked cells (mask `null` is unmasked).
 *
 * @param buffer The compose target buffer.
 * @param viewRect The view's absolute rect.
 * @param clip The view's effective absolute clip.
 * @param theme The active theme.
 * @param caps The active capabilities.
 * @param revealAccelerators Whether accelerators are revealed for this view.
 * @param mask The write-mask rect list, or `null` for unmasked painting.
 * @param onBoundaryCross Optional callback invoked when a width-2 write straddles the mask edge.
 * @returns A clipped `DrawContext` honoring the optional write mask.
 */
export function makeMaskedDrawContext(
  buffer: ScreenBuffer,
  viewRect: Rect,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  revealAccelerators: boolean,
  mask: WriteMask | null,
  onBoundaryCross?: () => void,
): DrawContext {
  return buildDrawContext(buffer, viewRect, clip, theme, caps, revealAccelerators, mask, onBoundaryCross);
}

/** Build the clipped view-local draw context, optionally restricted by a write mask. */
function buildDrawContext(
  buffer: ScreenBuffer,
  viewRect: Rect,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  revealAccelerators: boolean,
  mask: WriteMask | null,
  onBoundaryCross?: () => void,
): DrawContext {
  const ox = viewRect.x;
  const oy = viewRect.y;
  const size: Size2D = { width: viewRect.width, height: viewRect.height };
  const clipRight = clip.x + clip.width;
  const clipBottom = clip.y + clip.height;
  const widthPolicy = resolveTextWidthPolicy(caps.unicode);
  const maskEmpty = mask !== null && mask.length === 0;
  let maskLeft = 0;
  let maskTop = 0;
  let maskRight = 0;
  let maskBottom = 0;
  if (mask !== null && mask.length > 0) {
    const first = mask[0];
    if (first !== undefined) {
      maskLeft = first.x;
      maskTop = first.y;
      maskRight = first.x + first.width;
      maskBottom = first.y + first.height;
    }
    for (const rect of mask) {
      maskLeft = Math.min(maskLeft, rect.x);
      maskTop = Math.min(maskTop, rect.y);
      maskRight = Math.max(maskRight, rect.x + rect.width);
      maskBottom = Math.max(maskBottom, rect.y + rect.height);
    }
  }

  /** True when an absolute cell lies inside the clip rect. */
  function inClip(absX: number, absY: number): boolean {
    return absX >= clip.x && absX < clipRight && absY >= clip.y && absY < clipBottom;
  }

  /** Write one glyph through either the direct buffer or the configured cell-write mask. */
  function writeGlyph(
    absX: number,
    absY: number,
    glyph: string,
    style: Style,
    policy: ResolvedTextWidthPolicy,
    link: string | undefined = sanitizeHyperlinkUrl(style.link),
  ): void {
    if (mask === null) buffer.set(absX, absY, glyph, style, policy);
    else maskedSet(buffer, absX, absY, glyph, style, policy, mask, onBoundaryCross, link);
  }

  /**
   * Whether a glyph write at `(absX, absY)` with width `w` can read or mutate any cell in the mask
   * (including the adjacent orphan-repair cells on the same row).
   */
  function maskCanReach(absX: number, absY: number, w: number): boolean {
    if (mask === null) return true;
    if (absY < maskTop || absY >= maskBottom) return false;
    return absX + Math.max(1, w) + 1 > maskLeft && absX - 1 < maskRight;
  }

  /**
   * Write one glyph/cluster at an absolute cell, dropping it if outside the clip. A width-2 cluster
   * straddling the clip's right edge is dropped whole — never a half-glyph. Text writes use the
   * active policy so a narrow emoji cluster keeps its one-cell width when stored.
   */
  function putGlyph(
    absX: number,
    absY: number,
    glyph: string,
    style: Style,
    w: 0 | 1 | 2,
    link: string | undefined = sanitizeHyperlinkUrl(style.link),
  ): boolean {
    if (absY < clip.y || absY >= clipBottom) return false;
    if (absX < clip.x) return false;
    if (absX + Math.max(1, w) > clipRight) return false;
    if (!maskEmpty && maskCanReach(absX, absY, w)) {
      writeGlyph(absX, absY, glyph, style, widthPolicy, link);
    }
    return true;
  }

  function text(x: number, y: number, str: string, style: Style = DEFAULT_STYLE): void {
    if (maskEmpty) return;
    const absY = oy + y;
    const link = sanitizeHyperlinkUrl(style.link);
    let absX = ox + x;
    let lastLeadX = -1;
    for (const { segment } of graphemeSegments(sanitize(str))) {
      const cp = segment.codePointAt(0) ?? 0x20;
      if (cp < 0x20 || cp === 0x7f) {
        if (putGlyph(absX, absY, ' ', style, 1, link)) lastLeadX = absX;
        absX += 1;
        continue;
      }
      const width = graphemeWidth(segment, widthPolicy);
      if (width === 0) {
        // A standalone zero-width cluster composes onto the preceding written base cell; with no
        // base before it (a leading mark) it is dropped.
        if (lastLeadX >= 0 && (mask === null || maskContains(mask, lastLeadX, absY))) {
          const cell = buffer.get(lastLeadX, absY);
          if (cell && cell.char !== '') cell.char += segment;
        }
        continue;
      }
      if (putGlyph(absX, absY, segment, style, width, link)) lastLeadX = absX;
      absX += width;
    }
  }

  /** Write a chrome glyph into exactly one clipped cell (always single-width). */
  function putChromeGlyph(
    absX: number,
    absY: number,
    glyph: string,
    style: Style,
    link: string | undefined = sanitizeHyperlinkUrl(style.link),
  ): void {
    if (absY < clip.y || absY >= clipBottom) return;
    if (absX < clip.x || absX + 1 > clipRight) return;
    if (!maskEmpty && maskCanReach(absX, absY, 1)) {
      writeGlyph(absX, absY, glyph, style, SINGLE_CELL_POLICY, link);
    }
  }

  function chromeText(x: number, y: number, str: string, style: Style = DEFAULT_STYLE): void {
    if (maskEmpty) return;
    const absY = oy + y;
    const link = sanitizeHyperlinkUrl(style.link);
    let absX = ox + x;
    for (const { segment } of graphemeSegments(sanitize(str))) {
      const cp = segment.codePointAt(0) ?? 0x20;
      if (cp < 0x20 || cp === 0x7f) {
        putChromeGlyph(absX, absY, ' ', style, link);
        absX += 1;
        continue;
      }
      const width = graphemeWidth(segment, SINGLE_CELL_POLICY);
      if (width === 0) continue;
      putChromeGlyph(absX, absY, segment, style, link);
      absX += width;
    }
  }

  /**
   * Fill a clip-clamped region through a write mask, iterating only rows and tile spans whose
   * writes or horizontal orphan neighbors can reach the mask bounds while preserving the region's
   * original tile phase.
   */
  function fillMaskedRegion(region: Rect, glyph: string, style: Style, width: 1 | 2, link: string | undefined): void {
    const activeMask = mask;
    if (activeMask === null) return;
    const rowStart = Math.max(region.y, maskTop);
    const rowEnd = Math.min(region.y + region.height, maskBottom);
    if (rowStart >= rowEnd) return;
    const reachLeft = width === 2 ? 2 : 1;
    const writeSpan = (row: number, left: number, right: number): void => {
      if (width === 1) {
        for (let col = left; col < right; col += 1) {
          maskedWriteKnown(buffer, col, row, glyph, style, 1, activeMask, onBoundaryCross, link);
        }
        return;
      }
      const firstIndex = Math.ceil((left - region.x) / 2);
      let x = region.x + Math.max(0, firstIndex) * 2;
      for (; x < right && x < region.x + region.width; x += 2) {
        if (x - region.x + 1 >= region.width) {
          maskedWriteKnown(buffer, x, row, ' ', style, 1, activeMask, onBoundaryCross, link);
        } else {
          maskedWriteKnown(buffer, x, row, glyph, style, 2, activeMask, onBoundaryCross, link);
        }
      }
    };
    for (let row = rowStart; row < rowEnd; row += 1) {
      const spans: Array<{ left: number; right: number }> = [];
      for (const rect of activeMask) {
        if (row < rect.y || row >= rect.y + rect.height) continue;
        const left = Math.max(region.x, rect.x - reachLeft);
        const right = Math.min(region.x + region.width, rect.x + rect.width + 1);
        if (left < right) spans.push({ left, right });
      }
      if (spans.length === 0) continue;
      spans.sort((a, b) => a.left - b.left);
      const first = spans[0];
      if (first === undefined) continue;
      let currentLeft = first.left;
      let currentRight = first.right;
      for (let index = 1; index <= spans.length; index += 1) {
        const next = spans[index];
        if (next !== undefined && next.left <= currentRight) {
          if (next.right > currentRight) currentRight = next.right;
          continue;
        }
        writeSpan(row, currentLeft, currentRight);
        if (next !== undefined) {
          currentLeft = next.left;
          currentRight = next.right;
        }
      }
    }
  }

  function fillRect(x: number, y: number, w: number, h: number, char: string, style: Style = DEFAULT_STYLE): void {
    if (maskEmpty) return;
    const region = intersect({ x: ox + x, y: oy + y, width: w, height: h }, clip);
    if (region.width <= 0 || region.height <= 0) return;
    const cp = char.codePointAt(0) ?? 0x20;
    const width: 0 | 1 | 2 = cp < 0x20 || cp === 0x7f ? 1 : graphemeWidth(char, widthPolicy);
    if (width === 0) return;
    const link = sanitizeHyperlinkUrl(style.link);
    if (mask !== null) {
      fillMaskedRegion(region, cp < 0x20 || cp === 0x7f ? ' ' : char, style, width === 2 ? 2 : 1, link);
      return;
    }
    for (let row = 0; row < region.height; row += 1) {
      for (let col = 0; col < region.width;) {
        if (width === 2 && col + 1 >= region.width) {
          writeGlyph(region.x + col, region.y + row, ' ', style, widthPolicy, link);
          col += 1;
        } else {
          writeGlyph(region.x + col, region.y + row, char, style, widthPolicy, link);
          col += width;
        }
      }
    }
  }

  function chromeFillRect(
    x: number,
    y: number,
    w: number,
    h: number,
    char: string,
    style: Style = DEFAULT_STYLE,
  ): void {
    if (maskEmpty) return;
    const region = intersect({ x: ox + x, y: oy + y, width: w, height: h }, clip);
    if (region.width <= 0 || region.height <= 0) return;
    const cluster = [...graphemeSegments(sanitize(char))][0]?.segment ?? ' ';
    if (graphemeWidth(cluster, SINGLE_CELL_POLICY) === 0) return;
    const link = sanitizeHyperlinkUrl(style.link);
    if (mask !== null) {
      fillMaskedRegion(region, cluster, style, 1, link);
      return;
    }
    for (let row = 0; row < region.height; row += 1) {
      for (let col = 0; col < region.width; col += 1) {
        writeGlyph(region.x + col, region.y + row, cluster, style, SINGLE_CELL_POLICY, link);
      }
    }
  }

  function fill(char: string, style: Style = DEFAULT_STYLE): void {
    fillRect(0, 0, size.width, size.height, char, style);
  }

  function box(x: number, y: number, w: number, h: number, style: Style = DEFAULT_STYLE, title?: string): void {
    if (maskEmpty || w < 2 || h < 2) return;
    const ax = ox + x;
    const ay = oy + y;
    const g = BOX_SINGLE;
    const link = sanitizeHyperlinkUrl(style.link);
    fillRect(x, y, w, h, ' ', style); // opaque interior (clipped)
    putChromeGlyph(ax, ay, g.tl, style, link);
    putChromeGlyph(ax + w - 1, ay, g.tr, style, link);
    putChromeGlyph(ax, ay + h - 1, g.bl, style, link);
    putChromeGlyph(ax + w - 1, ay + h - 1, g.br, style, link);
    for (let col = 1; col < w - 1; col += 1) {
      putChromeGlyph(ax + col, ay, g.h, style, link);
      putChromeGlyph(ax + col, ay + h - 1, g.h, style, link);
    }
    for (let row = 1; row < h - 1; row += 1) {
      putChromeGlyph(ax, ay + row, g.v, style, link);
      putChromeGlyph(ax + w - 1, ay + row, g.v, style, link);
    }
    if (title !== undefined && title.length > 0) {
      // Center by DISPLAY width (not code-point count) and clip to the interior, so a CJK/emoji title
      // stays centered and never overruns the frame.
      const interior = w - 2;
      const label = clipToWidth(` ${title} `, interior, widthPolicy);
      const tx = x + 1 + Math.max(0, Math.floor((interior - displayWidth(label, widthPolicy)) / 2));
      text(tx, y, label, style); // view-local coords → clipped like any text
    }
  }

  function shadow(x: number, y: number, w: number, h: number, style: Style = DEFAULT_STYLE): void {
    if (maskEmpty) return;
    const attrs = style.attrs ?? Attr.none;
    const darken = (absX: number, absY: number): void => {
      if (!inClip(absX, absY)) return;
      const cell = buffer.get(absX, absY);
      if (cell) {
        // Keep the glyph (and its width/link) — only the colors change, like core's shadow.
        cell.fg = style.fg;
        cell.bg = style.bg;
        cell.attrs = attrs;
      }
    };
    const ax = ox + x;
    const ay = oy + y;
    if (mask === null) {
      // TV `shadowSize = {2,1}`: a 2-column right edge + a 1-row bottom edge (the L-shaped shadow).
      for (let row = 0; row < h; row += 1) {
        darken(ax + w, ay + row + 1);
        darken(ax + w + 1, ay + row + 1);
      }
      for (let col = 0; col < w; col += 1) darken(ax + col + 1, ay + h);
      return;
    }
    const rightA = ax + w;
    const rightB = ax + w + 1;
    const rightTop = ay + 1;
    const rightBottom = ay + 1 + h;
    const bottomY = ay + h;
    const bottomLeft = ax + 1;
    const bottomRight = ax + 1 + w;
    for (const rect of mask) {
      const rectRight = rect.x + rect.width;
      const rectBottom = rect.y + rect.height;
      if (rightB >= rect.x && rightA < rectRight) {
        const rowStart = Math.max(rightTop, rect.y);
        const rowEnd = Math.min(rightBottom, rectBottom);
        for (let row = rowStart; row < rowEnd; row += 1) {
          if (rightA >= rect.x && rightA < rectRight) darken(rightA, row);
          if (rightB >= rect.x && rightB < rectRight) darken(rightB, row);
        }
      }
      if (bottomY >= rect.y && bottomY < rectBottom) {
        const colStart = Math.max(bottomLeft, rect.x);
        const colEnd = Math.min(bottomRight, rectRight);
        for (let col = colStart; col < colEnd; col += 1) darken(col, bottomY);
      }
    }
  }

  function color(role: ThemeRoleName): Style {
    return themeRoleToStyle(theme[role]);
  }

  /** Full role access: the whole `Theme[K]` object, including the role-only extras `color` drops. */
  function role<K extends ThemeRoleName>(name: K): Theme[K] {
    return theme[name];
  }

  const ctx: DrawContext = { text, fillRect, fill, box, shadow, color, role, size, caps, revealAccelerators };
  chromeRegistry.set(ctx, { text: chromeText, fillRect: chromeFillRect });
  return ctx;
}
