/**
 * Display width of a Unicode code point — the single source of width truth for the
 * renderer.
 *
 * Widths follow the Unicode 15.1 East-Asian Width property: Wide/Fullwidth → 2,
 * Ambiguous → 2 only under `widthMode: 'ambiguous-wide'`, combining/format/zero-width → 0,
 * controls → 0, everything else → 1. The tables are generated from the pinned Unicode
 * Character Database by a dev-only script and checked in under `engine/text/tables.ts`.
 *
 * Pure and capability-free: pass the terminal's `unicode.widthMode`.
 */

import { AMBIGUOUS_RANGES, WIDE_RANGES, ZERO_WIDTH_RANGES } from '../text/tables.js';
import type { CodePointRange } from '../text/tables.js';

/**
 * Width-resolution mode. `'ambiguous-wide'` renders the East-Asian Ambiguous range
 * as width 2, which matches how CJK-context terminals lay it out; `'wcwidth'`
 * treats it as width 1.
 */
export type WidthMode = 'wcwidth' | 'ambiguous-wide';

/**
 * True when `cp` falls inside one of the sorted, non-overlapping code-point ranges.
 *
 * Package-internal helper shared by the width tables and grapheme width rules.
 *
 * @param cp The Unicode code point to test.
 * @param ranges Sorted, non-overlapping `[lo, hi]` ranges.
 * @returns True when a range contains `cp`.
 */
export function inRanges(cp: number, ranges: readonly CodePointRange[]): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end] = ranges[mid];
    if (cp < start) hi = mid - 1;
    else if (cp > end) lo = mid + 1;
    else return true;
  }
  return false;
}

/**
 * Display width of a Unicode code point under strict Unicode 15.1 width tables.
 *
 * C0/C1 controls measure 0. Zero-width combining marks, enclosing marks, format characters,
 * variation selectors, and the ZWJ measure 0. East-Asian Wide/Fullwidth code points measure 2;
 * East-Asian Ambiguous code points measure 2 only under `'ambiguous-wide'`; all other code
 * points measure 1. Multi-code-point emoji clusters are measured by grapheme width instead.
 *
 * @param codepoint The code point (e.g. from `String.prototype.codePointAt`).
 * @param widthMode From the terminal's `unicode.widthMode`; defaults to `'wcwidth'`.
 *   `'ambiguous-wide'` widens East-Asian Ambiguous characters to 2.
 * @returns 0 (control, combining, or zero-width), 2 (East-Asian Wide / Fullwidth, or
 *   Ambiguous under `'ambiguous-wide'`), else 1.
 * @example
 * import { charWidth } from '@jsvision/core';
 *
 * charWidth('A'.codePointAt(0)!);               // 1 — normal Latin letter (default wcwidth)
 * charWidth('漢'.codePointAt(0)!);              // 2 — wide CJK ideograph
 * charWidth(0x0301);                            // 0 — combining acute accent
 * charWidth(0xfe0f);                            // 0 — variation selector 16
 * charWidth(0x094d);                            // 0 — Devanagari virama
 * charWidth(0x2605);                            // 1 — East-Asian Ambiguous under wcwidth
 * charWidth(0x2605, 'ambiguous-wide');          // 2 — widened under ambiguous-wide
 */
export function charWidth(codepoint: number, widthMode: WidthMode = 'wcwidth'): 0 | 1 | 2 {
  // C0 (incl. NUL) and C1 controls have no advance.
  if (codepoint < 0x20 || (codepoint >= 0x7f && codepoint < 0xa0)) return 0;
  if (inRanges(codepoint, ZERO_WIDTH_RANGES)) return 0;
  if (inRanges(codepoint, WIDE_RANGES)) return 2;
  if (widthMode === 'ambiguous-wide' && inRanges(codepoint, AMBIGUOUS_RANGES)) return 2;
  return 1;
}
