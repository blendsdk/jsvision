/**
 * Implementation tests — core Unicode text internals, hostile inputs, table invariants, and
 * ScreenBuffer policy edges. Complements the immutable specification oracle.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from 'vitest';

import {
  ScreenBuffer,
  TuiError,
  charWidth,
  graphemeSegments,
  graphemeWidth,
  nextGraphemeBoundary,
  prevGraphemeBoundary,
  resolveCapabilities,
  serialize,
  stringWidth,
} from '../src/engine/index.js';
import {
  AMBIGUOUS_RANGES,
  EMOJI_PRESENTATION_RANGES,
  WIDE_RANGES,
  ZERO_WIDTH_RANGES,
} from '../src/engine/text/tables.js';
import type { CodePointRange } from '../src/engine/text/tables.js';
import type { Style } from '../src/engine/index.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const fill: Style = { fg: 'default', bg: 'default' };

/** Assert a generated range table is sorted, non-overlapping, merged, and in Unicode bounds. */
function expectValidTable(ranges: readonly CodePointRange[]): void {
  expect(ranges.length).toBeGreaterThan(0);
  for (let i = 0; i < ranges.length; i += 1) {
    const [lo, hi] = ranges[i];
    expect(Number.isInteger(lo) && Number.isInteger(hi)).toBe(true);
    expect(lo).toBeLessThanOrEqual(hi);
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(0x10ffff);
    if (i > 0) expect(lo).toBeGreaterThan(ranges[i - 1][1] + 1);
  }
}

test('generated Unicode 15.1 tables are strict, sorted, merged, and representative', () => {
  for (const table of [WIDE_RANGES, AMBIGUOUS_RANGES, ZERO_WIDTH_RANGES, EMOJI_PRESENTATION_RANGES]) {
    expectValidTable(table);
  }
  expect(charWidth(0x2600)).toBe(1); // strict EAW N, not the old coarse wide block
  expect(charWidth(0x2605, 'ambiguous-wide')).toBe(2);
  expect(charWidth(0x1f600)).toBe(2);
  expect(charWidth(0x0301)).toBe(0);
  expect(charWidth(0xfe0f)).toBe(0);
  expect(charWidth(0x094d)).toBe(0);
  expect(graphemeWidth('\u2764\ufe0f')).toBe(2);
  expect(graphemeWidth('\u2764')).toBe(1);

  const generator = fileURLToPath(new URL('../scripts/gen-unicode-width-tables.mjs', import.meta.url));
  expect(existsSync(generator)).toBe(true);
  expect(readFileSync(generator, 'utf8')).toContain('15.1.0');
});

