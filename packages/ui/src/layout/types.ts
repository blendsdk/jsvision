/**
 * Node model and resolved-prop helpers for the cell-native layout engine.
 *
 * Defines the public geometry/box types the layout pass operates on and the
 * internal normalizers that fill `LayoutProps` defaults (matching CSS flexbox
 * defaults) and clamp every cell count to a non-negative integer — so the pass
 * never has to branch on `undefined` or guard negatives in the hot path.
 *
 * `Size2D`/`Rect`/`Padding` are defined here rather than imported — the engine
 * package exposes no geometry types of its own.
 */
import type { EmojiWidthMode, WidthMode } from '@jsvision/core';

/**
 * Measurement context threaded through layout so auto-sized text agrees with the active text width
 * policy (width mode plus optional emoji-width policy).
 *
 * `RenderRoot` supplies its `caps.unicode` fields; standalone helpers default `widthMode` to
 * `'wcwidth'` and `emoji` to `'unknown'` (wide-compatible).
 *
 * @example
 * import { layout, type LayoutBox } from '@jsvision/ui';
 *
 * const box: LayoutBox = {
 *   props: { size: { kind: 'auto' } },
 *   children: [],
 *   measure: (_available, context) => ({
 *     width: context?.emoji === 'narrow' ? 1 : 2,
 *     height: 1,
 *   }),
 * };
 * layout(
 *   { props: {}, children: [box] },
 *   { width: 10, height: 1 },
 *   { widthMode: 'ambiguous-wide', emoji: 'narrow' },
 * );
 */
export interface LayoutMeasureContext {
  /** Active Unicode width-resolution mode for East-Asian Ambiguous code points. */
  readonly widthMode: WidthMode;
  /** Active emoji-presentation width policy; omitted contexts default to `'unknown'`. */
  readonly emoji?: EmojiWidthMode;
}

/** Cell dimensions (width × height) in integer terminal cells. */
export interface Size2D {
  width: number;
  height: number;
}

/** A parent-relative rectangle in integer cells. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Per-side content inset, in integer cells. */
export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** How a box is sized along its parent's main axis. */
export type Size =
  | { kind: 'fixed'; cells: number } // exact integer cells
  | {
      kind: 'fr';
      weight: number; // grow-weight share of leftover space
      /**
       * Optional floor in whole cells: an `fr` box never sizes below this, and it reserves the
       * floor even inside a shrink-to-fit (`auto`) parent. Omitted ⇒ no floor — identical to the
       * pre-existing behaviour. A negative value clamps to 0 in {@link normalizeSize}.
       */
      min?: number;
    }
  | { kind: 'auto' }; // size to content (via measure() / children)

/** Main-axis distribution of leftover space (like CSS `justify-content`). */
export type Justify = 'start' | 'center' | 'end' | 'space-between';

/** Cross-axis alignment of children (like CSS `align-items`). */
export type Align = 'start' | 'center' | 'end' | 'stretch';

/** The main axis of a container: `row` = horizontal, `col` = vertical. */
export type Direction = 'row' | 'col';

/**
 * Layout properties of a box; all optional, with defaults matching CSS flexbox:
 * `direction:'row'`, `size:'auto'`, `justify:'start'`, `align:'stretch'`,
 * `gap:0`, `padding:0`.
 */
export interface LayoutProps {
  /** Container main axis (default `'row'`). */
  direction?: Direction;
  /** Size within the parent's main axis (default `{ kind:'auto' }`). */
  size?: Size;
  /** Main-axis distribution of leftover space (default `'start'`). */
  justify?: Justify;
  /** Cross-axis alignment (default `'stretch'`). */
  align?: Align;
  /** Integer cells between adjacent children (default `0`). */
  gap?: number;
  /** Content inset; a number applies to all sides (default `0`). */
  padding?: number | Padding;
  /**
   * Placement mode (default `'flow'`). `'flow'` joins the parent's flex flow; `'absolute'` removes
   * the box from flow and places it at {@link rect} within the parent's content box — overlapping
   * siblings freely and reserving no flow space (the CSS `position:absolute` analogy); `'fill'` is a
   * self-sizing overlay that takes the parent's **whole content box**, overlaps siblings, reserves no
   * flow space, and is excluded from the parent's intrinsic size — so it needs no `rect` and
   * re-solves for free when the parent resizes. Several `'fill'` children stack in the same box.
   */
  position?: 'flow' | 'absolute' | 'fill';
  /**
   * `position:'absolute'` only — the parent-content-relative rect in cells (each side clamped to a
   * non-negative integer). Ignored for `'flow'` and `'fill'` (a `'fill'` box always takes the full
   * content box); absent on an absolute box ⇒ a degenerate zero rect (no throw).
   *
   * Read-only through the view's `layout`, so a solved rect cannot be edited a field at a time behind
   * `setLayout`'s back — that would move the view without ever requesting a reflow.
   */
  rect?: Readonly<Rect>;
}

/**
 * Every {@link LayoutProps} prop set to `undefined` — the reset a caller spreads when it means "clear
 * everything, then set these".
 *
 * `setLayout` merges, so omitting a prop **keeps** it. A seam that must govern a view's layout no
 * matter what the view arrived with therefore has to name the props it discards, and an explicit
 * `undefined` is the documented way to clear one back to its default.
 *
 * The mapped type over `Required<LayoutProps>` is the point: adding a prop to `LayoutProps` makes
 * this object literal fail to compile, instead of silently flipping every seam that spreads it from
 * *discard* to *inherit*. Not exported from the package — it is an implementation detail of those
 * seams, not something a consumer composes with.
 */
