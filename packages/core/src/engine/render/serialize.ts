/**
 * The pure damage-diff serializer: turns a frame into the minimal ANSI needed to
 * paint it over the previous frame.
 *
 * `serialize(current, previous, options)` emits only the cells that changed,
 * coalesces adjacent same-style changes into one styled run, and optionally wraps
 * the whole frame in synchronized-output markers so the terminal paints it
 * atomically. When `caps.osc.hyperlink8` is true, linked cells emit coalesced OSC 8
 * open/close transitions around each linked run (closed before every style reset
 * and frame end); unsupported terminals receive plain text with identical layout.
 * It is a pure function (no I/O, no state): you hold the previous frame and perform
 * the actual write. Bytes are proportional to the amount of change, and two
 * identical frames cost zero bytes.
 */

import { SGR_RESET, SYNC_BEGIN, SYNC_END, cursorTo } from './ansi.js';
import { fallbackGlyph } from './glyphs.js';
import { sanitizeHyperlinkUrl } from './osc.js';
import type { AttrMask, Cell, Color } from './types.js';
import { internalCells } from './buffer.js';
import type { ScreenBuffer } from './buffer.js';
import type { CapabilityProfile } from '../capability/index.js';
import { encodeStyle } from '../color/index.js';
import { stringWidth } from '../text/width.js';

/** String Terminator that closes an OSC 8 frame. */
const OSC8_ST = '\x1b\\';
/** Close the active OSC 8 hyperlink. */
const OSC8_CLOSE = `\x1b]8;;${OSC8_ST}`;
/** Open an OSC 8 hyperlink to a validated URL. */
function osc8Open(url: string): string {
  return `\x1b]8;;${url}${OSC8_ST}`;
}

/**
 * Encodes a cell's foreground/background/attributes to an SGR escape sequence for
 * the terminal's color depth. Defaults to {@link defaultEncodeStyle}; supply your
 * own via {@link RenderOptions.encodeStyle} to customise color output.
 */
export type StyleEncoder = (fg: Color, bg: Color, attrs: AttrMask, caps: CapabilityProfile) => string;

/** Options for {@link serialize}: the terminal capabilities plus an optional custom style encoder. */
export interface RenderOptions {
  /** Resolved terminal capabilities (color depth, glyph support, synchronized output). */
  readonly caps: CapabilityProfile;
  /** Custom style encoder; defaults to the depth-aware {@link defaultEncodeStyle}. */
  readonly encodeStyle?: StyleEncoder;
}

/**
 * The default style encoder: depth-aware, downsampling truecolor→256→16→mono and
 * merging attributes + foreground + background into one SGR sequence.
 */
export const defaultEncodeStyle: StyleEncoder = encodeStyle;

/** Whether two cells are visually identical (the damage-diff comparison). */
function cellsEqual(a: Cell, b: Cell): boolean {
  return (
    a.char === b.char &&
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.attrs === b.attrs &&
    a.width === b.width &&
    a.link === b.link
  );
}

/** Whether two cells share the same style (run-merge boundary). */
function sameStyle(a: Cell, b: Cell): boolean {
  return a.fg === b.fg && a.bg === b.bg && a.attrs === b.attrs;
}

/**
 * Build the ANSI string that turns `previous` into `current` (a damage diff). When
 * `previous` is `null`, or its dimensions differ from `current` (e.g. after a
 * resize), the baseline is invalid and every cell is repainted. Link changes count
 * as damage; OSC 8 open/close sequences are emitted only when `caps.osc.hyperlink8`
 * is enabled and always close before style resets and frame end.
 *
 * @param current The frame to display.
 * @param previous The last displayed frame, or `null` for a full first paint.
 * @param options Terminal capabilities plus an optional custom style encoder.
 * @returns One coalesced ANSI string, empty when nothing changed.
 * @example
 * import { ScreenBuffer, serialize, resolveCapabilities } from '@jsvision/core';
 * const caps = resolveCapabilities().profile;
 *
 * let previous: ScreenBuffer | null = null;
 * const frame = new ScreenBuffer(40, 10, { fg: 'white', bg: 'black' });
 * frame.text(1, 1, 'Ready.', { fg: 'brightGreen', bg: 'black' });
 *
 * // First paint: previous is null, so the whole frame is emitted.
 * process.stdout.write(serialize(frame, previous, { caps }));
 * previous = frame.clone();
 *
 * // Next frame: only the cells you changed since the snapshot are re-emitted.
 * frame.text(1, 1, 'Done. ', { fg: 'brightGreen', bg: 'black' });
 * process.stdout.write(serialize(frame, previous, { caps }));
 */
