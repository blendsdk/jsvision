# Execution Plan: Syntax Continuity (Issue #194)

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 23:50
> **Progress**: 15/15 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Specification-first delivery of GitHub issue #194: add a revision-current presentation syntax
snapshot with linear edit rebasing, keep exact `languageResult` and structural data strict, project
presentation syntax, reuse previous exact scheduler results in the showcase, and refresh docs/API/generated surfaces.

**🚨 Update this document after EACH completed task!**

---

## Implementation Phases

| Phase | Title | Tasks |
| ----- | ----- | ----- |
| 1 | Presentation syntax core, rebase helper, and projection | 8 |
| 2 | Showcase incremental reuse and continuity assertion | 4 |
| 3 | Documentation, generated surfaces, and final verification | 3 |

**Total: 15 tasks across 3 phases** (no fabricated hour estimates — scope is bounded by the task-size criteria in [quality-checklist.md](quality-checklist.md))

> **⚠️ EXECUTION RULE — APPLIES TO EVERY AGENT EXECUTING THIS PLAN:**
>
> The task checkboxes in the phase sections below are the **single source of truth** for progress.
> Every task line appears exactly once in this document. The executing agent MUST:
>
> 1. **Record every transition with one call** —
>    `python3 "${CODEOPS_PLUGIN_ROOT}/scripts/codeops_plan.py" mark --plan <this plan's folder>
>    --task <id> --state implemented` on implementation (`[~]`), `--state done` on verify pass
>    (`[x]`), `--state blocked --note "<short reason>"` on a blocker (`[!]`). `mark` writes the
>    timestamped status suffix, refreshes the Progress header and Last Updated stamp (only `[x]`
>    counts as complete), and prints the progress bar — never batch or hand-edit updates (the one
>    exception: restoring a resolved `[!]` task to `[ ]` before it is implemented).
> 2. **Resume** by scanning the phase sections top-to-bottom: the first `[~]` task is resumed
>    first, else the first `[ ]` task. The plan lifecycle is `Ready`, `Executing`, `Done`, or
>    `Blocked`, derived from these markers.
>
> Failure to keep the marks current means progress is invisible after crashes, context resets, or
> session handoffs.

---

## Phase 1: Presentation syntax core, rebase helper, and projection

> **Phase baseline tree**: `4bafcc66716c7c7766f0830b1e39c9ab19cf9763`
> **Lenses**: correctness, maintainability, standards, perf, api-surface
> **Reasoning**: high — lifecycle/state separation, linear edit rebase correctness, and render/projection invariants
> **Expected modification set**: `packages/code-editor/src/syntax-rebase.ts` (new), `packages/code-editor/src/controller.ts`, `packages/code-editor/src/ui/code-editor.ts`, `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` (new), `packages/code-editor/src/syntax-rebase.impl.test.ts` (new), `packages/code-editor/src/syntax-rebase.perf.test.ts` (new), `packages/code-editor/src/ui/code-editor.impl.test.ts`, `scripts/check-performance.mjs`, `tools/jsvision-skill/references/api/code-editor.md`, `codeops/features/syntax-continuity/plans/syntax-continuity/{99-execution-plan.md,00-ambiguity-register.md,03-01-presentation-syntax.md,05-findings.md,06-execution-evidence.md}` (plan-local), `codeops/file-size-decisions.md`

### Step 1.1: Specification tests (before implementation)

**Reference**: `03-01-presentation-syntax.md` §Architecture/§Error Handling · `07-testing-strategy.md` ST-1–ST-2, ST-4, ST-6–ST-8 · AR-02–AR-05
**Objective**: Author the immutable render/lifecycle specification oracle before implementation changes.

- [x] 1.1.1 `[spec-author]` Write `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` covering ST-1, ST-2, ST-4, ST-6, ST-7, ST-8: render before edit, type without awaiting parser, immediate render keeps unaffected syntax roles with edited token using base/active-line style, exact result replaces provisional without all-base frame, structural folds/brackets unavailable while stale, stale/foreign/degraded/clear/reload/replace/dispose/history lifecycle, hostile result rejection, and unchanged parser/LSP/assistance counters. (gh:194) ✅ (completed: 2026-12-17 23:14; spec oracle authored; baseline checks run in 1.1.2)
- [x] 1.1.2 Run `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` and record expected red failures before implementation. (gh:194) ✅ (completed: 2026-12-17 23:16; red: 7/7 spec tests failed before implementation)

### Step 1.2: Implementation

**Reference**: `03-01-presentation-syntax.md` §syntax-rebase.ts/§CodeEditorController changes/§Projection · AR-02–AR-05
**Objective**: Implement the focused validation/rebase module, controller-side presentation snapshot, and projection source swap.

