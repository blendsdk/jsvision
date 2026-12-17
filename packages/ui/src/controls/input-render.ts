/**
 * Display-math helpers for {@link Input}: pure functions over the value string and the
 * horizontal-scroll offset (`firstPos`, measured in display columns). They decide when the scroll
 * arrows appear and which clusters belong in each visible cell. No instance state, so they are easy
 * to test in isolation.
 */
import {
  graphemeSegments,
  graphemeWidth,
  resolveTextWidthPolicy,
  sanitize,
  stringWidth,
} from '@jsvision/core';
import type { Style, TextWidthPolicy, WidthMode } from '@jsvision/core';
import type { DrawContext } from '../view/index.js';
import { chromeOpsOf } from '../view/draw-context.js';
import { clampBoundary } from './input-editing.js';

/** The left / right scroll arrows shown when the value is scrolled horizontally. */
export const LEFT_ARROW = '◄';
export const RIGHT_ARROW = '►';

/** A snapshot of the render-relevant field state that {@link paintInput} draws. */
export interface InputPaintState {
  /** The value string being edited. */
  readonly value: string;
  /** Whether the field is focused (drives the colour role, selection band, and caret). */
  readonly focused: boolean;
  /** Selection start index (inclusive, a cluster boundary); `selStart === selEnd` means no selection. */
  readonly selStart: number;
  /** Selection end index (exclusive, a cluster boundary). */
  readonly selEnd: number;
  /** The caret index into the value (a cluster boundary). */
  readonly curPos: number;
  /**
   * Horizontal-scroll offset in **display columns**, aligned to a cluster boundary. The first
   * visible text column is column 1.
   */
  readonly firstPos: number;
  /** A muted hint painted only while the value is empty; never part of the value. */
  readonly placeholder?: string;
}

/**
 * Whether text extends past the right edge of the field (i.e. a `►` arrow should show).
 *
 * @param v        The value string.
 * @param w        The field width in cells.
 * @param firstPos The first visible display column (horizontal scroll offset).
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns `true` when a `►` arrow should show / a right-scroll is possible.
 */
export function canScrollRight(
  v: string,
  w: number,
  firstPos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): boolean {
  return stringWidth(v, policy) - firstPos + 2 > w;
}

/**
 * The 0-based display column of a cluster-boundary value index.
 *
 * @param value The value string.
 * @param pos A UTF-16 index (snapped to a cluster boundary).
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The display column offset from the start of the value.
 */
export function displayedPos(
  value: string,
  pos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  const clamped = clampBoundary(value, pos);
  return stringWidth(value.slice(0, clamped), policy);
}

/**
 * Distinct display-column boundaries between grapheme clusters, including 0 and the total width.
 * Used to keep horizontal scroll offsets aligned to cluster starts.
 *
 * @param value The value string.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns Ascending display-column boundaries.
 */
