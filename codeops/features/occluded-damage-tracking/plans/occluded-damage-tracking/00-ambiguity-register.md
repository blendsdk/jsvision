# Occluded Damage Tracking Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 15 items resolved
> **Last Updated**: 2026-12-17 16:30
> **Auto-design**: Active — root invocation ID `occluded-damage-tracking-2026-12-17`, policy version 1
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Options Presented | Resolution | Authority | Status |
|---|---|---|---|---|---|---|
| AR-01 | Scope / naming | Target issue, feature folder, and public-surface boundary | Feature folder + issue-built full plan / reuse runtime-enhancements / standalone task | Create nested feature `occluded-damage-tracking` with one issue-built full plan `occluded-damage-tracking` implementing `gh:215`; keep `Implements` limited to `gh:215`; no new packages, runtime dependencies, or public barrel API; update stale shipped JSDoc, widget/rendering guide contract, and root CHANGELOG entry | Issue #215 contract + repository nested convention | ✅ Resolved |
| AR-02 | Technical | How to repaint dirty views that intersect later-painted views and shadows without full-tree compose | A) timeline + write-mask replay; B) rectangle subtraction fragments; C) later-subtree masked recompose; D) clipped full-tree traversal; E) scratch-region composite | Record a flat paint timeline (every view draw and drop shadow in full-compose order). For a partial frame, compute the dirty-root cached clips (expanding a side by one column only when the live buffer has a wide glyph pair crossing that boundary, preserving adjacent clean siblings like the scheduler specs expect), and replay every timeline item whose cached clip intersects those regions, in timeline order, through a separate cell-write mask while keeping its original clip for glyph/geometry decisions. Earlier and later intersecting layers are replayed, so transparent or shrinking dirty views match full compose. Non-intersecting views are not drawn; the O(timeline) cached geometry scan remains as metadata bookkeeping. Existing full-compose triggers (reflow, theme/reveal/caps/visibility changes) stay unchanged | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-03 | Technical | Paint-record data and cache lifecycle for shadows, clipping, and exceptions | Extend per-view cache only / add sibling metadata / record ordered paint entries | Record ordered paint entries during full compose for view draws and drop shadows, with the cached absolute origin/clip/order used by hit-testing and `originOf`. Damage is each dirty root's cached clip (already intersected with ancestor clips); a separate write mask never narrows or overwrites the cache. Full compose is authoritative; partial replay does not mutate cache geometry/order. Shadow entries record the parent clip and exact shadow geometry; `castsShadow`/`Desktop.shadow` runtime mutation remains outside this change (requires the existing recompose path). Throwing draws keep existing isolation/logging and skip their subtree items during replay | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-04 | Technical | Cell-write semantics under a damage mask (wide glyphs, combining marks, shadows, tiling, sanitization) | Clip narrowed to damage / buffer-level mask / scratch buffer | Keep the view's normal clip for placement/tiling/glyph-drop decisions and apply a separate write mask at cell mutation. Masked writes replicate `ScreenBuffer` sanitization, wide-glyph lead/continuation pairs, orphan repair, combining-mark attachment to a visible lead inside the mask, `fillRect` clip-relative tiling phase, and in-place color-only shadow styling. Masked fills restrict iteration to the mask-bounded tile span while preserving phase. Bound the entire new path inside `DrawContext` so no write bypasses sanitization | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-05 | Behavioral | Does a dirty view still call `draw()` and how is bounded work defined? | A) preserve dirty draw invocation and redraw intersecting stack only; B) skip fully covered dirty draws | Preserve current widget contract: every dirty topmost view is drawn once per frame (its own clip), and each intersecting timeline item is drawn at most once per frame with the union damage mask. Clean views not in the dirty root's clip stack are not drawn. Transparent paint-free catchers/overlays remain cheap no-op items; no static opacity API is added | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-06 | Technical / decomposition | Module boundary and file-size path for the new logic | Keep in render-root / extract internal module | Extract the compose walker, paint timeline, shadow painter, and dirty-frame replay into package-internal `packages/ui/src/view/compose.ts` (not re-exported from the barrel); keep the masked context builder inside `draw-context.ts` without widening the public `makeDrawContext` signature. `render-root.ts` stays under the 700-line assessment signal; no new support framework, harness, or dependency | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-07 | Scope edges | Required dirty-shape and overlay matrix; runtime shadow flags | Inclusive issue-driven matrix / common opaque shapes only; include shadow-flag mutation / exclude | Require buffer-cell + serialized-byte equality against a full-compose oracle for overlapping windows, shadow-only overhang, nested shadow casters, modal dialogs, shared full-viewport popup/menu overlays (including transparent catchers), multiple dirty roots in either invalidation order, nested/partially clipped children, wide/ambiguous glyphs at damage edges, and transparent or shrinking dirty draws. Runtime `castsShadow` mutation is excluded from this change (existing behavior: flag changes are picked up on the next recompose) | Issue #215 acceptance criteria + AI — delegated by `--auto-design` | ✅ Resolved |
| AR-08 | Non-functional / verification | Bounded-work proof, measurement protocol, and whether a new perf gate is added | Deterministic work assertion + temporary benchmark evidence / committed timing gate | Add deterministic spec/impl assertions on draw counts and view participation in the normal Vitest suite. Record before/after measurements for a fixed multi-window desktop fixture (120×40 truecolor, 16 overlapping windows × 12 content views = 209 views, edit a covered background view) in `06-execution-evidence.md` using a temporary script under `$CODEOPS_TMPDIR`; no committed benchmark harness and no change to `scripts/check-performance.mjs` (avoids unapproved support machinery and flaky wall-clock CI gates). Run serial `yarn perf:check` to keep existing frame budgets green | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-09 | Verification | No test map; task and completion verification commands | Scoped task command + local gate / full local `yarn verify` | Use a validated scoped task command `yarn workspace @jsvision/ui test` (2129 tests observed during authoring), plus focused `typecheck`, `check:docs`, and serial `yarn perf:check`. `**Verify (gate)**` is `yarn verify:local`; run it at phase boundaries/plan completion. CI owns authoritative `yarn verify` per project guidance; no new test map is added | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-10 | Naming / documentation | Terminology and which docs/changelog/guide surfaces change | Keep "damage diff" for serialization; name compose state "paint timeline"/"dirty regions"/"write mask"/"occluder replay"; docs updates | Keep "damage diff" for serialized output. Use "paint timeline", "dirty region", "write mask", and "occluder replay" for composition. Update stale `render-root.ts` JSDoc/module comment, the widget-guide `invalidate()` contract paragraph, and the root `CHANGELOG.md` Unreleased entry. No public API/barrel change, so generated API/skill trees stay untouched unless checks say otherwise | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-11 | Behavioral / integration | Exception, reentrancy, origin/caret, and host-managed integration behavior | Preserve existing semantics / change baseline handling | Preserve existing semantics: catch and log each failing draw attempt, skip the failed view's timeline descendants for that replay, keep cache origin/order intact, let reentrant invalidations queue the next frame, preserve `originOf`/caret translation, host-managed pending bytes, and baseline commit. Add end-to-end modal/overlay/caret/baseline coverage through `EventLoop`/`createApplication` | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-12 | Security & compliance | Safety parity for the new masked write path | Route all text through existing draw boundary + parity oracles / rely on existing tests | Every masked text/fill/box write continues through the existing `DrawContext` sanitization and width-mode rules; only shadow styling mutates existing cells in place (preserving glyph/width). Add hostile ESC/OSC/C0 and wide/ambiguous-glyph parity tests comparing all cell fields and serialized bytes against full compose across truecolor and monochrome caps. No new input, network, filesystem, secret, or logging surface | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-13 | Technical / edge cases | Wide-pair and orphan repair at damage-mask edges (plan-review correction) | Expand damage/selection regions / fall back when wide pairs touch boundary / allow writes outside mask | For each positive-area dirty cached clip, expand a horizontal side by one column (clamped to buffer bounds) only when the live buffer currently has a wide glyph pair crossing that boundary over the clip rows (inside continuation/lead + outside counterpart). Select view items by exact cached-clip intersection with those regions; select shadow items by exact L-band intersection. Masked writes execute orphan repair against the live buffer even when the primary glyph cell is outside the mask, mutating only neighbor cells inside the mask; any width-2 write that straddles a mask boundary (one half masked, one outside) sets a boundary-crossing flag so replay returns `boundary-crossing` and the caller immediately full-composes that frame. Masked fills iterate per-row mask intervals expanded by write reach, and masked shadows/glyphs restrict iteration to mask spans. Add both-edge orphan/wide-pair parity, shrinking-reveal parity, and cell-work bound tests | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-14 | Technical / failure recovery | Timeline/buffer completeness after a draw exception (plan-review correction) | Force full compose until a clean full compose / lazily repair timeline entries | `composeFull()` returns whether every visited `draw()` succeeded; the render root marks cache/timeline/buffer synchronization false when any full-compose or replay draw throws and routes subsequent dirty flushes through full compose until a full compose completes cleanly. Within a failing frame, failed-ancestor skip still isolates the throwing subtree. Add recovery coverage after an initial full-compose throw and a replay-time throw | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-15 | Technical / integration | Dirty root subtrees that move descendant bounds during draw (e.g. `Scroller`, direct bounds-mutation tests) | Flat cached replay only / fallback all groups / recursive dirty-root subtree repaint | Dirty root view items replay recursively from the cached root origin/clip using live child bounds after the root draw (matching existing partial recompose), updating cache geometry with preserved order and skipping the subtree's cached timeline span for that frame. Any cached geometry change marks the replay `geometry-changed`, so the next dirty frame full-composes to rebuild timeline geometry; the current frame output remains exact. Add focused regression evidence via existing Scroller and view.render specs | AI — delegated by `--auto-design` | ✅ Resolved |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 29 candidates · 1 residual limit · Effort: high/xhigh→inherited (fresh-context subagents; host reasoning effort inherited) · Independence: uniform-effort
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #215, current UI render-root/draw-context/overlay source, plan baseline commit `7f4f2ec96`

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Issue #215 scope, bounded-work meaning, dirty-view draw contract, dirty-shape matrix, modal overlays, shadow scope, docs/changelog | Runtime `castsShadow` mutation excluded per AR-07 | 6 (merged into AR-01, AR-02, AR-05, AR-07, AR-10) | Fresh-context read-only auditor; issue acceptance is sole product baseline | High |
| C2 | Behavior and edges | Wide glyphs/combining boundaries, shadow-only overlap, transparent catchers, multiple dirty roots, damage vs cached clip, dirty groups, throwing draws, reveal scope, end-to-end loop/app integration | None | 9 (merged into AR-02–AR-05, AR-07, AR-11) | All candidates addressed by A+ timeline replay and parity matrix | High |
| C3 | Technical and data | Masked replay semantics, damage-mask representation, paint-record contents, cache lifecycle, draw side effects/reentrancy, measurement path, module boundary, naming | Wall-clock CI stability is inherently environment-dependent; measurements are informational | 8 (merged into AR-02–AR-06, AR-08–AR-10) | Challenger recommended A+ whole-stack masked timeline replay | High |
| C4 | Risk and stakeholders | Frame-budget evidence, complexity/harness risk, security/wide-cell parity, render-root size, verification gate, stale docs/changelog | Full `yarn verify` remains CI-owned per AGENTS; local evidence uses scoped package checks + local gate | 6 (merged into AR-01, AR-06, AR-08–AR-10, AR-12) | No committed harness added; local serial `perf:check` is the timing evidence | High |

