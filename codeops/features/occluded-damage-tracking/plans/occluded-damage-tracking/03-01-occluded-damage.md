# Occluded Damage Tracking: Occluded Damage Tracking

> **Document**: 03-01-occluded-damage.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Replace the all-or-nothing `anyOccluded()` full-compose fallback with a paint-timeline replay of
only the paint operations that intersect dirty regions, in exact full-compose order. Writes are
restricted by a separate cell mask so each operation keeps its original clip for geometry, glyph,
and tiling decisions. The contract must reproduce full compose cell-for-cell for overlapping
windows, shadows, overlays, and clipped children while skipping non-intersecting views. *(AR-02–AR-05)*

## Architecture

### Current Architecture

- `RenderRootImpl` full compose walks the tree depth-first, records `{origin, clip, order}` in a
  per-view cache, paints each view through `makeDrawContext`, and paints a child's drop shadow from
  the parent loop before recursing into the child. `anyOccluded()` checks dirty view bounds against
  later-painted inserted/pre-order entries and their expanded shadow margins; true triggers
  `fullCompose()`. Partial repaint otherwise re-runs `composeView()` for each dirty root with its
  cached origin/clip. *(02-current-state.md)*
- `DrawContext` writes directly to `ScreenBuffer` through one clip rect; `ScreenBuffer` owns
  sanitization, width resolution, wide lead/continuation pairs, and orphan repair.

### Proposed Changes

1. **Internal compose module (`packages/ui/src/view/compose.ts`, not barrel-exported).**
   - Owns `ComposeContext`, `RevealState`, `PaintItem` types; the full-compose walker; shadow
     painting; masked item painting; dirty-region replay scheduling.
   - `render-root.ts` imports these helpers, keeps the cache/timeline fields, and calls them from
     `flush()`. Public `RenderRoot`/`View`/`Group` APIs are unchanged. *(AR-06)*
2. **Paint timeline recorded on full compose.**
   - `composeFull()` clears `cache` and `timeline`, then walks the root exactly as today (visible
     check, reveal scope, clipped context, try/catch isolation, Group children back-to-front, child
     shadow before child recursion).
   - On entering a visible view, assign `order = timeline.length`, store
     `cache.set(view, { origin, clip, order })`, and push a `view` item before calling `draw()`.
     A throwing `view.draw()` logs and returns without recursing, so descendants are not pushed.
   - Before recursing into a visible shadow-casting child, push a `shadow` item with the caster's
     absolute rect and the parent's clip, then paint the shadow. *(AR-03)*
3. **Dirty-frame replay.**
   - `flush()` keeps the existing snapshot/clear of reflow/recompose/full-frame flags and
     `dirty`; on the dirty branch it invokes `replayDirtyFrame()` instead of `anyOccluded()`.
   - Reflow, `pendingRecompose`, `setTheme`, `setRevealAccelerators`, `setCaps`, resize, and
     visibility/structural relayout paths still call full compose; no partial replay runs there.
     *(AR-02)*
4. **Internal masked DrawContext.**
   - `draw-context.ts` adds a package-internal masked builder used by compose replay; public
     `makeDrawContext` keeps its signature and calls the builder with no mask. *(AR-04, AR-06)*

## Data Structures and Signatures

All new symbols are package-internal except the unchanged public `makeDrawContext`.

```ts
// packages/ui/src/view/compose.ts
export type ComposeContext = { origin: Point; clip: Rect; order: number };
export type RevealState = { readonly on: boolean; readonly scope: View | null };

export type PaintItem =
  | { readonly kind: 'view'; readonly view: View }
  | {
      readonly kind: 'shadow';
      readonly caster: View;
      readonly rect: Rect; // caster absolute rect
      readonly clip: Rect; // caster parent's clip
    };

export type WriteMask = readonly Rect[]; // union of dirty regions; [] writes nothing

export function composeFull(
  root: View,
  buffer: ScreenBuffer,
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  logger: Logger,
  cache: Map<View, ComposeContext>,
  timeline: PaintItem[],
): boolean; // true when every visited draw() completed without throwing

/** Returns false only on cache/timeline inconsistency so the caller can full-compose. */
export type ReplayResult =
  | 'ok'
  | 'draw-failed'
  | 'geometry-changed'
  | 'boundary-crossing'
  | 'inconsistent';

export function replayDirtyFrame(
  buffer: ScreenBuffer,
  dirtyRoots: readonly View[],
  cache: Map<View, ComposeContext>,
  timeline: readonly PaintItem[],
  theme: Theme,
  caps: CapabilityProfile,
  reveal: RevealState,
  logger: Logger,
): ReplayResult;

export function isAncestor(ancestor: View, node: View): boolean;
export function drawDropShadow(
  buffer: ScreenBuffer,
  rect: Rect,
  clip: Rect,
  theme: Theme,
  mask?: WriteMask | null,
): void;
```

