/**
 * Specification tests — Unicode grapheme segmentation, width tables, and cluster-correct cell storage.
 *
 * Immutable oracle derived from the Unicode text requirements: one shared grapheme engine in core,
 * strict Unicode 15.1 code-point widths, emoji/combining cluster widths, cluster-safe ScreenBuffer
 * writes with an active width-mode policy, and wide-fallback serialization that preserves footprint.
 */
import { test, expect } from 'vitest';

import {
  ScreenBuffer,
  charWidth,
  graphemeSegments,
  graphemeWidth,
  nextGraphemeBoundary,
  prevGraphemeBoundary,
  resolveCapabilities,
  serialize,
  stringWidth,
} from '../src/engine/index.js';
import type { DeepPartial, CapabilityProfile, Style, WidthMode } from '../src/engine/index.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const fill: Style = { fg: 'default', bg: 'default' };
const FAMILY = '👨‍👩‍👧';
const TECH = '👩🏽‍💻';

function buffer(width = 12, height = 2, widthMode?: WidthMode): ScreenBuffer {
  return widthMode === undefined
    ? new ScreenBuffer(width, height, fill)
    : new ScreenBuffer(width, height, fill, widthMode);
}

function capsWith(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({ env: {}, platform: 'linux', override }).profile;
}

/** Strip ANSI control sequences so serializer fallback glyph runs can be asserted directly. */
function visible(ansi: string): string {
  return ansi.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b[()][A-Za-z0-9]/g, '');
}

// ---------------------------------------------------------------------------
// ST-1 — grapheme segmentation and cluster boundaries
// ---------------------------------------------------------------------------

test('ST-1: graphemeSegments yields clusters with UTF-16 indices', () => {
  const text = `a${FAMILY}e\u0301`;
  const segments = [...graphemeSegments(text)];
  expect(segments).toEqual([
    { index: 0, segment: 'a' },
    { index: 1, segment: FAMILY },
    { index: 9, segment: 'e\u0301' },
  ]);
  expect([...graphemeSegments('')]).toEqual([]);
});

test('ST-1: next/prev boundaries resolve inside clusters and clamp to [0, length]', () => {
  const text = `a${FAMILY}e\u0301`;
  expect(nextGraphemeBoundary(text, 0)).toBe(1);
  expect(nextGraphemeBoundary(text, 1)).toBe(9);
  expect(nextGraphemeBoundary(text, 2)).toBe(9);
  expect(nextGraphemeBoundary(text, 8)).toBe(9);
  expect(nextGraphemeBoundary(text, 9)).toBe(11);
  expect(nextGraphemeBoundary(text, 11)).toBe(11);
  expect(nextGraphemeBoundary(text, -5)).toBe(1);
  expect(nextGraphemeBoundary(text, 999)).toBe(11);

  expect(prevGraphemeBoundary(text, 11)).toBe(9);
  expect(prevGraphemeBoundary(text, 9)).toBe(1);
  expect(prevGraphemeBoundary(text, 8)).toBe(1);
  expect(prevGraphemeBoundary(text, 2)).toBe(1);
  expect(prevGraphemeBoundary(text, 1)).toBe(0);
  expect(prevGraphemeBoundary(text, 0)).toBe(0);
  expect(prevGraphemeBoundary(text, 999)).toBe(9);
  expect(prevGraphemeBoundary(text, -5)).toBe(0);
});

test('ST-1: a lone surrogate is a single-unit cluster and boundaries terminate', () => {
  const text = `a\ud83db`;
  expect([...graphemeSegments(text)]).toEqual([
    { index: 0, segment: 'a' },
    { index: 1, segment: '\ud83d' },
    { index: 2, segment: 'b' },
  ]);
  expect(nextGraphemeBoundary(text, 0)).toBe(1);
  expect(nextGraphemeBoundary(text, 1)).toBe(2);
  expect(nextGraphemeBoundary(text, 2)).toBe(3);
  expect(prevGraphemeBoundary(text, 3)).toBe(2);
  expect(prevGraphemeBoundary(text, 2)).toBe(1);
  expect(prevGraphemeBoundary(text, 1)).toBe(0);
});