**Source note:** merged CV candidates from C1 (6), C2 (9), C3 (8), C4 (6) into AR-01–AR-12; independent plan quality review added AR-13 (wide/orphan mask reach) and AR-14 (timeline completeness after full-compose throw); residual limit is that wall-clock benchmark numbers are informational and vary by machine, so CI gates deterministic work counts instead.

## Resolution notes

### AR-02 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Repaint algorithm and internal performance mechanism inside the confirmed issue scope; no public API or product behavior expansion.
- **Objective:** Avoid full-tree recompose for bounded dirty regions while rendering identically to the full-compose path for overlapping windows, shadows, overlays, and clipped children.
- **Decision:** Record ordered view and shadow paint entries during full compose. On a dirty frame, compute the union of dirty-root cached clips and replay every timeline item intersecting that union, in timeline order, using its original clip for geometry/glyph decisions and a separate write mask for cells. Replaying the complete intersecting stack (earlier and later items) also covers transparent or shrinking dirty views.
- **Evidence:** `render-root.ts:197-263` is the full compose walk; `render-root.ts:512-518` calls `fullCompose()` when `anyOccluded`; `draw-context.ts:137-147` drops wide glyphs against clip edges; `group.ts:70-74` shows backgroundless transparent groups; `popup.ts:102-110` is a transparent full-viewport catcher; `desktop.ts:114-117` fills the desktop pattern.
- **Rejected alternatives:** Rectangle-subtraction fragments assume opaque occluders and change wide-glyph/fill clipping; later-subtree masked recompose still draws non-intersecting descendants and complicates interleaved dirty roots; clipped full-tree traversal still calls every view's `draw()`; scratch-region compositing cannot reconstruct base layers without redrawing them and adds allocation.
- **Strongest counterargument:** Whole-stack replay redraws ancestor/background items intersecting damage (e.g., desktop fill and window frame) and masked writes are subtle around wide-glyph orphans. The implementation must preserve exact cell-mutation semantics and keep the replay bounded to intersecting items.
- **Confidence:** High — matches full-compose operation order and the independent challenger's recommendation.
- **Hardening:** Fresh-context blind challenger recommended Option A and refined it to whole-stack masked timeline replay (`Challenger: converged`); its transparency/shrink concern is resolved by replaying earlier and later intersecting items.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** A change to full-compose paint order/shadow ownership, a need for per-cell dirty masks or opacity metadata, or measurements showing replay cost still grows with non-intersecting views.

