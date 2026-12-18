# Execution Evidence: Text Width Policy & Measurement Cache (Issue #212)

> **Document**: 06-execution-evidence.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Delivered

- Core explicit `TextWidthPolicy` / `ResolvedTextWidthPolicy` / `EmojiWidthMode` and
  `resolveTextWidthPolicy()` with six canonical interned frozen policies and compatibility-preserving
  legacy `WidthMode`/default behavior; `charWidth`, `graphemeWidth`, and `stringWidth` accept legacy
  width modes or policy objects with `narrow` emoji width 1 and `wide`/`unknown` width 2
  (CJK/ambiguous/zero-width rules preserved; emoji-presentation code points including regional
  indicators/modifiers follow the emoji policy consistently).
- Bounded deterministic LRU caches in core text modules: non-ASCII segmentation (256 entries,
  1024 UTF-16 code units, lazy streaming with complete-iteration retention) and per-canonical-policy
  measurement (512 entries, 4096 UTF-16 code units); primitive-string `TypeError` validation,
  canonical policy-identity cache keys, internal reset helpers for tests.
- Policy-aware `ScreenBuffer` (`setTextWidthPolicy`, constructor/set/text policy overrides,
  fillRect/box titles, clone preserves policy, copyFrom leaves target policy; single-cell chrome).
- UI propagation from `caps.unicode` through `LayoutMeasureContext` (optional `emoji`), `RenderRoot`
  buffers/reflow/reflow-on-widthMode-or-emoji `setCaps`, `DrawContext`, `Surface`, controls, tabs,
  tables, calendar metrics/caches, Input/editor helpers, policy-keyed geometry caches, modal/editor
  dialog geometry and DatePicker popup sizing via optional `textWidthPolicy` host seam and
  button-band composition forwarding the active policy.
- Capability JSDoc/guide/changelog updates, requirements-superseded oracle assertions, new core/UI
  spec+impl tests, generated API/skill surface refresh, before/after benchmark evidence.

## Specification-first evidence

- Phase 1 core spec authored and red: `text-width-policy.spec.test.ts` red `8 failed, 1 passed`
  before implementation; green after implementation (`9 passed`, then `10` after regional-indicator
  contract coverage).
- Phase 2 UI specs authored and red against baseline UI source (temporary patch/revert): two spec
  files `9 failed, 3 passed`; green after implementation (`12 passed`).
- Phase 1 implementation/verification: focused core `45` tests, full core suite `133` files / `908`
  tests; typecheck and check:docs pass.
- Phase 1 review fixes: canonical policy interning, resolved buffer helper, lazy segmentation
  streaming, complete-iteration caching, charWidth regional-indicator/modifier contract, JSDoc
  refresh; scoped re-review verdict `FIXED`.
- Phase 2 implementation/verification: `12` UI policy specs, `7` UI impl tests, `131` focused tests,
  full UI suite `364` files / `2172` tests, UI typecheck/check:docs and packaging tests pass.
- Phase 2 review fixes: Prettier/lint formatting, modal/editor/DatePicker/button-band policy
  consistency, editor policy-change caret/indicator/scroll fix, legacy `autoWidths` callback
  compatibility with optional resolved policy argument, canonical cache keys, expanded tests; scoped
  re-review found remaining dialog button-band mismatch (RV-R-001) and editor indicator refresh
  (RV-R-002) which were fixed and covered by 120 focused UI tests, UI typecheck, check:docs, and
  packaging tests (plus 275 affected UI tests in the final pass). Measurement cache length bound
  raised to 4096 (plan AR-11) after the issue's 300-cluster benchmark was initially bypassed.
- Phase 3 docs/evidence: capability model/defaults/table JSDoc, capability and Unicode guides,
  changelog, requirements-superseded oracle updates; docs-site focused tests `3 files / 37 tests`,
  core keyboard capability `7 tests`, core check:docs, docs-site typecheck, API tests `5 files / 40
  tests`, docs:api generation, jsdoc examples `2 files / 31 tests` pass; `yarn skill:api` regenerated
  7 reference pages and `yarn skill:check` passed; full core suite final `133 files / 908 tests`.

## Benchmark

- **Fixture:** temporary `node` script under `$CODEOPS_TMPDIR` (deleted after recording), run after
  `yarn workspace @jsvision/core build` and `yarn workspace @jsvision/ui build`.
- **Scenarios / iterations:** 300-cluster emoji `stringWidth` (500 iters, 20 warmup); UI
  `stringWidth` repeated non-ASCII label ×2000 (50 iters, 10 warmup); unique non-ASCII labels ×500
  (30 iters, 5 warmup; warmup fills cache up to 512 entries); `Text.measure` ×10000 (30 iters);
  `RenderRoot.mount` 40 non-ASCII labels ×100 (30 iters); `Button.measure` ×10000 (30 iters).
- **Revision:** before capture on baseline `b371294c8`; after capture on `15c4fd09d` (implemented
  tree; benchmark script revision-compatible).
- **Informational:** wall-clock values vary by machine; deterministic segmenter-count tests are the
  CI-safe reuse evidence. Medians/p95 are from one warmed serial run each.

