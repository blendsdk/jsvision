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
import { Attr, graphemeSegments, graphemeWidth, sanitize, stringWidth as coreStringWidth } from '@jsvision/core';
import type { Style, Theme, ScreenBuffer, CapabilityProfile, WidthMode } from '@jsvision/core';
import type { Rect, Size2D } from '../layout/index.js';
import type { DrawContext, ThemeRoleName } from './types.js';
import { themeRoleToStyle } from './theme-style.js';
import { intersect } from './geometry.js';

/** Style used when a writer's `style` argument is omitted (terminal default fg/bg). */
const DEFAULT_STYLE: Style = { fg: 'default', bg: 'default' };

/** Sum of the display widths of a string's grapheme clusters under `widthMode`. */
function displayWidth(str: string, widthMode: WidthMode): number {
  return coreStringWidth(str, widthMode);
}

/** Clip `str` to at most `maxWidth` display columns without splitting a grapheme cluster. */
function clipToWidth(str: string, maxWidth: number, widthMode: WidthMode): string {
  if (maxWidth <= 0) return '';
  let out = '';
  let used = 0;
  for (const { segment } of graphemeSegments(str)) {
    const width = graphemeWidth(segment, widthMode);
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

/**
 * Build a clipped, view-local `DrawContext` over the shared buffer for one view's compose pass.
 *
 * @param buffer   The shared screen buffer (the single compose target).
 * @param viewRect The view's **absolute** rect (origin + content size).
 * @param clip     The **absolute** clip rect (view rect ∩ ancestor clip); out-of-clip writes drop.
 * @param theme    The active theme, for `color(role)` resolution.
 * @param caps     The resolved terminal capabilities for this frame — surfaced on the context so a
 *                 widget can pick its ASCII vs. Unicode glyph form at draw time; the render root
 *                 passes the same profile it encodes the frame with. Its `unicode.widthMode`
 *                 drives cluster widths, clipping, and box-title centering.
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
  const ox = viewRect.x;
  const oy = viewRect.y;
  const size: Size2D = { width: viewRect.width, height: viewRect.height };
  const clipRight = clip.x + clip.width;
  const clipBottom = clip.y + clip.height;
  const widthMode = caps.unicode.widthMode;

  /** True when an absolute cell lies inside the clip rect. */
  function inClip(absX: number, absY: number): boolean {
    return absX >= clip.x && absX < clipRight && absY >= clip.y && absY < clipBottom;
  }

  /**
   * Write one glyph/cluster at an absolute cell, dropping it if outside the clip. A width-2 cluster
   * straddling the clip's right edge is dropped whole — never a half-glyph. Single-cell writes pass
   * the `'wcwidth'` override so explicitly-one-cell chrome (box borders) stays one cell.
   */
  function putGlyph(absX: number, absY: number, glyph: string, style: Style, w: 0 | 1 | 2): boolean {
    if (absY < clip.y || absY >= clipBottom) return false;
    if (absX < clip.x) return false;
    if (absX + Math.max(1, w) > clipRight) return false;
    buffer.set(absX, absY, glyph, style, w === 1 ? 'wcwidth' : widthMode);
    return true;
  }

  function text(x: number, y: number, str: string, style: Style = DEFAULT_STYLE): void {
    const absY = oy + y;
    let absX = ox + x;
    let lastLeadX = -1;
    for (const { segment } of graphemeSegments(sanitize(str))) {
      const cp = segment.codePointAt(0) ?? 0x20;
      if (cp < 0x20 || cp === 0x7f) {
        if (putGlyph(absX, absY, ' ', style, 1)) lastLeadX = absX;
        absX += 1;
        continue;
      }
      const width = graphemeWidth(segment, widthMode);
      if (width === 0) {
        // A standalone zero-width cluster composes onto the preceding written base cell; with no
        // base before it (a leading mark) it is dropped.
        if (lastLeadX >= 0) {
          const cell = buffer.get(lastLeadX, absY);
          if (cell && cell.char !== '') cell.char += segment;
        }
        continue;
      }
      if (putGlyph(absX, absY, segment, style, width)) lastLeadX = absX;
      absX += width;
    }
  }

  /** Write a chrome glyph into exactly one clipped cell (always single-width). */
  function putChromeGlyph(absX: number, absY: number, glyph: string, style: Style): void {
    if (absY < clip.y || absY >= clipBottom) return;
    if (absX < clip.x || absX + 1 > clipRight) return;
    buffer.set(absX, absY, glyph, style, 'wcwidth');
  }

  function chromeText(x: number, y: number, str: string, style: Style = DEFAULT_STYLE): void {
    const absY = oy + y;
    let absX = ox + x;
    for (const { segment } of graphemeSegments(sanitize(str))) {
      const cp = segment.codePointAt(0) ?? 0x20;
      if (cp < 0x20 || cp === 0x7f) {
        putChromeGlyph(absX, absY, ' ', style);
        absX += 1;
        continue;
      }
      const width = graphemeWidth(segment, 'wcwidth');
      if (width === 0) continue;
      putChromeGlyph(absX, absY, segment, style);
      absX += width;
    }
  }

  function fillRect(x: number, y: number, w: number, h: number, char: string, style: Style = DEFAULT_STYLE): void {
    const region = intersect({ x: ox + x, y: oy + y, width: w, height: h }, clip);
    if (region.width <= 0 || region.height <= 0) return;
    const cp = char.codePointAt(0) ?? 0x20;
    const width = cp < 0x20 || cp === 0x7f ? 1 : graphemeWidth(char, widthMode);
    if (width === 0) return;
    for (let row = 0; row < region.height; row += 1) {
      for (let col = 0; col < region.width;) {
        if (width === 2 && col + 1 >= region.width) {
          buffer.set(region.x + col, region.y + row, ' ', style, widthMode);
          col += 1;
        } else {
          buffer.set(region.x + col, region.y + row, char, style, widthMode);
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
    const region = intersect({ x: ox + x, y: oy + y, width: w, height: h }, clip);
    if (region.width <= 0 || region.height <= 0) return;
    const cluster = [...graphemeSegments(sanitize(char))][0]?.segment ?? ' ';
    if (graphemeWidth(cluster, 'wcwidth') === 0) return;
    for (let row = 0; row < region.height; row += 1) {
      for (let col = 0; col < region.width; col += 1) {
        buffer.set(region.x + col, region.y + row, cluster, style, 'wcwidth');
      }
    }
  }

  function fill(char: string, style: Style = DEFAULT_STYLE): void {
    fillRect(0, 0, size.width, size.height, char, style);
  }

  function box(x: number, y: number, w: number, h: number, style: Style = DEFAULT_STYLE, title?: string): void {
    if (w < 2 || h < 2) return;
    const ax = ox + x;
    const ay = oy + y;
    const g = BOX_SINGLE;
    fillRect(x, y, w, h, ' ', style); // opaque interior (clipped)
    putGlyph(ax, ay, g.tl, style, 1);
    putGlyph(ax + w - 1, ay, g.tr, style, 1);
    putGlyph(ax, ay + h - 1, g.bl, style, 1);
    putGlyph(ax + w - 1, ay + h - 1, g.br, style, 1);
    for (let col = 1; col < w - 1; col += 1) {
      putGlyph(ax + col, ay, g.h, style, 1);
      putGlyph(ax + col, ay + h - 1, g.h, style, 1);
    }
    for (let row = 1; row < h - 1; row += 1) {
      putGlyph(ax, ay + row, g.v, style, 1);
      putGlyph(ax + w - 1, ay + row, g.v, style, 1);
    }
    if (title !== undefined && title.length > 0) {
      // Center by DISPLAY width (not code-point count) and clip to the interior, so a CJK/emoji title
      // stays centered and never overruns the frame.
      const interior = w - 2;
      const label = clipToWidth(` ${title} `, interior, widthMode);
      const tx = x + 1 + Math.max(0, Math.floor((interior - displayWidth(label, widthMode)) / 2));
      text(tx, y, label, style); // view-local coords → clipped like any text
    }
  }

  function shadow(x: number, y: number, w: number, h: number, style: Style = DEFAULT_STYLE): void {
    const attrs = style.attrs ?? Attr.none;
    const darken = (absX: number, absY: number): void => {
      if (!inClip(absX, absY)) return;
      const cell = buffer.get(absX, absY);
      if (cell) {
        // Keep the glyph (and its width) — only the colors change, like core's shadow.
        cell.fg = style.fg;
        cell.bg = style.bg;
        cell.attrs = attrs;
      }
    };
    const ax = ox + x;
    const ay = oy + y;
    // TV `shadowSize = {2,1}`: a 2-column right edge + a 1-row bottom edge (the L-shaped drop shadow).
    for (let row = 0; row < h; row += 1) {
      darken(ax + w, ay + row + 1);
      darken(ax + w + 1, ay + row + 1);
    }
    for (let col = 0; col < w; col += 1) darken(ax + col + 1, ay + h);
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
