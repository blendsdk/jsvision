/**
 * The width-correct cell buffer your app draws into.
 *
 * A 2-D grid of styled {@link Cell}s, each carrying a glyph, foreground/background
 * color, an attribute mask, a display `width`, and an optional sanitized OSC 8
 * `link`. The drawing helpers (`set`/`text`/`fillRect`/`box`/`shadow`) keep wide
 * glyphs (CJK/emoji) occupying two columns — a lead cell (`width: 2`) plus a
 * continuation cell (`width: 0`, empty char) — so the terminal's column addressing
 * stays in sync. A narrow emoji policy (`emoji: 'narrow'`) measures and stores
 * emoji-presentation clusters as one width-1 cell; the buffer's active
 * {@link TextWidthPolicy} governs writes, fills, box titles, per-call overrides,
 * and cloning. Styles with a `link` attach validated URLs to written cells; plain
 * writes and blank/orphan repairs clear stale links.
 *
 * The buffer is pure data + geometry: it knows display width but not terminal
 * capabilities. Capability-driven behavior (color depth, glyph fallback,
 * synchronized output) is applied later by {@link serialize} and the glyph
 * fallback layer.
 */

import { Attr } from './types.js';
import type { Cell, Style } from './types.js';
import { resolveTextWidthPolicy } from './width.js';
import type { ResolvedTextWidthPolicy, TextWidthPolicy, WidthMode } from './width.js';
import { sanitizeHyperlinkUrl } from './osc.js';
import { sanitize } from '../safety/sanitize.js';
import { TuiError } from '../safety/errors.js';
import { graphemeSegments } from '../text/segment.js';
import { graphemeWidthResolved, stringWidth } from '../text/width.js';

/**
 * Package-internal cell storage lookup used by the serializer to read rows without copying them.
 * Kept outside the public barrel; instances are registered by the constructor.
 */
const cellStorage = new WeakMap<ScreenBuffer, Cell[]>();

/**
 * Read a buffer's flat row-major cell array without copying it.
 *
 * This is an internal fast path for the serializer; callers must treat the returned cells as
 * read-only and must not retain or mutate them.
 *
 * @param buffer The buffer to inspect.
 * @returns The live row-major cell array.
 */
export function internalCells(buffer: ScreenBuffer): readonly Cell[] {
  const cells = cellStorage.get(buffer);
  if (cells === undefined) throw new TuiError('ScreenBuffer cell storage is unavailable');
  return cells;
}

/** The box-drawing glyph set per variant (real Unicode; fallback is serialize-time). */
const BOX = {
  single: { tl: '\u250C', tr: '\u2510', bl: '\u2514', br: '\u2518', h: '\u2500', v: '\u2502' }, // ┌┐└┘─│
  double: { tl: '\u2554', tr: '\u2557', bl: '\u255A', br: '\u255D', h: '\u2550', v: '\u2551' }, // ╔╗╚╝═║
} as const;

/**
 * Default width policy for writes that do not specify one. Matches the capability layer's default
 * `unicode.widthMode: 'wcwidth'` and wide-compatible `emoji: 'unknown'`.
 */
const DEFAULT_WIDTH_POLICY: ResolvedTextWidthPolicy = resolveTextWidthPolicy();

/** Display width of a string in whole grapheme clusters under the resolved policy. */
function displayWidth(str: string, policy: ResolvedTextWidthPolicy): number {
  return stringWidth(str, policy);
}

/**
 * Clip a string to at most `maxWidth` display columns without splitting a grapheme cluster: a
 * cluster that would straddle the limit is dropped whole rather than leaving a half cell. A
 * zero-width cluster is kept only after a visible base cluster has already been emitted.
 */
