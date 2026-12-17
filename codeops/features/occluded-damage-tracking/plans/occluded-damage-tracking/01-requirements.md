# Requirements: Occluded Damage Tracking

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [GitHub issue #215](https://github.com/blendsdk/jsvision/issues/215) — the owning issue contract
> **CodeOps Artifact Schema**: 1

## Issue sources

| Ref | External | Provenance |
|-----|----------|------------|
| gh:215 | no | Owner-filed framework performance issue; paraphrased (no verbatim issue body stored) |

## Feature Overview

Replace `RenderRoot`'s all-or-nothing occluded-dirty fallback with bounded, region/occlusion-aware
repainting while preserving exact full-compose output for overlapping windows, shadows, modal
overlays, and partially clipped children. Keep the existing full-compose fallbacks for reflow,
theme/reveal/caps/visibility changes.

## Functional Requirements

### Must Have

- **R1.1 — Bounded occluded repaint.** Editing a dirty view that intersects later-painted views or
  shadow footprints must not force a full-tree compose when the dirty region is bounded. Only paint
  entries whose painted footprint intersects the dirty regions (plus the dirty views themselves)
  are replayed; unrelated views are not drawn. *(AR-02, AR-05, AR-08)*
- **R1.2 — Exact full-compose visual parity.** For the dirty-shape matrix — overlapping windows,
  shadow-only overhang, nested shadow casters, modal dialogs, shared overlays with transparent
  full-viewport catchers, multiple dirty roots in any invalidation order, nested/partially clipped
  children, wide/ambiguous glyphs and combining marks at damage boundaries, and transparent or
  shrinking dirty draws — the composed buffer (all cell fields) and serialized bytes must match the
  full-compose path. *(AR-02–AR-04, AR-07, AR-12)*
- **R1.3 — Shadow and overlay preservation.** Drop-shadow overhang (painted by the parent before
  the caster), nested shadow casters, modal dialogs, and the shared app overlay/popup catcher remain
  visually correct and do not defeat bounded repaint when their clips intersect damage. *(AR-03,
  AR-04, AR-07)*
- **R1.4 — Cache, origin, reveal, and exception compatibility.** Cached origin/clip/order and
  `originOf()` remain intact across partial replay; accelerator reveal (unscoped/scoped) underlines
  the same cells as full compose; throwing `draw()` calls remain isolated and logged, skipping the
  failed view's subtree for that replay; reentrant invalidations still queue the next frame. *(AR-03,
  AR-05, AR-11)*
- **R1.5 — Existing fallbacks and specs remain green.** Reflow/layout invalidation, theme changes,
  reveal changes, caps changes, and visibility changes still force a full recompose. Existing
  render-pipeline, desktop, partial-repaint, scheduler, caret, and reveal specs remain green. *(AR-02,
  AR-07, AR-11)*
- **R1.6 — Bounded-work tests and measurements.** New tests cover overlap/z-order/shadow/overlay/
  clipping cases and prove bounded work with deterministic draw participation. Record before/after
  measurements for a multi-window desktop scenario and keep existing frame budgets green. *(AR-08,
  AR-09)*

### Should Have

- **R1.7 — Accurate documentation.** Update stale shipped comments/JSDoc that claim overlap forces
  a full recompose, document the partial-repaint invalidation/draw contract in the widget guide, and
  add the root `CHANGELOG.md` Unreleased entry. No public API/barrel changes or generated API/skill
  churn unless checks require it. *(AR-10)*

### Won't Have (Out of Scope)

- New runtime dependencies, packages, public barrel APIs, opacity/paint-participation APIs, test
  maps, or a committed render-root benchmark harness/timing gate.
- Runtime mutation semantics for `castsShadow`/`Desktop.shadow` (existing recompose requirement is
  unchanged).
- Changes to serializer byte format, layout, focus/hit-testing semantics, or unrelated packages.

## Technical Requirements

### Performance

- Dirty-frame work must not walk or draw non-intersecting view subtrees; deterministic tests assert
  draw participation and bounded counts; wall-clock measurements are recorded as informational
  evidence for a fixed fixture (AR-08). Existing `yarn perf:check` budgets remain green.

### Compatibility

- Existing public exports and `makeDrawContext` signature/behavior stay unchanged; `RenderRoot`
  lifecycle/flush/host-managed byte sequencing, `onFrame`/`onCaret`, and error logging stay
  compatible. Zero new runtime dependencies; NodeNext ESM `.js` imports; tests only in
  `packages/ui/test/`.

### Security

- Every masked text/fill/box write stays inside the existing `DrawContext`/`ScreenBuffer` sanitize
  and width-mode boundary; shadow styling only mutates cell colors; parity tests cover hostile
  ESC/OSC/C0 text and wide/ambiguous glyphs at clip/damage boundaries across truecolor and
  monochrome caps. No new input, logging, filesystem, network, or secret surface. *(AR-12)*

## Scope Decisions

| Decision | Options Considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Repaint algorithm | Timeline + mask replay; rect subtraction; subtree recompose; clipped full traversal; scratch composite | Timeline + whole-stack masked replay | Exact full-compose parity for transparent/shrinking views and shadows with bounded drawing | AR-02 |
| Paint records/cache | Extend cache only; sibling metadata; ordered paint timeline | Ordered view + shadow timeline alongside cache | Shadows are parent-owned and order-sensitive; cache stays authoritative geometry | AR-03 |
| Masked writes | Narrow clip; raw buffer mask; scratch buffer | Original clip + separate cell-write mask | Preserves glyph-drop/fill-phase/sanitize semantics | AR-04 |
| Bounded work | Deterministic work proofs + recorded one-off timing; committed timing gate | Deterministic specs + temporary benchmark evidence | Avoids flaky CI gate and unapproved support machinery | AR-08 |
| Verification | Scoped task command + local gate; full local verify | `yarn workspace @jsvision/ui test` task command, `yarn verify:local` gate, serial `yarn perf:check` | Matches AGENTS gate ladder and observed nonzero test count | AR-09 |
| Module boundary | Keep in render-root; extract internal module | Extract `view/compose.ts`, internal masked builder | Keeps files below size assessment threshold without public API change | AR-06 |

> **Traceability:** Every scope decision references the Ambiguity Register entry that resolved it.
> See `00-ambiguity-register.md`.

## Acceptance Criteria

1. Editing a partly covered view no longer forces a full-tree compose; deterministic tests prove
   non-intersecting views are not drawn and intersecting items draw at most once. *(R1.1, R1.6)*
2. Overlapping windows, shadows, modal overlays, transparent catchers, partially clipped children,
   multiple dirty roots, wide/combining glyph boundaries, and transparent/shrinking dirty draws
   match the full-compose oracle in buffer cells and serialized bytes. *(R1.2, R1.3)*
3. Existing render-pipeline/desktop/partial-repaint specs remain green; new spec and impl tests
   cover overlap/z-order/shadow/edge/security cases. *(R1.4, R1.5, R1.6)*
4. Before/after measurements for the documented multi-window desktop fixture are recorded in
   `06-execution-evidence.md`, and serial `yarn perf:check` stays green. *(R1.6)*
5. Stale shipped docs/guide/changelog are updated; focused UI `typecheck`/`check:docs`, full UI
   `test`, and `yarn verify:local` pass locally. *(R1.7)*
