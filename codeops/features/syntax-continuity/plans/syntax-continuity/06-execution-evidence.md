# Execution Evidence: Syntax Continuity (Issue #194)

> **Document**: 06-execution-evidence.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1
> **Delivered**: 2026-12-17

## Delivered

- **Controller presentation syntax:** `CodeEditorController` owns a separate revision-current
  presentation snapshot with a public frozen `presentationSyntax` getter and internal mutable
  spans rebased in place across accepted atomic edits. Exact `languageResult` remains
  lineage/revision strict; validation rejects malformed, overlapping, out-of-order, over-limit,
  accessor-bearing, and inherited-property syntax without state/counter changes. Ready exact
  results replace presentation syntax; stale/foreign/invalid results are inert; degraded exact
  results keep same-adapter provisional syntax and clear other adapters; undefined clears, reload,
  replacement, disposal, plain-language paths, and out-of-band revision drift (including undo/redo)
  clear provisional syntax. Accepted mutations clear stale exact `#languageResult` references.
- **Linear rebase helper:** `syntax-rebase.ts` validates exact syntax, exposes the pure
  `rebaseSyntaxSpans` helper and in-place `rebaseMutableSyntaxSpans` core with UTF-16 length deltas,
  boundary/insertion/intersection semantics, multi-edit original-coordinate handling, sorted
  non-overlapping bounded output, and linear O(spans + edits) sweeps. Performance tests cover
  100,000-span / 5,000-edit ceilings, 100,000-span validation, offset-0 start edits, and retention/
  counter invariants; the perf file is registered in `scripts/check-performance.mjs`.
- **Projection and structural safety:** `CodeEditor` projects revision-current presentation syntax
  through an internal package reader while bracket lookup and folds remain exact-revision-only;
  stale folds and bracket highlighting disappear immediately. Existing stale-result test now
  proves exact-result removal alongside presentation survival.
- **Showcase incremental reuse:** `language-analysis-session.ts` extracts the showcase analysis
  session; it retains only the last accepted ready exact result matching current lineage and
  adapter, passes it as the fourth `LanguageScheduler.analyze()` argument, and clears it on
  replacement, degraded results, plain adapters, and foreign lineage. The showcase test proves
  immediate syntax role continuity before fresh analysis settles and verifies previous-result reuse.
- **Documentation and generated surfaces:** `packages/docs-site/components/code-editor/languages-and-syntax.md`
  teaches exact-vs-provisional syntax, lifecycle, and incremental scheduler reuse; `CHANGELOG.md`
  has an Unreleased Fixed entry; `yarn skill:api` refreshed the generated code-editor API reference
  for `presentationSyntax`.

## Specification-First Evidence

- Phase 1 specification oracle `src/ui/syntax-continuity.spec.test.ts`: authored before
  implementation; focused red run `7 failed (7 tests)`; green after implementation `7 passed`.
- Phase 1 implementation tests `src/syntax-rebase.impl.test.ts` and `src/syntax-rebase.perf.test.ts`:
  `24` impl tests plus `5` perf tests pass; covered validation/accessor/inheritance rejection,
  insertion/deletion/replacement/boundary table, multi-edit original coordinates, surrogate pair/
  combining mark/wide glyph/ASCII UTF-16 cases, hostile/excessive input, immutable output,
  controller lifecycle/stale/foreign/degraded/clear/reload/replace/dispose/history, counters, and
  metrics.
- Phase 2 showcase oracle: immediate continuity assertion plus previous-result reuse test confirmed
  red before scheduling change (`1 failed | 10 passed`), then green `11 passed`; all 7 code-editor
  demo test files / 55 tests pass after extracting the session module.
- No specification expectations were edited to match implementation; one initial showcase test
  setup was adjusted to await initial analysis before typing so the stale-during-typing invariant
  was actually exercised.

## Verification

- Code-editor: `yarn workspace @jsvision/code-editor typecheck` pass; full unit suite `62 files /
  419 tests` pass; `check:docs` pass; serial enforced perf `src/syntax-rebase.perf.test.ts` `5/5`
  pass.
- Examples: `yarn workspace @jsvision/examples typecheck` pass; `code-editor-demo` `7 files / 55
  tests` pass.
- Docs-site: focused topology/catalog/page checks `3 files / 40 tests` pass; docs-site typecheck
  pass.
- Root: `yarn skill:api` (18 pages) and `yarn skill:check` pass; `yarn check:docs` all packages
  pass; `yarn lint:fix` run before final push; `yarn verify:local` pass.
- Performance measurements (local, serial): 100k-span offset-0 controller edit p50 ~2.0ms / p95
  ~4.1ms; 100k-span validation warm ~14–21ms (install ~53ms); enforced perf budgets 16ms edit /
  120ms validation pass when run without parallel CPU contention.
- Manual TTY visual check: not performed in this non-interactive session; deterministic headless
  render assertions project the immediate post-edit frame and verify unaffected syntax roles before
  fresh analysis settles. Manual visual confirmation remains available via
  `yarn workspace @jsvision/examples demo:code-editor`.
- CI: intermediate red runs were expected/fixable and recorded in `05-findings.md`; `d620b31eb`
  and final code/docs commit `1ce66ab06` (run `50177350748`) passed all six matrix cells. Issue
  #194 closed as completed after green CI.

## Reviews, File Size, and Cleanup

- Phase 1 correctness review: no findings.
- Phase 1 performance audit: PE-001/PE-002/PE-003 fixed; scoped re-review confirmed fixed and
  raised PE-004 for accessor-safety regression, fixed with descriptor-safe own-data reads and
  regression assertions. Re-review reported no remaining performance defect after fixes.
- Phase 2 correctness review: no findings.
- File-size: planning keep-whole verdicts recorded for `controller.ts` and `ui/code-editor.ts`
  and the spec oracle (`355` lines). Phase 2 judge returned split for `scenarios.ts` at `704` lines;
  before any split decision the newly added language-analysis concern was extracted to
  `language-analysis-session.ts`, returning `scenarios.ts` to `679` lines (under threshold, no split
  recorded or performed). New implementation/perf/test files are under thresholds.
- Cleanup: temporary benchmark/verification logs live under `$CODEOPS_TMPDIR` and are removed at
  session wrap-up.
