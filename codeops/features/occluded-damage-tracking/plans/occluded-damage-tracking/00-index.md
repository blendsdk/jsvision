# Occluded Damage Tracking Implementation Plan

> **Feature**: Replace the occluded-dirty full-tree compose fallback in `RenderRoot` with bounded paint-timeline replay and masked writes
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: gh:215
> **CodeOps Artifact Schema**: 1

## Overview

`RenderRoot` already keeps a per-view compose cache and repaints dirty subtrees without reflow, but
whenever a dirty view intersects a later-painted view (or its drop shadow), `anyOccluded()` forces a
whole-tree `fullCompose()`. Editing a background window or a partially covered control therefore
redraws every window and widget on every tick. This plan records a flat paint timeline during full
compose and, on a dirty frame, replays only the timeline items whose painted footprint intersects
the union of the dirty views' cached clips, in paint order. Replay keeps each item's original clip
for geometry/glyph decisions and applies a separate cell-write mask, so transparent/shrinking dirty
draws, shadows, overlays, partially clipped children, wide glyphs, and z-order render identically to
the full-compose path while non-intersecting views are not drawn. Rules, data shapes, and
cell-write semantics are owned by `03-01-occluded-damage.md`; test expectations are owned by
`07-testing-strategy.md`; decisions are in `00-ambiguity-register.md` (`AR-01`–`AR-12`).

## Minimum-Sufficient Baseline

**Original goal:** Deliver GitHub issue #215: editing a partly covered view must no longer force a
full-tree compose when a bounded dirty region needs repaint, while overlapping windows, shadows,
modal overlays, and partially clipped children render identically to the full-compose path and
existing tests, measurements, and frame budgets stay green.
**Smallest viable design:** Reuse `RenderRoot`'s existing compose cache, dirty-set, scheduler,
`DrawContext`, and full-compose fallbacks. Record view/shadow paint entries during the existing
compose walk, replay only intersecting entries with a separate write mask, and move the compose
helpers into one package-internal module to keep files under the size signal. No new packages,
dependencies, public API, or committed benchmark harness.
**Excluded machinery:** None — no new framework, dependency, generalized damage subsystem, or
committed performance gate.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 29 candidates · 1 residual limit · Effort: high/xhigh→inherited (fresh-context subagents; host reasoning effort inherited) · Independence: uniform-effort
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #215, current UI render-root/draw-context/overlay source, plan baseline commit `7f4f2ec96`

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Issue #215 scope, bounded-work meaning, dirty-view draw contract, dirty-shape matrix, modal overlays, shadow scope, docs/changelog | Runtime `castsShadow` mutation excluded per AR-07 | 6 (merged into AR-01, AR-02, AR-05, AR-07, AR-10) | Fresh-context read-only auditor; issue acceptance is sole product baseline | High |
| C2 | Behavior and edges | Wide glyphs/combining boundaries, shadow-only overlap, transparent catchers, multiple dirty roots, damage vs cached clip, dirty groups, throwing draws, reveal scope, end-to-end loop/app integration | None | 9 (merged into AR-02–AR-05, AR-07, AR-11) | All candidates addressed by A+ timeline replay and parity matrix | High |
| C3 | Technical and data | Masked replay semantics, damage-mask representation, paint-record contents, cache lifecycle, draw side effects/reentrancy, measurement path, module boundary, naming | Wall-clock CI stability is inherently environment-dependent; measurements are informational | 8 (merged into AR-02–AR-06, AR-08–AR-10) | Challenger recommended A+ whole-stack masked timeline replay | High |
| C4 | Risk and stakeholders | Frame-budget evidence, complexity/harness risk, security/wide-cell parity, render-root size, verification gate, stale docs/changelog | Full `yarn verify` remains CI-owned per AGENTS; local evidence uses scoped package checks + local gate | 6 (merged into AR-01, AR-06, AR-08–AR-10, AR-12) | No committed harness added; local serial `perf:check` is the timing evidence | High |

**Source note:** merged CV candidates from C1 (6), C2 (9), C3 (8), C4 (6) into AR-01–AR-12; residual limit is that wall-clock benchmark numbers are informational and vary by machine, so CI gates deterministic work counts instead.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Confirmed scope, delegated design decisions, and coverage map |
| 00 | [Index](00-index.md) | Overview and navigation |
| 01 | [Requirements](01-requirements.md) | Issue-derived requirements, scope, and acceptance criteria |
| 02 | [Current State](02-current-state.md) | Baseline analysis of the render pipeline and gaps |
| 03-01 | [Occluded Damage Tracking](03-01-occluded-damage.md) | Paint timeline, masked writes, replay algorithm, shadows, and cache contract |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases, test files, and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Specification-first task checklist |

## Quick Reference

No public API changes. Internal flow:

```ts
// Full compose records ordered paint entries (view draw + drop shadow, with clips).
// A dirty frame computes the union of dirty views' cached clips and replays only
// timeline entries intersecting that union, in paint order, through a write mask.
// Non-intersecting views are not drawn; existing full-compose triggers stay unchanged.
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Repaint algorithm | Ordered paint timeline + whole-stack masked replay of intersecting entries (AR-02) |
| Paint record/cache | Timeline records view + shadow clips/geometry; cache origin/order stays authoritative and unmodified by partial replay (AR-03) |
| Masked writes | Original clip for geometry/glyph/tiling decisions; separate cell-write mask mirrors `ScreenBuffer` sanitize/wide-pair/orphan/shadow semantics (AR-04) |
| Bounded work/draw contract | Dirty root draws once; each intersecting timeline item draws at most once; non-intersecting views skipped (AR-05) |
| Module boundary | Extract compose/timeline/replay to internal `view/compose.ts`; masked builder stays internal in `draw-context.ts` (AR-06) |
| Verification | Deterministic work/parity specs + recorded temporary before/after benchmark; existing `yarn perf:check` unchanged (AR-08, AR-09) |

## Specialist Agents

**None** — the capability-gap check found no project-specific specialist that a standing role would
close. Evidence: no `codeops/specialists/*.md` briefs exist; the repository quality profile already
routes standard `correctness-reviewer` and `performance-auditor` roles, which cover the renderer
correctness and hot-path review for this plan.

## Related Files

- `packages/ui/src/view/render-root.ts` (flush/dirty scheduling, cache, full-compose fallbacks)
- `packages/ui/src/view/compose.ts` (new package-internal compose walker, paint timeline, shadow painter, dirty replay)
- `packages/ui/src/view/draw-context.ts` (new internal masked context/write helpers; public signature unchanged)
- `packages/ui/test/occluded-damage.fixtures.ts` (new shared deterministic test fixtures/oracle helpers)
- `packages/ui/test/view.occluded-damage.spec.test.ts` (new specification oracle)
- `packages/ui/test/view.occluded-damage-overlays.spec.test.ts` (new overlay/modal/integration specification oracle)
- `packages/ui/test/view.occluded-damage-boundaries.spec.test.ts` (new wide-pair boundary and cell-work specification oracle)
- `packages/ui/test/view.occluded-damage.impl.test.ts` (new implementation/edge/security parity tests)
- `packages/docs-site/guide/writing-your-own-widget.md` (invalidation/repaint contract documentation)
- `CHANGELOG.md` (Unreleased entry)
- `codeops/features/occluded-damage-tracking/plans/occluded-damage-tracking/06-execution-evidence.md` (created during execution for measurements and verification)
