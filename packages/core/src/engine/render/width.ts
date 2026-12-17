/**
 * Display width of a Unicode code point and the explicit text width policy shared by the text and
 * rendering helpers.
 *
 * Widths follow the Unicode 15.1 East-Asian Width property: Wide/Fullwidth → 2,
 * Ambiguous → 2 only under `widthMode: 'ambiguous-wide'`, combining/format/zero-width → 0,
 * controls → 0, everything else → 1. A {@link TextWidthPolicy} also selects emoji-presentation
 * width: `'narrow'` measures emoji presentation as 1 column while `'wide'` and `'unknown'`
 * preserve the wide-compatible 2-column behavior. The tables are generated from the pinned Unicode
 * Character Database by a dev-only script and checked in under `engine/text/tables.ts`.
 *
 * Pure and capability-free: pass the terminal's `unicode.widthMode`/`unicode.emoji` directly or a
 * composed {@link TextWidthPolicy}.
 */

import { AMBIGUOUS_RANGES, EMOJI_PRESENTATION_RANGES, WIDE_RANGES, ZERO_WIDTH_RANGES } from '../text/tables.js';
import type { CodePointRange } from '../text/tables.js';

/**
 * Width-resolution mode. `'ambiguous-wide'` renders the East-Asian Ambiguous range
 * as width 2, which matches how CJK-context terminals lay it out; `'wcwidth'`
 * treats it as width 1.
 */
export type WidthMode = 'wcwidth' | 'ambiguous-wide';

/**
 * Emoji-presentation width policy. `'narrow'` counts emoji-presentation clusters as one column,
 * `'wide'` as two, and `'unknown'` is the conservative wide-compatible default that preserves the
 * historical 2-column behavior.
 */
export type EmojiWidthMode = 'narrow' | 'wide' | 'unknown';

/**
 * Explicit text-width policy combining the East-Asian width mode with the emoji-presentation width
 * policy. Both fields are optional; omitted or invalid runtime values normalize to `'wcwidth'` and
 * `'unknown'`. Structured capability data (`caps.unicode`) is compatible with this shape.
 *
 * @example
 * import { stringWidth, type TextWidthPolicy } from '@jsvision/core';
 *
 * const policy: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'narrow' };
 * stringWidth('👨‍👩‍👧', policy); // 1 — narrow emoji policy
 * stringWidth('👨‍👩‍👧');              // 2 — default wide-compatible behavior
 */
export interface TextWidthPolicy {
  /** Width-resolution mode for East-Asian Ambiguous code points; defaults to `'wcwidth'`. */
  readonly widthMode?: WidthMode;
  /** Emoji-presentation width policy; defaults to `'unknown'` (wide-compatible, 2 columns). */
  readonly emoji?: EmojiWidthMode;
}

/** A normalized policy with both width fields resolved to concrete literals. */
export interface ResolvedTextWidthPolicy {
  /** Resolved width-resolution mode. */
  readonly widthMode: WidthMode;
  /** Resolved emoji-presentation width policy. */
  readonly emoji: EmojiWidthMode;
}

/** Emoji modifiers (skin tones) U+1F3FB..U+1F3FF, treated as emoji presentation for narrow width. */
const EMOJI_MODIFIER_START = 0x1f3fb;
const EMOJI_MODIFIER_END = 0x1f3ff;

/**
 * Six canonical frozen policy objects — one per widthMode × emoji combination. Interning avoids a
 * policy allocation on every hot text/width call and gives the measurement cache a stable object
 * identity to key on.
 */
const POLICY_WC_NARROW: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'wcwidth', emoji: 'narrow' });
const POLICY_WC_WIDE: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'wcwidth', emoji: 'wide' });
const POLICY_WC_UNKNOWN: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'wcwidth', emoji: 'unknown' });
const POLICY_AW_NARROW: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'ambiguous-wide', emoji: 'narrow' });
const POLICY_AW_WIDE: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'ambiguous-wide', emoji: 'wide' });
const POLICY_AW_UNKNOWN: ResolvedTextWidthPolicy = Object.freeze({ widthMode: 'ambiguous-wide', emoji: 'unknown' });

const CANONICAL_POLICIES: Readonly<Record<WidthMode, Readonly<Record<EmojiWidthMode, ResolvedTextWidthPolicy>>>> =
  Object.freeze({
    wcwidth: Object.freeze({ narrow: POLICY_WC_NARROW, wide: POLICY_WC_WIDE, unknown: POLICY_WC_UNKNOWN }),
    'ambiguous-wide': Object.freeze({
      narrow: POLICY_AW_NARROW,
      wide: POLICY_AW_WIDE,
      unknown: POLICY_AW_UNKNOWN,
    }),
  });

const CANONICAL_POLICY_SET = new WeakSet<object>([
  POLICY_WC_NARROW,
  POLICY_WC_WIDE,
  POLICY_WC_UNKNOWN,
  POLICY_AW_NARROW,
  POLICY_AW_WIDE,
  POLICY_AW_UNKNOWN,
]);