### AR-03 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Internal cache/paint-record data structure and lifecycle mechanism.
- **Objective:** Make paint order, shadow entries, effective clips, and geometry authoritative and safe across partial frames.
- **Decision:** Keep `cache` as the per-view geometry/order record; add a separate ordered `PaintItem[]` timeline containing view and shadow entries with their full-compose clips/geometry. Damage is each dirty root's cached clip. Partial replay never narrows cached clips/orders. Throwing draws preserve existing isolation and skip descendants. Runtime `castsShadow` toggles remain outside scope.
- **Evidence:** `render-root.ts:151,214-215,555-571` caches `{origin, clip, order}`; `render-root.ts:245-247` paints child shadows in the parent loop; `render-root.ts:587-596` already acknowledges shadows extend beyond caster rects; `view.ts:108` and `desktop.ts:94-97` expose mutable shadow flags without invalidation.
- **Rejected alternatives:** Reusing only per-view cache records loses property order between shadows and parent/child draws; deriving footprints from live bounds loses partially clipped extents and can be stale; nested mutation of cache clips would corrupt `originOf()` and later frames.
- **Strongest counterargument:** A second paint list duplicates some data and must stay synchronized with cache/tree structure. It is rebuilt only on full compose; structural/visibility changes already force full compose.
- **Confidence:** High — the timeline is built in the same traversal that updates the cache.
- **Hardening:** Coverage C2/C3 candidate review and challenger review both required explicit shadow entries and mask/cache separation (`Challenger: converged`).
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Shadows gain their own draw context/geometry or cache geometry can change without a full compose.

