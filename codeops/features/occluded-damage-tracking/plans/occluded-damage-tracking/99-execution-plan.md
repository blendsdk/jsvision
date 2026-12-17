# Execution Plan: Occluded Damage Tracking (Issue #215)

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 17:12
> **Progress**: 12/12 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Specification-first delivery of GitHub issue #215: replace the occluded-dirty full-tree compose
fallback in `RenderRoot` with paint-timeline replay and masked cell writes, preserving exact
full-compose output, existing fallbacks, and existing tests while adding parity/bounded-work tests,
documentation updates, and recorded measurements.

**🚨 Update this document after EACH completed task!**

---

## Implementation Phases

| Phase | Title | Tasks |
| ----- | ----- | ----- |
| 1 | Paint timeline replay and masked writes | 8 |
| 2 | Documentation, measurements, and final verification | 4 |

**Total: 12 tasks across 2 phases** (no fabricated hour estimates — scope is bounded by the
task-size criteria in [quality-checklist.md](quality-checklist.md))

> **⚠️ EXECUTION RULE — APPLIES TO EVERY AGENT EXECUTING THIS PLAN:**
>
> The task checkboxes in the phase sections below are the **single source of truth** for
> progress. Every task line appears exactly once in this document. The executing agent MUST:
>
> 1. **Record every transition with one call** —
>    `python3 "${CODEOPS_PLUGIN_ROOT}/scripts/codeops_plan.py" mark --plan <this plan's folder>
>    --task <id> --state implemented` on implementation (`[~]`), `--state done` on verify pass
>    (`[x]`), `--state blocked --note "<short reason>"` on a blocker (`[!]`). `mark` writes the
>    timestamped status suffix, refreshes the Progress header and Last Updated stamp (only `[x]`
>    counts as complete), and prints the progress bar — never batch or hand-edit updates (the one
>    exception: restoring a resolved `[!]` task to `[ ]` before it is implemented).
> 2. **Resume** by scanning the phase sections top-to-bottom: the first `[~]` task is resumed
>    first, else the first `[ ]` task. The plan lifecycle is `Ready`, `Executing`, `Done`, or
>    `Blocked`, derived from these markers.
>
> Failure to keep the marks current means progress is invisible after crashes, context resets, or
> session handoffs.

---

## Phase 1: Paint timeline replay and masked writes

> **Phase baseline tree**: 6c892907c1fb6e6014e66da53a919ea088f12eab
> **Lenses**: perf (hot-path renderer), correctness, maintainability, standards, api-surface
> **Reasoning**: xhigh — correctness-critical renderer change across paint order, shadows, masked cell writes, and wide-glyph invariants
> **Expected modification set**: `packages/ui/src/view/render-root.ts`, `packages/ui/src/view/compose.ts` (new), `packages/ui/src/view/draw-context.ts`, `packages/ui/test/occluded-damage.fixtures.ts` (new), `packages/ui/test/view.occluded-damage.spec.test.ts` (new), `packages/ui/test/view.occluded-damage-overlays.spec.test.ts` (new), `packages/ui/test/view.occluded-damage-boundaries.spec.test.ts` (new), `packages/ui/test/view.occluded-damage.impl.test.ts` (new), `codeops/file-size-decisions.md`

### Step 1.1: Specification tests (before implementation)

**Reference**: `03-01-occluded-damage.md` §Architecture/§Dirty-Frame Replay Algorithm/§Masked DrawContext Write Contract · `07-testing-strategy.md` ST-1–ST-12 · AR-02–AR-05, AR-07, AR-11, AR-12
**Objective**: Author the immutable specification oracles before any implementation change.

