/**
 * Grapheme-aware display width — measures whole clusters the way terminals render them.
 *
 * A cluster's width is 0 when it contains only zero-width code points. Emoji-presentation
 * clusters (an Emoji_Presentation base, ZWJ join, VS16 selector, keycap mark, emoji modifier, or
 * regional flag pair) measure 2 under the wide/unknown emoji policy and 1 under
 * `emoji: 'narrow'`. Otherwise the width is the maximum code-point width under the active
 * {@link WidthMode}. Repeated non-ASCII measurements reuse a bounded deterministic cache.
 */

import { charWidthResolved, inRanges, resolveTextWidthPolicy } from '../render/width.js';
import type {
  ResolvedTextWidthPolicy,
  TextWidthPolicy,
  WidthMode,
} from '../render/width.js';
import { graphemeSegments } from './segment.js';
import { EMOJI_PRESENTATION_RANGES } from './tables.js';

const ZWJ = 0x200d;
const VS16 = 0xfe0f;
const KEYCAP = 0x20e3;
const REGIONAL_INDICATOR_START = 0x1f1e6;
const REGIONAL_INDICATOR_END = 0x1f1ff;

/** Maximum number of non-ASCII strings retained in the width-measurement cache. */
export const MEASURE_CACHE_MAX_ENTRIES = 512;
/** Maximum UTF-16 length of a string retained in the width-measurement cache. */
export const MEASURE_CACHE_MAX_LENGTH = 1024;

/** Validate that a public text helper received a primitive string. */
function assertText(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string') throw new TypeError(`${name} expects a primitive string`);
}

/** Non-ASCII text → canonical resolved policy identity → measured display width. */
const measurementCache = new Map<string, Map<ResolvedTextWidthPolicy, number>>();

/**
 * Clear the width-measurement cache. Package-internal test seam; not re-exported from the package
 * barrel.
 */
export function resetTextMeasurementCacheInternal(): void {
  measurementCache.clear();
}

/**
 * Width of one cluster under an already-normalized canonical policy (package-internal hot path).
 * Avoids re-normalizing policy values inside render-buffer and text loops.
 *
 * @param cluster The cluster text to measure.
 * @param policy The canonical resolved width policy.
 * @returns 0, 1, or 2 terminal columns.
 */
export function graphemeWidthResolved(cluster: string, policy: ResolvedTextWidthPolicy): 0 | 1 | 2 {
  if (cluster.length === 0) return 0;
  // Fast path: a single BMP code unit is one code point and cannot contain a ZWJ/VS16/keycap
  // sequence. Printable ASCII always measures one column.
  if (cluster.length === 1) {
    const cp = cluster.charCodeAt(0);
    if (cp >= 0x20 && cp <= 0x7e) return 1;
    if (inRanges(cp, EMOJI_PRESENTATION_RANGES)) return policy.emoji === 'narrow' ? 1 : 2;
    return charWidthResolved(cp, policy);
  }

  let maxWidth = 0;
  let hasVisible = false;
  let emojiPresentation = false;
  let regionalIndicators = 0;
  for (const ch of cluster) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === ZWJ || cp === VS16 || cp === KEYCAP) emojiPresentation = true;
    if (cp >= REGIONAL_INDICATOR_START && cp <= REGIONAL_INDICATOR_END) regionalIndicators += 1;
    if (inRanges(cp, EMOJI_PRESENTATION_RANGES)) emojiPresentation = true;
    const width = charWidthResolved(cp, policy);
    if (width > 0) {
      hasVisible = true;
      if (width > maxWidth) maxWidth = width;
    }
  }
  if (!hasVisible) return 0;
  if (emojiPresentation || regionalIndicators >= 2) {
    if (policy.emoji === 'narrow') return maxWidth === 2 ? 2 : 1;
    return 2;
  }
  return maxWidth === 2 ? 2 : 1;
}

