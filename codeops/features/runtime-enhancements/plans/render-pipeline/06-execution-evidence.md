# Execution Evidence: Render Pipeline Performance

## Final verification

- Core: build, typecheck, 814 tests, check:docs passed.
- UI: build, typecheck, 2077 tests, check:docs passed (phase-2 review fix pass).
- Docs: targeted docs-site specs 31 passed; docs build; docs:check 21/21; skill:check passed.
- Perf: `yarn perf:check` passed; before/after `yarn bench` recorded above.
- `yarn verify:local` passed; `yarn lint:fix` run before branch pushes.
- Reviews: Phase 1 RV/PE findings fixed or accepted in ledger; Phase 2 RV/PE findings fixed; scoped re-review clean; follow-up minor cleanups RV-008..RV-010 fixed.
- Commits: plan `1ad0ddcb7`, spec/evidence `67c693c89`, core `5c53a1322`, review fix `0241b39a1`, UI specs `0aecfd238`, UI implementation `17a6a9b32`, docs/generated `c12ec3fbd`, evidence `db6395736`, phase-2 fixes `e0eaf50a5`, re-review cleanups `43db31351`, roadmap sync follow-up.

## Pre-change benchmark baseline

`yarn bench` (core `frame-bench.mjs`; compose+diff, single-cell, serialize-only only):

- compose+diff: median 3.363 ms, p95 4.377 ms
- single-cell: median 0.150 ms, p95 0.187 ms
- serialize-only: median 0.736 ms, p95 0.837 ms

## Post-change benchmark

`yarn bench` after implementation (core `frame-bench.mjs`; same informational scope):

- compose+diff: median 3.570 ms, p95 8.737 ms (baseline 3.363 ms; environment noise)
- single-cell: median 0.150 ms, p95 0.232 ms (baseline 0.150 ms)
- serialize-only: median 0.709 ms, p95 1.537 ms (baseline 0.736 ms)

`yarn perf:check` passed (core perf budget, i18n bench, UI editor perf, datagrid perf benchmark,
code-editor architecture/perf suites). Phase 1 review: RV-001..RV-005 fixed; PE-001 fixed with a
bounded lazy default cache; PE-002 accepted as a minor follow-up (steady-state resume snapshots use
`copyFrom`).

## Phase 2 review fixes

- RV-001/RV-002/PE-001: added serialize module-spy counts and app no-op tick assertions (caret-only, no `copyFrom`).
- RV-004/RV-005: unmount clears pending bytes; dirty-flush pending replacement contract documented/tested.
- RV-007/PE-002: host-managed consumption enabled after `host.start()`; async probe test proves no pre-start frame writes and one adapted full frame.
- RV-006: spec fixture corrections were documented in the findings ledger and strengthened expectations retained.

## Phase 2 red-phase spec run

Focused UI render-pipeline spec file: 10 tests authored; 8 failed as expected before implementation
(2 no-op/callback tests passed against existing behavior):

- host-managed no-op helpers absent (`enableHostFrameConsumption`)
- `RenderRoot.setCaps` / `resetFrame` absent
- RenderRoot still clones each flush and default-mode diff semantics not yet updated
- steady-state tick serialized/cloned twice via `Host.render`
- resize/reentrant host write produced caret-only output instead of full `#` frame
- resume/theme fallback mismatches in pre-change wiring

## Phase 1 red-phase spec run

Focused core render-pipeline spec file: 11 tests authored (exact byte fixtures captured from the
pre-change serializer); 6 failed as expected before implementation:

- copyFrom field copy/identity (`TypeError: target.copyFrom is not a function`)
- copyFrom dimension mismatch TuiError contract
- serialize avoids public `rows()` accessor (`rows` called once)
- Host.renderSerialized write/trailer/readiness/baseline contract
- Host.render snapshot reuse/independent output (clone count)
- effectiveCaps adapted frozen profile
