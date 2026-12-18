/**
 * Deletion and boundary helpers for {@link Input}: cluster-aware word-boundary scans plus a pure
 * `computeDelete` that turns a delete gesture (backspace, forward-delete, delete-word,
 * delete-selection) into the resulting edit state. Words are space-delimited. Pure functions over
 * strings — the caller re-validates and commits the result.
 */
import { graphemeSegments, nextGraphemeBoundary, prevGraphemeBoundary } from '@jsvision/core';

/**
 * Clamp a UTF-16 index into `[0, value.length]` and align it to a grapheme-cluster boundary.
 *
 * Indices inside a cluster snap to that cluster's start; indices at/past the end clamp to the
 * string length (which is always a boundary).
 *
 * @param value The string whose boundaries constrain the index.
 * @param pos The candidate UTF-16 offset (may be fractional or non-finite).
 * @returns A valid cluster-boundary offset.
 */
export function clampBoundary(value: string, pos: number): number {
  if (Number.isNaN(pos) || pos <= 0) return 0;
  if (pos >= value.length) return value.length;
  const p = Math.trunc(pos);
  if (p === 0) return 0;
  // p is a boundary when the cluster containing p-1 ends exactly at p.
  return nextGraphemeBoundary(value, p - 1) === p ? p : prevGraphemeBoundary(value, p);
}

/**
 * The start of the word to the left of `pos`: scanning left over whole clusters, the first
 * non-space cluster immediately preceded by a space; `0` when none. Used by
 * `Ctrl`/`Alt`+`Backspace` to delete the word to the caret's left.
 *
 * @param s   The value.
 * @param pos The caret index (clamped to a cluster boundary).
 * @returns The start index of the word to delete back to.
 */
export function prevWord(s: string, pos: number): number {
  const limit = clampBoundary(s, pos);
  const clusters = [...graphemeSegments(s)];
  for (let k = clusters.length - 1; k >= 0; k -= 1) {
    const cluster = clusters[k];
    if (cluster.index >= limit) continue;
    if (cluster.segment !== ' ' && k > 0 && clusters[k - 1].segment === ' ') return cluster.index;
  }
  return 0;
}

/**
 * The start of the word to the right of `pos`: scanning right over whole clusters, the first
 * non-space cluster after a space; the string length when none. Used by `Ctrl`+`Delete` to delete
 * the word to the caret's right.
 *
 * @param s   The value.
 * @param pos The caret index (clamped to a cluster boundary).
 * @returns The end index of the word to delete forward to.
 */
export function nextWord(s: string, pos: number): number {
  const limit = clampBoundary(s, pos);
  const clusters = [...graphemeSegments(s)];
  for (let k = 0; k < clusters.length - 1; k += 1) {
    const cluster = clusters[k];
    if (cluster.index < limit) continue;
    if (cluster.segment === ' ' && clusters[k + 1].segment !== ' ') return clusters[k + 1].index;
  }
  return s.length;
}

/** The editable state a deletion transforms (string indices at cluster boundaries; `selStart ≤ selEnd`). */
export interface EditState {
  readonly value: string;
  readonly curPos: number;
  readonly selStart: number;
  readonly selEnd: number;
}

/** The delete gestures a text field recognizes; `selection` deletes the current selection range. */
export type DeleteKind = 'backspace' | 'forward' | 'wordLeft' | 'wordRight' | 'selection';

/** Remove `[selStart, selEnd)` when non-empty and put the caret at `selStart`. */
function deleteRange(s: EditState): EditState {
  if (s.selStart >= s.selEnd) return s;
  const value = s.value.slice(0, s.selStart) + s.value.slice(s.selEnd);
  return { value, curPos: s.selStart, selStart: s.selStart, selEnd: s.selStart };
}

/**
 * Compute the state after a delete gesture. If there is a selection, every gesture just removes it;
 * otherwise the gesture selects its own target (one whole grapheme cluster, or a word via
 * {@link prevWord} / {@link nextWord}) and removes that. Pure — the caller re-validates and commits.
 *
 * @param s    The current edit state.
 * @param kind The delete gesture.
 * @returns The resulting edit state (value + caret + collapsed selection).
 */
export function computeDelete(s: EditState, kind: DeleteKind): EditState {
  if (s.selStart !== s.selEnd) return deleteRange(s); // any kind deletes an existing selection
  let selStart = s.curPos;
  let selEnd = s.curPos;
  switch (kind) {
    case 'backspace':
      selStart = prevGraphemeBoundary(s.value, s.curPos);
      break;
    case 'forward':
      selEnd = s.curPos < s.value.length ? nextGraphemeBoundary(s.value, s.curPos) : s.curPos;
      break;
    case 'wordLeft':
      selStart = prevWord(s.value, s.curPos);
      break;
    case 'wordRight':
      selEnd = nextWord(s.value, s.curPos);
      break;
    case 'selection':
      break; // no selection present ⇒ nothing to delete
  }
  return deleteRange({ ...s, selStart, selEnd });
}
