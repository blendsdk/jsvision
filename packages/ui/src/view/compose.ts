/**
 * Compose walk, paint timeline, shadow painting, and dirty-frame replay for the render root.
 *
 * A full compose paints the tree depth-first back-to-front and records every view draw and drop
 * shadow in that exact order. A dirty frame revisits only timeline entries whose effective paint
 * footprint intersects the dirty regions, using each entry's original clip for placement decisions
 * and a separate write mask for cell changes. Replaying the full intersecting stack keeps z-order,
 * transparency, shadows, and wide-glyph boundary behavior identical to a full compose while
 * skipping views that cannot contribute to the damaged cells.
 */
import { Attr } from '@jsvision/core';
import type { ScreenBuffer, Theme, CapabilityProfile, Logger } from '@jsvision/core';
import type { Rect } from '../layout/index.js';
import { View } from './view.js';
import { Group } from './group.js';
import type { Point } from './geometry.js';
import { intersect } from './geometry.js';
import { themeRoleToStyle } from './theme-style.js';
import { makeMaskedDrawContext } from './draw-context.js';
import type { WriteMask } from './draw-context.js';

export type { WriteMask } from './draw-context.js';

/** Per-view compose context cached on a full compose and reused by hit-testing and `originOf`. */
export type ComposeContext = { origin: Point; clip: Rect; order: number };

/**
 * The hotkey-overlay reveal state threaded through compose and replay. `on` is the root flag;
 * `scope` limits the reveal to a subtree — `null` reveals the whole tree.
 */
export type RevealState = { readonly on: boolean; readonly scope: View | null };

/**
 * Result of a dirty-frame replay attempt:
 * - `ok`: all intersecting items replayed cleanly;
 * - `draw-failed`: a draw threw, so the next dirty frame must full-compose to restore a clean buffer;
 * - `geometry-changed`: a dirty subtree moved child bounds during draw, so the next dirty frame must
 *   full-compose to rebuild cached geometry/timeline entries;
 * - `boundary-crossing`: a masked width-2 write straddled a damage-region boundary, so the caller
 *   must full-compose immediately to repaint both halves of the pair and all affected layers;
 * - `inconsistent`: the cache/timeline no longer matches, so the caller must full-compose now.
 */
export type ReplayResult = 'ok' | 'draw-failed' | 'geometry-changed' | 'boundary-crossing' | 'inconsistent';

/** One recorded full-compose paint operation in back-to-front sequence order. */
export type PaintItem =
  | { readonly kind: 'view'; readonly view: View }
  | {
      readonly kind: 'shadow';
      readonly caster: View;
      readonly rect: Rect;
      readonly clip: Rect;
    };

/** Whether `ancestor` is `node` itself or an ancestor of it (walks the parent chain). */
export function isAncestor(ancestor: View, node: View): boolean {
  let cursor: View | null = node;
  while (cursor !== null) {
    if (cursor === ancestor) return true;
    cursor = cursor.parent;
  }
  return false;
}

/** Whether two rects overlap with positive area. */
function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Expand a dirty clip horizontally by one column only on sides where the live buffer has a wide
 * glyph pair crossing that boundary. A clipped write can orphan-repair the adjacent outside half,
 * so that half must join the damage; without a crossing pair, adjacent clean siblings stay untouched.
 */
function damageRegionFor(buffer: ScreenBuffer, clip: Rect): Rect | null {
  if (clip.width <= 0 || clip.height <= 0) return null;
  let left = clip.x;
  let right = clip.x + clip.width;
  for (let y = clip.y; y < clip.y + clip.height; y += 1) {
    const inside = buffer.get(clip.x, y);
    const outside = buffer.get(clip.x - 1, y);
    if (inside?.width === 0 && outside?.width === 2 && clip.x - 1 >= 0) {
      left = clip.x - 1;
      break;
    }
  }
  for (let y = clip.y; y < clip.y + clip.height; y += 1) {
    const inside = buffer.get(right - 1, y);
    const outside = buffer.get(right, y);
    if (inside?.width === 2 && outside?.width === 0 && right < buffer.width) {
      right += 1;
      break;
    }
  }
  return { x: left, y: clip.y, width: right - left, height: clip.height };
}

/**
 * Paint a drop shadow on the cells just below and to the right of `rect` (absolute), clipped to
 * `clip`. Only cell colors change — the glyph and its width are preserved. When a `mask` is given,
 * only cells inside the mask are darkened.
 *
 * @param buffer The shared compose buffer.
 * @param rect   The shadow-caster's absolute rect.
 * @param clip   The parent's absolute clip (the shadow never escapes the caster's container).
 * @param theme  The active theme (for the `shadow` role colors).
 * @param mask   Optional write mask limiting which cells may change.
 * @example
 * // Internal helper used by the compose walker and dirty-frame replay.
 */