// ---------------------------------------------------------------------------
// ST-2 — strict Unicode 15.1 code-point widths and default mode
// ---------------------------------------------------------------------------

test('ST-2: combining marks, VS16, and Indic virama are zero-width in both modes', () => {
  for (const cp of [0x0301, 0xfe0f, 0x094d]) {
    expect(charWidth(cp)).toBe(0);
    expect(charWidth(cp, 'wcwidth')).toBe(0);
    expect(charWidth(cp, 'ambiguous-wide')).toBe(0);
  }
});

test('ST-2: strict EastAsianWidth tables replace coarse range overrides and default to wcwidth', () => {
  // U+2600 is EastAsianWidth N (old coarse table treated all of U+2600..U+26FF as wide).
  expect(charWidth(0x2600)).toBe(1);
  // U+2605 is EastAsianWidth A: narrow under wcwidth, wide under ambiguous-wide.
  expect(charWidth(0x2605)).toBe(1);
  expect(charWidth(0x2605, 'ambiguous-wide')).toBe(2);
  // CJK / fullwidth stay width 2 in both modes.
  expect(charWidth(0x4e00)).toBe(2);
  expect(charWidth(0x4e00, 'ambiguous-wide')).toBe(2);
  expect(charWidth(0xff01, 'wcwidth')).toBe(2);
  // U+00A1 is EastAsianWidth A.
  expect(charWidth(0x00a1)).toBe(1);
  expect(charWidth(0x00a1, 'ambiguous-wide')).toBe(2);
  // Emoji presentation goes through grapheme rules; charWidth stays per-code-point strict.
  expect(charWidth(0x1f600, 'wcwidth')).toBe(2);
});

// ---------------------------------------------------------------------------
// ST-3 — grapheme cluster widths
// ---------------------------------------------------------------------------

test('ST-3: representative grapheme clusters report their display width', () => {
  expect(graphemeWidth('A')).toBe(1);
  expect(graphemeWidth('e\u0301')).toBe(1);
  expect(graphemeWidth('界')).toBe(2);
  expect(graphemeWidth(TECH)).toBe(2);
  expect(graphemeWidth(FAMILY)).toBe(2);
  expect(graphemeWidth('\u2764\ufe0f')).toBe(2);
  expect(graphemeWidth('🇳🇱')).toBe(2);
  expect(graphemeWidth('1\ufe0f\u20e3')).toBe(2);
  expect(graphemeWidth('स्ते')).toBe(1);
  expect(graphemeWidth('\u0301')).toBe(0);
  expect(graphemeWidth('¡')).toBe(1);
  expect(graphemeWidth('¡', 'ambiguous-wide')).toBe(2);
});

// ---------------------------------------------------------------------------
// ST-5 (core part) — core stringWidth contracts
// ---------------------------------------------------------------------------

test('ST-5: core stringWidth counts clusters and honors widthMode with a wcwidth default', () => {
  expect(stringWidth('')).toBe(0);
  expect(stringWidth('hello')).toBe(5);
  expect(stringWidth('e\u0301')).toBe(1);
  expect(stringWidth('界')).toBe(2);
  expect(stringWidth(FAMILY)).toBe(2);
  expect(stringWidth(TECH)).toBe(2);
  expect(stringWidth('\u2764\ufe0f')).toBe(2);
  expect(stringWidth('🇳🇱')).toBe(2);
  expect(stringWidth('नमस्ते')).toBe(3);
  expect(stringWidth(`a${FAMILY}b`)).toBe(4);
  expect(stringWidth('¡')).toBe(1);
  expect(stringWidth('¡', 'ambiguous-wide')).toBe(2);
  expect(stringWidth('\x1b')).toBe(0);
  expect(stringWidth('a\x1b')).toBe(1);
});

// ---------------------------------------------------------------------------
// ST-4 — ScreenBuffer cluster writes, policy, clipping, clone/copy, fallback
// ---------------------------------------------------------------------------

