/**
 * Implementation tests — `wrapText` internals & edges around the code-point scan.
 *
 * The public contract lives in `wrap-text.spec.test.ts`; this file covers what sits just outside it:
 * malformed input that must not hang the scan, and the grapheme-cluster boundary that the helper
 * deliberately does not cross. `.js` per NodeNext.
 */
import { test, expect } from 'vitest';
import { wrapText, stringWidth } from '../src/index.js';

// A string can legally hold an unpaired surrogate — it arrives from a truncated read or a bad
// decode. `codePointAt` returns the surrogate value itself, so the scan advances one unit and
// terminates; the alternative (a zero-width advance) would hang the whole render loop.
test('a lone surrogate in the input is consumed rather than looped on', () => {
  const lone = '\ud83d'; // an unpaired high surrogate
  expect(wrapText(`a${lone}b`, 2)).toEqual([`a${lone}`, 'b']);
  expect(wrapText(lone, 1)).toEqual([lone]);
  // A trailing high surrogate followed by nothing is the worst case for an advance-by-code-point
  // scan; it must still finish.
  expect(wrapText(`ab${lone}`, 10)).toEqual([`ab${lone}`]);
});

// Grapheme clusters are now kept whole: a ZWJ sequence is one 2-column cluster and wraps only as a
// unit, never between its component code points.
test('a ZWJ sequence stays one cluster and never wraps between its code points', () => {
  const family = '👨‍👩‍👧'; // man + ZWJ + woman + ZWJ + girl — one rendered grapheme
  expect(wrapText(family, 2)).toEqual([family]);
  expect(wrapText(family, 1)).toEqual([family]); // wider than the width still emits whole
  expect(wrapText(`a${family}b`, 3)).toEqual([`a${family}`, 'b']);
});

// A zero-width combining mark adds no columns, so it never forces a break of its own.
test('zero-width combining marks do not consume width', () => {
  const combining = 'é'; // e + COMBINING ACUTE ACCENT = 1 column
  expect(stringWidth(combining)).toBe(1);
  expect(wrapText(`${combining}${combining}`, 2)).toEqual([`${combining}${combining}`]);
});

// The hard-break path advances by the width of the glyph that did not fit. For an astral glyph that
// is two UTF-16 units — advancing one would emit half a pair and leave the other half to start the
// next line, which is precisely the reported defect.
test('the hard-break path advances by the whole glyph, not one code unit', () => {
  expect(wrapText('😀', 1)).toEqual(['😀']);
  expect(wrapText('😀😀', 1)).toEqual(['😀', '😀']);
  // The same path with a BMP wide glyph, unchanged from before the fix.
  expect(wrapText('日', 1)).toEqual(['日']);
});
