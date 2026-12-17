import { graphemeWidth } from '@jsvision/core';
import type { WidthMode } from '@jsvision/core';

const graphemeSegmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });

/** Iterates Unicode grapheme clusters with their UTF-16 source indices. */
export function visualGraphemeSegments(text: string): Intl.Segments {
  return graphemeSegmenter.segment(text);
}

/**
 * Returns the terminal-cell width of one Unicode grapheme cluster under `widthMode`.
 *
 * Uses the shared core grapheme-width policy: zero-width-only clusters are 0, emoji-presentation
 * clusters (ZWJ, VS16, keycap, flag pairs) are 2, and other clusters use the widest code point with
 * East-Asian Ambiguous widening under `'ambiguous-wide'`.
 *
 * @param grapheme A single grapheme cluster.
 * @param widthMode Active width-resolution mode; defaults to `'wcwidth'`.
 * @returns The cluster width in terminal cells (0, 1, or 2).
 */
export function graphemeDisplayWidth(grapheme: string, widthMode: WidthMode = 'wcwidth'): number {
  return graphemeWidth(grapheme, widthMode);
}
