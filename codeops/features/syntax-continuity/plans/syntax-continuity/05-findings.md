# Findings Ledger: Syntax Continuity (Issue #194)

| Finding | Phase | Severity | Area | Ruling |
| --- | --- | --- | --- | --- |
| PE-001 | 1 | MAJOR | packages/code-editor/src/syntax-rebase.ts | fixed |
| PE-002 | 1 | MAJOR | packages/code-editor/src/syntax-rebase.ts | fixed |
| PE-003 | 1 | MINOR | packages/code-editor/src/controller.ts | fixed |
| PE-004 | 1 | MAJOR | packages/code-editor/src/syntax-rebase.ts | fixed |
| RV-001 | 1 | MINOR | packages/code-editor/src | none (no findings) |

## Rulings

- **PE-001** — 100,000-span offset-0 single-character edit exceeded the 16 ms interaction budget
  under repeated typing, and the perf suite only guarded 10,000 spans. Fixed with controller-owned
  mutable internal snapshots rebased in place, lazy/cached frozen public view, internal projection
  reader, and a 100k-span offset-0 p95 <= 16 ms perf test; `scripts/check-performance.mjs` now runs
  the new perf file in the serial gate. Verified p95 ~4 ms locally.
- **PE-002** — 100,000-span validation install took ~194 ms and was unguarded by perf coverage.
  Fixed by guarded direct reads, category set lookup, and detached frozen output; added a 100k
  validation p95 <= 120 ms perf test. Verified ~14–21 ms warm validation (~53 ms including install)
  locally.
- **PE-003** — stale exact `#languageResult` retained the previous syntax array alongside the
  rebased presentation snapshot after accepted edits. Fixed by clearing the exact result reference
  on accepted mutation after rebasing presentation state.
- **PE-004** — Scoped performance re-review confirmed PE-001–PE-003 fixed (100k offset-0 edits
  ~2.6ms p50/~7.3ms p95; warm validation ~15ms) but flagged the optimized direct-read validation
  invoking non-throwing accessors and accepting inherited span properties. Fixed by restoring
  descriptor-safe own-data reads for array items and span properties while keeping the 120ms
  validation budget; added non-throwing accessor and inherited-property regression assertions.
- **RV-001** — Phase 1 correctness review reported no findings after reviewing the rebase sweep,
  lifecycle, projection, and tests.

## CI watches

| SHA | State | Notes |
| --- | --- | --- |
| 0fa2e5067 | red | Red-phase spec commit failed code-editor typecheck because `presentationSyntax` did not exist yet; fixed by 573895be5. |
| 573895be5 | red | Examples API reference spec failed because generated skill API was not yet refreshed for `presentationSyntax`; fixed by c641bbd78. |
| 572ba3ab1 | red | Same generated skill API reference sync failure; fixed by c641bbd78. |
| af25d181e | red | Same generated skill API reference sync failure; fixed by c641bbd78. |
| c641bbd78 | green | All six CI matrix cells passed after accessor-safety fix and skill API refresh. |
| 364d3d0a8 | infrastructure | Five matrix cells passed; one Windows Node 24 typecheck job failed with exit -1073741502 (runner DLL/init failure) unrelated to the diff; superseded by later commits. |
| d620b31eb | green | CI run 50175711995 passed all six matrix cells. |
| 1ce66ab06 | green | CI run 50177350748 passed all six matrix cells (ubuntu/windows/macos, Node 22/24). |

## Issue closes

| Issue | PR | Commits | Branch | State |
|-------|----|---------|--------|-------|
| gh:194 | — (direct push to integration branch; no PR) | 0fa2e5067, 573895be5, 572ba3ab1, af25d181e, c641bbd78, 364d3d0a8, d620b31eb, 1ce66ab06 | develop | closed #194 |