```ts
// packages/ui/src/view/draw-context.ts (internal, not re-exported from view/index.ts)
export type WriteMask = readonly Rect[];
export function makeMaskedDrawContext(
  buffer: ScreenBuffer,
  viewRect: Rect,
  clip: Rect,
  theme: Theme,
  caps: CapabilityProfile,
  revealAccelerators: boolean,
  mask: WriteMask | null,
): DrawContext;
```

`ComposeContext.order` is the timeline index of the view's `view` item (shadow items also occupy
indices, so it is unique and monotonic in paint order). Cache geometry remains the same as before:
`origin` is the view's absolute top-left and `clip` is the view rect intersected with all ancestor
clips.

## Full Compose and Timeline Recording

- Timeline order is full-compose paint order: a parent view's `view` item precedes its children's
  shadow/view items; each child's `shadow` item precedes that child's `view` item; children follow
  the `Group.children` array back-to-front; invisible views push nothing and paint nothing.
- The cache entry is written before `view.draw()` (preserving current origin exposure and throw
  behavior). `paintView()` catches `draw()` errors, logs `view`/`draw() threw` with
  `{ error: String(error) }`, and returns `false`; the caller skips that view's children and
  `composeFull()` returns `false` so the render root marks the timeline incomplete. A throwing
  parent's descendants have no cache/timeline entries; while the timeline is incomplete, every
  dirty flush calls `composeFull()` until a full compose completes without a throw. *(AR-14)*
- Reveal state for a view is `reveal.on && (reveal.scope === null || view === reveal.scope || insideScope)`,
  where `insideScope` is true when the view is the reveal scope or below it. Full compose threads the
  traversal flag; replay derives it with `isAncestor(reveal.scope, view)`.
- Shadow painting uses the exact existing L shape, clipped to the parent's `clip`:
  - right band: `{ x: rect.x + rect.width, y: rect.y + 1, width: 2, height: rect.height }`;
  - bottom band: `{ x: rect.x + 1, y: rect.y + rect.height, width: rect.width, height: 1 }`;
  - only cell colors (`fg`, `bg`, `attrs`) change; glyph and `width` are preserved.

## Dirty-Frame Replay Algorithm

Input: `dirtyRoots = topmostDirty(this.dirty)` (same function as today; drops dirty descendants
covered by a dirty ancestor), the current buffer, cache, timeline, theme, caps, reveal, logger.

1. **Roots and damage regions.**
   - Keep dirty roots that have a cache entry. If none, return `true` (nothing to paint; preserves
     the existing missing-cache skip behavior).
   - Verify each kept root has a matching `view` item in the timeline at `cache.order`; if a cached
     root cannot be located (inconsistent timeline), return `inconsistent` so `flush()` falls back
     to `fullCompose()`. The render root also calls `fullCompose()` directly when its
     cache/timeline/buffer synchronization flag is false (a prior full compose or replay draw
     threw). *(AR-14)*
   - Build `regions`: the unique cached `clip` rects of the kept dirty roots, in ascending
     `order`, only for positive-area clips (`width > 0 && height > 0`). For each clip, expand its
     left edge by one column when the live buffer has a crossing wide pair at that left boundary
     over the clip rows (cell `clip.x` is a width-0 continuation whose `clip.x-1` neighbor is a
     width-2 lead) and `clip.x - 1 >= 0`; expand its right edge by one column when cell
     `clip.x + clip.width - 1` is a width-2 lead whose `clip.x + clip.width` neighbor is a width-0
     continuation and that neighbor is in buffer bounds. Vertical bounds are unchanged. Without a
     crossing pair, the region stays exactly the cached clip so adjacent narrow siblings are not
     selected or drawn (preserving existing partial-repaint sibling expectations). A dirty root with
     a zero-area clip still replays its own `view` item (draw invocation contract) with an empty
     write mask. *(AR-13)*