export function drawDropShadow(
  buffer: ScreenBuffer,
  rect: Rect,
  clip: Rect,
  theme: Theme,
  mask: WriteMask | null = null,
): void {
  const style = themeRoleToStyle(theme.shadow);
  const attrs = style.attrs ?? Attr.none;
  const clipRight = clip.x + clip.width;
  const clipBottom = clip.y + clip.height;
  const darken = (absX: number, absY: number): void => {
    if (absX < clip.x || absX >= clipRight || absY < clip.y || absY >= clipBottom) return;
    const cell = buffer.get(absX, absY);
    if (cell) {
      cell.fg = style.fg;
      cell.bg = style.bg;
      cell.attrs = attrs;
    }
  };
  const rightA = rect.x + rect.width;
  const rightB = rightA + 1;
  const rightTop = rect.y + 1;
  const rightBottom = rect.y + 1 + rect.height;
  const bottomY = rect.y + rect.height;
  const bottomLeft = rect.x + 1;
  const bottomRight = rect.x + 1 + rect.width;
  if (mask === null) {
    // The drop shadow is an L shape: a 2-column band on the right (rows offset down by 1) plus a
    // 1-row band along the bottom (columns offset right by 1).
    for (let row = rightTop; row < rightBottom; row += 1) {
      darken(rightA, row);
      darken(rightB, row);
    }
    for (let col = bottomLeft; col < bottomRight; col += 1) darken(col, bottomY);
    return;
  }
  for (const region of mask) {
    const regionRight = region.x + region.width;
    const regionBottom = region.y + region.height;
    if (rightB >= region.x && rightA < regionRight) {
      const rowStart = Math.max(rightTop, region.y);
      const rowEnd = Math.min(rightBottom, regionBottom);
      for (let row = rowStart; row < rowEnd; row += 1) {
        if (rightA >= region.x && rightA < regionRight) darken(rightA, row);
        if (rightB >= region.x && rightB < regionRight) darken(rightB, row);
      }
    }
    if (bottomY >= region.y && bottomY < regionBottom) {
      const colStart = Math.max(bottomLeft, region.x);
      const colEnd = Math.min(bottomRight, regionRight);
      for (let col = colStart; col < colEnd; col += 1) darken(col, bottomY);
    }
  }
}

/** Paint one view through its clipped draw context, isolating a throwing `draw()`. */
function paintView(
  buffer: ScreenBuffer,
  view: View,
  origin: Point,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  revealHere: boolean,
  logger: Logger,
  mask: WriteMask | null,
  onBoundaryCross?: () => void,
): boolean {
  const viewRect: Rect = {
    x: origin.x,
    y: origin.y,
    width: view.bounds.width,
    height: view.bounds.height,
  };
  const ctx = makeMaskedDrawContext(buffer, viewRect, clip, theme, caps, revealHere, mask, onBoundaryCross);
  try {
    view.draw(ctx);
    return true;
  } catch (error) {
    logger.error('view', 'draw() threw', { error: String(error) });
    return false;
  }
}

/** Recursively compose a visible view subtree and append its paint items to the timeline. */
function composeView(
  buffer: ScreenBuffer,
  view: View,
  absOrigin: Point,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  insideScope: boolean,
  logger: Logger,
  cache: Map<View, ComposeContext>,
  timeline: PaintItem[],
  state: { complete: boolean },
): void {
  if (!view.state.visible) return;
  const order = timeline.length;
  cache.set(view, { origin: absOrigin, clip, order });
  timeline.push({ kind: 'view', view });

  const nowInside = insideScope || view === reveal.scope;
  const revealHere = reveal.on && (reveal.scope === null || nowInside);
  if (!paintView(buffer, view, absOrigin, clip, theme, caps, revealHere, logger, null)) {
    state.complete = false;
    return;
  }

  if (view instanceof Group) {
    for (const child of view.children) {
      if (!child.state.visible) continue;
      const childOrigin: Point = { x: absOrigin.x + child.bounds.x, y: absOrigin.y + child.bounds.y };
      const childRect: Rect = {
        x: childOrigin.x,
        y: childOrigin.y,
        width: child.bounds.width,
        height: child.bounds.height,
      };
      if (child.castsShadow) {
        timeline.push({ kind: 'shadow', caster: child, rect: childRect, clip });
        drawDropShadow(buffer, childRect, clip, theme);
      }
      composeView(
        buffer,
        child,
        childOrigin,
        intersect(clip, childRect),
        theme,
        caps,
        reveal,
        nowInside,
        logger,
        cache,
        timeline,
        state,
      );
    }
  }
}

