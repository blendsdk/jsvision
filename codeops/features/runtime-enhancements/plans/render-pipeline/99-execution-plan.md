# Execution Plan: Render Pipeline Performance

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 11:23
> **Progress**: 13/13 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Implement RD-01 in two specification-first phases: core snapshot/serializer/host seams, then UI
render-root/run integration plus docs/generated surfaces and performance evidence.

**Update this document after each completed task via the CodeOps plan marker workflow.**

## Execution rule

Mark the active task `[~]` and `[x]` only after its stated verification using the CodeOps plan
marker tool; resume the first `[~]` or `[ ]`. Every phase follows spec tests → red → implement →
green → implementation tests → verify. Do not alter immutable spec expectations to match code.
`yarn verify:local` runs the commit-attribution check plus changed-file lint/format; each phase also runs its
package build/typecheck/test/check:docs and required docs/skill checks listed below.

## Phase summary

| Phase | Outcome | Tasks |
|---|---|---:|
| 1 | Core snapshot reuse, byte-identical serializer hot path, serialized host seam | 6 |
| 2 | UI single-owner frame path, deferred baseline commit, caps sync, docs/skill synchronization, verification | 7 |
|  | **Total** | **13** |

## Phase 1: Core frame, serializer hot path, and Host seam

> **Phase baseline tree**: 51dcb11e8299cf81869c96b2960748deaa3d7832
> **Reasoning**: high — allocation/lifecycle changes in shared rendering and host primitives
> **Expected modification set**: `packages/core/src/engine/render/` (`buffer.ts`, `serialize.ts`),
> `color/encode.ts`, `safety/sanitize.ts`, `host/host.ts`, `host/types.ts`, core specs/impl tests;
> public JSDoc lives in those source files (no new barrel exports required); no `event-loop.ts`
> changes in this plan

**Reference**: 03-01 · ST-1..ST-7 · Plan AR-01..AR-04

### Step 1.1: Specification tests and pre-change evidence

- [x] 1.1.1 `[spec-author]` Before any production edit, capture exact pre-change serializer byte ✅ (completed: 2026-12-17 10:48; core spec authored with exact pre-change fixtures)
  strings/fixtures from the current baseline, then add `packages/core/test/render-pipeline.spec.test.ts`
  covering ST-1–ST-7: `copyFrom` identity/values and `TuiError` mismatch with unchanged target,
  deep `clone`, exact byte-identical serialize with default/custom encoder (full/partial, wide
  glyph/fallback, sync on/off, repeated styles, malformed `|` colors), sanitize fast-path
  equivalence, `Host.renderSerialized` trusted write/trailer/readiness/baseline behavior,
  `Host.render` compatibility, frozen `effectiveCaps`, and `rows()` not called by serialize.
- [x] 1.1.2 Run focused core render-pipeline specs and record expected red failures before ✅ (completed: 2026-12-17 10:48; 6 expected red failures recorded; pre-change bench baseline captured)
  production changes; capture and record pre-change `yarn bench` medians (core compose+diff,
  single-cell, serialize-only only) before serializer edits.

### Step 1.2: Implementation

- [x] 1.2.1 Implement `ScreenBuffer.copyFrom` (`TuiError` on dimension mismatch before mutation), ✅ (completed: 2026-12-17 10:51; copyFrom/clone/row access implemented; focused core tests pass)
  single-pass allocation-free `clone`, and package-internal row access in
  `packages/core/src/engine/render/buffer.ts`; keep public `rows()` row-array shallow-copy/live-cell
  behavior unchanged; add JSDoc/examples on `copyFrom`.
- [x] 1.2.2 Implement per-call collision-free default-encoder SGR cache, custom-encoder bypass, ✅ (completed: 2026-12-17 10:51; exact fixtures and cache/sanitize tests pass)
  allocation-light encoding, and `sanitize` control-free fast path in `render/serialize.ts`,
  `color/encode.ts`, and `safety/sanitize.ts` while keeping exact pre-change bytes; keep public
  `styleKey` unchanged.
- [x] 1.2.3 Implement frozen `Host.effectiveCaps`, `Host.renderSerialized` (trusted raw ✅ (completed: 2026-12-17 10:51; host effectiveCaps/renderSerialized/reuse verified)
  bytes+trailer contract and `buffer`/`bytes` alignment documented), and reusable `prev` snapshot
  copy in `host/host.ts`, `host/types.ts` with complete JSDoc and examples.

### Step 1.3: Green, implementation tests, and verification

