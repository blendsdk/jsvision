# Execution Evidence: Render Pipeline Performance

## Pre-change benchmark baseline

`yarn bench` (core `frame-bench.mjs`; compose+diff, single-cell, serialize-only only):

- compose+diff: median 3.363 ms, p95 4.377 ms
- single-cell: median 0.150 ms, p95 0.187 ms
- serialize-only: median 0.736 ms, p95 0.837 ms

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
