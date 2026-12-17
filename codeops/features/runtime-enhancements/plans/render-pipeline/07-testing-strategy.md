# Testing Strategy: Render Pipeline Performance

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

### Coverage Goals

| Code type | Target |
|---|---|
| Core serializer/buffer/host logic | 90% |
| UI render root/run wiring | 80% |
| Docs/glue | 60% |

- Tests state behavior; spec tests derive from RD-01 requirements and plan sections 03-01/03-02, never implementation.
- No new test harness or perf framework: reuse Vitest and existing `packages/core/bench/frame-bench.mjs`.
- Test slices: N/A — no test map/scoped command. Local fast gate `yarn verify:local` runs the commit-attribution check plus changed-file git diff/Prettier/ESLint (it does not run tests or typecheck); package build/typecheck/test/check:docs and docs/skill checks are explicit phase commands below; CI owns authoritative `yarn verify`.
- Phase 1 must capture exact pre-change serializer byte fixtures **before** changing serializer code; task 1.1.2 also records pre-change `yarn bench` medians (`yarn bench` covers only core compose+diff, single-cell diff, and serialize-only; UI/snapshot claims rely on structural tests and existing budgets).

## Specification Test Cases

### Core snapshots, serializer, host

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `ScreenBuffer.copyFrom` same-size targets; mutate source after copy; mismatched dimensions | Target cells match all five fields; target cell object identities stay unchanged; later source mutations do not affect target; mismatch throws `TuiError` with stable target/source dimensions in message **before** mutating target cells | RD-01 R1.6 / Plan AR-02, AR-03 |
| ST-2 | `clone()` of buffer with wide lead/continuation, styles, attrs; mutate either after | Deep independent copy; all fields preserved; source mutation never changes clone and vice versa; N new cell objects allocated once (no source cell aliasing) | RD-01 R1.6 / Plan AR-03 |
| ST-3 | `serialize(current, previous)` full/partial/wide-glyph/fallback/sync on-off/repeated-style cases with default encoder, plus checked-in exact expected byte strings captured from the pre-change baseline; malformed colors containing `\|`; custom `encodeStyle` | Output bytes exactly equal to the checked-in pre-change fixtures; malformed-color cache cases match baseline exactly (no cross-style SGR leakage); custom `encodeStyle` receives each run; public `rows()` is not called by `serialize` | RD-01 R1.7 / Plan AR-04 |
| ST-4 | `sanitize` safe text, tab/newline, ESC/OSC, C0/C1, astral/lone surrogate | Safe text returned unchanged (identity when no control code units); hostile inputs produce baseline-safe stripped text preserving existing tab/newline/lone-surrogate semantics | RD-01 R1.7 / Plan AR-04 |
| ST-5 | `Host.renderSerialized(buffer, bytes)` and `(buffer, bytes, trailer)` after `start()`; empty/no-trailer; before start/after stop; resume; later `render` | After ready: exactly `bytes+trailer` written verbatim in one write (trusted raw contract includes trailer); empty and no-trailer performs no write but records `lastBuffer`/clears baseline; `lastBuffer` resumes full paint; later `render` full-paints; no write or state change before start/after stop | RD-01 R1.2 / Plan AR-02, AR-05 |
| ST-6 | `Host.render(buffer, trailer)` standalone two frames including change; resize; mixed `renderSerialized`→`render` | First full frame, second damage-diff only; output/trailer semantics unchanged; `prev` reused via `copyFrom` with zero `clone()` after first frame and snapshot independence from caller mutations; dimension change allocates fresh baseline; mix after `renderSerialized` full-paints | RD-01 R1.8 / Plan AR-03 |
| ST-7 | `Host.effectiveCaps` after width-probe degradation/`JSVISION_ASCII`; mutation attempts | Effective caps reflect adapted glyph/unicode profile used by host; returned profile is deeply frozen and shared immutably with render root; mutation attempt throws or has no effect, never diverges host/render-root behavior | RD-01 R1.4 / Plan AR-02 |