- [x] 1.2.1 Add `packages/code-editor/src/syntax-rebase.ts` with defensive exact-syntax validation and linear ordered multi-edit UTF-16 span rebasing producing frozen sorted non-overlapping bounded output. (gh:194) ✅ (completed: 2026-12-17 23:17; syntax-rebase validation and linear sweep helper implemented)
- [x] 1.2.2 Add controller presentation snapshot state, additive documented `presentationSyntax` getter, exact-result validation/install/reject/degraded/clear lifecycle, accepted-edit rebase with out-of-band revision clearing, reload/dispose cleanup, and coalesced repaint event. (gh:194) ✅ (completed: 2026-12-17 23:17; controller presentation snapshot lifecycle and getter implemented)
- [x] 1.2.3 Project `presentationSyntax` in `packages/code-editor/src/ui/code-editor.ts` while keeping exact bracket lookup and all projection precedence/theme behavior unchanged; update the existing `ui/code-editor.impl.test.ts` stale-result case to prove exact result is unavailable while presentation syntax survives. (gh:194) ✅ (completed: 2026-12-17 23:17; projection reads presentationSyntax; stale-result test updated)

### Step 1.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` ST-1–ST-8 · AR-03–AR-07
**Objective**: Turn spec oracles green, add edge/lifecycle/Unicode/hostile/perf coverage, and verify Phase 1.

- [x] 1.3.1 Turn `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` green by fixing implementation only; never edit spec expectations to match behavior. (gh:194) ✅ (completed: 2026-12-17 23:17; spec 7/7 green; code-editor existing impl test green)
- [x] 1.3.2 Add `packages/code-editor/src/syntax-rebase.impl.test.ts` covering insertion/deletion/replacement table, boundary/intersection matrix, multi-edit original coordinates, surrogate/combining/wide/ASCII UTF-16 cases, hostile/excessive input, immutable ordered output, history clearing, degraded/stale/foreign/rejected lifecycle, and counter invariants. (gh:194) ✅ (completed: 2026-12-17 23:23; 24 impl tests pass covering table/Unicode/hostile/controller lifecycle)
- [x] 1.3.3 Add `packages/code-editor/src/syntax-rebase.perf.test.ts` covering near-100,000-span/5,000-edit worst case, repeated single-character edit over large spans, retention/counter checks; verify Phase 1 with focused tests plus `yarn workspace @jsvision/code-editor typecheck`, `yarn workspace @jsvision/code-editor test`, and `yarn workspace @jsvision/code-editor check:docs`. (gh:194) ✅ (completed: 2026-12-17 23:23; 3 perf tests pass enforced; code-editor full 62 files/417 tests, typecheck, check:docs pass)

**Deliverables**:
- Linear validation/rebase helper, controller presentation syntax lifecycle/getter, projection update
- Code-editor spec/impl/perf tests green; existing code-editor suite/typecheck/check:docs green
- File-size check recorded; no plan references in shipped comments

**Test slices**: code-editor syntax continuity spec/impl/perf, existing code-editor unit suite
**Verify (gate)**: `yarn verify:local`

---

## Phase 2: Showcase incremental reuse and continuity assertion

> **Phase baseline tree**: `1cfb51fbe174c688640780939fe34e2792d99780`
> **Lenses**: correctness, maintainability, standards, api-surface
> **Reasoning**: medium — bounded host integration and showcase assertion using existing public APIs
> **Expected modification set**: `packages/examples/code-editor-demo/scenarios.ts`, `packages/examples/code-editor-demo/language-analysis-session.ts` (new), `packages/examples/code-editor-demo/code-editor-demo.impl.test.ts`, `codeops/features/syntax-continuity/plans/syntax-continuity/{99-execution-plan.md,03-02-showcase-and-docs.md,05-findings.md,06-execution-evidence.md}` (plan-local), `codeops/file-size-decisions.md`

### Step 2.1: Showcase integration tests (before implementation)

**Reference**: `03-02-showcase-and-docs.md` §Showcase Test · `07-testing-strategy.md` ST-8 · AR-06
**Objective**: Add the showcase continuity and previous-result reuse oracle before changing scheduling.

- [x] 2.1.1 `[spec-author]` Extend `packages/examples/code-editor-demo/code-editor-demo.impl.test.ts` to keep the exact `languageResult` undefined assertion after typing and add an immediate render assertion proving unaffected syntax roles persist before fresh analysis settles. (gh:194) ✅ (completed: 2026-12-17 23:39; showcase immediate continuity + previous-result reuse oracle authored)
- [x] 2.1.2 Run the focused showcase test and record expected failure before the showcase scheduling change. (gh:194) ✅ (completed: 2026-12-17 23:39; red: previous-result reuse assertion failed before showcase scheduling change (10 passed/1 failed))

### Step 2.2: Showcase implementation and verification