- [x] 1.1.1 `[spec-author]` Write `packages/ui/test/view.occluded-damage.spec.test.ts` (ST-1, ST-2, ST-3, ST-5, ST-6, ST-7, ST-9), `packages/ui/test/view.occluded-damage-overlays.spec.test.ts` (ST-4, ST-8, ST-10, ST-11, ST-12), and `packages/ui/test/view.occluded-damage-boundaries.spec.test.ts` (ST-1/ST-6 boundary + cell-work cases) from the 07 ST-cases. (gh:215) ✅ (completed: 2026-12-17 16:39; spec tests authored; UI typecheck passed)
- [x] 1.1.2 Run the two new spec files and record expected red failures before implementation. (gh:215) ✅ (completed: 2026-12-17 16:39; red: 11 failed, 2 passed (baseline fallback/wide-orphan))

### Step 1.2: Implementation

**Reference**: `03-01-occluded-damage.md` §Data Structures and Signatures/§Full Compose and Timeline Recording/§Dirty-Frame Replay Algorithm/§Masked DrawContext Write Contract · AR-02–AR-06
**Objective**: Implement the internal timeline/mask replay behind the existing public surface.

- [x] 1.2.1 Extract the compose walker, paint timeline recording, shadow painter, and dirty-frame replay into package-internal `packages/ui/src/view/compose.ts`; keep `render-root.ts` public APIs, cache, scheduler, and full-compose fallbacks. (gh:215) ✅ (completed: 2026-12-17 16:51; verified with UI 360 files/2150 tests)
- [x] 1.2.2 Add the internal masked DrawContext builder and masked cell-write/fill/shadow helpers in `packages/ui/src/view/draw-context.ts`, preserving public `makeDrawContext` signature and ScreenBuffer sanitize/width/orphan/tiling/shadow semantics. (gh:215) ✅ (completed: 2026-12-17 16:51; verified with UI 360 files/2150 tests)
- [x] 1.2.3 Wire whole-stack timeline replay into `RenderRoot.flush()`'s dirty branch, remove `anyOccluded()`, track timeline completeness after a full-compose throw, and preserve cache/origin/order, reveal scope, exception isolation, reentrancy, and host-managed byte behavior. (gh:215) ✅ (completed: 2026-12-17 16:51; verified with UI 360 files/2150 tests)

### Step 1.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` §Implementation Tests/§Verification Checklist · AR-08, AR-09
**Objective**: Turn spec oracles green, add edge/security implementation coverage, and run focused checks.

- [x] 1.3.1 Turn all specification tests green by fixing the implementation only; never edit spec expectations to match behavior. (gh:215) ✅ (completed: 2026-12-17 16:45; focused 9 files / 48 tests green)
- [x] 1.3.2 Add `packages/ui/test/view.occluded-damage.impl.test.ts` covering timeline/shadow order, union masks, masked wide/combining/orphan/fill-phase semantics (including both damage-edge orphan directions), cache/order preservation, failed-ancestor skip, full-compose throw recovery, zero-clip dirty draw, reentrant scheduling, and hostile-text parity. (gh:215) ✅ (completed: 2026-12-17 16:45; focused 9 files / 48 tests green)
- [x] 1.3.3 Run `yarn workspace @jsvision/ui test`, `yarn workspace @jsvision/ui typecheck`, `yarn workspace @jsvision/ui check:docs`, and `yarn verify:local`; record results. (gh:215) ✅ (completed: 2026-12-17 16:51; UI 360 files/2150 tests, typecheck, check:docs, verify:local green)

**Deliverables**:
- Internal `view/compose.ts` + masked `draw-context.ts` helpers wired into `render-root.ts`
- New spec and impl tests green; existing render-pipeline/desktop/partial-repaint specs green
- File-size check recorded (render-root/compose/draw-context below assessment signal)

**Test slices**: occluded-damage-spec, occluded-damage-impl, existing UI unit suite
**Task verify**: `yarn workspace @jsvision/ui test` — 2129 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Phase 2: Documentation, measurements, and final verification

