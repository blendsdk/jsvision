# Syntax Continuity Implementation Plan

> **Feature**: Keep code-editor syntax presentation revision-current across accepted edits while async local analysis is stale
> **Status**: Implementation Complete
> **Created**: 2026-12-17 23:12
> **Implements**: gh:194
> **CodeOps Artifact Schema**: 1

## Overview

`@jsvision/code-editor` deliberately hides an exact `LocalLanguageResult` as soon as an accepted
edit advances the document revision. That protection is required for folds and bracket pairs, but
using the exact result as the only syntax source makes every keystroke repaint the whole document
without syntax colors until scheduled analysis completes. This plan adds a separate controller-owned
presentation syntax snapshot, rebases unaffected spans synchronously across accepted atomic edits
in linear time, replaces it when fresh exact parser output is installed, keeps structural data
revision-strict, and lets the showcase pass its previous exact result for incremental parser reuse.
Decisions and coverage are owned by `00-ambiguity-register.md` (`AR-01`–`AR-08`); test expectations
by `07-testing-strategy.md`; design details by `03-01` and `03-02`.

## Minimum-Sufficient Baseline

**Original goal:** Deliver GitHub issue #194: typing must not make unaffected syntax revert to the
base editor style while local language analysis is stale, while exact `languageResult`, stale
structural data, and immediate edit/caret rendering remain unchanged.
**Smallest viable design:** Add one frozen presentation-syntax snapshot plus a focused linear
`rebaseSyntaxSpans`/validation helper in the existing code-editor package, source projection from it
instead of exact-result syntax, clear it on lifecycle boundaries/history revision drift, and pass
the previous exact scheduler result from the showcase when lineage and adapter match.
**Excluded machinery:** None — no new package, dependency, scheduler redesign, progressive
publication, or generalized presentation framework.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 8 candidates · 0 residual limits · Effort: high→inherited (inline coverage review) · Independence: uniform-effort · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #194, code-editor controller/scheduler/projection/showcase source, existing tests and docs

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Issue #194 affected surface, package boundary, docs/generated closure | None | AR-01, AR-02, AR-08 | Scope stays inside code-editor, showcase, docs/skill/generated surfaces | High |
| C2 | Behavior and edges | Rebase boundaries, multi-edit coordinates, Unicode UTF-16, degraded/stale/foreign/rejected/clear/replace/history, structural safety | None | AR-03, AR-04, AR-05 | Matrix covers start/middle/end, positive/zero/negative deltas, token boundaries, undo/redo | High |
| C3 | Technical and data | Presentation snapshot shape, exact `languageResult` separation, validation limits, scheduler previous-result contract | None | AR-02, AR-03 | Additive getter plus focused helper; no scheduler contract change | High |
| C4 | Risk and stakeholders | Performance near hard ceilings, retention, theme precedence, compatibility, showcase incremental reuse, gates | None | AR-06, AR-07 | Linear sweep, perf test, existing roles/precedence unchanged | High |

**Source note:** merged inline coverage review of issue #194 and repository evidence into AR-01–AR-08.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Confirmed scope, delegated design decisions, and coverage map |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Issue #194 scope, decisions, and acceptance criteria |
| 02 | [Current State](02-current-state.md) | Repository-grounded analysis of stale-syntax flicker and file-size verdicts |
| 03-01 | [Presentation Syntax Core](03-01-presentation-syntax.md) | Snapshot state, validation, linear rebase, controller and projector design |
| 03-02 | [Showcase and Documentation](03-02-showcase-and-docs.md) | Incremental scheduler reuse, showcase assertion, docs/generated surfaces |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases ST-1–ST-8, test files, and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered specification-first task checklist |

## Quick Reference

```ts
// Host integration pattern: preserve exact parser reuse without provisional parser input.
scheduler.analyze(adapter, document.text, document.identity, previousExactResult).then((result) => {
  if (result.identity.lineage !== document.identity.lineage) return;
  controller.setLanguageResult(result);
  previousExactResult = controller.languageResult === undefined ? undefined : result;
  editor.invalidate();
});
```

```ts
// The controller keeps exact parser state and provisional presentation separate.
controller.languageResult; // still exact-revision only
controller.presentationSyntax; // revision-current syntax spans for rendering
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Presentation surface | Additive `CodeEditorController.presentationSyntax` getter returning frozen revision-current syntax spans (AR-02) |
| Rebase algorithm | Focused linear ordered sweep in `syntax-rebase.ts`; UTF-16 delta math, boundary/intersection matrix, frozen sorted bounded output (AR-03) |
| Lifecycle | Exact ready results replace presentation; stale/foreign/invalid rejected; degraded never replaces newer snapshot and different adapters clear; clear on undefined/reload/replace/dispose/out-of-band revision drift (AR-04) |
| Structural safety | Folds, collapsed geometry, and bracket pairs stay exact-revision-only (AR-05) |
| Showcase reuse | Retain previous exact result only for same lineage and adapter; extend showcase test with immediate continuity render assertion (AR-06) |
| Performance and gates | Linear complexity, hard-ceiling perf test, single-snapshot retention, focused tests/checks, generated skill API/docs/changelog refresh (AR-07) |
| Exclusions | No scheduler redesign, progressive publication, history-routing redesign, speculative categories, or provisional structural data (AR-08) |

## Specialist Agents

**None** — the capability-gap check ran against repository evidence and found no gap a standing specialist would close. Evidence: the change is a bounded code-editor controller/helper/projection fix plus existing showcase/test/docs updates covered by correctness, maintainability, standards, and performance review lenses; no project specialist briefs exist.

## Related Files

- Code editor: `packages/code-editor/src/syntax-rebase.ts` (new), `controller.ts`, `ui/code-editor.ts`, `index.ts` (type export only if needed by generated API)
- Tests: `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` (new), `syntax-rebase.impl.test.ts` (new), `syntax-rebase.perf.test.ts` (new), `ui/code-editor.impl.test.ts` (updated)
- Showcase: `packages/examples/code-editor-demo/scenarios.ts`, `code-editor-demo.impl.test.ts`
- Docs/generated: `packages/docs-site/components/code-editor/languages-and-syntax.md`, `CHANGELOG.md`, `tools/jsvision-skill/references/api/code-editor.md`
- Evidence/ledgers: `06-execution-evidence.md`, `05-findings.md`, `codeops/file-size-decisions.md`
