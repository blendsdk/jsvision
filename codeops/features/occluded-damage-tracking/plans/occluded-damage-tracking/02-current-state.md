# Current State: Occluded Damage Tracking

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `7f4f2ec96` (2026-12-17)
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `RenderRootImpl` keeps a `Map<View, ComposeContext>` (`origin`, `clip`, `order`) filled by
  `composeView()` during a full compose (`packages/ui/src/view/render-root.ts:147-263,554-572`). `order`
  is a depth-first paint index; `clip` is the view rect intersected with all ancestor clips.
- `flush()` snapshots/clears pending flags and dirty roots (`topmostDirty`), then:
  - reflow → `reflow()` + `fullCompose()`;
  - pending recompose → `fullCompose()`;
  - dirty frame → `anyOccluded(dirtyViews)` decides between `fullCompose()` and per-dirty-root
    `composeView()` partial repaint (`render-root.ts:486-543`).
- `anyOccluded()` returns true when any later-painted cached view outside the dirty subtree overlaps
  the dirty view's full bounds, expanding shadow casters by `SHADOW_MARGIN` (`render-root.ts:574-602`).
  It uses live bounds/expanded rectangles and ignores effective cached clips.
- Partial repaint calls `composeView()` with `counter = null` to preserve cached paint order; the
  dirty subtree draws through its cached origin/clip. A dirty view that overlaps any later-painted
  view (including a front window's shadow) therefore triggers full-tree compose.
- DrawContext (`packages/ui/src/view/draw-context.ts`) clips all writes to the view's clip rect:
  `putGlyph` drops a wide glyph that would straddle the clip edge; `fillRect`/`chromeFillRect` tile
  based on the clip-clamped region; `text` sanitizes and attaches zero-width marks; `shadow` mutates
  only cell colors; `ScreenBuffer.set` (`packages/core/src/engine/render/buffer.ts:186-240`) handles
  sanitization, wide lead/continuation pairs, and orphan repair.
- Drop shadows are painted by a parent Group loop before the caster child composes
  (`render-root.ts:235-262,170-192`), clipped to the parent's clip, in an L shape (+2 columns right,
  +1 row bottom). Modal dialogs (`dialog.ts:96-100`) and popup/menu frames (`dropdown/popup.ts:126-142`,
  `menu/controller.ts:182-189`) cast shadows; the shared app overlay is a full-viewport topmost group
  (`application.ts:440-444`) containing a transparent full-viewport `PopupCatcher` (`dropdown/popup.ts:102-110`).