test('ST-4: text stores a width-2 cluster in one lead cell plus one continuation', () => {
  const buf = buffer();
  const next = buf.text(0, 0, `a${FAMILY}b`, STYLE);
  expect(next).toBe(4);
  expect(buf.get(0, 0)?.char).toBe('a');
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(2, 0)?.char).toBe('');
  expect(buf.get(2, 0)?.width).toBe(0);
  expect(buf.get(3, 0)?.char).toBe('b');
});

test('ST-4: combining and VS16 clusters stay whole cells', () => {
  const buf = buffer();
  expect(buf.text(0, 0, 'e\u0301x', STYLE)).toBe(2);
  expect(buf.get(0, 0)?.char).toBe('e\u0301');
  expect(buf.get(0, 0)?.width).toBe(1);
  expect(buf.get(1, 0)?.char).toBe('x');

  expect(buf.text(0, 1, '\u2764\ufe0fx', STYLE)).toBe(3);
  expect(buf.get(0, 1)?.char).toBe('\u2764\ufe0f');
  expect(buf.get(0, 1)?.width).toBe(2);
  expect(buf.get(1, 1)?.width).toBe(0);
  expect(buf.get(2, 1)?.char).toBe('x');
});

test('ST-4: direct set() stores multi-code-point clusters whole', () => {
  const buf = buffer();
  buf.set(0, 0, FAMILY, STYLE);
  expect(buf.get(0, 0)?.char).toBe(FAMILY);
  expect(buf.get(0, 0)?.width).toBe(2);
  expect(buf.get(1, 0)?.width).toBe(0);
  expect(buf.get(2, 0)?.char).toBe(' ');

  buf.set(3, 0, 'e\u0301', STYLE);
  expect(buf.get(3, 0)?.char).toBe('e\u0301');
  expect(buf.get(3, 0)?.width).toBe(1);
  expect(buf.get(4, 0)?.char).toBe(' ');

  buf.set(5, 0, '\u2764\ufe0f', STYLE);
  expect(buf.get(5, 0)?.char).toBe('\u2764\ufe0f');
  expect(buf.get(5, 0)?.width).toBe(2);
  expect(buf.get(6, 0)?.width).toBe(0);
});

test('ST-4: width-0 set() is a no-op leaving the cell and orphan neighbourhood untouched', () => {
  const buf = buffer();
  buf.set(0, 0, 'X', STYLE);
  buf.set(0, 0, '\u0301', STYLE);
  expect(buf.get(0, 0)?.char).toBe('X');
  expect(buf.get(0, 0)?.width).toBe(1);

  buf.set(3, 0, '世', STYLE);
  buf.set(3, 0, '\u200d', STYLE);
  expect(buf.get(3, 0)?.char).toBe('世');
  expect(buf.get(3, 0)?.width).toBe(2);
  expect(buf.get(4, 0)?.width).toBe(0);
});

test('ST-4: text drops leading zero-width marks and keeps trailing marks with the base', () => {
  const buf = buffer();
  expect(buf.text(0, 0, '\u0301a', STYLE)).toBe(1);
  expect(buf.get(0, 0)?.char).toBe('a');
  expect(buf.get(1, 0)?.char).toBe(' ');
});

test('ST-4: clipping at the right edge never splits a wide cluster', () => {
  const buf = buffer(3, 1);
  buf.text(2, 0, '界', STYLE);
  const cell = buf.get(2, 0);
  expect(cell?.width).toBe(1);
  expect(cell?.char).toBe(' ');
  expect(buf.get(1, 0)?.char).toBe(' ');
});

test('ST-4: overwriting a cluster lead or continuation repairs the orphan', () => {
  const buf = buffer();
  buf.set(0, 0, FAMILY, STYLE);
  buf.set(0, 0, 'A', STYLE);
  expect(buf.get(0, 0)?.char).toBe('A');
  expect(buf.get(0, 0)?.width).toBe(1);
  expect(buf.get(1, 0)?.char).toBe(' ');
  expect(buf.get(1, 0)?.width).toBe(1);

  buf.set(0, 0, FAMILY, STYLE);
  buf.set(1, 0, 'B', STYLE);
  expect(buf.get(1, 0)?.char).toBe('B');
  expect(buf.get(0, 0)?.char).toBe(' ');
  expect(buf.get(0, 0)?.width).toBe(1);
});

