# Execution Evidence: Occluded Damage Tracking (Issue #215)

> **Document**: 06-execution-evidence.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Delivered

- Replaced `RenderRoot`'s occluded-dirty full-tree `fullCompose()` fallback with an ordered paint
  timeline (view draws + drop shadows) and whole-stack masked replay in package-internal
  `packages/ui/src/view/compose.ts` (499 lines); `render-root.ts` is 514 lines and keeps the same
  public API/flush/baseline behavior.
- Added package-internal masked `DrawContext` writes in `draw-context.ts` (595 lines): per-row mask
  spans for fills, mask-bounded glyph/shadow writes, wide-pair/orphan-repair parity, combining-mark
  gating, sanitize preservation, and `boundary-crossing` fallback when a width-2 write straddles a
  damage edge.
- Dirty-root subtrees recurse with live child bounds (preserves Scroller/manual-bounds partial
  recompose) and report `geometry-changed` for a next-frame full refresh; full or replay draw throws
  mark cache/timeline/buffer synchronization false until a clean full compose.
- Added shared deterministic fixtures, two initial spec oracles, a boundary spec oracle, and an
  impl/edge/security test file. Existing UI tests remain green.
- Updated `RenderRoot` JSDoc, widget-guide invalidation/partial-repaint contract, and root
  `CHANGELOG.md` Unreleased entry. No public API/barrel change; generated API/skill trees unchanged
  (`skill:check` pass).

## Specification-first evidence

1. **Initial spec authoring (`22bd8d753`)** — UI `typecheck` passed; focused specs red:
   `11 failed, 2 passed` (expected: occluded full-tree draws, missing shrink/overlay parity, etc.).
2. **Implementation/Tests (`b56af7583`)** — focused 48 tests green; UI suite 360 files / 2150 tests
   green; typecheck/check:docs/verify:local green.
3. **Oracle correction (spec-only commits `8b322d372`, `bbace99ad`, `251f6fae7`)** — fresh red
   against baseline implementation before the fix commit: boundary spec
   `2 failed, 14 passed` (shrinking crossing wide pair failed, disjoint-mask cell work measured
   `3208` `ScreenBuffer.get` calls vs `<300` bound). After fix, focused 11 files / 55 tests green;
   full UI suite 361 files / 2153 tests green.
4. **Implementation fix (`bb91a3711`)** — addresses Phase 1 review findings (see
   `05-findings.md`); no spec oracle edits in the implementation commit.

## Multi-window desktop measurements

- **Fixture:** viewport `120×40`, truecolor profile (`unicode.utf8: true`, box-drawing/half-block
  glyphs enabled), `Desktop.shadow = true`, 16 overlapping `Window`s (each `30×13`, stepped
  positions) × 12 absolute `CellView` content views per window = `209` total views. Each frame edits
  one covered content view in the bottom window (character change + `invalidate()` + `flush()`,
  including serialize/diff). 20 warm-up frames, 200 timed frames; values are min/median/p95 of
  per-frame `flush()` wall-clock time; content `draw()` count counts only the 192 `CellView`
  children.
- **Command:** temporary `tsx` script under `$CODEOPS_TMPDIR` (deleted after recording) run with
  `node_modules/.bin/tsx <script>` from the repository root.
- **Informational only:** wall-clock numbers vary by machine; deterministic work counts are the CI
  gate per AR-08.

| Revision | Content draws / frame | min ms | median ms | p95 ms |
|---|---:|---:|---:|---:|
| Before: baseline `7f4f2ec96` (pre-change tree; before capture at 16:26 local) | 192 | 7.418 | 8.279 | 46.085 |
| After: `bb91a3711` (final fix tree) | 5 | 0.997 | 1.311 | 2.840 |

Intermediate masked-fill bounding-box optimization measured `1.209 ms` median before the per-row
mask-interval fix; the final `1.311 ms` median is the recorded after value.

## Verification

- `yarn workspace @jsvision/ui typecheck` — passed (final fix + final docs edit).
- `yarn workspace @jsvision/ui check:docs` — 196 files, 0 banned refs, 0 missing examples.
- `yarn workspace @jsvision/datagrid check:docs` — 58 files, 0 banned refs, 0 missing examples.
- `yarn workspace @jsvision/ui test` — 361 files / 2153 tests passed (final fix and final tooling
  verification).
- `yarn workspace @jsvision/docs-site vitest run --project unit` — 146 files / 1800 tests passed;
  focused final run `writing-your-own-widget-guide.spec/impl + jsdoc-examples` — 3 files / 35 tests
  passed (jsdoc-examples 12/12 after fixing non-compiling shipped examples).
- `yarn workspace @jsvision/docs-site typecheck` — passed.
- `yarn skill:check` — all integrity checks green.
- `yarn perf:check` — passed after the fix commit (serial: core perf budget 2 tests, i18n bench
  within thresholds, UI editor perf 1 test, datagrid perf 1 test, code-editor 5 files / 24 tests).
- `yarn verify:local` — passed on final changed files; formatting/lint/commit attribution clean.
- Final regression checks after docs/CI fixes: UI typecheck, UI/datagrid `check:docs`, docs-site
  typecheck, docs-site focused guide/jsdoc tests 3 files / 35 tests, docs-site unit 146 files / 1800
  tests, full UI 361 files / 2153 tests.
- File-size check: all changed source/test files under thresholds (`compose.ts` 499/700,
  `draw-context.ts` 595/700, `render-root.ts` 514/700, new tests/fixtures <=300/300); no split
  decisions or registry writes required.

## Reviews and remediation

- Coverage hunt: 4/4 clusters, 29 candidates merged into AR-01–AR-12.
- Independent plan quality review found 2 issues (wide/orphan mask reach, timeline completeness after
  throw) resolved as AR-13/AR-14; execution found geometry-mutating subgroups resolved as AR-15.
- Phase 1 independent review: correctness `RV-001`–`RV-004`, performance `PE-001`–`PE-003`; all
  fixed per `05-findings.md` (spec-only correction commits + implementation fix commit `bb91a3711`).
- Scoped re-review: `FIXED` — all Phase 1 findings resolved, no new critical/major; new minor
  `RV-R-001` (bounded-replay doc wording) fixed in the follow-up docs commit.
- CI fix: `@jsvision/docs-site#test` failed on `jsdoc-examples.spec.test.ts` for the non-public
  `makeDrawContext` example plus four pre-existing datagrid internal examples; fixed in commit
  `0139f68ac` and verified by docs-site jsdoc-examples 12/12 and full docs-site unit 146/1800.

## Issues and CI

- Issue capture: no candidates produced by this plan; plan-end batch
  `Issues: created 0; commented 0; skipped 0; previously declined 0; held privately 0; failed 0; deferred 0`.
- CI watches:
  - `bb91a3711e56288b41f69782c08850d5388aa450`: `red (ours)` — `@jsvision/docs-site#test`
    `jsdoc-examples` failed on the non-public `makeDrawContext` example plus four pre-existing
    datagrid examples; fixed in `0139f68ac` / bookkeeping code SHA `8b033266c`.
  - `8b033266c7c1eba3c2f2d68de5d6a6fc71bd1290`: `green` — CI run
    `https://github.com/blendsdk/jsvision/actions/runs/50096987846`; all required checks passed.
- Issue closes: `gh:215` recorded as `awaiting merge` (direct push to `develop`, no PR); close
  ledger is in `05-findings.md`.

## Cleanup

`Cleanup: done` — all run-created files under `$CODEOPS_TMPDIR` deleted (benchmark/debug scripts,
patch files, verification logs, commit-message files, CI watcher output).