2. **Single timeline scan in paint order.** Maintain `failed: Set<View>` and
   `rootSet = new Set(kept dirty roots)`. For each timeline item in index order:
   - **Failed-ancestor skip.** If `failed` is non-empty and any ancestor of the item's view (for a
     `view` item) or caster (for a `shadow` item) is in `failed`, skip the item. This mirrors full
     compose skipping a throwing view's subtree.
   - **Dirty-root view item (`item.view` in `rootSet`).**
     - Replay the dirty root recursively like the existing partial recompose: draw the root from its
       cached `origin`/`clip` with an unmasked context, then after its draw iterate visible children
       using their **live** bounds to compute each child's origin/clip (a group such as `Scroller`
       may reposition children in `draw()`), drawing child shadows before children as usual.
     - Update each visited view's cache entry in place, preserving its existing `order`; if any
       origin/clip differs from the previous cache entry (or a previously uncached descendant
       appears), set `geometryChanged`. Skip the following timeline items belonging to the dirty
       root's subtree span for this frame.
     - A zero-area dirty clip still replays the root item (draw invocation contract) with an empty
       mask concept because its draw context clip is empty. *(AR-05, AR-15)*
   - **Other view item.**
     - Read `ctx = cache.get(item.view)`; if absent, skip (an item from a previously throwing
       parent cannot occur in a consistent timeline; defensive).
     - Select the item when its cached clip intersects a damage region: `masks = regions.filter(r
       => intersect(ctx.clip, r) has positive area)`. Keep the unexpanded `ctx.clip` for drawing;
       when a crossing wide pair forced a region to include the adjacent column, the owner of that
       pair intersects the region through its painted inside cell. Skip when `masks` is empty.
     - Compute `insideScope = reveal.scope !== null && isAncestor(reveal.scope, item.view)` and call
       `paintView()` with the cached `ctx.origin`, `ctx.clip`, reveal state, and the selected
       regions as the write mask. Pass `mask = null` only for full compose; replay always passes a
       mask array. A width-2 write whose lead and continuation fall on opposite sides of the mask
       boundary invokes `onBoundaryCross`, setting a frame flag. If `paintView()` returns `false`
       (draw threw), add `item.view` to `failed`; the replay returns `draw-failed` at the end so
       the next dirty frame full-composes from a clean state (a previously failed view may paint
       cells outside the next frame's damage). *(AR-14)*
   - **Shadow item.**
     - `masks = regions.filter(r => shadowIntersects(item.rect, item.clip, r))`, where
       `shadowIntersects` checks the positive-area intersection of `r` with each of the two L bands
       clipped to `item.clip` (shadow styling mutates only target cells, with no orphan neighbor
       propagation).
     - Skip when `masks` is empty; otherwise call `drawDropShadow(current, item.rect, item.clip,
       theme, masks)`.
3. **Cache/timeline stability.** Clean items replay from cached geometry; only a dirty root's
   recursive subtree replay updates cache entries to live child bounds (preserving `order`) and
   reports `geometry-changed` when they moved, causing the next dirty frame to full-compose and
   rebuild the timeline. Timeline entries themselves are never mutated during replay. Stable-geometry
   partial frames leave `originOf()`, caret translation, and cache/timeline unchanged. *(AR-03,
   AR-15)*
4. **Union masks and ordering.** Every intersecting item replays once per frame with the list of
   regions it intersects, in timeline order. Replaying earlier and later items covers transparent
   or shrinking dirty draws and interleaved multiple dirty roots without special cases: for every
   cell inside a damage region, the full-compose paint sequence is replayed in order.
5. **Bounded work.** The scan performs only cached geometry intersection checks over the timeline
   (O(timeline) metadata bookkeeping); `draw()` is invoked only for items intersecting a damage
   region (plus zero-area dirty roots). Non-intersecting views and subtrees are not drawn and no
   cell writes touch them. Masked fills walk per-row mask intervals expanded by write/orphan reach
   (disjoint masks skip the gap between them), and masked glyphs/shadows reject or limit cells
   outside mask spans. No full-compose call occurs unless the timeline is incomplete/inconsistent
   or a boundary-crossing width-2 write requires immediate full compose. *(AR-02, AR-05, AR-08,
   AR-13)*

### Dirty-region and shadow intersection rules

- View intersection uses the cached `clip` (not raw `bounds`), so partially clipped or off-screen
  regions outside a view's effective clip do not mark unrelated items as intersecting. *(AR-03,
  AR-07)*