### AR-04 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Internal rendering mechanism preserving existing draw/sanitization/width behavior.
- **Objective:** Restrict repaint writes to dirty regions without altering placement, glyph widths, sanitization, or shadow styling.
- **Decision:** Keep each item's full-compose clip for geometry decisions; pass a write-mask rect list to a package-internal masked DrawContext builder. Masked cell writes mirror `ScreenBuffer` sanitization, wide lead/continuation pairs and orphan repair, combining-mark attachment only on masked leads, clip-relative fill tiling (bounded iteration preserving tile phase), and color-only shadow mutation.
- **Evidence:** `draw-context.ts:137-171` defines clip/glyph/combining behavior; `draw-context.ts:185-215` defines fill clipping/tiling; `buffer.ts:186-240` defines sanitization, wide-pair writes, and orphan repair; `draw-context.ts:269-289` mutates shadow colors only.
- **Rejected alternatives:** Narrowing `clip` changes drop/tiling behavior at damage edges; mutating raw buffer cells bypasses sanitization/width invariants; scratch buffers add allocation/copying and merge complexity.
- **Strongest counterargument:** Replicating `ScreenBuffer` cell-write semantics inside UI risks drift from core. Parity tests compare all cell fields and serialized bytes against full compose across wide glyphs, combining marks, hostile text, and shadow boundaries.
- **Confidence:** High — matches core cell invariants and is directly testable.
- **Hardening:** Coverage C2/C3/C4 review surfaced wide-glyph/mask boundary and security parity; design now uses original clip + separate mask and parity oracles (`Challenger: converged`).
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Core `ScreenBuffer` changes wide-cell or sanitize invariants, or DrawContext gains new mutating writers.