test('ST-4: constructor and setWidthMode policy govern writes; per-call overrides win', () => {
  const wide = buffer(8, 2, 'ambiguous-wide');
  expect(wide.text(0, 0, '¡¡', STYLE)).toBe(4);
  expect(wide.get(0, 0)?.width).toBe(2);
  expect(wide.get(2, 0)?.width).toBe(2);

  const narrow = buffer(8, 2);
  expect(narrow.text(0, 0, '¡¡', STYLE)).toBe(2);
  expect(narrow.get(0, 0)?.width).toBe(1);
  narrow.setWidthMode('ambiguous-wide');
  expect(narrow.text(0, 1, '¡', STYLE)).toBe(2);
  expect(narrow.get(0, 1)?.width).toBe(2);

  // Per-call override wins over the buffer policy on set and text.
  narrow.set(4, 0, '¡', STYLE, 'wcwidth');
  expect(narrow.get(4, 0)?.width).toBe(1);
  wide.set(6, 0, 'A', STYLE);
  wide.text(0, 1, '¡', STYLE, 'wcwidth');
  expect(wide.get(0, 1)?.width).toBe(1);
});

test('ST-4: fillRect and box titles use the active buffer policy', () => {
  const wideFill = buffer(10, 1, 'ambiguous-wide');
  wideFill.fillRect(0, 0, 2, 1, '¡', STYLE);
  expect(wideFill.get(0, 0)?.width).toBe(2);
  expect(wideFill.get(1, 0)?.width).toBe(0);

  const narrowFill = buffer(10, 1);
  narrowFill.fillRect(0, 0, 2, 1, '¡', STYLE);
  expect(narrowFill.get(0, 0)?.width).toBe(1);
  expect(narrowFill.get(1, 0)?.width).toBe(1);

  // A wide cluster tiles in lead+continuation pairs inside the rect; an odd trailing column clips
  // to a space instead of spilling a continuation outside the requested rectangle.
  const tiled = buffer(6, 1, 'ambiguous-wide');
  tiled.fillRect(0, 0, 3, 1, '¡', STYLE);
  expect(tiled.get(0, 0)?.char).toBe('¡');
  expect(tiled.get(0, 0)?.width).toBe(2);
  expect(tiled.get(1, 0)?.width).toBe(0);
  expect(tiled.get(2, 0)?.char).toBe(' ');
  expect(tiled.get(2, 0)?.width).toBe(1);
  expect(tiled.get(3, 0)?.char).toBe(' ');
  expect(tiled.get(3, 0)?.width).toBe(1);

  // U+00A1 is ambiguous: width 2 under the active mode changes label centering/clipping.
  const boxed = buffer(10, 3, 'ambiguous-wide');
  boxed.box(0, 0, 10, 3, STYLE, 'single', '¡');
  // interior 8; label ' ¡ ' measures 4; centered at offset 2 → text starts at column 3.
  expect(boxed.get(3, 0)?.char).toBe(' ');
  expect(boxed.get(4, 0)?.char).toBe('¡');
  expect(boxed.get(4, 0)?.width).toBe(2);
  expect(boxed.get(5, 0)?.width).toBe(0);

  const narrowBox = buffer(10, 3);
  narrowBox.box(0, 0, 10, 3, STYLE, 'single', '¡');
  expect(narrowBox.get(4, 0)?.char).toBe('¡');
  expect(narrowBox.get(4, 0)?.width).toBe(1);
});