- Shadow intersection uses the exact L-shaped bands clipped to the parent clip, not an expanded
  `bounds` rectangle. Shadow-only overhang therefore triggers replay without touching cells outside
  the L, and shadows whose caster rect is outside damage still replay when their shadow overhang
  intersects damage. *(AR-03, AR-04)*

## Masked DrawContext Write Contract

Replay uses the item's original `clip` for all placement and geometry decisions and applies the
`WriteMask` only to cell mutations. `mask === null` means unmasked (public `makeDrawContext` and
full compose). With a mask array, a cell is writable only when it lies in at least one mask rect.

### Cell write primitive

Masked glyph writes mirror `ScreenBuffer.set` semantics (`buffer.ts:213-241`) while gating each cell
mutation by `maskContains(mask, x, y)`:

- Out-of-bounds coordinates are ignored.
- C0 controls and DEL become a width-1 space cell; width-0 clusters are no-ops; a width-2 glyph in
  the last buffer column clips to a width-1 space cell.
- `clearOrphan` behavior is preserved against the **live buffer** cells: before writing, if the
  existing cell at the target is a width-2 lead with a width-0 continuation, that continuation is
  blanked only if it is inside the mask; if the existing cell is a width-0 continuation whose lead is
  width 2, that lead is blanked only if it is inside the mask. Blanking keeps colors (`char=' '`,
  `width=1`). Orphan repair runs even when the primary glyph cell is outside the mask, so a write at
  the clip boundary can blank a masked neighbor; only masked cells are ever mutated. *(AR-04, AR-13)*
- Width-1/control write: run orphan repair at `(x,y)`, then write `char/fg/bg/attrs/width=1` when
  `(x,y)` is in the mask.
- Width-2 write: run orphan repair at `(x,y)` and `(x+1,y)`; write the lead (`char`, width 2) when
  `(x,y)` is in the mask and the continuation (`''`, width 0) when `(x+1,y)` is in the mask.
  Writing a lead whose continuation is outside the mask or a continuation whose lead is outside
  the mask never mutates the outside cell. This produces the same masked result as full compose
  restricted to the mask, including glyph pairs that straddle a damage edge.
- Style attrs default to `Attr.none` exactly as `ScreenBuffer.write`.

### Writer-specific rules

| Writer | Masked behavior |
|---|---|
| `text` / `putGlyph` | Clip placement checks stay identical (a width-2 cluster that exceeds the clip is dropped whole). Each covered glyph uses the masked cell write. `lastLeadX` is recorded only when the lead cell is inside the mask; a zero-width combining cluster appends only to a masked lead with non-empty `char`. Strings are still sanitized by `DrawContext`. |
| `fillRect` | Compute the normal region from the original clip, including width-2 tiling phase from `region.x` and the trailing-odd-column space rule from `region.width`; then write cells through the masked primitive. Iteration walks per-row mask intervals expanded by write/orphan reach (width-1 reach ±1 column; width-2 reach 2 columns left and 1 column right), merged per row, preserving clip-relative phase and write order; the gap between disjoint mask rects is skipped. |
| `chromeFillRect` / `chromeText` / `putChromeGlyph` | Width-1 chrome writes use the same masked cell primitive and clip rules; chrome glyph width stays one cell; glyphs whose row/column reach does not touch the mask are rejected before buffer access. |
| `box` | Composes the existing interior `fillRect`, border glyph writes, and centered title `text`; all inherit mask semantics. |
| `fill` | Delegates to `fillRect(0, 0, size.width, size.height, …)`. |
| `shadow` | Existing L-shaped darkening, gated by both clip and mask; masked shadows iterate only mask-rect row/column spans; mutates only `fg`/`bg`/`attrs`, preserving glyph and width. |
| `drawDropShadow` | Same L geometry as `drawDropShadow`/`shadow`; masked shadows darken only mask-rect spans clipped to `clip`; colors from `theme.shadow`. |

No masked path may emit raw control bytes: all text still passes through `sanitize()` in the
DrawContext writers, and direct cell mutation is limited to color styling on existing cells. *(AR-04,
AR-12)*

## Reveal, Exceptions, Reentrancy, and Host Integration

- **Reveal accelerators:** Replay computes each view's reveal state from `reveal.on`,
  `reveal.scope`, and ancestry, matching the full-compose traversal. Flag/scope changes still call
  `markRelayout()` → full compose. *(AR-11)*