export function serialize(current: ScreenBuffer, previous: ScreenBuffer | null, options: RenderOptions): string {
  const caps = options.caps;
  const width = current.width;
  const height = current.height;
  const cells = internalCells(current);
  const sameDims = previous !== null && previous.width === width && previous.height === height;
  const prevCells = sameDims && previous ? internalCells(previous) : null;

  // Sanitize stored links lazily once per unique raw value (defense in depth for directly mutated cells).
  // Unsupported terminals treat every cell as unlinked so output degrades to plain text.
  const hyperlinkSupported = caps.osc.hyperlink8;
  const linkCache = new Map<string, string | undefined>();
  const effectiveLink = (cell: Cell): string | undefined => {
    if (!hyperlinkSupported) return undefined;
    const raw = cell.link;
    if (raw === undefined || raw === '') return undefined;
    if (linkCache.has(raw)) return linkCache.get(raw);
    const cleaned = sanitizeHyperlinkUrl(raw);
    linkCache.set(raw, cleaned);
    return cleaned;
  };

  const customEncoder = options.encodeStyle;
  let cache: Map<string, string> | null = null;
  let cacheMisses = 0;
  const MAX_CACHE_MISSES = 32;
  const encodeDefault = (fg: Color, bg: Color, attrs: AttrMask): string => {
    if (cacheMisses >= MAX_CACHE_MISSES) return defaultEncodeStyle(fg, bg, attrs, caps);
    if (cache === null) cache = new Map();
    const key = `${fg.length}:${fg}${bg.length}:${bg}|${attrs}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    cacheMisses += 1;
    const encoded = defaultEncodeStyle(fg, bg, attrs, caps);
    if (cacheMisses <= MAX_CACHE_MISSES) cache.set(key, encoded);
    return encoded;
  };
  const encodeRun =
    customEncoder === undefined
      ? encodeDefault
      : (fg: Color, bg: Color, attrs: AttrMask): string => customEncoder(fg, bg, attrs, caps);

  const body: string[] = [];

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * width;
    let x = 0;
    while (x < width) {
      const cell = cells[rowStart + x];
      // Skip unchanged cells; a run starts at the first changed cell.
      if (prevCells && cellsEqual(cell, prevCells[rowStart + x])) {
        x += 1;
        continue;
      }

      // A changed run that starts on a wide glyph's CONTINUATION cell (its lead unchanged) must
      // re-emit the lead glyph with the new style — a bare styled run with no glyph would leave the
      // wide char stale. Emit the lead glyph at the lead column with the continuation's new style,
      // then skip the continuation.
      if (cell.width === 0 && x > 0 && cells[rowStart + x - 1].width === 2) {
        const lead = cells[rowStart + x - 1];
        const cont = cell; // the changed continuation carries the new style
        const g = fallbackGlyph(lead.char, caps);
        const link = effectiveLink(cont);
        body.push(cursorTo(y + 1, x)); // the lead column (x-1) → 1-based x
        if (link !== undefined) body.push(osc8Open(link));
        body.push(encodeRun(cont.fg, cont.bg, cont.attrs));
        body.push(g);
        // Pad when a width-2 cluster fell back to a narrower substitute so its two-column footprint
        // (and the column math) still holds.
        if (g !== lead.char && stringWidth(g) < 2) body.push(' ');
        if (link !== undefined) body.push(OSC8_CLOSE);
        body.push(SGR_RESET);
        x += 1;
        continue;
      }

      const runStart = x;
      const head = cell;
      const headLink = effectiveLink(head);
      let glyphs = '';
      // When a wide glyph's ASCII fallback collapses to a single narrow char, its continuation cell
      // must be emitted as a space pad so the two-column footprint (and the column math) still holds.
      let padWide = false;
      while (x < width) {
        const runCell = cells[rowStart + x];
        if (prevCells && cellsEqual(runCell, prevCells[rowStart + x])) break; // unchanged → run ends
        if (!sameStyle(runCell, head)) break; // style change → run ends
        if (effectiveLink(runCell) !== headLink) break; // link change → run ends and closes
        if (runCell.width === 0) {
          // Continuation: the lead already emitted the wide glyph — but if that glyph fell back to a
          // single narrow char, emit a space pad here to preserve the two columns.
          if (padWide) glyphs += ' ';
          padWide = false;
        } else {
          const g = fallbackGlyph(runCell.char, caps);
          glyphs += g;
          padWide = runCell.width === 2 && g !== runCell.char && stringWidth(g) < 2;
        }
        x += 1;
      }
      body.push(cursorTo(y + 1, runStart + 1));
      if (headLink !== undefined) body.push(osc8Open(headLink));
      body.push(encodeRun(head.fg, head.bg, head.attrs));
      body.push(glyphs);
      if (headLink !== undefined) body.push(OSC8_CLOSE);
      body.push(SGR_RESET);
    }
  }

  if (body.length === 0) return '';
  const inner = body.join('');
  // Only wrap real output in sync markers, so an unchanged frame stays truly zero-cost.
  return caps.sync2026 ? `${SYNC_BEGIN}${inner}${SYNC_END}` : inner;
}
