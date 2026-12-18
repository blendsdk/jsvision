# Review Findings Ledger: Render Pipeline Performance

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MINOR | host/host.ts | fixed |
| RV-002 | 1 | MINOR | tests/render-pipeline | fixed |
| RV-003 | 1 | MINOR | tests/render-pipeline | fixed |
| RV-004 | 1 | MINOR | tests/render-pipeline | fixed |
| RV-005 | 1 | MINOR | tests/render-pipeline | fixed |
| PE-001 | 1 | MAJOR | render/serialize.ts | fixed |
| PE-002 | 1 | MINOR | render/buffer.ts | accepted |
| RV-001 | 2 | MAJOR | tests/render-pipeline | fixed |
| RV-002 | 2 | MAJOR | app/run.ts | fixed |
| RV-003 | 2 | MINOR | tests/render-pipeline | fixed |
| RV-004 | 2 | MINOR | view/render-root.ts | fixed |
| RV-005 | 2 | MINOR | docs/render-pipeline | fixed |
| RV-006 | 2 | MINOR | tests/render-pipeline | accepted |
| RV-007 | 2 | MINOR | tests/render-pipeline | fixed |
| PE-001 | 2 | MINOR | tests/render-pipeline | fixed |
| PE-002 | 2 | MINOR | app/run.ts | fixed |
| RV-008 | 2 | MINOR | view/render-root.ts | fixed |
| RV-009 | 2 | MINOR | docs/render-pipeline | fixed |
| RV-010 | 2 | MINOR | tests/render-pipeline | fixed |

## Notes

- Phase 1 review: RV-001 fixed by clone-freezing unfrozen or shallow-frozen profiles without mutating caller state. RV-002–RV-005 fixed with explicit empty-state, default-cache count, dimension-change baseline, and raw escape-byte assertions. PE-001 fixed with lazy bounded default-encoder cache (lazy `Map`, 32-miss cutoff) and a repeated-style call-count test. PE-002 (clone still default-fills then overwrites cells) accepted as a minor follow-up because steady-state snapshots use `copyFrom`; cells are allocated once.
- Phase 2 review: RV-001/RV-002 fixed with serializer-call spies and an app-run no-op tick caret-only/no-copyFrom test. RV-003 fixed with a reveal recompose test and explicit empty-diff assertions. RV-004 fixed by clearing pending paint bytes on unmount plus remount full-frame test. RV-005 fixed by aligning plan/JSDoc pending-flush replacement semantics and adding a dirty-nonempty→dirty-empty test. RV-006 records that the UI spec fixtures were corrected during implementation for test-authoring mistakes (content change needed for diff assertions, layout width, theme background), with strengthened expectations retained. RV-007 fixed with an async width-probe startup test asserting zero pre-start frame writes and one adapted full frame. PE-001 fixed with the serializer call-count spy suite. PE-002 fixed by enabling host-managed consumption only after `host.start()` resolves, keeping pre-start probe-window paints in standalone diff mode; plan/AR updated as runtime AR-07.
- Phase 2 re-review: accepted runtime fixes verified clean; RV-008 (helper JSDoc alignment), RV-009 (duplicate ST-9 row removal), and RV-010 (probe test now mutates a bound signal and proves standalone diff serialization pre-start plus full adapted frame after) fixed as minor cleanups. RV-006 spec fixture corrections explicitly recorded here.
