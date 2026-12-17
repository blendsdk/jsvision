/**
 * Implementation tests — cache reuse, deterministic bounds/eviction, policy isolation, reset seams,
 * and cache/uncached parity for text width measurement.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  graphemeSegments,
  graphemeWidth,
  resolveTextWidthPolicy,
  stringWidth,
} from '../src/engine/index.js';
import type { TextWidthPolicy } from '../src/engine/index.js';
import {
  MEASURE_CACHE_MAX_ENTRIES,
  MEASURE_CACHE_MAX_LENGTH,
  resetTextMeasurementCacheInternal,
} from '../src/engine/text/width.js';
import { SEGMENT_CACHE_MAX_ENTRIES, resetGraphemeSegmentCacheInternal } from '../src/engine/text/segment.js';

const FAMILY = '👨‍👩‍👧';

function freshCaches(): void {
  resetGraphemeSegmentCacheInternal();
  resetTextMeasurementCacheInternal();
}

function uniqueNonAscii(index: number): string {
  return `é${index.toString(36)}😀`;
}

describe('text width measurement cache', () => {
  let segmentSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    freshCaches();
    segmentSpy = vi.spyOn(Intl.Segmenter.prototype, 'segment');
  });

  afterEach(() => {
    segmentSpy.mockRestore();
    freshCaches();
  });

  test('reuses segmentation and measurement for repeated identical non-ASCII text', () => {
    expect(stringWidth(`a${FAMILY}b`)).toBe(4);
    expect(segmentSpy).toHaveBeenCalledTimes(1);
    expect(stringWidth(`a${FAMILY}b`)).toBe(4);
    expect(stringWidth(`a${FAMILY}b`)).toBe(4);
    expect(segmentSpy).toHaveBeenCalledTimes(1);
    expect([...graphemeSegments(`a${FAMILY}b`)].map((part) => part.segment)).toEqual(['a', FAMILY, 'b']);
    expect(segmentSpy).toHaveBeenCalledTimes(1);
  });

  test('keeps policy variants distinct and avoids cache collisions', () => {
    const text = `a${FAMILY}¡`;
    const narrow: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'narrow' };
    const wide: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'wide' };
    const unknown: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'unknown' };
    const narrowAmbiguous: TextWidthPolicy = { widthMode: 'ambiguous-wide', emoji: 'narrow' };
    expect(stringWidth(text, narrow)).toBe(3); // a + family(1) + ¡(1)
    expect(stringWidth(text, wide)).toBe(4); // a + family(2) + ¡(1)
    expect(stringWidth(text, unknown)).toBe(4);
    expect(stringWidth(text, narrowAmbiguous)).toBe(4); // ¡ widens
    expect(stringWidth(text, narrow)).toBe(3);
    expect(stringWidth(text, narrow)).toBe(3);
    expect(segmentSpy).toHaveBeenCalledTimes(1); // segmentation shared across policy values
  });

  test('bypasses retention for ASCII and overlong text without changing results', () => {
    expect(stringWidth('plain ascii')).toBe(11);
    expect(segmentSpy).not.toHaveBeenCalled();
    expect([...graphemeSegments('abc')].map((part) => part.segment)).toEqual(['a', 'b', 'c']);
    expect(segmentSpy).not.toHaveBeenCalled();

    const overlong = '😀'.repeat(Math.floor(MEASURE_CACHE_MAX_LENGTH / 2) + 10);
    expect(overlong.length).toBeGreaterThan(MEASURE_CACHE_MAX_LENGTH);
    expect(stringWidth(overlong, { emoji: 'narrow' })).toBe(Math.floor(MEASURE_CACHE_MAX_LENGTH / 2) + 10);
    expect(segmentSpy.mock.calls.length).toBeGreaterThan(0);
    const before = segmentSpy.mock.calls.length;
    expect(stringWidth(overlong, { emoji: 'narrow' })).toBe(Math.floor(MEASURE_CACHE_MAX_LENGTH / 2) + 10);
    expect(segmentSpy.mock.calls.length).toBeGreaterThan(before);
  });

  test('bounds measurement entries deterministically with LRU eviction', () => {
    const texts = Array.from({ length: MEASURE_CACHE_MAX_ENTRIES + 8 }, (_, index) => uniqueNonAscii(index));
    for (const text of texts) expect(stringWidth(text)).toBeGreaterThan(0);
    const before = segmentSpy.mock.calls.length;

    // The oldest text was evicted and must be measured/segmented again.
    stringWidth(texts[0]!);
    expect(segmentSpy.mock.calls.length).toBeGreaterThan(before);
    const afterOldest = segmentSpy.mock.calls.length;

    // A recent entry stays cached (two accesses: hit then refresh only).
    stringWidth(texts[texts.length - 1]!);
    stringWidth(texts[texts.length - 1]!);
    expect(segmentSpy.mock.calls.length).toBe(afterOldest);
  });

  test('bounds segmentation entries deterministically with LRU eviction', () => {
    const texts = Array.from({ length: SEGMENT_CACHE_MAX_ENTRIES + 8 }, (_, index) => uniqueNonAscii(index));
    for (const text of texts) expect([...graphemeSegments(text)].length).toBeGreaterThan(0);
    const before = segmentSpy.mock.calls.length;

    // The oldest string is evicted from the segment cache and re-segments.
    expect([...graphemeSegments(texts[0]!)].length).toBeGreaterThan(0);
    expect(segmentSpy.mock.calls.length).toBe(before + 1);

    // A recent string remains cached.
    expect([...graphemeSegments(texts[texts.length - 1]!)].length).toBeGreaterThan(0);
    expect(segmentSpy.mock.calls.length).toBe(before + 1);
  });

  test('partial graphemeSegments iteration stays lazy and does not populate the cache', () => {
    const text = `x${FAMILY}y`;
    const partial = graphemeSegments(text)[Symbol.iterator]();
    expect(partial.next().value?.segment).toBe('x');
    partial.return?.();
    const before = segmentSpy.mock.calls.length;
    expect([...graphemeSegments(text)].map((part) => part.segment)).toEqual(['x', FAMILY, 'y']);
    expect(segmentSpy.mock.calls.length).toBe(before + 1);
    // A completed iteration populated the cache for the next call.
    expect([...graphemeSegments(text)].map((part) => part.segment)).toEqual(['x', FAMILY, 'y']);
    expect(segmentSpy.mock.calls.length).toBe(before + 1);
  });

  test('reset seams clear caches; policy mutation and custom shapes stay safe', () => {
    const policy = { widthMode: 'wcwidth', emoji: 'narrow' } as TextWidthPolicy;
    expect(stringWidth(FAMILY, policy)).toBe(1);
    expect(segmentSpy).toHaveBeenCalledTimes(1);
    freshCaches();
    stringSpyReset();
    expect(stringWidth(FAMILY, policy)).toBe(1);
    expect(segmentSpy).toHaveBeenCalledTimes(1);

    // Mutating the caller object must not change stored cache keys/results.
    (policy as { emoji: string }).emoji = 'wide';
    expect(stringWidth(FAMILY, policy)).toBe(2);
    expect(stringWidth(FAMILY, { emoji: 'narrow' })).toBe(1);

    for (const invalid of [null, 42, 'bogus', { widthMode: 'bogus', emoji: 'bogus' }]) {
      expect(resolveTextWidthPolicy(invalid as never)).toEqual({ widthMode: 'wcwidth', emoji: 'unknown' });
    }
    expect(graphemeWidth('😀', { emoji: 'narrow' })).toBe(1);
    expect(graphemeWidth('😀', { emoji: 'wide' })).toBe(2);
  });

  test('cached results equal direct uncached computation for hostile strings', () => {
    const samples = [
      `a\ud83d${FAMILY}\u0301b\x1b`,
      'e\u0301 नमस्ते',
      '\u0301\u200d',
      '1\ufe0f\u20e3',
      '🇳🇱🇳🇱',
      '界😀',
    ];
    for (const sample of samples) {
      for (const emoji of ['narrow', 'wide', 'unknown'] as const) {
        const policy: TextWidthPolicy = { widthMode: 'wcwidth', emoji };
        const expected = [...graphemeSegments(sample)].reduce(
          (width, part) => width + graphemeWidth(part.segment, policy),
          0,
        );
        expect(stringWidth(sample, policy)).toBe(expected);
        expect(stringWidth(sample, policy)).toBe(expected);
      }
    }
  });

  function stringSpyReset(): void {
    segmentSpy.mockClear();
  }
});