- [x] 1.3.1 Turn Phase 1 specs green; add `packages/core/test/render-pipeline.impl.test.ts` for ✅ (completed: 2026-12-17 10:51; core build/typecheck/812 tests/check:docs/verify:local pass)
  dimension errors, cell identity, default cache collision/call counts, custom encoder call counts,
  row access, hostile sanitize inputs, host readiness, Host snapshot reuse, and mixed
  render/serialized sequences. Run `yarn workspace @jsvision/core build`, core typecheck/test/check:docs,
  and `yarn verify:local`; the build is required before Phase 2 UI commands because UI consumes
  `@jsvision/core/dist`.

**Deliverable**: Core snapshot reuse, byte-identical serializer hot path, and additive serialized
host output seam.

**Verify**: `yarn workspace @jsvision/core build && yarn workspace @jsvision/core typecheck && yarn workspace @jsvision/core test && yarn workspace @jsvision/core check:docs && yarn verify:local`

## Phase 2: UI single-owner frame path, caps sync, docs, and closure

> **Phase baseline tree**: fe2a72bc144270fc9b1bb6b7c5038cb7f553b3ab
> **Reasoning**: high — app startup/frame ownership, caps adaptation, baseline commit, and public API docs
> **Prerequisite**: `yarn workspace @jsvision/core build` must have run after Phase 1 changes before UI
> specs/typecheck/tests (UI imports `@jsvision/core` through `packages/core/dist`).
> **Expected modification set**: `packages/ui/src/view/render-root.ts`,
> `packages/ui/src/app/run.ts`, UI tests including `packages/ui/test/controls.caret.impl.test.ts`
> startup-timing update, docs-site guide/reference files, `CHANGELOG.md`, docs-site/API/skill
> generated surfaces; no `view/types.ts`, barrel, or `event-loop.ts` changes; standalone
> `packages/examples/view-demo/main.ts` stays read-only compatibility evidence

**Reference**: 03-02 · ST-8..ST-11 · Plan AR-02, AR-03, AR-05, AR-06

### Step 2.1: Specification tests

- [x] 2.1.1 `[spec-author]` Add `packages/ui/test/render-pipeline.spec.test.ts` covering ST-8–ST-11: ✅ (completed: 2026-12-17 10:58; UI spec authored from ST-8..ST-11)
  host-managed no-op flush skip/serialize empty/no `copyFrom`/preserved unconsumed bytes,
  reusable committed snapshot, `setCaps` structural equality/no-op and baseline-invalidating full
  adapted output, `resetFrame` full frame without reflow/recompose/reallocation, startup
  gating/effective caps/full first paint, single steady-state serialize/write/caret, zero clone,
  resize full new-dimension frame with two flushes/no-op second flush, re-entrant schedule no
  nested flush, no-op tick `onFrame`/caret-only/no frame held, and standalone default-mode
  compatibility (including view-demo-like minimal diff).
- [x] 2.1.2 Run focused UI render-pipeline specs (after core build) and record expected red failures ✅ (completed: 2026-12-17 10:58; 8 expected red failures recorded)
  before production changes.

### Step 2.2: Implementation

- [x] 2.2.1 Implement reusable committed baseline (`previousFrame` + invalid flag), standalone ✅ (completed: 2026-12-17 11:02; RenderRoot host-managed mode/lifecycle controls/spec green)
  per-flush commit compatibility, package-internal
  `enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes` host-managed mode with
  baseline invalidation on enable/mount/unmount/resize/start and empty-consumption no-op, no-op
  flush skip preserving unconsumed bytes, non-scheduling structurally compared `setCaps`, and
  baseline-only `resetFrame` in `packages/ui/src/view/render-root.ts` with updated/new JSDoc
  examples; keep `event-loop.ts` unchanged.
- [x] 2.2.2 Wire `runApplication` host-managed consumption enablement, startup consumption gating ✅ (completed: 2026-12-17 11:02; runApplication gated startup and consume wiring; UI suite green)
  (composition allowed) with sync/first full frame using post-probe effective caps through
  `peekPaintBytes` + `host.renderSerialized`, `consumePaintBytes` after accepted write, `onFrame`
  non-flushing peek with no held frame on empty bytes, `onCaret` bytes+caret then consume/caret-only
  write, initial caret initialization, and teardown cleanup in `packages/ui/src/app/run.ts`.

### Step 2.3: Green, implementation tests, documentation, performance evidence, and final verification

