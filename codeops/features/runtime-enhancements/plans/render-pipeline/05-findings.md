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

## Notes

- Phase 1 review: RV-001 fixed by clone-freezing unfrozen or shallow-frozen profiles without mutating caller state. RV-002–RV-005 fixed with explicit empty-state, default-cache count, dimension-change baseline, and raw escape-byte assertions.
- PE-001 fixed with lazy bounded default-encoder cache (lazy `Map`, 32-miss cutoff) and a repeated-style call-count test. PE-002 (clone still default-fills then overwrites cells) accepted as a minor follow-up because steady-state snapshots use `copyFrom`; cells are allocated once.
