/**
 * Grapheme-cluster segmentation shared by text measurement, wrapping, cells, and editing.
 *
 * All indices are UTF-16 code-unit offsets into the input string, matching JavaScript string
 * indexing and the public caret/selection model used by controls. One `Intl.Segmenter` instance
 * is created lazily and reused; plain printable ASCII takes a fast path because every character
 * in that range is its own cluster unless combined with a control or combining mark. Non-ASCII
 * strings up to {@link SEGMENT_CACHE_MAX_LENGTH} code units reuse a bounded deterministic LRU
 * segmentation cache so repeated measurement/drawing of the same text does not re-segment it.
 */

/** One grapheme cluster in a string and the UTF-16 index where it starts. */
export interface GraphemeSegment {
  /** UTF-16 code-unit index of the cluster's first code unit. */
  readonly index: number;
  /** The full grapheme cluster text. */
  readonly segment: string;
}

/** Maximum number of non-ASCII strings retained in the segmentation cache. */
export const SEGMENT_CACHE_MAX_ENTRIES = 256;
/** Maximum UTF-16 length of a string retained in the segmentation cache. */
export const SEGMENT_CACHE_MAX_LENGTH = 1024;

let sharedSegmenter: Intl.Segmenter | undefined;
const segmentCache = new Map<string, readonly GraphemeSegment[]>();

/** Lazily create the single reusable grapheme segmenter. */
function segmenter(): Intl.Segmenter {
  sharedSegmenter ??= new Intl.Segmenter('und', { granularity: 'grapheme' });
  return sharedSegmenter;
}

/** Validate that a public text helper received a primitive string. */
function assertText(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string') throw new TypeError(`${name} expects a primitive string`);
}

/** True when every code unit is printable ASCII (0x20–0x7E), where each unit is one cluster. */
function isPrintableAscii(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x20 || unit > 0x7e) return false;
  }
  return true;
}

/** Build the immutable segment list for a non-ASCII string. */
function buildSegments(text: string): readonly GraphemeSegment[] {
  const segments: GraphemeSegment[] = [];
  for (const part of segmenter().segment(text)) {
    segments.push(Object.freeze({ index: part.index, segment: part.segment }));
  }
  return Object.freeze(segments);
}

/**
 * Return cached immutable segments for a non-ASCII string, refreshing deterministic LRU order.
 * Only strings up to {@link SEGMENT_CACHE_MAX_LENGTH} are retained.
 */
function cachedSegments(text: string): readonly GraphemeSegment[] {
  const cached = segmentCache.get(text);
  if (cached !== undefined) {
    segmentCache.delete(text);
    segmentCache.set(text, cached);
    return cached;
  }
  const built = buildSegments(text);
  segmentCache.set(text, built);
  if (segmentCache.size > SEGMENT_CACHE_MAX_ENTRIES) {
    const oldest = segmentCache.keys().next().value;
    if (oldest !== undefined) segmentCache.delete(oldest);
  }
  return built;
}

/**
 * Clear the segmentation cache. Package-internal test seam; not re-exported from the package
 * barrel.
 */
export function resetGraphemeSegmentCacheInternal(): void {
  segmentCache.clear();
}

/** Clamp a boundary index into `[0, text.length]` without producing `NaN`. */
function clampIndex(index: number, length: number): number {
  if (Number.isNaN(index) || index <= 0) return 0;
  if (index >= length) return length;
  return Math.trunc(index);
}

/**
 * Iterate the grapheme clusters of `text` in UTF-16 order with their start indices.
 *
 * Uses one lazily created `Intl.Segmenter` for full Unicode grapheme segmentation and a bounded
 * deterministic LRU cache for repeated non-ASCII strings up to 1024 UTF-16 code units. Plain
 * printable ASCII skips the segmenter; malformed UTF-16 (lone surrogates) yields each unit as its
 * own single-unit cluster and iteration always terminates. Non-string input throws `TypeError`.
 *
 * @param text The primitive string to segment.
 * @returns An iterable of `{ index, segment }` entries covering the whole string.
 * @throws TypeError When `text` is not a primitive string.
 * @example
 * import { graphemeSegments } from '@jsvision/core';
 *
 * [...graphemeSegments('a👨‍👩‍👧e\u0301')];
 * // [{ index: 0, segment: 'a' }, { index: 1, segment: '👨‍👩‍👧' }, { index: 9, segment: 'e\u0301' }]
 */