/**
 * Full compose of the mounted tree: clears the cache/timeline, walks back-to-front, and records
 * paint order. Returns `true` only when every visited `draw()` completed without throwing.
 *
 * @param root The root view.
 * @param buffer The screen buffer to compose into.
 * @param theme The active theme.
 * @param caps The active capability profile.
 * @param reveal The accelerator reveal state.
 * @param logger Error logger for throwing draws.
 * @param cache Per-view compose context map (cleared and rebuilt).
 * @param timeline Paint timeline (cleared and rebuilt).
 * @returns Whether the resulting timeline is complete.
 */
export function composeFull(
  root: View,
  buffer: ScreenBuffer,
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  logger: Logger,
  cache: Map<View, ComposeContext>,
  timeline: PaintItem[],
): boolean {
  cache.clear();
  timeline.length = 0;
  const origin: Point = { x: root.bounds.x, y: root.bounds.y };
  const clip: Rect = { ...root.bounds };
  const state = { complete: true };
  composeView(buffer, root, origin, clip, theme, caps, reveal, false, logger, cache, timeline, state);
  return state.complete;
}

/** Whether the shadow L bands of `rect` clipped to `clip` intersect `region`. */
function shadowIntersectsRegion(rect: Rect, clip: Rect, region: Rect): boolean {
  const bandHits = (x: number, y: number, width: number, height: number): boolean => {
    if (width <= 0 || height <= 0) return false;
    const visible = intersect({ x, y, width, height }, clip);
    return visible.width > 0 && visible.height > 0 && overlaps(visible, region);
  };
  return (
    bandHits(rect.x + rect.width, rect.y + 1, 2, rect.height) ||
    bandHits(rect.x + 1, rect.y + rect.height, rect.width, 1)
  );
}

/** Whether any damage region intersects `clip`. */
function viewIntersectsRegions(regions: readonly Rect[], clip: Rect): boolean {
  for (const region of regions) {
    if (overlaps(clip, region)) return true;
  }
  return false;
}

/** Whether any shadow item footprint intersects a damage region. */
function shadowIntersectsRegions(rect: Rect, clip: Rect, regions: readonly Rect[]): boolean {
  for (const region of regions) {
    if (shadowIntersectsRegion(rect, clip, region)) return true;
  }
  return false;
}

/** Whether any ancestor of `view` is in the failed set. */
function hasFailedAncestor(view: View, failed: ReadonlySet<View>): boolean {
  let cursor: View | null = view.parent;
  while (cursor !== null) {
    if (failed.has(cursor)) return true;
    cursor = cursor.parent;
  }
  return false;
}

/** Whether a timeline item belongs to a descendant of `root` (not `root`'s own shadow item). */
function belongsToSubtree(item: PaintItem, root: View): boolean {
  const subject = item.kind === 'view' ? item.view : item.caster;
  return subject !== root && isAncestor(root, subject);
}

interface SubtreeRepaintState {
  geometryChanged: boolean;
  failed: boolean;
}

/**
 * Replay a dirty root subtree like the original partial recompose: the root's own draw may move
 * descendant bounds (e.g. a scrolling viewport), so children are positioned from live bounds after
 * the parent draw. Cached origins/clips are updated in place while preserving paint order.
 */
function repaintSubtree(
  buffer: ScreenBuffer,
  view: View,
  absOrigin: Point,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  insideScope: boolean,
  logger: Logger,
  cache: Map<View, ComposeContext>,
  state: SubtreeRepaintState,
): void {
  if (!view.state.visible) return;
  const previous = cache.get(view);
  if (previous === undefined) {
    state.geometryChanged = true;
  } else if (
    previous.origin.x !== absOrigin.x ||
    previous.origin.y !== absOrigin.y ||
    previous.clip.x !== clip.x ||
    previous.clip.y !== clip.y ||
    previous.clip.width !== clip.width ||
    previous.clip.height !== clip.height
  ) {
    state.geometryChanged = true;
  }
  cache.set(view, { origin: absOrigin, clip, order: previous?.order ?? 0 });

  const nowInside = insideScope || view === reveal.scope;
  const revealHere = reveal.on && (reveal.scope === null || nowInside);
  if (!paintView(buffer, view, absOrigin, clip, theme, caps, revealHere, logger, null)) {
    state.failed = true;
    return;
  }
  if (view instanceof Group) {
    for (const child of view.children) {
      if (!child.state.visible) continue;
      const childOrigin: Point = { x: absOrigin.x + child.bounds.x, y: absOrigin.y + child.bounds.y };
      const childRect: Rect = {
        x: childOrigin.x,
        y: childOrigin.y,
        width: child.bounds.width,
        height: child.bounds.height,
      };
      if (child.castsShadow) drawDropShadow(buffer, childRect, clip, theme);
      repaintSubtree(
        buffer,
        child,
        childOrigin,
        intersect(clip, childRect),
        theme,
        caps,
        reveal,
        nowInside,
        logger,
        cache,
        state,
      );
    }
  }
}