**Reference**: `03-02-showcase-and-docs.md` §Showcase Scheduling · AR-06
**Objective**: Retain and pass the compatible previous exact result in the showcase scheduler and verify.

- [x] 2.2.1 Update `packages/examples/code-editor-demo/scenarios.ts` to retain the last accepted exact result for the same lineage and adapter, clear it on adapter/document replacement, and pass it as the fourth `LanguageScheduler.analyze()` argument; never pass provisional syntax. (gh:194) ✅ (completed: 2026-12-17 23:40; showcase retains compatible previous exact result, clears on replace/degraded, passes 4th arg)
- [x] 2.2.2 Turn the showcase spec green and verify Phase 2 with focused examples tests plus `yarn workspace @jsvision/examples typecheck`. (gh:194) ✅ (completed: 2026-12-17 23:40; showcase 11/11 tests and examples typecheck pass)

**Deliverables**:
- Showcase supplies compatible previous exact result for incremental Lezer reuse
- Showcase test proves immediate syntax continuity before exact analysis settles
- Focused examples tests/typecheck green; no plan references in shipped comments

**Test slices**: examples code-editor demo continuity + language journey tests
**Verify (gate)**: `yarn verify:local`

---

## Phase 3: Documentation, generated surfaces, and final verification

> **Phase baseline tree**: `a61f633ec98432155cec9064c1b557012545ee78`
> **Lenses**: maintainability, standards, correctness, api-surface
> **Reasoning**: medium — documentation closure, generated public surfaces, and final local gates
> **Expected modification set**: `packages/docs-site/components/code-editor/languages-and-syntax.md`, `CHANGELOG.md`, `tools/jsvision-skill/references/api/code-editor.md`, `codeops/features/syntax-continuity/{00-roadmap.md,plans/syntax-continuity/06-execution-evidence.md,plans/syntax-continuity/05-findings.md,plans/syntax-continuity/99-execution-plan.md}`, `codeops/00-roadmap.md`, `codeops/file-size-decisions.md`

### Step 3.1: Documentation, evidence, and final gates

**Reference**: `01-requirements.md` R1.7 · `03-02-showcase-and-docs.md` §Documentation and Generated Surfaces · AR-08
**Objective**: Document syntax continuity and incremental reuse, refresh generated references, and verify everything.

- [x] 3.1.1 Update `packages/docs-site/components/code-editor/languages-and-syntax.md` with continuity/lifecycle and previous-exact-result integration guidance, update `CHANGELOG.md` Unreleased entry, and run focused docs-site tests/typecheck as needed. (gh:194) ✅ (completed: 2026-12-17 23:43; docs syntax section, changelog entry, docs focused 40 tests and typecheck pass)
- [x] 3.1.2 Refresh generated skill API reference (`yarn skill:api`), run `yarn check:docs`, `yarn skill:check`, focused package checks, `yarn lint:fix`, and `yarn verify:local`; review the diff for dead code/plan-reference leaks/unintended API changes and record findings/evidence. (gh:194) ✅ (completed: 2026-12-17 23:50; skill api/check, check:docs, code-editor 62/419, examples 7/55, docs 3/40, serial perf 5/5, lint:fix, verify:local pass)
- [x] 3.1.3 Record final verification evidence, file-size check outcomes, and review notes in `06-execution-evidence.md`/`05-findings.md`; sync feature and portfolio roadmap statuses; confirm issue #194 acceptance criteria evidence. (gh:194) ✅ (completed: 2026-12-17 23:50; evidence/findings/roadmaps synced; issue #194 acceptance evidenced)

**Deliverables**:
- Updated syntax guidance, changelog, and generated API/skill surfaces
- Focused checks, `yarn lint:fix`, `yarn verify:local` green; full verify evidence recorded
- `06-execution-evidence.md`/`05-findings.md`/roadmaps updated; temporary artifacts cleaned

**Test slices**: docs-site syntax page tests/typecheck, code-editor/examples focused suites, skill API check
**Verify (gate)**: `yarn verify:local`

---

## Dependencies

```
Phase 1 (rebase helper + controller presentation state + projection)
    ↓
Phase 2 (showcase incremental reuse + continuity assertion)
    ↓
Phase 3 (docs + generated surfaces + final verification/evidence)
```

---

## Success Criteria

**Feature is complete when:**

1. ✅ All phases completed
2. ✅ All specification and implementation tests passing (focused plus project verify)
3. ✅ No warnings/errors, dead code, or plan-reference leaks
4. ✅ `languageResult` and structural data keep exact semantics; provisional syntax never reaches parser state
5. ✅ Performance/retention/counter invariants pass; Unicode and hostile input safe
6. ✅ Docs/changelog/generated skill API refreshed; roadmap and evidence updated
7. ✅ Post-completion project re-analysis check handled per exec-plan skill