### AR-05 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Widget-facing repaint contract and bounded-work test observable within compatibility constraints.
- **Objective:** Keep existing draw-invocation expectations while proving dirty frames avoid unrelated view work.
- **Decision:** Every dirty topmost view draws once per frame; each intersecting timeline item draws at most once with the union damage mask. Views whose painted clip does not intersect the dirty union are skipped (not drawn). Paint-free transparent catchers/overlays stay cheap no-op items; no opacity API is added.
- **Evidence:** `render-root.ts:521-541` always composes dirty roots; `view.scheduler.spec.test.ts:47-78` expects bound view redrawn and clean siblings skipped; `popup.ts:102-110` intentionally paints nothing; `matrix-rain.ts:133-137` and `life-view.ts:105-106` guard repeated draws per frame.
- **Rejected alternatives:** Skipping fully covered dirty draws would change draw side effects and pause covered animations; adding an opacity/paint-participation API expands public surface beyond issue scope.
- **Strongest counterargument:** Clean intersecting occluders now draw when previously full compose also drew them, while clean non-intersecting views stay skipped; no new public contract is needed beyond documenting the existing partial-repaint behavior.
- **Confidence:** High — preserves current dirty draw semantics.
- **Hardening:** Coverage C1/C2/C3 findings reconciled; no divergence (`Challenger: converged`).
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Widget contract changes to forbid side effects in `draw()` or an explicit opacity/visibility optimization API is authorized.

### AR-06 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Internal module organization and file-size compliance; ordinary feature decomposition, not a new layer/dependency/harness.
- **Objective:** Keep render-root and draw-context maintainable while avoiding public API expansion.
- **Decision:** Add package-internal `view/compose.ts` for compose walk, timeline, shadow painting, and dirty replay; extend `draw-context.ts` with an internal masked builder while keeping public `makeDrawContext` signature unchanged. Do not export new names from the package barrel.
- **Evidence:** `render-root.ts` is 681 lines (under 700 assessment threshold, above 200–500 target); `view/index.ts` exports `makeDrawContext` publicly; `check-jsdoc.mjs` requires `@example` only for barrel values; the issue forbids new packages/public API.
- **Rejected alternatives:** Keeping all new logic in `render-root.ts` would cross the 700-line assessment threshold; exporting a new damage subsystem widens public API and triggers documentation/generated-surface churn.
- **Strongest counterargument:** Extracting existing walker code is a refactor beyond the minimal diff. It is a small behavior-preserving move that directly enables the feature without growing an oversized hot module.
- **Confidence:** High — internal extraction with unchanged public exports.
- **Hardening:** Coverage C3/C4 recommended extraction; no complexity escalation because no new support machinery/dependency is added.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** The module family grows into a general damage/repaint framework or requires public exports.

### AR-07 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design` (within issue #215's named scenarios).
- **Eligibility:** Test/behavior boundary interpretation of the issue acceptance criteria; no product scope expansion.
- **Objective:** Define the required dirty-shape matrix and keep shadow-flag mutation out of the feature.
- **Decision:** Required parity matrix includes overlapping windows, shadow-only overhang, nested shadows, modal dialogs, shared overlays with transparent catchers, multiple dirty roots in any invalidation order, nested/partially clipped children, wide/combining glyph boundaries, and transparent/shrinking dirty draws. Runtime `castsShadow` mutation is excluded.
- **Evidence:** Issue acceptance names overlapping windows, shadows, modal overlays, partially clipped children, "all dirty shapes"; `application.ts:442-444`, `popup.ts:102-110`, `menu/controller.ts:231-232` define overlays/catchers; `view.ts:108` has no shadow invalidation hook.
- **Rejected alternatives:** Handling only opaque common shapes leaves named scenarios unverified; adding shadow-flag invalidation semantics changes an unrelated API contract.
- **Strongest counterargument:** Covering transparent/shrinking draws broadens tests beyond typical desktop widgets. It comes from replaying the complete intersecting timeline and is what makes buffer equivalence exact.
- **Confidence:** High — directly grounded in issue text and source seams.
- **Hardening:** Coverage review and challenger both identified transparency/shrink and overlay-catcher cases (`Challenger: converged`).
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Issue scope adds dynamic shadow-flag repaint or a new overlay/paint model.