> **Phase baseline tree**: _(recorded by exec-plan at phase start)_
> **Lenses**: maintainability, standards, correctness
> **Reasoning**: high — documentation accuracy, measurement evidence, and final verification across the changed renderer
> **Expected modification set**: `packages/ui/src/view/render-root.ts` (JSDoc), `packages/docs-site/guide/writing-your-own-widget.md`, `CHANGELOG.md`, `codeops/features/occluded-damage-tracking/plans/occluded-damage-tracking/06-execution-evidence.md`, `codeops/file-size-decisions.md`

### Step 2.1: Documentation and evidence

**Reference**: AR-08, AR-10, AR-12
**Objective**: Update stale shipped docs/changelog, record before/after measurements, and run final gates.

- [x] 2.1.1 Update stale `render-root.ts` module/interface JSDoc, the widget-guide `invalidate()`/partial-repaint contract paragraph, and the root `CHANGELOG.md` Unreleased entry; run `yarn workspace @jsvision/ui check:docs` and the focused docs-site guide tests (`test/writing-your-own-widget-guide.spec.test.ts`, `test/writing-your-own-widget-guide.impl.test.ts`) and docs-site typecheck. (gh:215) ✅ (completed: 2026-12-17 17:03; docs/guide/changelog checks and before/after evidence recorded)
- [x] 2.1.2 Run the multi-window desktop benchmark per AR-08 (120×40 truecolor, 16 overlapping windows × 12 content views = 209 views, covered background edit; temporary script under `$CODEOPS_TMPDIR`); use the before capture already recorded on baseline `7f4f2ec96` before implementation edits and the after capture on the implemented tree; record viewport/caps/fixture/command/revision/numbers and cleanup in `06-execution-evidence.md`, delete the temporary script, and run serial `yarn perf:check`. (gh:215) ✅ (completed: 2026-12-17 17:03; docs/guide/changelog checks and before/after evidence recorded)
- [x] 2.1.3 Run final `yarn workspace @jsvision/ui test`, `yarn workspace @jsvision/ui typecheck`, `yarn workspace @jsvision/ui check:docs`, and `yarn verify:local`; review the diff for dead code, unintended public API changes, and CodeOps-ID comment leaks; record final evidence. (gh:215) ✅ (completed: 2026-12-17 17:12; final UI 361 files/2153 tests, typecheck, check:docs, docs-site 146/1800, verify:local green)
- [x] 2.1.4 Fix CI: @jsvision/docs-site#test — compile shipped JSDoc examples after CI red on the pushed code SHA; rerun docs-site jsdoc-examples/unit checks and verify:local. (gh:215) ✅ (completed: 2026-12-17 17:07; docs-site jsdoc 12/12, unit 146/1800, check:docs, verify:local)

**Deliverables**:
- Updated renderer module docs, widget guide contract, and root Unreleased changelog
- `06-execution-evidence.md` with before/after measurements, red/green evidence, and verification results
- Final local gates green; temporary artifacts cleaned up

**Test slices**: ui-release, serial perf budgets
**Task verify**: `yarn workspace @jsvision/ui test`
**Verify (gate)**: `yarn verify:local`

---

## Dependencies

```
Phase 1 (spec tests -> implementation -> green/impl tests)
    ↓
Phase 2 (docs -> measurements -> final verification)
```

---

## Success Criteria

**Feature is complete when:**

1. ✅ All phases completed
2. ✅ All verification passing (focused UI tests/typecheck/check:docs, serial `yarn perf:check`, `yarn verify:local`; CI owns authoritative `yarn verify`)
3. ✅ No warnings/errors
4. ✅ No dead code — `anyOccluded` and superseded helpers removed; no unused exports/imports
5. ✅ Security hardened — masked writes stay on the sanitize/width boundary; hostile/wide-glyph parity tests pass
6. ✅ Documentation updated — stale renderer JSDoc, widget guide invalidation contract, root CHANGELOG
7. ✅ Code reviewed — correctness and performance review evidence recorded in findings ledger/evidence
8. ✅ Issue #215 acceptance criteria evidenced (bounded work, full-compose parity, before/after measurements, existing frame budgets)