export function* graphemeSegments(text: string): Iterable<GraphemeSegment> {
  assertText(text, 'graphemeSegments');
  if (text.length === 0) return;
  if (isPrintableAscii(text)) {
    for (let i = 0; i < text.length; i += 1) yield { index: i, segment: text[i] };
    return;
  }
  if (text.length <= SEGMENT_CACHE_MAX_LENGTH) {
    yield* cachedSegments(text);
    return;
  }
  for (const part of segmenter().segment(text)) {
    yield { index: part.index, segment: part.segment };
  }
}

/**
 * Find the next grapheme boundary after (or at) a UTF-16 index.
 *
 * An index inside a cluster resolves to that cluster's end; an index already at a cluster start
 * resolves to the end of the cluster starting there. Indices are clamped to `[0, text.length]`,
 * and a boundary at the end of the string stays at the end. Non-string input throws `TypeError`.
 *
 * @param text The primitive string to scan.
 * @param index UTF-16 offset to step from.
 * @returns The next cluster boundary in `[0, text.length]`.
 * @throws TypeError When `text` is not a primitive string.
 * @example
 * import { nextGraphemeBoundary } from '@jsvision/core';
 *
 * const text = 'a👨‍👩‍👧b';
 * nextGraphemeBoundary(text, 0); // 1
 * nextGraphemeBoundary(text, 2); // 9 — inside the family cluster, resolves to its end
 */
export function nextGraphemeBoundary(text: string, index: number): number {
  assertText(text, 'nextGraphemeBoundary');
  const length = text.length;
  const from = clampIndex(index, length);
  if (from >= length) return length;
  if (isPrintableAscii(text)) return from + 1;
  if (text.length <= SEGMENT_CACHE_MAX_LENGTH) {
    for (const part of cachedSegments(text)) {
      const end = part.index + part.segment.length;
      if (end > from) return end;
    }
    return length;
  }
  for (const part of segmenter().segment(text)) {
    const end = part.index + part.segment.length;
    if (end > from) return end;
  }
  return length;
}

/**
 * Find the previous grapheme boundary at or before a UTF-16 index.
 *
 * An index inside a cluster resolves to that cluster's start; an index at a cluster end resolves
 * to the start of the cluster that just ended. Indices are clamped to `[0, text.length]`, and
 * index zero stays at zero. Non-string input throws `TypeError`.
 *
 * @param text The primitive string to scan.
 * @param index UTF-16 offset to step back from.
 * @returns The previous cluster boundary in `[0, text.length]`.
 * @throws TypeError When `text` is not a primitive string.
 * @example
 * import { prevGraphemeBoundary } from '@jsvision/core';
 *
 * const text = 'a👨‍👩‍👧b';
 * prevGraphemeBoundary(text, 10); // 9 — start of the final 'b'
 * prevGraphemeBoundary(text, 5);  // 1 — start of the family cluster
 */
export function prevGraphemeBoundary(text: string, index: number): number {
  assertText(text, 'prevGraphemeBoundary');
  const length = text.length;
  const from = clampIndex(index, length);
  if (from <= 0) return 0;
  if (isPrintableAscii(text)) return from - 1;
  if (text.length <= SEGMENT_CACHE_MAX_LENGTH) {
    for (const part of cachedSegments(text)) {
      const end = part.index + part.segment.length;
      if (end >= from) return part.index;
    }
    return 0;
  }
  for (const part of segmenter().segment(text)) {
    const end = part.index + part.segment.length;
    if (end >= from) return part.index;
  }
  return 0;
}