| Scenario | Before median (p95) | After median (p95) | Improvement |
|---|---:|---:|---:|
| Core `stringWidth` ×300 emoji clusters | 0.2658 ms (1.5323 ms) | 0.0006 ms (0.0009 ms) | ~443× |
| UI `stringWidth` repeated label ×2000 | 31.7076 ms (63.6751 ms) | 0.2728 ms (0.4552 ms) | ~116× |
| UI `stringWidth` unique labels ×500 | 7.0444 ms (23.6440 ms) | 0.1692 ms (0.8653 ms) | ~42× |
| `Text.measure` ×10000 | 142.5341 ms (281.4862 ms) | 11.7337 ms (22.6218 ms) | ~12× |
| `RenderRoot.mount` 40 labels ×100 | 386.4681 ms (794.8909 ms) | 168.0498 ms (312.9192 ms) | ~2.3× |
| `Button.measure` ×10000 | 175.1427 ms (248.3863 ms) | 10.9366 ms (24.8233 ms) | ~16× |

Deterministic reuse evidence: `packages/core/test/text-width-policy.impl.test.ts` spies on
`Intl.Segmenter.prototype.segment` to assert first-measurement segmentation, repeated
measurement/segmentation cache hits, canonical policy isolation, lazy partial-iteration behavior,
LRU eviction/bounds, and cache/uncached parity. UI tests also assert repeated `stringWidth` /
`Text.measure` / `wrapText` reuse.

## Verification

- Core: `yarn workspace @jsvision/core test` — 133 files / 908 tests passed; `typecheck`,
  `check:docs` passed.
- UI: `yarn workspace @jsvision/ui test` — 364 files / 2172 tests passed on the main Phase 2
  implementation; final affected suite 35 files / 275 tests passed after review fixes; packaging
  tests 6 tests passed (`src/controls` ≤ 500-line contract). `typecheck`, `check:docs` passed.
- Docs-site: focused capability / Unicode contract tests 3 files / 37 tests passed; API tests 5
  files / 40 tests passed; jsdoc examples 2 files / 31 tests passed; `typecheck` passed;
  `docs:api` generated cleanly.
- Performance: serial `yarn perf:check` was attempted three times; on this 4-core host under
  concurrent build/compiler load (load average 7.5–11.9) it stopped at the unrelated i18n warm p95
  threshold (observed p95 280–472 ms vs 250 ms budget, while i18n median 175–210 ms stayed under
  budget; the i18n package is untouched by this change). Core perf budget (2 tests), UI editor perf
  (1 test), datagrid grid perf (1 test), and code-editor performance suites (5 files / 24 tests;
  viewport-long-line p95 21.7 ms on first loaded-host run then passed on retry) were verified
  individually. The new benchmark evidence and deterministic reuse tests record the intended
  performance behavior; CI owns the authoritative serial perf gate.
- Generated surfaces: `yarn skill:api` (7 pages refreshed) and `yarn skill:check` passed;
  `yarn workspace @jsvision/docs-site docs:api` completed; `@jsvision/examples`
  `api-reference.spec.test.ts` 8/8 pass.
- Local checks: `yarn lint` (eslint + prettier check) passed; `yarn lint:fix` was run before the
  final push with no remaining changes; `yarn verify:local` checked changed files with
  formatting/lint and commit attribution clean; full docs-site unit suite 146 files / 1800 tests
  passed on Node 22.
- CI: `78c110f1c` run `50117394553` passed all six build/test matrix cells after rerunning two
  transiently failed jobs (see `05-findings.md` → CI watches), including the full `yarn verify`
  gate, `perf:check`, and `skill:check`.

## Reviews and remediation

- Phase 1 independent correctness review found RV-001 (regional-indicator/modifier `charWidth`
  contract under wide/unknown), RV-002 (stale ScreenBuffer/TextWidthPolicy docs), RV-003 (per-cluster
  re-normalization); performance audit found PE-001/PE-002 (policy allocation and per-cell buffer
  re-resolution), PE-003 (lazy segmentation), PE-004 (cache key allocation). All fixed and verified
  by scoped re-review `FIXED`; see `05-findings.md`.
- Phase 2 correctness review found RV-001 (Prettier gate), RV-002 (modal/DatePicker geometry),
  RV-003 (editor anchor), RV-004 (`autoWidths` callback compatibility/protected renames), RV-005
  (stale JSDoc), RV-006 (coverage gaps); performance audit found PE-001/PE-002 cache-key allocation
  and PE-003 informational. All actionable findings fixed; scoped re-review found RV-R-001 (dialog
  button-band policy mismatch) and RV-R-002 (editor indicator refresh) which were fixed; see
  `05-findings.md`.

## Issues and CI

- Issue capture: no candidates produced by this plan; plan-end batch
  `Issues: created 0; commented 0; skipped 0; previously declined 0; held privately 0; failed 0; deferred 0`.
- Issue closes: `gh:212` recorded as `closed #212` (`completed`) after explicit approval; direct
  push to `develop` with no PR; closing comment posted with verified summary and commit list.
- CI watches: `4a5ae1d32` red (ours) — stale skill API references, fixed in `78c110f1c`;
  `78c110f1c` run `50117394553` green after rerunning two transiently failed jobs (Ubuntu Node 22
  docs-site Code Editor assertions and Windows Node 24 build host exit `-1073741502`). See
  `05-findings.md` → CI watches.

## Cleanup

Done — all owned temporary artifacts under `$CODEOPS_TMPDIR` removed; the benchmark harness was
never committed or retained; the working tree is clean at the final ledger commit.
