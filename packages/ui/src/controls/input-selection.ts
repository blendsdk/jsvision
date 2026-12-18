/**
 * Pure selection math for {@link Input}: classifying caret-motion keys, mapping a motion to a new
 * caret index, finding word boundaries, ordering a selection range, and turning a mouse column into
 * a value index on display-column boundaries. Plain functions over strings and indices — no view or
 * reactive dependency.
 */
import {
  graphemeSegments,
  graphemeWidth,
  nextGraphemeBoundary,
  prevGraphemeBoundary,
  resolveTextWidthPolicy,
} from '@jsvision/core';
import type { KeyEvent, TextWidthPolicy, WidthMode } from '@jsvision/core';
import { nextWord, prevWord } from './input-editing.js';

export { nextWord, prevWord };

/** A half-open selection range `[start, end)` as string indices (`start ≤ end`). */
export interface SelectionRange {
  readonly start: number;
  readonly end: number;
}

/** A caret motion. `Ctrl+Left`/`Ctrl+Right` move by whole words; the rest by one position/edge. */
export type Motion = 'left' | 'right' | 'wordLeft' | 'wordRight' | 'home' | 'end';

/**
 * Classify a key as a caret motion, or `null` if it is not one. `Ctrl+Left`/`Ctrl+Right` become
 * word motions.
 *
 * @param inner The decoded key event.
 * @returns The motion kind, or `null`.
 */
export function motionOf(inner: KeyEvent): Motion | null {
  switch (inner.key) {
    case 'left':
      return inner.ctrl ? 'wordLeft' : 'left';
    case 'right':
      return inner.ctrl ? 'wordRight' : 'right';
    case 'home':
      return 'home';
    case 'end':
      return 'end';
    default:
      return null;
  }
}

/**
 * The caret index after applying a pad-key motion (no selection side effects — the caller derives
 * the block). Left/Right move by whole grapheme cluster; Home/End clamp to `[0, v.length]`.
 *
 * @param motion The motion kind.
 * @param curPos The current caret.
 * @param v      The value string.
 * @returns The moved caret index (a cluster boundary).
 */
export function caretAfterMotion(motion: Motion, curPos: number, v: string): number {
  switch (motion) {
    case 'left':
      return prevGraphemeBoundary(v, curPos);
    case 'right':
      return nextGraphemeBoundary(v, curPos);
    case 'wordLeft':
      return prevWord(v, curPos);
    case 'wordRight':
      return nextWord(v, curPos);
    case 'home':
      return 0;
    case 'end':
      return v.length;
  }
}

/**
 * Order a selection range from the moving caret and the fixed anchor: the lower of the two is
 * `start`, the higher is `end`.
 *
 * @param curPos The moved caret.
 * @param anchor The fixed selection end.
 * @returns The `{ start, end }` range.
 */
export function selectionBlock(curPos: number, anchor: number): SelectionRange {
  return curPos < anchor ? { start: curPos, end: anchor } : { start: anchor, end: curPos };
}

/**
 * Map a view-local mouse column to the UTF-16 start boundary of the grapheme cluster displayed at
 * that cell. Column 0 is the left-arrow gutter, so the column clamps to ≥1 before mapping;
 * `firstPos` is the horizontal scroll offset in display columns aligned to a cluster start. A wide
 * cluster's lead and continuation cells both resolve to that cluster's start; cells past the last
 * displayed cluster clamp to `value.length`.
 *
 * @param localX   The view-local mouse column.
 * @param firstPos The current display-column horizontal scroll offset.
 * @param value    The field value string.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The cluster-boundary value index under the mouse.
 */
export function mousePos(
  localX: number,
  firstPos: number,
  value: string,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  const offset = Math.max(localX, 1) - 1 + firstPos; // 0-based display column in the value
  if (offset < 0) return 0;
  const resolved = resolveTextWidthPolicy(policy);
  let display = 0;
  for (const part of graphemeSegments(value)) {
    const width = graphemeWidth(part.segment, resolved);
    display += width;
    if (width === 0) continue;
    if (offset < display) return part.index;
  }
  return value.length;
}