### AR-08 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Testing strategy and performance-engineering verification mechanism within existing project patterns.
- **Objective:** Prove bounded work deterministically and record reproducible before/after evidence without adding flaky CI infrastructure.
- **Decision:** Deterministic draw-count/work-participation assertions in new spec/impl tests; before/after timing measured against baseline `7f4f2ec96` (before capture recorded during planning before implementation edits; after capture on the implemented tree) with a temporary fixture script under `$CODEOPS_TMPDIR` and recorded in `06-execution-evidence.md` with viewport, caps, fixture, command, and revision; no new committed harness or `check-performance.mjs` change; run existing serial `yarn perf:check`.
- **Evidence:** `scripts/check-performance.mjs:6-24` pins existing budgets; `packages/examples/test/perf-gate.spec.test.ts:16-29` pins runner entries; `ADR-006` accepts informational performance evidence; `testing-headlessly.md:386,393-396` requires naming fixture/viewport/caps/revision for measurements and says draw counts need a documented contract.
- **Rejected alternatives:** Adding a committed RenderRoot wall-clock budget/harness changes the perf gate and pinned tests (unapproved support machinery) and is noisy under CI; relying only on wall-clock numbers cannot prove the bounded-work criterion on CI.
- **Strongest counterargument:** A durable benchmark script would make future reruns easier. The deterministic draw-count specs protect the contract in CI; the recorded scenario and numbers provide the requested one-off evidence without maintenance surface.
- **Confidence:** High — aligns with repository precedent and avoids complexity escalation.
- **Hardening:** Coverage C1/C3/C4 converged on deterministic work oracle + recorded informational measurement.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** The team authorizes a committed render-root perf gate/harness or wall-clock budgets become actionable in CI.

### AR-09 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Verification command selection within AGENTS.md's documented gate ladder.
- **Objective:** Give exec-plan a validated non-zero scoped task command while keeping the local/CI gate contract.
- **Decision:** `**Task verify**`: `yarn workspace @jsvision/ui test` (observed 2129 tests on 2026-12-17 during authoring). Task checks also run focused `yarn workspace @jsvision/ui typecheck`, `check:docs`, and serial `yarn perf:check`; `**Verify (gate)**` is `yarn verify:local`; CI owns full `yarn verify`. No test map added.
- **Evidence:** `AGENTS.md` names `yarn verify` authoritative/CI-owned, `yarn verify:local` normal local gate, and smallest package-local typecheck/test/check:docs commands; `codeops/codeops.json` has no test map; `scripts/verify-local.mjs` runs only changed-file formatting/lint.
- **Rejected alternatives:** Using full `yarn verify` at every task contradicts project guidance and is slow; relying only on `verify:local` would not execute tests; committing a test map is out of scope.
- **Strongest counterargument:** Full UI suite per task is slower than a focused list; it is the only stable validated package command available before the new spec file exists, and it protects existing UI regressions.
- **Confidence:** High — command ran green with a recorded nonzero test count.
- **Hardening:** Coverage C4 identified the gate split; resolution follows AGENTS.md and prior plan precedent.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** A test map is introduced or AGENTS.md changes the gate ladder.