test('lone surrogates and hostile strings never loop or produce NaN', () => {
  const high = '\ud83d';
  const low = '\udc00';
  const text = `a${high}b${low}c${high}`;
  expect([...graphemeSegments(text)].map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
  expect([...graphemeSegments(text)].map((s) => s.segment)).toEqual(['a', high, 'b', low, 'c', high]);
  let i = 0;
  for (let steps = 0; steps < 10; steps += 1) {
    const next = nextGraphemeBoundary(text, i);
    expect(Number.isFinite(next)).toBe(true);
    if (next === i) break;
    i = next;
  }
  expect(i).toBe(text.length);
  let p = text.length;
  for (let steps = 0; steps < 10; steps += 1) {
    const prev = prevGraphemeBoundary(text, p);
    expect(Number.isFinite(prev)).toBe(true);
    if (prev === p) break;
    p = prev;
  }
  expect(p).toBe(0);
  expect(nextGraphemeBoundary('', 0)).toBe(0);
  expect(prevGraphemeBoundary('', 0)).toBe(0);
  expect(nextGraphemeBoundary('abc', Number.NaN)).toBe(1);
  expect(prevGraphemeBoundary('abc', Number.POSITIVE_INFINITY)).toBe(2);
  expect(graphemeWidth(high)).toBe(1);
  expect(stringWidth(`a${high}b`)).toBe(3);
});

test('controls measure zero and writes replace surviving controls with one space cell', () => {
  expect(graphemeWidth('\x07')).toBe(0);
  expect(graphemeWidth('\n')).toBe(0);
  expect(charWidth(0x9b)).toBe(0);
  expect(stringWidth('a\nb')).toBe(2);
  expect(stringWidth('\t')).toBe(0);

  const buf = new ScreenBuffer(6, 1, fill);
  expect(buf.text(0, 0, 'a\tb\nc', STYLE)).toBe(5);
  expect([0, 1, 2, 3, 4].map((x) => buf.get(x, 0)?.char).join('')).toBe('a b c');

  const wide = new ScreenBuffer(4, 1, fill);
  wide.set(0, 0, '世', STYLE);
  wide.set(0, 0, '\x07', STYLE);
  expect(wide.get(0, 0)?.char).toBe(' ');
  expect(wide.get(0, 0)?.width).toBe(1);
  expect(wide.get(1, 0)?.char).toBe(' ');
  expect(wide.get(1, 0)?.width).toBe(1);
});

test('direct-set edges: empty and width-0 strings leave cells untouched', () => {
  const buf = new ScreenBuffer(4, 1, fill);
  buf.set(0, 0, 'X', STYLE);
  buf.set(0, 0, '', STYLE);
  buf.set(0, 0, '\u0301', STYLE);
  buf.set(0, 0, '\u200d', STYLE);
  expect(buf.get(0, 0)?.char).toBe('X');
  expect(buf.get(0, 0)?.width).toBe(1);
});

test('clone and copyFrom policy edges stay independent and validate dimensions', () => {
  const wide = new ScreenBuffer(4, 2, fill, 'ambiguous-wide');
  wide.set(0, 0, '¡', STYLE);
  const clone = wide.clone();
  wide.setWidthMode('wcwidth');
  clone.set(2, 0, '¡', STYLE);
  expect(clone.get(2, 0)?.width).toBe(2);
  wide.set(3, 1, '¡', STYLE);
  expect(wide.get(3, 1)?.width).toBe(1);

  const target = new ScreenBuffer(4, 2, fill);
  target.setWidthMode('ambiguous-wide');
  target.copyFrom(wide);
  const source = new ScreenBuffer(4, 2, fill, 'wcwidth');
  source.set(0, 0, '¡', STYLE);
  target.copyFrom(source);
  target.set(2, 0, '¡', STYLE);
  expect(target.get(2, 0)?.width).toBe(2); // copyFrom kept the target policy

  const smaller = new ScreenBuffer(2, 2, fill);
  expect(() => smaller.copyFrom(wide)).toThrow(TuiError);
  smaller.setWidthMode('ambiguous-wide');
  expect(() => smaller.copyFrom(wide)).toThrow(TuiError);
  smaller.set(0, 0, '¡', STYLE);
  expect(smaller.get(0, 0)?.width).toBe(2);
});

test('narrow fallback pads wide clusters in full and continuation-only damage runs', () => {
  const noUtf8 = resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { unicode: { utf8: false } },
  }).profile;
  const family = '👨‍👩‍👧';
  const prev = new ScreenBuffer(2, 1, fill);
  prev.set(0, 0, family, STYLE);
  const next = prev.clone();
  const cont = next.get(1, 0);
  expect(cont).toBeDefined();
  if (cont) cont.bg = 'red';
  const out = serialize(next, prev, { caps: noUtf8 }).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
  expect(out).toContain('? ');
  expect(out).not.toContain(family);

  // Box-drawing fallback is already one column: it must not gain a padding space.
  const boxCaps = resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { unicode: { utf8: true }, glyphs: { boxDrawing: false } },
  }).profile;
  const box = new ScreenBuffer(3, 1, fill);
  box.set(0, 0, '─', STYLE);
  const boxOut = serialize(box, null, { caps: boxCaps }).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
  expect(boxOut).toBe('-  ');
});

test('fast paths agree with segmented results and ASCII/spaces measure their length', () => {
  expect(stringWidth('')).toBe(0);
  expect(stringWidth('  abc 123 ')).toBe(10);
  expect(stringWidth('a'.repeat(2000))).toBe(2000);
  // A control forces the general path but still agrees on ASCII widths.
  expect(stringWidth('abc\tdef')).toBe(6);
  expect(stringWidth('e\u0301')).toBe(1);
  expect(stringWidth('स्ते')).toBe(1);
  expect(stringWidth('🇳🇱🇳🇱')).toBe(4);
});