function clipToWidth(str: string, maxWidth: number, policy: ResolvedTextWidthPolicy): string {
  if (maxWidth <= 0) return '';
  let out = '';
  let used = 0;
  for (const { segment } of graphemeSegments(str)) {
    const width = graphemeWidthResolved(segment, policy);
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
 * A mutable 2-D grid of styled cells — the surface you draw a frame onto before
 * handing it to {@link serialize} for painting.
 *
 * Fill it at construction with a background style, then draw with `set` (one
 * glyph), `text` (a left-aligned string), `fillRect`, `box`, and `shadow`. All
 * writes are width-correct and clipped to the buffer bounds, and every string is
 * sanitized so untrusted text cannot inject an escape sequence at paint time.
 *
 * @example
 * import { ScreenBuffer, serialize, resolveCapabilities } from '@jsvision/core';
 *
 * const buf = new ScreenBuffer(20, 3, { fg: 'white', bg: 'blue' });
 * buf.box(0, 0, 20, 3, { fg: 'white', bg: 'blue' }, 'single', 'Title');
 * buf.text(2, 1, 'Hello, 世界', { fg: 'brightWhite', bg: 'blue' });
 *
 * const caps = resolveCapabilities().profile;
 * process.stdout.write(serialize(buf, null, { caps })); // full first paint
 */
export class ScreenBuffer {
  public readonly width: number;
  public readonly height: number;
  /** Row-major cell storage; index `y * width + x`. */
  protected readonly cells: Cell[];
  /** Active normalized width policy applied to writes that do not pass an explicit override. */
  protected activeTextWidthPolicy: ResolvedTextWidthPolicy;

  /**
   * Create a buffer with every cell pre-filled with a background style.
   *
   * @param width  Buffer width in columns (clamped to at least 1).
   * @param height Buffer height in rows (clamped to at least 1).
   * @param fill   The style (and optional single narrow glyph, default space)
   *   every cell starts with.
   * @param policy Active width policy for writes and box/fill geometry: a legacy `WidthMode`
   *   string or a {@link TextWidthPolicy}; defaults to `{ widthMode: 'wcwidth', emoji: 'unknown' }`.
   *   Per-call `set`/`text` overrides still win.
   * @example
   * import { ScreenBuffer } from '@jsvision/core';
   *
   * const wide = new ScreenBuffer(10, 1, { fg: 'default', bg: 'default' }, 'ambiguous-wide');
   * wide.set(0, 0, '¡', { fg: 'default', bg: 'default' }); // width 2 under the active policy
   * const narrow = new ScreenBuffer(10, 1, { fg: 'default', bg: 'default' }, { emoji: 'narrow' });
   * narrow.set(0, 0, '😀', { fg: 'default', bg: 'default' }); // width 1 under narrow emoji
   */
  constructor(
    width: number,
    height: number,
    fill: Style & { char?: string },
    policy: WidthMode | TextWidthPolicy = DEFAULT_WIDTH_POLICY,
  ) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.activeTextWidthPolicy = resolveTextWidthPolicy(policy);
    const char = fill.char ?? ' ';
    const attrs = fill.attrs ?? Attr.none;
    const link = sanitizeHyperlinkUrl(fill.link);
    this.cells = new Array(this.width * this.height);
    for (let i = 0; i < this.cells.length; i += 1) {
      this.cells[i] = { char, fg: fill.fg, bg: fill.bg, attrs, width: 1, link };
    }
    cellStorage.set(this, this.cells);
  }

  /**
   * Update this buffer's active width-resolution mode for subsequent writes and box/fill geometry.
   * The active emoji policy is preserved; existing cell contents are left unchanged.
   *
   * @param widthMode New active width-resolution mode.
   * @example
   * import { ScreenBuffer } from '@jsvision/core';
   *
   * const buf = new ScreenBuffer(10, 1, { fg: 'default', bg: 'default' });
   * buf.setWidthMode('ambiguous-wide');
   * buf.text(0, 0, '¡', { fg: 'default', bg: 'default' }); // advances 2 columns
   */
  public setWidthMode(widthMode: WidthMode): void {
    this.activeTextWidthPolicy = resolveTextWidthPolicy({
      widthMode,
      emoji: this.activeTextWidthPolicy.emoji,
    });
  }

  /**
   * Replace this buffer's active width policy (width mode and emoji policy) for subsequent writes
   * and box/fill geometry. Existing cell contents are left unchanged.
   *
   * @param policy A legacy width mode or a {@link TextWidthPolicy}.
   * @example
   * import { ScreenBuffer } from '@jsvision/core';
   *
   * const buf = new ScreenBuffer(10, 1, { fg: 'default', bg: 'default' });
   * buf.setTextWidthPolicy({ emoji: 'narrow' });
   * buf.text(0, 0, '😀', { fg: 'default', bg: 'default' }); // advances 1 column
   */
  public setTextWidthPolicy(policy: WidthMode | TextWidthPolicy): void {
    this.activeTextWidthPolicy = resolveTextWidthPolicy(policy);
  }

  /** True when (x, y) lies inside the buffer bounds. */
  protected inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  /** The cell at (x, y); caller must have bounds-checked. */
  protected cellAt(x: number, y: number): Cell {
    return this.cells[y * this.width + x];
  }

  /** Overwrite a cell's contents in place, including its sanitized link (or `undefined`). */
  protected write(cell: Cell, char: string, style: Style, cellWidth: 0 | 1 | 2, link: string | undefined): void {
    cell.char = char;
    cell.fg = style.fg;
    cell.bg = style.bg;
    cell.attrs = style.attrs ?? Attr.none;
    cell.width = cellWidth;
    cell.link = link;
  }

  /** Reduce a cell to a width-1 space, keeping its colors and clearing any stale link. */
  protected blank(cell: Cell): void {
    cell.char = ' ';
    cell.width = 1;
    cell.link = undefined;
  }

  /**
   * Before overwriting (x, y), repair any wide glyph this write would split: if
   * the existing cell is a wide lead, blank its continuation; if it is a
   * continuation, blank its lead. Prevents a stale half-glyph.
   */
  protected clearOrphan(x: number, y: number): void {
    const cell = this.cellAt(x, y);
    if (cell.width === 2 && this.inBounds(x + 1, y)) {
      const cont = this.cellAt(x + 1, y);
      if (cont.width === 0) this.blank(cont);
    } else if (cell.width === 0 && this.inBounds(x - 1, y)) {
      const lead = this.cellAt(x - 1, y);
      if (lead.width === 2) this.blank(lead);
    }
  }

  /**
   * Write one grapheme cluster (or glyph) at (x, y); out-of-bounds writes are silently clipped.
   *
   * A width-2 cluster occupies (x, y) as a `width: 2` lead storing the full cluster and (x+1, y) as
   * a `width: 0` continuation with an empty glyph; a width-2 cluster in the last column has no room
   * for its continuation and clips to a space (never a half glyph). A width-0 cluster (a standalone
   * combining mark, variation selector, ZWJ, control, …) is a no-op that leaves the cell and its
   * neighbours untouched. A C0 control or DEL becomes a single space cell so column math holds and
   * no raw control byte reaches the serializer.
   *
   * @param policy Per-call width policy override; defaults to this buffer's active policy.
   */
  public set(
    x: number,
    y: number,
    char: string,
    style: Style,
    policy: WidthMode | TextWidthPolicy = this.activeTextWidthPolicy,
  ): void {
    this.setWithLink(x, y, char, style, resolveTextWidthPolicy(policy), sanitizeHyperlinkUrl(style.link));
  }

  /**
   * Shared single-cluster write with an already-normalized policy and sanitized link, used by
   * `set`, `text`, and `fillRect` so long linked spans validate their URL once per call.
   */
  private setWithLink(
    x: number,
    y: number,
    char: string,
    style: Style,
    policy: ResolvedTextWidthPolicy,
    link: string | undefined,
  ): void {
    if (!this.inBounds(x, y)) return;
    const cp = char.codePointAt(0) ?? 0x20;
    // A C0 control (including \t/\n) or DEL becomes a single space cell. One input char = one cell,
    // so your column math holds and no raw control byte can reach the serializer and desync the
    // terminal's column addressing.
    if (cp < 0x20 || cp === 0x7f) {
      this.clearOrphan(x, y);
      this.write(this.cellAt(x, y), ' ', style, 1, link);
      return;
    }
    const w = graphemeWidthResolved(char, policy);
    // A width-0 cluster has no cell of its own: leave the existing cell and any wide orphan
    // untouched before doing any repair or write.
    if (w === 0) return;
    this.clearOrphan(x, y);
    if (w === 2) {
      if (this.inBounds(x + 1, y)) {
        this.clearOrphan(x + 1, y);
        this.write(this.cellAt(x, y), char, style, 2, link);
        this.write(this.cellAt(x + 1, y), '', style, 0, link);
      } else {
        // No room for the continuation in the last column: clip to a space.
        this.write(this.cellAt(x, y), ' ', style, 1, link);
      }
    } else {
      this.write(this.cellAt(x, y), char, style, 1, link);
    }
  }

  /** Read a cell, or `undefined` when out of bounds. */
  public get(x: number, y: number): Cell | undefined {
    if (!this.inBounds(x, y)) return undefined;
    return this.cellAt(x, y);
  }

  /**
   * Fill a rectangle with a single glyph and style under this buffer's active width policy.
   *
   * A width-1 glyph fills every cell. A width-2 cluster tiles across adjacent lead + continuation
   * pairs; if the rectangle leaves a single trailing column where the cluster cannot fit, that cell
   * is clipped to a space instead of spilling a continuation outside the rectangle. A width-0 glyph
   * is a no-op, matching {@link set}. A `style.link` attaches its sanitized URL to every written
   * cell (or clears links when absent/invalid).
   */
  public fillRect(x: number, y: number, w: number, h: number, char: string, style: Style): void {
    if (w <= 0 || h <= 0) return;
    const cp = char.codePointAt(0) ?? 0x20;
    const width = cp < 0x20 || cp === 0x7f ? 1 : graphemeWidthResolved(char, this.activeTextWidthPolicy);
    if (width === 0) return;
    const link = sanitizeHyperlinkUrl(style.link);
    for (let row = 0; row < h; row += 1) {
      for (let col = 0; col < w;) {
        if (width === 2 && col + 1 >= w) {
          // A wide cluster cannot straddle the rectangle's right edge: clip to a space cell.
          this.setWithLink(x + col, y + row, ' ', style, this.activeTextWidthPolicy, link);
          col += 1;
        } else {
          this.setWithLink(x + col, y + row, char, style, this.activeTextWidthPolicy, link);
          col += width;
        }
      }
    }
  }

  /**
   * Write one layout-chrome glyph (box borders/corners) into exactly one cell. Box-drawing symbols
   * are East-Asian Ambiguous, so a width mode could classify them as double-width; a frame's cell
   * geometry still allocates one glyph per column, so chrome writes must not expand into neighbours.
   */
  protected writeChrome(x: number, y: number, glyph: string, style: Style): void {
    if (!this.inBounds(x, y)) return;
    this.clearOrphan(x, y);
    this.write(this.cellAt(x, y), glyph, style, 1, sanitizeHyperlinkUrl(style.link));
  }

  /**
   * Draw a left-aligned string starting at (x, y), advancing by whole grapheme clusters'
   * **display widths** (width-2 clusters advance 2 columns). Clusters outside the buffer are
   * clipped.
   *
   * The string is sanitized first: control bytes never become cells, so untrusted text cannot
   * inject an escape sequence at serialize time. Tab/newline that survive sanitize store as one
   * space cell. Leading zero-width clusters with no base are dropped; a zero-width cluster after a
   * written base composes onto that base cell. A `style.link` is sanitized and attached to every
   * written base and wide-continuation cell; invalid links leave the text plain.
   *
   * @param policy Per-call width policy override; defaults to this buffer's active policy.
   * @returns The column just past the written text (display columns, not code-point count).
   */
  public text(
    x: number,
    y: number,
    str: string,
    style: Style,
    policy: WidthMode | TextWidthPolicy = this.activeTextWidthPolicy,
  ): number {
    const resolved = resolveTextWidthPolicy(policy);
    const link = sanitizeHyperlinkUrl(style.link);
    let col = x;
    // The lead column of the most recently written cell, so a following zero-width cluster can
    // compose onto it. -1 until the first visible base cluster of this write is stored.
    let lastLeadCol = -1;
    for (const { segment } of graphemeSegments(sanitize(str))) {
      const cp = segment.codePointAt(0) ?? 0x20;
      // A C0 control / DEL that survived sanitize (\t, \n) stores as one space cell and advances
      // exactly one column, mirroring set()'s replacement.
      if (cp < 0x20 || cp === 0x7f) {
        this.setWithLink(col, y, ' ', style, resolved, link);
        lastLeadCol = col;
        col += 1;
        continue;
      }
      const width = graphemeWidthResolved(segment, resolved);
      // A zero-width-only cluster composes onto the preceding cell's glyph (the cluster stays one
      // cell, width unchanged). With no preceding cell in this write it is dropped: there is
      // nothing to compose onto.
      if (width === 0) {
        if (lastLeadCol >= 0) this.appendCombining(lastLeadCol, y, segment);
        continue;
      }
      this.setWithLink(col, y, segment, style, resolved, link);
      lastLeadCol = col;
      col += width;
    }
    return col;
  }

  /**
   * Append a zero-width combining mark to the base cell at (x, y), keeping the cell's width.
   * No-op when (x, y) is out of bounds or the base cell was cleared to empty (nothing to compose on).
   *
   * @param x Column of the base cell (a wide glyph's lead).
   * @param y Row of the base cell.
   * @param mark The combining mark glyph to append.
   */
  protected appendCombining(x: number, y: number, mark: string): void {
    if (!this.inBounds(x, y)) return;
    const cell = this.cellAt(x, y);
    if (cell.char === '') return; // a continuation/empty cell is not a compose target
    cell.char += mark;
  }

  /**
   * Draw a framed box with an opaque interior fill and an optional centered title. The real
   * Unicode box glyphs are stored; the serializer substitutes ASCII (`+`, `-`, `|`) when the
   * terminal lacks box-drawing support. The title is measured, centered, and clipped by whole
   * grapheme clusters under this buffer's active width policy (including narrow emoji titles).
   *
   * @param variant `'double'` for ╔═╗ frames or `'single'` for ┌─┐.
   */
  public box(
    x: number,
    y: number,
    w: number,
    h: number,
    style: Style,
    variant: 'single' | 'double' = 'single',
    title?: string,
  ): void {
    if (w < 2 || h < 2) return;
    const g = BOX[variant];
    this.fillRect(x, y, w, h, ' ', style);
    this.writeChrome(x, y, g.tl, style);
    this.writeChrome(x + w - 1, y, g.tr, style);
    this.writeChrome(x, y + h - 1, g.bl, style);
    this.writeChrome(x + w - 1, y + h - 1, g.br, style);
    for (let col = 1; col < w - 1; col += 1) {
      this.writeChrome(x + col, y, g.h, style);
      this.writeChrome(x + col, y + h - 1, g.h, style);
    }
    for (let row = 1; row < h - 1; row += 1) {
      this.writeChrome(x, y + row, g.v, style);
      this.writeChrome(x + w - 1, y + row, g.v, style);
    }
    if (title) {
      // Center by DISPLAY width (not code-point count) and clip to the box interior, so a CJK/emoji
      // title stays centered and never overflows the border.
      const interior = w - 2; // columns between the two vertical borders
      const label = clipToWidth(` ${title} `, interior, this.activeTextWidthPolicy);
      const labelWidth = displayWidth(label, this.activeTextWidthPolicy);
      const tx = x + 1 + Math.max(0, Math.floor((interior - labelWidth) / 2));
      this.text(tx, y, label, style, this.activeTextWidthPolicy);
    }
  }

  /**
   * Cast a drop shadow by darkening the cells one column right and one row below
   * the rectangle (classic text-mode style). Only the colors change; glyphs and any
   * link metadata stay intact.
   */
  public shadow(x: number, y: number, w: number, h: number, style: Style): void {
    const attrs = style.attrs ?? Attr.none;
    for (let row = 0; row < h; row += 1) {
      const cell = this.get(x + w, y + row + 1);
      if (cell) {
        cell.fg = style.fg;
        cell.bg = style.bg;
        cell.attrs = attrs;
      }
    }
    for (let col = 0; col < w; col += 1) {
      const cell = this.get(x + col + 1, y + h);
      if (cell) {
        cell.fg = style.fg;
        cell.bg = style.bg;
        cell.attrs = attrs;
      }
    }
  }

  /** Expose the grid as rows of cells for the serializer (read-only view). */
  public rows(): readonly Cell[][] {
    const out: Cell[][] = [];
    for (let y = 0; y < this.height; y += 1) {
      out.push(this.cells.slice(y * this.width, y * this.width + this.width));
    }
    return out;
  }

  /**
   * Copy every cell's contents (including sanitized link metadata) from another buffer of the same
   * dimensions into this buffer's existing cell objects, preserving this buffer's cell identities
   * and avoiding per-cell allocation. Only cells are copied: this buffer's active width policy
   * (width mode and emoji policy) is left unchanged.
   *
   * @param other Source buffer; must have identical `width` and `height`.
   * @throws TuiError when the source dimensions differ; this buffer is left unchanged.
   * @example
   * import { ScreenBuffer } from '@jsvision/core';
   *
   * const previous = new ScreenBuffer(8, 1, { fg: 'default', bg: 'default' });
   * const current = previous.clone();
   * current.set(0, 0, 'X', { fg: 'red', bg: 'default' });
   * previous.copyFrom(current); // previous now matches current without allocating cells
   */
  public copyFrom(other: ScreenBuffer): void {
    if (other.width !== this.width || other.height !== this.height) {
      throw new TuiError(
        `ScreenBuffer.copyFrom requires equal dimensions (target ${this.width}x${this.height}, source ${other.width}x${other.height})`,
      );
    }
    const source = internalCells(other);
    for (let i = 0; i < this.cells.length; i += 1) {
      const targetCell = this.cells[i];
      const sourceCell = source[i];
      if (targetCell === undefined || sourceCell === undefined) continue;
      targetCell.char = sourceCell.char;
      targetCell.fg = sourceCell.fg;
      targetCell.bg = sourceCell.bg;
      targetCell.attrs = sourceCell.attrs;
      targetCell.width = sourceCell.width;
      targetCell.link = sourceCell.link;
    }
  }

  /**
   * Create a deep, independent copy of this buffer: same `width`/`height`, the same active
   * width policy (width mode and emoji policy), and an element-wise copy of every cell — `char`, `fg`/`bg`/`attrs`,
   * `width` (0/1/2, so wide-lead and continuation cells are reproduced exactly), and `link`. The copy shares no
   * cell objects with the original, so mutating either one never affects the other.
   *
   * Use it to snapshot the previous frame before drawing the next, then pass both to
   * `serialize(current, previous, …)` for a minimal damage diff. An exact clone is required here
   * because a `get`/`set`-based copy would recompute each cell's width from its char and so could
   * not reproduce continuation cells faithfully.
   *
   * @returns A new ScreenBuffer equal to this one cell-for-cell.
   * @example
   * import { ScreenBuffer, serialize, resolveCapabilities } from '@jsvision/core';
   * const caps = resolveCapabilities().profile;
   *
   * let previous = new ScreenBuffer(10, 1, { fg: 'default', bg: 'default' });
   * const next = previous.clone();
   * next.set(2, 0, 'Z', { fg: 'red', bg: 'default' });
   *
   * const diff = serialize(next, previous, { caps }); // emits only the one changed cell
   * previous = next; // snapshot becomes the baseline for the following frame
   */
  public clone(): ScreenBuffer {
    const copy = new ScreenBuffer(
      this.width,
      this.height,
      { fg: 'default', bg: 'default' },
      this.activeTextWidthPolicy,
    );
    const target = internalCells(copy);
    for (let i = 0; i < this.cells.length; i += 1) {
      const sourceCell = this.cells[i];
      const targetCell = target[i];
      if (sourceCell === undefined || targetCell === undefined) continue;
      targetCell.char = sourceCell.char;
      targetCell.fg = sourceCell.fg;
      targetCell.bg = sourceCell.bg;
      targetCell.attrs = sourceCell.attrs;
      targetCell.width = sourceCell.width;
      targetCell.link = sourceCell.link;
    }
    return copy;
  }
}