### AR-10 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Internal naming and documentation accuracy changes; no product/API change.
- **Objective:** Use unambiguous vocabulary and keep consumer-facing docs truthful.
- **Decision:** Keep "damage diff" for serialized bytes; use "paint timeline", "dirty region", "write mask", and "occluder replay" for composition. Update the render-root module comment/interface JSDoc, the widget guide's invalidation contract paragraph, and the root CHANGELOG Unreleased entry. Leave generated API/skill trees alone since no public signature changes.
- **Evidence:** `render-root.ts:9-13` claims overlapping views force a full recompose; `writing-your-own-widget.md:257-266` defines `invalidate()` contract; `testing-headlessly.md:386` says draw-count assertions need a documented contract; root `CHANGELOG.md:10-46` has Unreleased; `render-root.ts` exports are public via `view/index.ts`.
- **Rejected alternatives:** Internal-only comments would leave shipped docs inaccurate; regenerating untouched generated API trees adds churn; renaming serialized "damage diff" breaks established terminology.
- **Strongest counterargument:** Updating a docs-site guide adds a cross-package diff. It documents the existing invalidation contract needed for draw-count tests and public module accuracy.
- **Confidence:** High — no public signatures change.
- **Hardening:** Coverage C1/C3/C4 identified stale documentation; resolution keeps generated surfaces untouched.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Public JSDoc signatures change or the guide's invalidation contract is reorganized.

### AR-11 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Failure/recovery and integration-preservation design; keeps existing behavior.
- **Objective:** Keep exceptions, reentrancy, caret/origin, and host-managed consumption working across partial replay.
- **Decision:** Preserve per-draw try/catch logging and subtree skip; failed-ancestor items are skipped in the rest of that replay; cache geometry/order stays intact; reentrant invalidations queue the next frame; `originOf`, caret, pending paint bytes, and baseline commits are unchanged. Add integration specs through `EventLoop`/`createApplication` for modal/popup overlap, caret persistence, and host-managed baseline sequencing.
- **Evidence:** `render-root.ts:228-233` isolates throws; `render-root.ts:486-552,604-612` handles flush/host-managed bytes; `event-loop.ts:586-610` emits caret from persisted origin; `render-pipeline.impl.test.ts:168-194` covers reentrancy; `application.ts:442-444` owns the shared overlay.
- **Rejected alternatives:** Resetting cache on any throw would force extra full frames and change existing error behavior; only standalone render-root coverage misses app overlay/caret/baseline seams.
- **Strongest counterargument:** Testing event-loop integration adds fixture complexity. It directly covers the issue's modal/overlay acceptance through the real host path.
- **Confidence:** High — extends existing mechanisms without changing contracts.
- **Hardening:** Coverage C2/C3 findings merged into preserved semantics plus focused integration specs.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Error logging contract changes or host-managed consumption moves outside RenderRoot.

### AR-15 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Preserve existing partial-recompose compatibility for stateful groups and live-bound tests within the confirmed renderer mechanism.
- **Objective:** Keep `Scroller`/manual-bounds partial repaint behavior green when a dirty group positions children during draw.
- **Decision:** Replay dirty root subtrees recursively from cached root origin/clip with live child bounds after root draw, preserve child cache order, skip their cached timeline span for the frame, and return `geometry-changed` when cache geometry differs so the next dirty frame full-composes fresh timeline geometry.
- **Evidence:** `scroller.ts:167-174` assigns child bounds in `draw()`; `packages/ui/test/scroller.spec.test.ts` and `packages/ui/test/view.render.spec.test.ts:45-56` rely on partial recompose using live child bounds; executing the flat replay broke those 4 tests.
- **Rejected alternatives:** Fallback full compose for every dirty group degrades normal group edits (e.g. window title); replaying flat cached descendants misses moved children; lazy timeline rebuild for moved subtrees risks order/clip inconsistencies.
- **Strongest counterargument:** Alternating recursive partial and full compose for geometry-mutating groups costs a full frame on the next dirty tick. Geometry-mutating draws are rare debug/scroller paths and correctness/existing-spec compatibility wins.
- **Confidence:** High — restores previous partial behavior while preserving bounded overlap replay for stable-geometry groups.
- **Hardening:** Verification caught the Scroller/view.render regressions; recursion plus next-frame refresh resolves both.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Timeline geometry becomes incrementally rebuildable or widgets stop mutating child bounds in draw.