/**
 * Replay only the timeline entries intersecting the dirty regions in paint order.
 *
 * @returns `ok` when the frame replayed cleanly, `draw-failed` when a draw threw during replay (the
 *   next dirty frame must full-compose), `geometry-changed` when a dirty subtree moved child bounds
 *   during draw (the next dirty frame must full-compose to refresh cached geometry),
 *   `boundary-crossing` when a width-2 write straddled a mask boundary (the caller must
 *   full-compose immediately), or `inconsistent` when cache/timeline geometry does not match (the
 *   caller must full-compose now).
 */
export function replayDirtyFrame(
  buffer: ScreenBuffer,
  dirtyRoots: readonly View[],
  cache: Map<View, ComposeContext>,
  timeline: readonly PaintItem[],
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  logger: Logger,
): ReplayResult {
  const roots: Array<{ view: View; ctx: ComposeContext }> = [];
  for (const view of dirtyRoots) {
    const ctx = cache.get(view);
    if (ctx !== undefined) roots.push({ view, ctx });
  }
  if (roots.length === 0) return 'ok';
  roots.sort((a, b) => a.ctx.order - b.ctx.order);
  for (const root of roots) {
    const item = timeline[root.ctx.order];
    if (item === undefined || item.kind !== 'view' || item.view !== root.view) return 'inconsistent';
  }

  const regions: Rect[] = [];
  const seen = new Set<string>();
  for (const root of roots) {
    const region = damageRegionFor(buffer, root.ctx.clip);
    if (region === null || region.width <= 0 || region.height <= 0) continue;
    const key = `${region.x},${region.y},${region.width},${region.height}`;
    if (seen.has(key)) continue;
    seen.add(key);
    regions.push(region);
  }

  const rootSet = new Set<View>(roots.map((root) => root.view));
  const failed = new Set<View>();
  let geometryChanged = false;
  let boundaryCrossed = false;
  const onBoundaryCross = (): void => {
    boundaryCrossed = true;
  };
  for (let index = 0; index < timeline.length; index += 1) {
    const item = timeline[index];
    if (item === undefined) continue;
    if (failed.size > 0) {
      const subject = item.kind === 'view' ? item.view : item.caster;
      if (hasFailedAncestor(subject, failed)) continue;
    }
    if (item.kind === 'view' && rootSet.has(item.view)) {
      const ctx = cache.get(item.view);
      if (ctx === undefined) continue;
      const insideScope = reveal.scope !== null && isAncestor(reveal.scope, item.view);
      const state: SubtreeRepaintState = { geometryChanged: false, failed: false };
      repaintSubtree(buffer, item.view, ctx.origin, ctx.clip, theme, caps, reveal, insideScope, logger, cache, state);
      if (state.failed) failed.add(item.view);
      if (state.geometryChanged) geometryChanged = true;
      let end = index + 1;
      while (end < timeline.length) {
        const next = timeline[end];
        if (next === undefined || !belongsToSubtree(next, item.view)) break;
        end += 1;
      }
      index = end - 1;
      continue;
    }
    if (item.kind === 'view') {
      const ctx = cache.get(item.view);
      if (ctx === undefined) continue;
      if (!viewIntersectsRegions(regions, ctx.clip)) continue;
      const insideScope = reveal.scope !== null && isAncestor(reveal.scope, item.view);
      const revealHere = reveal.on && (reveal.scope === null || insideScope);
      if (
        !paintView(buffer, item.view, ctx.origin, ctx.clip, theme, caps, revealHere, logger, regions, onBoundaryCross)
      ) {
        failed.add(item.view);
      }
    } else {
      if (!shadowIntersectsRegions(item.rect, item.clip, regions)) continue;
      drawDropShadow(buffer, item.rect, item.clip, theme, regions);
    }
  }
  if (boundaryCrossed) return 'boundary-crossing';
  if (failed.size > 0) return 'draw-failed';
  return geometryChanged ? 'geometry-changed' : 'ok';
}