export function displayScrollStops(
  value: string,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number[] {
  const resolved = resolveTextWidthPolicy(policy);
  const stops = [0];
  let display = 0;
  for (const part of graphemeSegments(value)) {
    const width = graphemeWidth(part.segment, resolved);
    if (width === 0) continue;
    display += width;
    if (display !== stops[stops.length - 1]) stops.push(display);
  }
  return stops;
}

/**
 * The previous cluster-aligned display-column scroll offset before `firstPos`.
 *
 * @param value The value string.
 * @param firstPos Current display-column scroll offset.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The previous boundary, or 0 when none is earlier.
 */
export function prevScrollPos(
  value: string,
  firstPos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  const stops = displayScrollStops(value, policy);
  let previous = 0;
  for (const stop of stops) {
    if (stop < firstPos) previous = stop;
    else break;
  }
  return previous;
}

/**
 * The next cluster-aligned display-column scroll offset after `firstPos`.
 *
 * @param value The value string.
 * @param firstPos Current display-column scroll offset.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The next boundary, or `firstPos` when already at the end.
 */
export function nextScrollPos(
  value: string,
  firstPos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  const stops = displayScrollStops(value, policy);
  for (const stop of stops) if (stop > firstPos) return stop;
  return firstPos;
}

/**
 * The glyph/cluster shown at display column `col`: the ◄/► edge arrow when scrolled, else the
 * cluster whose lead cell starts at that column (continuation cells return an empty string), else a
 * space.
 *
 * @param col      The view-local display column.
 * @param v        The value string.
 * @param w        The field width in cells.
 * @param firstPos The first visible display column (horizontal scroll offset).
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The cluster/glyph for that cell, an empty string for a wide continuation, or a space.
 */
export function glyphAt(
  col: number,
  v: string,
  w: number,
  firstPos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): string {
  if (col === 0 && firstPos > 0) return LEFT_ARROW;
  if (col === w - 1 && canScrollRight(v, w, firstPos, policy)) return RIGHT_ARROW;
  const target = col - 1 + firstPos; // 0-based display column in the value
  const resolved = resolveTextWidthPolicy(policy);
  let display = 0;
  for (const part of graphemeSegments(v)) {
    const width = graphemeWidth(part.segment, resolved);
    if (width === 0) continue;
    if (target >= display && target < display + width) {
      return target === display ? part.segment : '';
    }
    display += width;
  }
  return ' ';
}

/**
 * Align the horizontal scroll offset to a cluster boundary while keeping `curPos` visible in a
 * field of `width` cells. Snaps a stale offset down to a cluster boundary, pulls back to the caret
 * when scrolled past it, and advances to the next cluster boundary when the caret would sit beyond
 * the last visible column.
 *
 * @param value The value string.
 * @param curPos Current caret index (a cluster boundary).
 * @param width Field width in cells.
 * @param firstPos Current display-column scroll offset.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'`.
 * @returns The aligned display-column scroll offset.
 */
export function clampScrollPos(
  value: string,
  curPos: number,
  width: number,
  firstPos: number,
  policy: WidthMode | TextWidthPolicy = 'wcwidth',
): number {
  const stops = displayScrollStops(value, policy);
  const caretDisplay = displayedPos(value, curPos, policy);
  let first = 0;
  for (const stop of stops) {
    if (stop <= firstPos) first = stop;
    else break;
  }
  if (first > caretDisplay) first = caretDisplay;
  const minimum = caretDisplay - width + 2;
  if (first < minimum) {
    const next = stops.find((stop) => stop >= minimum);
    first = next !== undefined ? next : caretDisplay;
  }
  return first;
}

/**
 * Resolve a placeholder option to a display string: a plain string as-is, a `() => string` getter or
 * signal by calling it, and `undefined` to the empty string (no placeholder).
 *
 * @param p A placeholder string, a `() => string` getter (a signal is one), or `undefined`.
 * @returns The resolved placeholder text (`''` when unset).
 */
export function resolvePlaceholder(p: string | (() => string) | undefined): string {
  return p === undefined ? '' : typeof p === 'function' ? p() : p;
}

/**
 * Paint a single-line input field: the scrolled value at column 1, the ◄/► edge arrows, the visible
 * part of any selection band, and a visible caret drawn by reversing the edit cell (so the caret
 * shows even on terminals that hide the hardware cursor, and in headless rendering). Rendering uses
 * whole grapheme clusters and the active caps width mode; wide clusters never split across cells.
 *
 * @param ctx The clipped, view-local paint context.
 * @param s   The render-relevant field state (value, focus, selection, caret, scroll offset).
 */
export function paintInput(ctx: DrawContext, s: InputPaintState): void {
  const { value: v, focused, selStart, selEnd, curPos, firstPos } = s;
  const policy = resolveTextWidthPolicy(ctx.caps.unicode);
  const style = ctx.color(focused ? 'inputSelected' : 'inputNormal');
  const arrows = ctx.color('inputArrows');
  const selectionStyle = focused && selStart < selEnd ? ctx.color('inputSelection') : style;
  const chrome = chromeOpsOf(ctx) ?? ctx;
  const { width: w, height: h } = ctx.size;
  ctx.fillRect(0, 0, w, h, ' ', style);
  if (w <= 1) return;

  const showRight = canScrollRight(v, w, firstPos, policy);
  const areaWidth = Math.max(0, w - 1 - (showRight ? 1 : 0));
  const placeholder = s.placeholder === undefined ? '' : sanitize(resolvePlaceholder(s.placeholder));

  if (v === '') {
    if (placeholder !== '') {
      const muted: Style = { fg: ctx.color('inputPlaceholder').fg, bg: style.bg };
      let offset = 0;
      for (const part of graphemeSegments(placeholder)) {
        const clusterWidth = graphemeWidth(part.segment, policy);
        if (clusterWidth === 0) continue;
        if (offset + clusterWidth > areaWidth) break;
        ctx.text(1 + offset, 0, part.segment, muted);
        offset += clusterWidth;
      }
    }
  } else {
    let displayStart = 0;
    for (const part of graphemeSegments(v)) {
      const clusterWidth = graphemeWidth(part.segment, policy);
      const start = displayStart;
      displayStart += clusterWidth;
      if (clusterWidth === 0 || displayStart <= firstPos) continue;
      const col = start - firstPos;
      if (col < 0) continue;
      if (col + clusterWidth > areaWidth) break;
      const selected = focused && selStart < selEnd && part.index >= selStart && part.index < selEnd;
      ctx.text(1 + col, 0, part.segment, selected ? selectionStyle : style);
    }
  }

  if (showRight) chrome.text(w - 1, 0, RIGHT_ARROW, arrows);
  if (firstPos > 0) chrome.text(0, 0, LEFT_ARROW, arrows);

  if (focused) {
    const caretCol = displayedPos(v, curPos, policy) - firstPos + 1;
    if (caretCol >= 0 && caretCol < w) {
      const reversed: Style = { fg: style.bg, bg: style.fg };
      let underCaret = ' ';
      if (v === '') {
        if (placeholder !== '') {
          let offset = 0;
          for (const part of graphemeSegments(placeholder)) {
            const clusterWidth = graphemeWidth(part.segment, policy);
            if (clusterWidth === 0) continue;
            if (caretCol - 1 >= offset && caretCol - 1 < offset + clusterWidth) {
              underCaret = part.segment;
              break;
            }
            offset += clusterWidth;
          }
        }
      } else {
        const cell = glyphAt(caretCol, v, w, firstPos, policy);
        if (cell !== '') underCaret = cell;
      }
      if (underCaret === LEFT_ARROW || underCaret === RIGHT_ARROW) chrome.text(caretCol, 0, underCaret, reversed);
      else ctx.text(caretCol, 0, underCaret, reversed);
    }
  }
}