### AR-13 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Technical correctness mechanism inside the confirmed mask/replay design; no product behavior change.
- **Objective:** Preserve exact full-compose output when wide glyphs or orphan repair cross a dirty-region boundary.
- **Decision:** Expand a dirty cached clip by one column on a side only when the live buffer has a wide glyph pair crossing that boundary over the clip rows; select view items by exact cached clip intersection with the resulting regions and shadows by exact L bands. Masked writes run orphan repair against live cells even when the primary write is outside the mask, mutating only masked neighbors; if a width-2 write straddles the mask boundary, signal `boundary-crossing` so render-root immediately full-composes that frame. Fill iteration walks per-row mask intervals expanded by reach; glyphs/shadows reject or restrict work outside mask spans.
- **Evidence:** `packages/core/src/engine/render/buffer.ts:190-199,229-240` (`clearOrphan` mutates adjacent cells regardless of clip), `packages/ui/src/view/draw-context.ts:141-146,199-215` (glyphs/tiling clipped by original clip), independent plan review PF-001.
- **Rejected alternatives:** Allowing writes outside the mask could overwrite later non-intersecting occluders; falling back on every wide boundary interaction degrades common Unicode UIs; narrowing clip drops glyphs; relying only on pre-replay crossing-pair detection misses a shrinking dirty view that reveals an earlier crossing wide glyph (now handled by the `boundary-crossing` fallback).
- **Strongest counterargument:** Expanded masks touch one extra column around damage; this is minimal and required for exact parity.
- **Confidence:** High — directly derived from core cell-set semantics and covered by boundary parity tests.
- **Hardening:** Independent plan review identified the divergence; expansion + live-buffer orphan repair resolves it.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Core changes `ScreenBuffer.set` neighbor mutation range, or a new writer can mutate cells more than one column away.

### AR-14 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Failure-recovery mechanism inside existing render-root error semantics.
- **Objective:** Ensure timeline replay never loses descendants that were skipped during an earlier full-compose throw.
- **Decision:** `composeFull()` tracks whether any draw threw and the render root records cache/timeline/buffer synchronization; any full-compose or replay throw marks it false, and dirty flushes call full compose until one completes without throws. Within the failing frame, replay-time throw handling uses failed-ancestor skip to preserve error isolation.
- **Evidence:** `render-root.ts:214-263` sets cache before draw and returns early on throw skipping children; independent plan review PF-002.
- **Rejected alternatives:** Lazily adding missing descendants during replay risks wrong order/geometry; ignoring missing descendants leaves stale frames after recovery.
- **Strongest counterargument:** A persistently throwing view forces full compose on every dirty frame; that is the safe fallback preserving existing isolation and correctness.
- **Confidence:** High — smallest safe recovery and easy to test.
- **Hardening:** Independent plan review identified the gap; completeness flag resolves it.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** Error handling changes to continue drawing children after a parent throw, or timeline entries become repairable incrementally.

### AR-12 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Security/rendering safety mechanism within existing sanitization boundary.
- **Objective:** Keep masked writes on the existing sanitization/width-correct boundary and prove parity.
- **Decision:** Route all masked text/fill/box writes through the existing DrawContext sanitization/width rules; only shadow colors mutate cells in place; add parity tests comparing all cell fields (`char`, `fg`, `bg`, `attrs`, `width`) and serialized bytes against full compose for hostile ESC/OSC/C0 text, wide/ambiguous glyphs at clip/damage boundaries, and truecolor/monochrome caps.
- **Evidence:** `draw-context.ts:7-9,149-171,269-289` is the sanitize/width/shadow boundary; `buffer.ts:213-240` handles controls and wide pairs; existing `view.occlusion.impl.test.ts` asserts only `.char` with ASCII.
- **Rejected alternatives:** Relying on existing non-overlap sanitize tests leaves masked writes unproven; bypassing DrawContext risks raw control bytes and half-glyphs.
- **Strongest counterargument:** Parity test matrices are verbose. They are bounded fixtures and directly guard the new write path.
- **Confidence:** High — no new input surface or secret flow is introduced.
- **Hardening:** Coverage C4 identified missing cell-field/hostile-input parity; resolved with explicit test requirements.
- **Policy version:** 1.
- **Root invocation ID:** `occluded-damage-tracking-2026-12-17`.
- **Reopen triggers:** New writers are added to DrawContext or sanitization moves out of core ScreenBuffer/DrawContext.
