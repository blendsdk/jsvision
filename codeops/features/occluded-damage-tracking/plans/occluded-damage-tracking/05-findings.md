# Findings Ledger: Occluded Damage Tracking

> **Document**: 05-findings.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MAJOR | `src/view/compose.ts`, `src/view/draw-context.ts` | fixed — masked width-2 write straddling a damage boundary now signals `boundary-crossing` and immediately full-composes that frame; shrinking-reveal wide-pair parity covered by new boundary spec |
| RV-002 | 1 | MAJOR | `test/*.spec.test.ts` | fixed — dedicated spec-only correction commits `8b322d372`, `bbace99ad`, `251f6fae7` with fresh red evidence against baseline implementation; implementation fixes kept in separate commit (history not rewritten; no force-push) |
| RV-003 | 1 | MAJOR | `src/view/draw-context.ts` | fixed — same root cause as PE-001; per-row mask intervals, mask-bounded glyph/shadow loops, precomputed mask callback-free writes |
| RV-004 | 1 | MINOR | `test/occluded-damage.fixtures.ts` | fixed — parity helper asserts wide-pair invariants on both partial and full buffers; boundary spec covers revealed crossing pairs |
| PE-001 | 1 | MAJOR | `src/view/draw-context.ts`, `src/view/compose.ts` | fixed — masked fills walk per-row mask intervals; glyph/shadow writes reject or restrict to mask spans; disjoint-mask cell-work spec asserts bounded `ScreenBuffer.get` calls |
| PE-002 | 1 | MINOR | `src/view/compose.ts` | fixed — replay selection avoids per-item `filter` allocations; geometry scan O(timeline × regions) remains accepted bookkeeping |
| PE-003 | 1 | MINOR | `test/view.occluded-damage*.test.ts` | fixed — non-crossing adjacent caster expectations tightened to 0; crossing-owner replay count and disjoint-mask cell-work specs added |
| RV-R-001 | 1 (re-review) | MINOR | `docs-site/guide/writing-your-own-widget.md`, `src/view/render-root.ts` | fixed — qualified bounded-replay wording and documented wide-pair boundary fallback; completed internal JSDoc for `replayDirtyFrame`/`makeMaskedDrawContext` |
| CI-001 | 2 | MAJOR | `src/view/draw-context.ts`, `packages/datagrid/src/*` | fixed — compile shipped JSDoc examples (removed non-public example, corrected 4 datagrid internal examples); docs-site unit 146 files / 1800 tests and jsdoc-examples 12/12 green |

## Review evidence

- Phase 1 independent correctness review: `RV-001`–`RV-004` (1 major parity gap, 1 major oracle-process violation, 1 major masked-fill work gap, 1 minor wide-pair oracle gap).
- Phase 1 independent performance audit: `PE-001`–`PE-003` (1 major masked-fill work gap, 2 minor allocation/oracle gaps).
- Fix commits: spec-only oracle commits `8b322d372`, `bbace99ad`, `251f6fae7`; implementation/perf/logic
  fixes in `bb91a3711`; shipped JSDoc example CI fix in `0139f68ac`; docs/evidence bookkeeping in
  `8b033266c`; scoped re-review evidence below.

## Scoped re-review

- Verdict: `FIXED` — all Phase 1 findings RV-001–RV-004 and PE-001–PE-003 resolved; no new
  critical/major issues.
- New minor `RV-R-001` (bounded-replay docs wording) fixed in the follow-up docs commit.
- Notes confirmed boundary-crossing precedence/fallback, per-row mask span/tiling/orphan math,
  union mask safety, tightened expectations, and spec-only correction commits.

## CI watches

| Commit | Phase | Started | State |
|--------|-------|---------|-------|
| bb91a3711e56288b41f69782c08850d5388aa450 | phase 1 | 2026-12-17T16:02:05Z | red (ours) |
| 8b033266c7c1eba3c2f2d68de5d6a6fc71bd1290 | plan end | 2026-12-17T16:09:00Z | green |

CI summary: `bb91a3711` `red (ours)` (`@jsvision/docs-site#test` non-compiling JSDoc examples) →
fixed in `0139f68ac` (docs examples) and `8b033266c`; final code SHA CI run `50096987846` all
required checks green.

## Issue closes

| Issue | PR | Commits | Branch | State |
|-------|----|---------|--------|-------|
| gh:215 | — (direct push to integration branch; no PR) | 22bd8d753, 8b322d372, b56af7583, bbace99ad, 251f6fae7, bb91a3711, 0139f68ac, 8b033266c | develop | awaiting merge |