- Full-compose triggers outside overlap: reflow (`invalidateLayout`, `setLayout`, resize, structural/
  visibility changes via `markRepaint` visible-XOR-cached) and `pendingRecompose`/`setTheme`/
  `setRevealAccelerators`/`setCaps` relayout paths.

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/ui/src/view/render-root.ts` | Render root lifecycle, flush, cache, full compose fallback, host-managed bytes | Replace `anyOccluded` full-compose fallback with dirty-frame timeline replay call; keep cache/flush/fallbacks; move compose helpers out |
| `packages/ui/src/view/compose.ts` (new, internal) | Compose walker, paint timeline, shadow painter, masked replay scheduler | New internal module; not re-exported from `view/index.ts` |
| `packages/ui/src/view/draw-context.ts` | Clipped DrawContext; sanitize/width/tiling/shadow writers | Add internal masked context builder and masked cell-write helpers while preserving public `makeDrawContext` behavior/signature |
| `packages/ui/test/view.occluded-damage*.spec.test.ts` (new) | Immutable specification oracles for parity, bounded work, overlays, integration | New spec files (ST-1–ST-12) |
| `packages/ui/test/view.occluded-damage.impl.test.ts` (new) | Implementation/edge/security parity tests | New impl tests |
| `packages/docs-site/guide/writing-your-own-widget.md` | Public `invalidate()`/repaint contract | Document bounded partial repaint/draw contract for overlapping views |
| `CHANGELOG.md` | Root Unreleased release notes | Add Unreleased entry describing bounded occluded-window repaint |

### Code Analysis

- `flush()` currently clears `dirty` before work (`render-root.ts:497-503`), so draw-time
  invalidations queue the next frame; this must remain true during timeline replay.
- `composeView()` sets cache before `draw()` and returns early on a throwing draw, skipping children
  (`render-root.ts:214-233`); descendants then have no cache entries. Timeline entries must only be
  recorded for visited items and replay must skip descendants of a failed ancestor.
- `makeDrawContext()` is publicly re-exported (`view/index.ts:20-22`); widening its signature would
  add public API/generated-doc surface. Mask support should stay package-internal.
- `render-root.ts` is 681 lines (under the 700 source-line assessment threshold, above the 200–500
  target); adding timeline/replay logic inline would cross the threshold and complicate review.
- `view.occlusion.impl.test.ts` (90 lines) covers ASCII bleed only; overlay, wide-glyph, shadow-only,
  multiple dirty root, and integration cases are missing.

## File-size verdicts

| Path | Lines | Verdict | Reason / AR |
|----|-----|-------|-------------|
| `packages/ui/src/view/render-root.ts` | 681 | keep-whole (under-threshold; no row recorded) | Planning `measure` reports `under-threshold` (source threshold 700). Implementation extracts compose/timeline/replay into new internal `view/compose.ts` so render-root shrinks and stays below the assessment signal. AR-06 |
| `packages/ui/src/view/draw-context.ts` | 303 | keep-whole (under-threshold; no row recorded) | Planning `measure` reports `under-threshold`; masked helpers stay internal and bounded. AR-06 |
| `packages/ui/test/render-pipeline.impl.test.ts` | 432 | not touched | Existing test above the 300-line test signal is intentionally left unmodified; new coverage goes in new focused spec/impl test files. |

## Gaps Identified

### Gap 1: Overlap forces full-tree compose
**Current Behavior:** Any dirty view intersecting a later-painted view or shadow triggers
`fullCompose()`, redrawing all windows/widgets every tick.
**Required Behavior:** Replay only paint operations intersecting dirty regions in paint order with
masked writes; unrelated views are not drawn. *(AR-02, AR-05)*
**Fix Required:** Record ordered paint entries during full compose and schedule dirty-frame replay
against the union of dirty-root cached clips. *(AR-02, AR-03)*

### Gap 2: No shadow/overlay/clip-aware repaint data
**Current Behavior:** `anyOccluded` approximates shadows with expanded live bounds; shadows are
parent-owned and not recorded; transparent full-viewport catchers look like occluders; cache clips
are not used for damage bounds.
**Required Behavior:** Paint timeline entries carry each view draw and shadow operation with its
full-compose clip/geometry; damage uses cached clips; shadow-only and overlay intersections replay
correctly. *(AR-03, AR-04, AR-07)*
**Fix Required:** Timeline records view/shadow items with parent clip and rect; exact shadow
footprint checks; mask never mutates cached clips. *(AR-03)*

### Gap 3: Masked write semantics are absent
**Current Behavior:** `DrawContext` writes directly to the buffer clipped to one rect; narrowing
clip would drop wide glyphs or change fill tiling at damage edges.
**Required Behavior:** Keep original clip for glyph/geometry decisions and restrict cell writes with
a separate mask that mirrors ScreenBuffer sanitize/wide-pair/orphan/tiling/shadow rules. *(AR-04,
AR-12)*
**Fix Required:** Add internal masked draw-context builder and masked cell write helpers.
*(AR-04)*

### Gap 4: Verification lacks parity and bounded-work coverage
**Current Behavior:** Existing occlusion test checks only ASCII bleed; no deterministic bounded-work
assertion, no overlay/modal integration coverage, no before/after multi-window measurement.
**Required Behavior:** New spec/impl tests compare buffers/serialized bytes with a full-compose
oracle across the dirty-shape matrix, assert draw participation, cover security/glyph edges, and
record before/after measurements without adding a committed timing harness. *(AR-07, AR-08, AR-09,
AR-12)*
**Fix Required:** Add new focused test files and execution evidence. *(AR-08, AR-09)*

## Dependencies

### Internal Dependencies

- `@jsvision/core` `ScreenBuffer` cell semantics/width mode and serializer byte output.
- `RenderRoot` cache/flush/host-managed lifecycle and `EventLoop`/`Application` overlay/caret wiring.
- `DrawContext` sanitization/width/tiling/shadow writers and `Group` child paint order.

### External Dependencies

- None added. Existing Vitest/TypeScript/Yarn toolchain only.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Masked cell writes drift from core ScreenBuffer semantics | Med | High | Mirror sanitize/wide-pair/orphan logic; parity tests compare all cell fields + serialized bytes across glyph/security cases (AR-04, AR-12) |
| Full-stack replay draws ancestors/background intersecting damage | High | Med | Bounded to intersecting clips; deterministic draw-count tests + fixture measurement; mask-bounded fill iteration (AR-02, AR-08) |
| Timeline/cache stale after exceptions/structure changes | Low | Med | Timeline rebuilt only on full compose; partial replay never mutates cache; failed ancestors skip descendants; structural/visibility changes force full compose (AR-03, AR-11) |
| `render-root.ts` crosses file-size threshold | Med | Med | Extract internal `view/compose.ts`; verify `codeops_file_size.py changed` at phase end (AR-06) |
| Wall-clock benchmark noise/machine variance | High | Low | Measurements are informational with fixture/command/revision; deterministic work counts are the CI gate (AR-08) |