### UI render root and application run

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-8 | `RenderRoot.flush()` with no pending work after a prior consumed frame; scheduled flush via `serialize()`; no-op tick via EventLoop in host-managed mode; unconsumed dirty host-managed flush followed by no-op flush; dirty-nonempty followed by dirty-empty flush; `peekPaintBytes`/`consumePaintBytes` with no pending bytes | No view `draw()`, no serializer call, no `copyFrom`/baseline commit, `serialize() === ''`; a no-op tick still fires `onFrame` once with live buffer, holds no frame, and produces caret-only output; `serialize()` forces pending scheduled flush; dirty flush replaces pending paint output (including `''`), no-op flush preserves it, `peekPaintBytes` reads earlier dirty bytes across a following no-op flush without commit, `consumePaintBytes` commits/clears only non-empty pending bytes, and empty consumption/peek returns `''` without `copyFrom`/commit/flag change | RD-01 R1.5 / Plan AR-03, AR-05 |
| ST-9 | `RenderRoot.setCaps(adaptedCaps)` same-reference/structurally equal vs changed; `resetFrame()` then flush; `enableHostFrameConsumption`/`mount`/`unmount`/`resize`/start baseline invalidation; unmount pending-bytes clearing | Equal caps is a no-op (no draw/serialize); changed caps invalidates baseline and full-recomposes, emitting full adapted output on next flush **without** needing `resetFrame()`; `resetFrame()` emits full frame for every cell without reflow/recompose/previous-buffer reallocation; neither method schedules a flush; lifecycle boundaries invalidate baseline without reallocating reusable buffer; unmount clears pending bytes and remount paints full | RD-01 R1.3, R1.4 / Plan AR-03 |
| ST-9 | `RenderRoot.setCaps(adaptedCaps)` same-reference/structurally equal vs changed; `resetFrame()` then flush; `enableHostFrameConsumption`/`mount`/`unmount`/`resize`/start baseline invalidation | Equal caps is a no-op (no draw/serialize); changed caps invalidates baseline and full-recomposes, emitting full adapted output on next flush **without** needing `resetFrame()`; `resetFrame()` emits full frame for every cell without reflow/recompose/previous-buffer reallocation; neither method schedules a flush; lifecycle boundaries invalidate baseline without reallocating reusable buffer | RD-01 R1.3, R1.4 / Plan AR-03 |
| ST-10 | `Application.run()` with fake streams: pre-start composition in standalone diff mode and gated during the async width-probe/queued mount window; host-managed mode enabled after `host.start()`; post-probe adapted caps; one steady-state tick, re-entrant composition scheduling, no-op tick, resize with `onResize` adjustments (two flushes) and no-op second flush, quit, suspend/resume | Startup consumption/caret gated; no frame writes before startup resolves; first host write is one full frame using post-probe effective caps; `peekPaintBytes` reads bytes and `consumePaintBytes` commits only after host accepts write; each steady-state frame invokes serializer once (module-wrapper spy) and writes once via `renderSerialized` with held paint bytes+caret; zero steady-state `clone()`/`copyFrom` on no-op; `onFrame` once per tick; resize emits full new-dimension frame (including onResize adjustments) once without losing first flush; re-entrant work not force-flushed inside `onFrame`; no-op tick fires `onFrame` once with live buffer, holds no frame, sends one caret-only write, no `copyFrom`/commit; resume repaints last buffer | RD-01 R1.1–R1.5 / Plan AR-05, AR-07 |
| ST-11 | Standalone default-mode render-root/custom host workflow (`mount`, `serialize`, `flush`, `unmount`) including a `view-demo`-like sequence (mount flush, bind-settle flush, change flush, `serialize()`) | Existing `serialize()`/`flush()`/`buffer()`/origin/theme/reveal behavior preserved; default mode commits baseline after each dirty flush so the change-only `serialize()` is a minimal diff; no-op serialization empty with no commit; host-managed consumption is not enabled for standalone callers | RD-01 R1.8 / Plan AR-03 |

## Test Categories

### Specification Tests

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/render-pipeline.spec.test.ts` | ST-1–ST-7 | Core buffer/serializer/host, exact byte fixtures |
| `packages/ui/test/render-pipeline.spec.test.ts` | ST-8–ST-11 | UI render root/run integration, resize/startup/no-op oracles |

### Implementation Tests

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/render-pipeline.impl.test.ts` | Dimension mismatch details/cell identity, default cache collision/call counts, custom encoder counts, row-access/`rows()` behavior, hostile sanitize, host readiness/mixed API, Host snapshot reuse, clone independence | High |
| `packages/ui/test/render-pipeline.impl.test.ts` | Resize/theme/reveal/partial repaint/no-op scheduler/caps edge cases, re-entrant composition, host not-ready, host-managed vs standalone baseline commit/dimension edge cases, empty consumption, host integration edges | High |

### End-to-End Tests

N/A — no new harness; host lifecycle/e2e suites and app-shell integration tests remain the
integration coverage.

## Test Data

- Fixed truecolor/16/256 capability profiles via `resolveCapabilities` overrides; adapted profiles via width probe/`JSVISION_ASCII`.
- 200×50 screen fixtures with styled text, wide glyph cells, shadows/boxes.
- Checked-in exact pre-change serializer byte fixtures (captured before Phase 1 serializer edits) covering ST-3 cases.
- Fake runtime/streams from existing core/UI host doubles for app-run and host tests.
- Existing `controls.caret.impl.test.ts` run() caret/resume cases updated to await startup settlement before synchronous assertions after callback gating; immutable spec tests unchanged.
- Deterministic test-only spies/wrappers on existing public seams: `draw()`, Host output chunks/writes, `ScreenBuffer.prototype.clone`, `copyFrom`, `rows`, and a Vitest module wrapper (`vi.mock` with `importActual` pattern) around `serialize` to count calls; default/custom encoder call counters for cache behavior. No production-only test hook required.

## Verification Checklist

- [ ] Exact pre-change byte fixtures captured before serializer implementation; ST cases defined with concrete input/output pairs and traceable sources
- [ ] Specification tests written and verified red before implementation
- [ ] Specification tests green after implementation without changing expectations; mechanism spies assert one serializer call per steady-state frame, zero steady-state clone, no rows copies in serialize, no-op skip with no `copyFrom`/commit; update `controls.caret.impl.test.ts` timing assertions to await startup settlement (implementation tests only)
- [ ] Implementation tests cover edge cases/internals
- [ ] Core build (`yarn workspace @jsvision/core build`) ran after Phase 1 and before Phase 2 UI commands; existing core/ui suites stay green
- [ ] Docs/JSDoc updated for named files (`testing-headlessly.md`, `system-overview.md`, RenderRoot/ScreenBuffer/Host JSDoc/examples), API/skill regenerated after final green edits, and checks pass (`yarn check:docs`, `yarn skill:check`, targeted docs-site `jsdoc-examples`/`testing-headlessly-guide`/`testing-headlessly-example` specs, `yarn docs:build`, `yarn docs:check`)
- [ ] Pre-change and post-change `yarn bench` medians recorded (stating core-only bench scope), existing perf budgets and `yarn perf:check` pass
- [ ] Phase package commands complete: core `build`/`typecheck`/`test`/`check:docs`, UI `typecheck`/`test`/`check:docs`, and `yarn verify:local` (commit-attribution check + changed-file lint/format only); CI runs authoritative `yarn verify`
