/**
 * Grapheme-cluster boundary primitives delegating to the shared core segmentation helpers, so the
 * caret steps over a whole user-perceived character (an emoji, a base + combining marks, a CJK
 * glyph) as one unit.
 *
 * Callers pass line-bounded slices (a single line's text, not the whole buffer), so segmentation
 * never scans more than one line at a time. Malformed input never throws: a lone surrogate is
 * treated as its own one-unit cluster.
 */
import { nextGraphemeBoundary, prevGraphemeBoundary } from '@jsvision/core';

/**
 * End index (exclusive) of the cluster starting at — or containing — code-unit index `i`.
 *
 * @param text The line-bounded text slice.
 * @param i A code-unit index into `text`; out-of-range clamps to `text.length`.
 * @returns The first index after the cluster; `text.length` when `i` is at/past the end.
 */
export function nextClusterEnd(text: string, i: number): number {
  return nextGraphemeBoundary(text, i);
}

/**
 * Start index of the cluster strictly before code-unit index `i`.
 *
 * @param text The line-bounded text slice.
 * @param i A code-unit index into `text`; out-of-range clamps.
 * @returns The containing cluster's start for the unit at `i − 1`; `0` when `i ≤ 0`.
 */
export function prevClusterStart(text: string, i: number): number {
  return prevGraphemeBoundary(text, i);
}

/**
 * Whether `i` is a cluster boundary in `text` (both ends count as boundaries).
 *
 * @param text The line-bounded text slice.
 * @param i A code-unit index.
 * @returns `true` iff a cluster starts at `i` (or `i` is `0`/`text.length`).
 */
export function isClusterStart(text: string, i: number): boolean {
  if (i === 0 || i === text.length) return true;
  if (i < 0 || i > text.length) return false;
  return nextGraphemeBoundary(text, i - 1) === i;
}