- **Exceptions:** `paintView()` catches/logs per attempt and returns `false`; a failed view's
  subtree items are skipped for the remainder of that replay via `failed`. A throwing dirty root
  still logs once per attempted frame and does not corrupt cache/timeline. If a full compose or a
  replay draw throws, the render root marks cache/timeline/buffer synchronization false and dirty
  flushes stay on full compose until a clean full compose restores complete entries and a clean
  buffer. *(AR-03, AR-11, AR-14)*
- **Reentrancy:** `flush()` still clears `dirty` before composing; invalidations during replay are
  added to the next frame's dirty set and scheduled normally. Stable-geometry timeline/cache entries
  are not mutated during replay; dirty-root subtree cache updates trigger the next-frame refresh
  described in AR-15. *(AR-11, AR-15)*
- **Host-managed frame consumption / caret:** `flush()` still serializes `current` against the
  committed baseline and preserves `pendingPaintBytes`, `consumePaintBytes()`, `originOf()`, and
  `onFrame`/`onCaret` sequencing. *(AR-11)*

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Dirty view missing from cache (never composed/hidden) | Skip it as today; no full compose forced | AR-03 |
| Cached dirty root missing from timeline (inconsistent state) | `replayDirtyFrame` returns `inconsistent`; `flush()` runs `fullCompose()` | AR-02 |
| Full-compose `draw()` throws | Log once per attempt; skip that view's descendants; mark cache/timeline/buffer incomplete; keep full compose until a clean full compose | AR-11, AR-14 |
| Replay-time `draw()` throws | Log once per attempt; skip failed view's timeline descendants for that replay; siblings/later items continue; mark timeline incomplete so the next dirty frame full-composes (failed views may repaint outside future damage) | AR-11, AR-14 |
| Dirty root moves child bounds during draw | Recursively replay its subtree with live bounds, update cache order-preserving, return `geometry-changed` so the next dirty frame rebuilds timeline geometry | AR-15 |
| Masked width-2 write straddles a mask boundary | Mark `boundary-crossing`, return it so `flush()` immediately full-composes that frame (restoring both halves and all affected layers), next frame returns to bounded replay once pairs are intact | AR-13 |
| Mask cuts through a wide glyph lead/continuation or orphan repair | Original clip decides placement; masked cell write updates only masked cells, repairs orphans into masked neighbors even from a boundary write; dirty regions include the adjacent column only when a crossing wide pair exists (otherwise adjacent narrow siblings stay untouched) | AR-04, AR-13 |
| Combining mark after a masked-out base | Do not append; mask contains no base cell change | AR-04 |
| Shadow-only overlap or transparent full-viewport catcher | Replay exact shadow L bands / empty draw item masked to dirty regions; no full compose | AR-03, AR-07 |
| Runtime `castsShadow`/`Desktop.shadow` toggle | Outside this change; next full recompose refreshes timeline entries | AR-07 |

> **Traceability:** Every design and error-handling choice references the Ambiguity Register entry
> that resolved it. See `00-ambiguity-register.md`.

## Code Example

```ts
// Conceptual internal flow (no public API change):
// full compose
this.timelineComplete = composeFull(root, current, theme, caps, reveal, logger, cache, timeline);

// dirty flush (no reflow / pendingRecompose)
const dirtyRoots = topmostDirty(this.dirty);
if (dirtyRoots.length > 0) {
  if (!this.timelineComplete) {
    this.timelineComplete = composeFull(
      this.rootView!,
      this.current,
      this.theme,
      this.caps,
      reveal,
      this.logger,
      this.cache,
      this.timeline,
    );
  } else {
    const result = replayDirtyFrame(
      this.current,
      dirtyRoots,
      this.cache,
      this.timeline,
      this.theme,
      this.caps,
      reveal,
      this.logger,
    );
    if (result === 'inconsistent') {
      this.timelineComplete = composeFull(
        this.rootView!,
        this.current,
        this.theme,
        this.caps,
        reveal,
        this.logger,
        this.cache,
        this.timeline,
      );
    } else if (result === 'draw-failed' || result === 'geometry-changed') {
      this.timelineComplete = false;
    } else if (result === 'boundary-crossing') {
      this.fullCompose();
    }
  }
}
```

## Testing Requirements

Covered by `07-testing-strategy.md` ST-1–ST-12 and new spec/impl test files: full-compose oracle
buffer/serialized-byte parity across overlap/z-order/shadows/overlays/clipping/wide glyphs/hostile
text/transparent-shrinking draws, bounded draw participation, cache/origin/reveal/caret/baseline
preservation, exception isolation, fallback triggers, and security parity.