- [x] 2.3.1 Turn Phase 2 specs green; add `packages/ui/test/render-pipeline.impl.test.ts` for ✅ (completed: 2026-12-17 11:12; UI build/typecheck/2063 tests + 18 render-pipeline tests/check:docs pass)
  resize/theme/reveal/partial repaint/no-op scheduler/caps/re-entrant/host-not-ready/host-managed
  vs standalone baseline/baseline-invalidation boundaries/peek-consume sequencing/empty-consumption
  edge cases; update `packages/ui/test/controls.caret.impl.test.ts` synchronous run-wiring
  assertions to await startup settlement (implementation tests only); run UI
  typecheck/test/check:docs.
- [x] 2.3.2 Update documentation and compatibility: `packages/docs-site/guide/testing-headlessly.md` ✅ (completed: 2026-12-17 11:12; docs/JSDoc/CHANGELOG/API/skill generated; docs tests/build/check and skill:check pass)
  (no-op flush/serialize and baseline consumption), `packages/docs-site/reference/architecture/system-overview.md`
  (RenderRoot owns UI baseline; Host writes pre-serialized frames), existing `RenderRoot.flush/serialize`
  JSDoc and new method JSDoc/examples in actual files; add `CHANGELOG.md` notes for trusted
  `bytes`+`trailer` contract and interface-implementer source compatibility. After final green
  edits, regenerate `yarn docs:api` and `yarn skill:api`, then run `yarn check:docs`,
  `yarn skill:check`, targeted docs-site tests
  (`yarn workspace @jsvision/docs-site vitest run --project unit test/jsdoc-examples.spec.test.ts test/testing-headlessly-guide.spec.test.ts test/testing-headlessly-example.spec.test.ts`),
  `yarn docs:build`, and `yarn docs:check`.
- [x] 2.3.3 Record after `yarn bench` medians (compare to 1.1.2 pre-change baseline; state ✅ (completed: 2026-12-17 11:23; after bench/perf:check and final phase verify all pass)
  core-only bench scope), run existing perf-budget/focused perf suites and `yarn perf:check`,
  then complete phase verification:
  `yarn workspace @jsvision/core build && yarn workspace @jsvision/core typecheck && yarn workspace @jsvision/core test && yarn workspace @jsvision/core check:docs && yarn workspace @jsvision/ui typecheck && yarn workspace @jsvision/ui test && yarn workspace @jsvision/ui check:docs && yarn workspace @jsvision/docs-site vitest run --project unit test/jsdoc-examples.spec.test.ts test/testing-headlessly-guide.spec.test.ts test/testing-headlessly-example.spec.test.ts && yarn docs:build && yarn docs:check && yarn check:docs && yarn skill:check && yarn verify:local`;
  review all changes and complete required quality review.

**Deliverable**: Single serialization/zero per-frame clone application path with host-managed
deferred baseline commit, adapted caps and startup gating, preserved standalone APIs, synchronized
docs/skill, compatibility notes, and measured performance evidence.

**Verify**: `yarn workspace @jsvision/core build && yarn workspace @jsvision/core typecheck && yarn workspace @jsvision/core test && yarn workspace @jsvision/core check:docs && yarn workspace @jsvision/ui typecheck && yarn workspace @jsvision/ui test && yarn workspace @jsvision/ui check:docs && yarn workspace @jsvision/docs-site vitest run --project unit test/jsdoc-examples.spec.test.ts test/testing-headlessly-guide.spec.test.ts test/testing-headlessly-example.spec.test.ts && yarn docs:build && yarn docs:check && yarn check:docs && yarn skill:check && yarn verify:local`

## Dependencies

```text
Phase 1 core seams
    ↓
yarn workspace @jsvision/core build  (update dist consumed by UI)
    ↓
Phase 2 UI integration + docs/closure
```

## Success Criteria

1. All 13 tasks completed in specification-first order with evidence; exact pre-change byte fixtures
   captured before serializer edits.
2. RD-01 acceptance criteria pass; existing serialization/host/UI tests remain green.
3. Changed-frame bytes are identical to pre-change fixtures; no-op frames emit empty bytes while
   callbacks fire with no `copyFrom`/commit and no held frame; app path serializes once and clones
   zero times per steady state; resize delivers the full new-dimension frame with `event-loop.ts`
   unchanged; startup first paint uses effective caps with gated callbacks; standalone
   `view-demo`/headless per-flush diff compatibility preserved.
4. `setCaps` structural equality no-op and baseline-invalidating adapted output; `resetFrame` full
   frame without reflow/recompose/reallocation; `effectiveCaps` frozen; `renderSerialized` trusted
   contract and compatibility documented/tested.
5. Public JSDoc/examples and named guides/reference updated; generated API/skill surfaces
   regenerated after final green edits and checks pass; pre/post bench evidence recorded; focused
   package checks, docs/skill checks, and `yarn verify:local` pass; CI owns authoritative `yarn verify`.
