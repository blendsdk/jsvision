# Findings Ledger: Text Width Policy & Measurement Cache

> **Document**: 05-findings.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MAJOR | `src/engine/render/width.ts`, tests | fixed — emoji-presentation code points (including regional indicators and modifiers) now measure 2 under wide/unknown and 1 under narrow; ST-3 covers all policies |
| RV-002 | 1 | MINOR | `src/engine/render/buffer.ts`, `width.ts` | fixed — ScreenBuffer/fill/box/clone/copyFrom JSDoc updated for full policy; wide-compatible typo fixed |
| RV-003 | 1 | MINOR | `src/engine/render/buffer.ts`, `text/width.ts` | fixed — buffer writes/clips use graphemeWidthResolved; canonical interned policies remove per-call allocations |
| PE-001 | 1 | MAJOR | `src/engine/render/width.ts`, `text/width.ts` | fixed — six canonical frozen policies intern resolution; ASCII fast path precedes resolution |
| PE-002 | 1 | MAJOR | `src/engine/render/buffer.ts` | fixed — buffer uses graphemeWidthResolved with stored canonical policy; no per-cell policy allocations |
| PE-003 | 1 | MINOR | `src/engine/text/segment.ts` | fixed — graphemeSegments streams lazily and caches only fully consumed strings; boundary helpers stream unless a cache hit exists |
| PE-004 | 1 | MINOR | `src/engine/text/width.ts` | fixed — measurement cache keys on canonical policy identity; no per-call policy-key string allocation |
| RV-001 | 2 | MAJOR | `packages/ui/src/**`, `packages/ui/test/**` | fixed — Prettier formatting applied across changed UI/core files via `yarn lint:fix` |
| RV-002 | 2 | MINOR | `dialog/message-box.ts`, `editor/dialogs.ts`, `date/date-picker.ts`, `app/application.ts` | fixed — optional `textWidthPolicy` host seam on `Application`/`ModalDialogHost`; modal/editor dialog geometry and DatePicker popup sizing read active policy |
| RV-003 | 2 | MINOR | `editor/editor-draw.ts` | fixed — policy-change caret column recomputed from `lineStart(curPtr)`, indicator refreshed, horizontal scroll re-tracked |
| RV-004 | 2 | MINOR | `table/grid-rows.ts`, `table/data-grid.ts`, `controls/input.ts`, `date/calendar.ts` | fixed — `autoWidths` keeps legacy `WidthMode` first argument and adds optional resolved policy second argument; protected slot renames are internal-only |
| RV-005 | 2 | MINOR | UI JSDoc/comments | fixed — stale width-mode/emoji-width comments updated in measure/input-render/format/reflow/button-group/surface/calendar/calendar-localization |
| RV-006 | 2 | MINOR | UI tests | fixed — added Label/StatusItem/Window/DataGrid policy render + switch coverage, modal host policy geometry, and editor policy-change caret anchor coverage |
| PE-001 | 2 | MINOR | `table/data-grid.ts` | fixed — auto-width cache keyed by canonical resolved policy identity (no string key) |
| PE-002 | 2 | MINOR | `date/calendar.ts` | fixed — metrics cache keyed by canonical resolved policy identity (no string key) |
| PE-003 | 2 | INFO | UI draw call sites | accepted — canonical resolution is allocation-free; hoisting in remaining draw loops is non-blocking |
| RV-R-001 | 2 (re-review) | MAJOR | `dialog/message-box.ts`, `editor/dialogs.ts`, `controls/button-group.ts` | fixed — buttonBandFor/buttonGroup accept and forward active policy context so dialog button band composition matches frameworkDialogGeometry |
| RV-R-002 | 2 (re-review) | MINOR | `editor/editor-draw.ts` | fixed — policy-change branch refreshes indicator directly even when scroll offset is unchanged; test asserts indicator update |

## Review evidence

- Phase 1 independent correctness review: RV-001 (major regional-indicator wide/unknown charWidth contract), RV-002/RV-003 (minor JSDoc/allocations).
- Phase 1 independent performance audit: PE-001/PE-002 (major per-call policy allocation and per-cell buffer re-resolution), PE-003/PE-004 (minor lazy segmentation and cache-key allocation).
- Scoped re-review: FIXED — all Phase 1 findings RV-001–RV-003 and PE-001–PE-004 verified resolved; no new critical/major findings (non-blocking note: uncached boundary/partial scans re-segment by design).
- Phase 2 correctness review: RV-001–RV-006; performance audit PE-001–PE-003. All actionable findings fixed in `5a4ca7221`; scoped re-review found RV-R-001 (dialog button-band policy mismatch) and RV-R-002 (editor indicator refresh), fixed in `4a5ae1d32`; final affected UI suite 35 files / 275 tests, core 133 files / 908 tests pass.

## CI watches

| Commit | Phase | Started | State |
|--------|-------|---------|-------|
| 4a5ae1d3275ac5459c0b234bf578c4e2d7b25458 | phase 2 review fixes | 2026-12-17T17:32:44Z | red (ours) |
| 78c110f1c6c9888d02eebb909201c5e2b55f5a28 | plan end | 2026-12-17T17:44:23Z | green (rerun) |

CI summary: `4a5ae1d32` `red (ours)` in both Node 22 and Node 24 jobs — `@jsvision/examples`
`test/api-reference.spec.test.ts` ST-A2 reported 7 stale committed skill API reference pages after
the Phase 2 JSDoc/signature changes; fixed in `78c110f1c` by regenerating
`tools/jsvision-skill/references/api` (`yarn skill:api`) and aligning the core capability oracle.
The first attempt of run `50117394553` on `78c110f1c` failed transiently: the Ubuntu Node 22 job
reported 7 Code Editor docs assertions while the same suite passed locally on Node 22/24 and in the
Ubuntu Node 24 CI cell, and the Windows Node 24 job aborted during build with host exit
`-1073741502`. Rerunning the failed jobs made all six matrix cells green on the same commit (run
`50117394553` attempt 2). Local verification at `78c110f1c`: `api-reference.spec.test.ts` 8/8 pass,
full docs-site unit suite 146 files / 1800 tests pass on Node 22, the 4 affected docs-site files
93/93 pass on both Node 22 and Node 24, and `skill:check` passes.

## Issue closes

| Issue | PR | Commits | Branch | State |
|-------|----|---------|--------|-------|
| gh:212 | — (direct push to integration branch; no PR) | d9c383583, 0a6f0fad3, da22de5b8, 8d29659d8, 525d39034, 5a4ca7221, 4a5ae1d32, 15c4fd09d, 78c110f1c, ff32d55fb | develop | closed #212 |