/**
 * Display width of one grapheme cluster under the given width policy.
 *
 * Zero-width-only clusters (combining marks, variation selectors, format controls) measure 0.
 * Clusters carrying emoji presentation — an `Emoji_Presentation` code point, a ZWJ join, VS16
 * (`U+FE0F`), a keycap mark (`U+20E3`), an emoji modifier sequence, or a regional-indicator pair —
 * measure 2 under `emoji: 'wide'`/`'unknown'` and 1 under `emoji: 'narrow'` (unless another visible
 * code point in the cluster is legitimately wide, such as a CJK ideograph). Otherwise the width is
 * the widest code point in the cluster, with East-Asian Ambiguous code points widening to 2 only
 * under `'ambiguous-wide'`. The default policy is `{ widthMode: 'wcwidth', emoji: 'unknown' }`.
 *
 * @param cluster A single grapheme cluster (or any short string; the rule applies to its code points).
 * @param policy Width-resolution mode, a {@link TextWidthPolicy}, or omitted for defaults.
 * @returns 0, 1, or 2 terminal columns.
 * @throws TypeError When `cluster` is not a primitive string.
 * @example
 * import { graphemeWidth } from '@jsvision/core';
 *
 * graphemeWidth('A');                              // 1
 * graphemeWidth('e\u0301');                        // 1 — combining mark adds no columns
 * graphemeWidth('👨‍👩‍👧');                         // 2 — ZWJ emoji cluster
 * graphemeWidth('\u2764\ufe0f');                   // 2 — VS16 emoji presentation
 * graphemeWidth('\u0301');                         // 0 — zero-width-only cluster
 * graphemeWidth('¡', 'ambiguous-wide');            // 2 — East-Asian Ambiguous
 * graphemeWidth('👨‍👩‍👧', { emoji: 'narrow' });      // 1 — narrow emoji policy
 */
export function graphemeWidth(
  cluster: string,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): 0 | 1 | 2 {
  assertText(cluster, 'graphemeWidth');
  if (cluster.length === 0) return 0;
  if (cluster.length === 1) {
    const cp = cluster.charCodeAt(0);
    if (cp >= 0x20 && cp <= 0x7e) return 1;
  }
  return graphemeWidthResolved(cluster, resolveTextWidthPolicy(policy));
}

/**
 * Display width of a string, measured in whole grapheme clusters under a text width policy.
 *
 * Empty strings measure 0. Plain printable ASCII takes a fast path that avoids segmentation.
 * Control code points keep their zero width from `charWidth`; a string of emoji/ZWJ/flag clusters
 * measures as the terminal renders it rather than as its UTF-16 length. Non-ASCII measurements of
 * the same text and normalized policy reuse a bounded deterministic cache (up to 1024 UTF-16 code
 * units) so repeated label/widget measurements avoid re-segmenting; results are identical with or
 * without a cache hit. Non-string input throws `TypeError`.
 *
 * @param text The primitive string to measure.
 * @param policy Width-resolution mode, a {@link TextWidthPolicy}, or omitted for defaults.
 * @returns The total display width in terminal columns.
 * @throws TypeError When `text` is not a primitive string.
 * @example
 * import { stringWidth } from '@jsvision/core';
 *
 * stringWidth('hello');            // 5
 * stringWidth('e\u0301');          // 1
 * stringWidth('👨‍👩‍👧');             // 2
 * stringWidth('🇳🇱');               // 2
 * stringWidth('¡');                // 1
 * stringWidth('¡', 'ambiguous-wide'); // 2
 * stringWidth('👨‍👩‍👧', { emoji: 'narrow' }); // 1
 */
export function stringWidth(
  text: string,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  assertText(text, 'stringWidth');
  if (text.length === 0) return 0;
  let asciiOnly = true;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x20 || unit > 0x7e) {
      asciiOnly = false;
      break;
    }
  }
  if (asciiOnly) return text.length;

  const resolved = resolveTextWidthPolicy(policy);
  const cacheable = text.length <= MEASURE_CACHE_MAX_LENGTH;

  if (cacheable) {
    const entry = measurementCache.get(text);
    if (entry !== undefined) {
      measurementCache.delete(text);
      measurementCache.set(text, entry);
      const cached = entry.get(resolved);
      if (cached !== undefined) return cached;
    }
  }

  let total = 0;
  for (const part of graphemeSegments(text)) total += graphemeWidthResolved(part.segment, resolved);

  if (cacheable) {
    let entry = measurementCache.get(text);
    if (entry === undefined) {
      entry = new Map<ResolvedTextWidthPolicy, number>();
      measurementCache.set(text, entry);
      if (measurementCache.size > MEASURE_CACHE_MAX_ENTRIES) {
        const oldest = measurementCache.keys().next().value;
        if (oldest !== undefined) measurementCache.delete(oldest);
      }
    }
    entry.set(resolved, total);
  }

  return total;
}
