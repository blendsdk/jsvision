/**
 * Grapheme-aware display width — measures whole clusters the way terminals render them.
 *
 * A cluster's width is 0 when it contains only zero-width code points, 2 when it has emoji
 * presentation (an emoji-presentation base, ZWJ join, VS16 selector, keycap mark, or regional
 * flag pair), and otherwise the maximum code-point width under the active {@link WidthMode}.
 */

import { charWidth, inRanges } from '../render/width.js';
import type { WidthMode } from '../render/width.js';
import { graphemeSegments } from './segment.js';
import { EMOJI_PRESENTATION_RANGES } from './tables.js';

const ZWJ = 0x200d;
const VS16 = 0xfe0f;
const KEYCAP = 0x20e3;
const REGIONAL_INDICATOR_START = 0x1f1e6;
const REGIONAL_INDICATOR_END = 0x1f1ff;

/**
 * Display width of one grapheme cluster under the given width mode.
 *
 * Zero-width-only clusters (combining marks, variation selectors, format controls) measure 0.
 * Clusters carrying emoji presentation — an `Emoji_Presentation` code point, a ZWJ join, VS16
 * (`U+FE0F`), a keycap mark (`U+20E3`), or a regional-indicator pair — measure 2. Otherwise the
 * width is the widest code point in the cluster, with East-Asian Ambiguous code points widening to
 * 2 only under `'ambiguous-wide'`. The default mode is `'wcwidth'`.
 *
 * @param cluster A single grapheme cluster (or any short string; the rule applies to its code points).
 * @param widthMode Width-resolution mode; defaults to `'wcwidth'`.
 * @returns 0, 1, or 2 terminal columns.
 * @example
 * import { graphemeWidth } from '@jsvision/core';
 *
 * graphemeWidth('A');                              // 1
 * graphemeWidth('e\u0301');                        // 1 — combining mark adds no columns
 * graphemeWidth('👨‍👩‍👧');                         // 2 — ZWJ emoji cluster
 * graphemeWidth('\u2764\ufe0f');                   // 2 — VS16 emoji presentation
 * graphemeWidth('\u0301');                         // 0 — zero-width-only cluster
 * graphemeWidth('¡', 'ambiguous-wide');            // 2 — East-Asian Ambiguous
 */
export function graphemeWidth(cluster: string, widthMode: WidthMode = 'wcwidth'): 0 | 1 | 2 {
  if (cluster.length === 0) return 0;
  // Fast path: a single BMP code unit is one code point and cannot contain a ZWJ/VS16/keycap
  // sequence. Printable ASCII always measures one column.
  if (cluster.length === 1) {
    const cp = cluster.charCodeAt(0);
    if (cp >= 0x20 && cp <= 0x7e) return 1;
    if (inRanges(cp, EMOJI_PRESENTATION_RANGES)) return 2;
    return charWidth(cp, widthMode);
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
    const width = charWidth(cp, widthMode);
    if (width > 0) {
      hasVisible = true;
      if (width > maxWidth) maxWidth = width;
    }
  }
  if (!hasVisible) return 0;
  if (emojiPresentation || regionalIndicators >= 2) return 2;
  return maxWidth === 2 ? 2 : 1;
}

/**
 * Display width of a string, measured in whole grapheme clusters.
 *
 * Empty strings measure 0. Plain printable ASCII takes a fast path that avoids segmentation.
 * Control code points keep their zero width from {@link charWidth}; a string of emoji/ZWJ/flag
 * clusters measures as the terminal renders it rather than as its UTF-16 length.
 *
 * @param text The string to measure.
 * @param widthMode Width-resolution mode; defaults to `'wcwidth'`.
 * @returns The total display width in terminal columns.
 * @example
 * import { stringWidth } from '@jsvision/core';
 *
 * stringWidth('hello');            // 5
 * stringWidth('e\u0301');          // 1
 * stringWidth('👨‍👩‍👧');             // 2
 * stringWidth('🇳🇱');               // 2
 * stringWidth('¡');                // 1
 * stringWidth('¡', 'ambiguous-wide'); // 2
 */
export function stringWidth(text: string, widthMode: WidthMode = 'wcwidth'): number {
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

  let total = 0;
  for (const part of graphemeSegments(text)) total += graphemeWidth(part.segment, widthMode);
  return total;
}