test('ST-4: box chrome stays one cell per column under ambiguous-wide policy', () => {
  const buf = buffer(10, 3, 'ambiguous-wide');
  buf.box(0, 0, 10, 3, STYLE, 'single');
  expect(buf.get(0, 0)?.char).toBe('┌');
  expect(buf.get(0, 0)?.width).toBe(1);
  expect(buf.get(1, 0)?.char).toBe('─');
  expect(buf.get(1, 0)?.width).toBe(1);
  expect(buf.get(8, 0)?.char).toBe('─');
  expect(buf.get(9, 0)?.char).toBe('┐');
  expect(buf.get(9, 0)?.width).toBe(1);
  expect(buf.get(0, 1)?.char).toBe('│');
  expect(buf.get(9, 1)?.char).toBe('│');
  expect(buf.get(0, 2)?.char).toBe('└');
  expect(buf.get(9, 2)?.char).toBe('┘');
});

test('ST-4: clone preserves the active policy while copyFrom leaves the target policy unchanged', () => {
  const wide = buffer(8, 1, 'ambiguous-wide');
  wide.set(0, 0, '¡', STYLE);
  const clone = wide.clone();
  clone.set(2, 0, '¡', STYLE);
  expect(clone.get(2, 0)?.width).toBe(2);

  const narrow = buffer(8, 1);
  narrow.copyFrom(wide);
  expect(narrow.get(0, 0)?.char).toBe('¡');
  narrow.set(3, 0, '¡', STYLE);
  expect(narrow.get(3, 0)?.width).toBe(1);
});

test('ST-4: narrow fallback serialization pads a wide cluster to two columns', () => {
  const narrowCaps = capsWith({ unicode: { utf8: false, widthMode: 'wcwidth', emoji: 'wide' } });
  for (const cluster of ['世', FAMILY, '1\ufe0f\u20e3']) {
    const buf = buffer(2, 1);
    buf.set(0, 0, cluster, STYLE);
    const out = serialize(buf, null, { caps: narrowCaps });
    expect(visible(out)).toBe('? ');
  }
  const utf8 = buffer(2, 1);
  utf8.set(0, 0, '世', STYLE);
  expect(visible(serialize(utf8, null, { caps: capsWith({ unicode: { utf8: true } }) }))).toBe('世');
});

// ---------------------------------------------------------------------------
// ST-6 (core part) — ScreenBuffer.box title clipping and policy
// ---------------------------------------------------------------------------

test('ST-6: box title centers by display width and clips whole clusters', () => {
  const exact = buffer(12, 3);
  exact.box(0, 0, 12, 3, STYLE, 'single', '中文标题');
  // interior 10: label ' 中文标题 ' is width 10 and starts right after the left border.
  expect(exact.get(1, 0)?.char).toBe(' ');
  expect(exact.get(2, 0)?.char).toBe('中');
  expect(exact.get(2, 0)?.width).toBe(2);
  expect(exact.get(3, 0)?.width).toBe(0);
  expect(exact.get(10, 0)?.char).toBe(' ');
  expect(exact.get(11, 0)?.char).toBe('┐');

  const clipped = buffer(8, 3);
  clipped.box(0, 0, 8, 3, STYLE, 'single', '中文标题');
  // interior 6: ' 中文' (width 5) fits; the next wide glyph would straddle the edge and is dropped.
  expect(clipped.get(1, 0)?.char).toBe(' ');
  expect(clipped.get(2, 0)?.char).toBe('中');
  expect(clipped.get(2, 0)?.width).toBe(2);
  expect(clipped.get(4, 0)?.char).toBe('文');
  expect(clipped.get(4, 0)?.width).toBe(2);
  expect(clipped.get(5, 0)?.width).toBe(0);
  expect(clipped.get(6, 0)?.char).toBe('─');
  expect(clipped.get(7, 0)?.char).toBe('┐');
});

test('ST-6: box title handles a wide emoji cluster as one cell without splitting', () => {
  const buf = buffer(10, 3);
  buf.box(0, 0, 10, 3, STYLE, 'single', FAMILY);
  // interior 8; label ' family ' is width 4; centered at offset 2 → starts at column 3.
  expect(buf.get(3, 0)?.char).toBe(' ');
  expect(buf.get(4, 0)?.char).toBe(FAMILY);
  expect(buf.get(4, 0)?.width).toBe(2);
  expect(buf.get(5, 0)?.width).toBe(0);
  expect(buf.get(6, 0)?.char).toBe(' ');
});