export const CLEARED_LAYOUT: { [K in keyof Required<LayoutProps>]: undefined } = {
  direction: undefined,
  size: undefined,
  justify: undefined,
  align: undefined,
  gap: undefined,
  padding: undefined,
  position: undefined,
  rect: undefined,
};

/**
 * A node in the layout input tree.
 *
 * Precondition (caller contract, not runtime-guarded): the tree is **acyclic**
 * and every box instance is **distinct** (no node reused at two positions). The
 * pass is a single bounded traversal with no cycle/visited check; a cycle would
 * recurse forever and a reused instance would collide in {@link LayoutResult}
 * (which is keyed by box identity → last write wins). Build a fresh tree for
 * each layout rather than reusing box objects.
 */
export interface LayoutBox {
  props: LayoutProps;
  children: readonly LayoutBox[];
  /**
   * Natural content size for an `auto` box given the available content space
   * (e.g. a label measuring its text) and the active measurement context.
   * Omitted ⇒ the natural size is derived from `children`; an `auto` leaf with no
   * `measure` resolves to `{0,0}`.
   */
  measure?: (available: Size2D, context?: LayoutMeasureContext) => Size2D;
}

/** The computed rect for every box, keyed by box identity (parent-relative). */
export type LayoutResult = Map<LayoutBox, Rect>;

/** Fully-resolved props: defaults applied, all cell counts clamped to ≥ 0 integers. */
export interface ResolvedProps {
  direction: Direction;
  size: Size;
  justify: Justify;
  align: Align;
  gap: number;
  padding: Padding;
  /** Resolved placement mode (default `'flow'`). */
  position: 'flow' | 'absolute' | 'fill';
  /** Normalized absolute rect (each side clamped via `toCells`); present only when `position` is `'absolute'`. */
  rect?: Rect;
}

/**
 * Clamp a value to a non-negative integer cell count. Non-finite input → `0`,
 * keeping degenerate inputs from propagating `NaN`/`Infinity` into rects —
 * a garbage size resolves to zero rather than corrupting the layout or throwing.
 *
 * @param n Raw cell count (may be fractional, negative, or non-finite).
 * @returns `max(0, floor(n))`, or `0` when `n` is not finite.
 */
export function toCells(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/**
 * Normalize the `padding` shorthand into a per-side {@link Padding}, each side
 * clamped to a non-negative integer.
 *
 * @param padding A uniform number, a per-side object, or `undefined` (→ all 0).
 */
export function normalizePadding(padding: number | Padding | undefined): Padding {
  if (padding === undefined) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  if (typeof padding === 'number') {
    const c = toCells(padding);
    return { top: c, right: c, bottom: c, left: c };
  }
  return {
    top: toCells(padding.top),
    right: toCells(padding.right),
    bottom: toCells(padding.bottom),
    left: toCells(padding.left),
  };
}

/**
 * Normalize a {@link Size} token, clamping its magnitude to ≥ 0 (a negative
 * `fixed.cells`/`fr.weight` becomes 0). `undefined` → `{ kind:'auto' }`.
 */
export function normalizeSize(size: Size | undefined): Size {
  if (size === undefined) {
    return { kind: 'auto' };
  }
  if (size.kind === 'fixed') {
    return { kind: 'fixed', cells: toCells(size.cells) };
  }
  if (size.kind === 'fr') {
    return {
      kind: 'fr',
      weight: Math.max(0, size.weight),
      min: size.min === undefined ? undefined : toCells(size.min),
    };
  }
  return { kind: 'auto' };
}

/**
 * Normalize an absolute-placement {@link Rect}, clamping each side to a non-negative integer cell
 * count via {@link toCells}. `undefined` → a degenerate zero rect (an `'absolute'` box declared
 * without a `rect` collapses to zero size, never throws).
 */
export function normalizeRect(rect: Rect | undefined): Rect {
  if (rect === undefined) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  return {
    x: toCells(rect.x),
    y: toCells(rect.y),
    width: toCells(rect.width),
    height: toCells(rect.height),
  };
}

/**
 * Apply the CSS-flexbox-style defaults and clamps to a box's props so the layout
 * pass works against a fully-resolved, branch-free shape. An `'absolute'`
 * box additionally carries its normalized {@link Rect}; `'flow'` and `'fill'`
 * boxes do not (a `'fill'` box always resolves to the parent's content box).
 */
export function normalizeProps(props: LayoutProps): ResolvedProps {
  const position = props.position ?? 'flow';
  return {
    direction: props.direction ?? 'row',
    size: normalizeSize(props.size),
    justify: props.justify ?? 'start',
    align: props.align ?? 'stretch',
    gap: toCells(props.gap ?? 0),
    padding: normalizePadding(props.padding),
    position,
    rect: position === 'absolute' ? normalizeRect(props.rect) : undefined,
  };
}

/** The main-axis component of a {@link Size2D} for the given direction (row → width, col → height). */
export function mainOf(size: Size2D, direction: Direction): number {
  return direction === 'row' ? size.width : size.height;
}

/** The cross-axis component of a {@link Size2D} for the given direction (row → height, col → width). */
export function crossOf(size: Size2D, direction: Direction): number {
  return direction === 'row' ? size.height : size.width;
}

/** Build a {@link Size2D} from main/cross extents for the given direction (inverse of {@link mainOf}/{@link crossOf}). */
export function sizeFromAxis(main: number, cross: number, direction: Direction): Size2D {
  return direction === 'row' ? { width: main, height: cross } : { width: cross, height: main };
}