/** True when a code point belongs to the emoji-presentation or emoji-modifier width family. */
function isEmojiPresentationCodePoint(cp: number): boolean {
  return (
    inRanges(cp, EMOJI_PRESENTATION_RANGES) || (cp >= EMOJI_MODIFIER_START && cp <= EMOJI_MODIFIER_END)
  );
}

/**
 * Normalize a legacy width-mode string or a {@link TextWidthPolicy} object into concrete policy
 * values. This function is total: omitted, null, non-string/non-object, or invalid field values
 * fall back to `widthMode: 'wcwidth'` and `emoji: 'unknown'`. The returned object contains only
 * primitive values, so later mutation of a caller-owned object cannot change it.
 *
 * @param policy A legacy `WidthMode` string, a policy object, or `undefined`.
 * @returns The normalized `{ widthMode, emoji }` policy.
 * @example
 * import { resolveTextWidthPolicy } from '@jsvision/core';
 *
 * resolveTextWidthPolicy();                         // { widthMode: 'wcwidth', emoji: 'unknown' }
 * resolveTextWidthPolicy('ambiguous-wide');         // { widthMode: 'ambiguous-wide', emoji: 'unknown' }
 * resolveTextWidthPolicy({ emoji: 'narrow' });      // { widthMode: 'wcwidth', emoji: 'narrow' }
 */
export function resolveTextWidthPolicy(
  policy?: WidthMode | TextWidthPolicy | null,
): ResolvedTextWidthPolicy {
  if (typeof policy === 'object' && policy !== null && CANONICAL_POLICY_SET.has(policy)) {
    return policy as ResolvedTextWidthPolicy;
  }
  if (typeof policy === 'string') {
    const widthMode: WidthMode = policy === 'ambiguous-wide' ? 'ambiguous-wide' : 'wcwidth';
    return CANONICAL_POLICIES[widthMode].unknown;
  }
  if (typeof policy === 'object' && policy !== null) {
    const candidate = policy as { widthMode?: unknown; emoji?: unknown };
    const widthMode: WidthMode = candidate.widthMode === 'ambiguous-wide' ? 'ambiguous-wide' : 'wcwidth';
    const emoji: EmojiWidthMode =
      candidate.emoji === 'narrow' || candidate.emoji === 'wide' ? candidate.emoji : 'unknown';
    return CANONICAL_POLICIES[widthMode][emoji];
  }
  return CANONICAL_POLICIES.wcwidth.unknown;
}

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
 * Display width of one code point under an already-normalized policy (package-internal hot path).
 *
 * @param codepoint The Unicode code point to measure.
 * @param policy The normalized width policy.
 * @returns 0, 1, or 2 terminal columns.
 */
export function charWidthResolved(codepoint: number, policy: ResolvedTextWidthPolicy): 0 | 1 | 2 {
  // C0 (incl. NUL) and C1 controls have no advance.
  if (codepoint < 0x20 || (codepoint >= 0x7f && codepoint < 0xa0)) return 0;
  if (inRanges(codepoint, ZERO_WIDTH_RANGES)) return 0;
  if (isEmojiPresentationCodePoint(codepoint)) return policy.emoji === 'narrow' ? 1 : 2;
  if (inRanges(codepoint, WIDE_RANGES)) return 2;
  if (policy.widthMode === 'ambiguous-wide' && inRanges(codepoint, AMBIGUOUS_RANGES)) return 2;
  return 1;
}

/**
 * Display width of a Unicode code point under strict Unicode 15.1 width tables and an optional
 * text width policy.
 *
 * C0/C1 controls measure 0. Zero-width combining marks, enclosing marks, format characters,
 * variation selectors, and the ZWJ measure 0. Emoji-presentation code points (including regional
 * indicators and emoji modifiers) measure 2 under `'wide'`/`'unknown'` and 1 under
 * `emoji: 'narrow'`. East-Asian Wide/Fullwidth code points measure 2; East-Asian Ambiguous code
 * points measure 2 only under `'ambiguous-wide'`; all other code points measure 1. Multi-code-point
 * emoji clusters are measured by {@link graphemeWidth}.
 *
 * @param codepoint The code point (e.g. from `String.prototype.codePointAt`).
 * @param policy A legacy width mode, a {@link TextWidthPolicy}, or omitted for defaults
 *   (`widthMode: 'wcwidth'`, `emoji: 'unknown'`).
 * @returns 0 (control, combining, or zero-width), 2 (East-Asian Wide / Fullwidth, or Ambiguous
 *   under `'ambiguous-wide'`, or emoji under wide/unknown), else 1.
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
 * charWidth(0x1f600, { emoji: 'narrow' });      // 1 — narrow emoji policy
 */
export function charWidth(
  codepoint: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): 0 | 1 | 2 {
  return charWidthResolved(codepoint, resolveTextWidthPolicy(policy));
}
