# Syntax Continuity Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 9 items resolved (includes 1 runtime resolution)
> **Last Updated**: 2026-12-17 23:30
> **Mode**: auto-design active — root invocation `syntax-continuity-20261217-2312`
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Resolution | Authority | Status |
|---|---|---|---|---|---|
| AR-01 | Scope | Target issue, packages, and modification boundary | Issue-driven plan for GitHub issue #194: keep code-editor syntax presentation across accepted edits using a revision-current provisional snapshot, rebase spans linearly across atomic edits, keep folds/brackets revision-strict, and pass the previous exact result from the showcase scheduler. No new packages, dependencies, or broader editor redesign. | User issue #194 contract, 2026-12-17 | ✅ Resolved |
| AR-02 | Naming & terminology | Name and visibility of controller-owned presentation syntax state | Add an additive public read-only `CodeEditorController.presentationSyntax` getter returning frozen revision-current syntax spans, separate from exact `languageResult`. Rejected an internal-only WeakMap seam because the issue describes controller-owned state and a readable inspection surface is useful to hosts and tests without changing existing semantics. | AI — delegated by --auto-design | ✅ Resolved |
| AR-03 | Behavioral / algorithm | Edit-rebase boundary semantics, multi-edit coordinates, output validation, and validation of hostile adapter syntax | Extract a focused `syntax-rebase.ts` module exposing span validation and a linear ordered sweep. Spans before an edit keep coordinates; spans after shift by the edit's UTF-16 length delta; intersecting spans and spans containing a strict-interior insertion are removed; boundary insertions keep the left span and shift the right span; multi-edits use original coordinates in one pass; output is frozen sorted non-overlapping bounded spans. Invalid/overlapping/out-of-order/over-limit exact results are rejected without replacing state. | AI — delegated by --auto-design | ✅ Resolved |
| AR-04 | Behavioral / lifecycle | Stale, foreign, degraded, rejected, cleared, replaced, and history-mutated presentation state | Exact ready results with valid syntax install exact data and replace presentation syntax. Stale, foreign, invalid, and over-limit results are rejected without touching exact or presentation state. Exact degraded results continue through the existing exact-path/degradation bookkeeping but never replace an existing presentation snapshot; a different adapter clears unrelated provisional spans. `setLanguageResult(undefined)`, reload, document replacement, disposal, and language removal clear presentation state; out-of-band document revision/lineage changes (including undo/redo) invalidate the snapshot and conservatively clear it on the next mutation or read. | AI — delegated by --auto-design | ✅ Resolved |
| AR-05 | Behavioral / structural safety | Whether folds, collapsed geometry, and bracket pairs get provisional treatment | Keep all structural data revision-strict through the existing `languageResult` path. Only syntax presentation is rebased; stale folds and bracket pairs remain unavailable until exact-revision analysis is installed. | Issue #194 acceptance criteria; existing structural-safety contract | ✅ Resolved |
| AR-06 | Integration points | Incremental parser reuse in the showcase and host pattern | The code-editor showcase retains the last exact result only while it matches the current lineage and adapter, passes it as the fourth `LanguageScheduler.analyze()` argument, and keeps controller exact-result validation. The showcase implementation test keeps the exact `languageResult === undefined` assertion after typing and adds an immediate render assertion proving unaffected syntax roles remain before fresh analysis settles. | Issue #194 acceptance criteria; repository showcase architecture | ✅ Resolved |
| AR-07 | Non-functional gaps | Performance, retention, and verification gates | Keep rebase linear in ordered spans plus edits, add a performance test near the 100,000-span and 5,000-edit hard ceilings plus repeated single-character typing, rely on a single replaced snapshot (no prior arrays/generations retained), and keep parser/LSP/assistance counters unchanged. Focused code-editor tests/typecheck/check:docs, showcase/docs tests, generated skill API refresh, and `yarn verify:local` are required; CI owns authoritative `yarn verify`. | AI — delegated by --auto-design | ✅ Resolved |
| AR-08 | Scope / exclusion | Public compatibility, documentation, and adjacent work | No breaking changes to `languageResult` or existing APIs; additive getter JSDoc/example and skill API references refreshed; `CHANGELOG.md` and the syntax docs updated. Exclude scheduler progressive publication, duplicate lexical-scan consolidation, scheduler ownership migration, speculative category guessing, provisional folds/brackets, delayed repaint, history routing redesign, and new dependencies. | Issue #194 out-of-scope contract | ✅ Resolved |
| AR-09 | Behavioral (runtime) | Near-ceiling presentation edit and validation latency found by phase 1 performance audit | Controller snapshots store mutable internal spans rebased in place on accepted edits; public `presentationSyntax` lazily materializes and caches a detached frozen view, while package-internal projection reads the controller-owned spans; stale exact `languageResult` is cleared on accepted mutations. Validation uses direct guarded reads with a category set and frozen detached output; perf coverage adds 100k-span validation and offset-0 start-edit budgets and registers the perf file in `scripts/check-performance.mjs`. | AI — delegated by --auto-design | ✅ Resolved |

## Resolution Notes

### AR-02 — presentation syntax API

```text
Authority: AI — delegated by --auto-design
Eligibility: internal/public additive interface design within the issue's explicit "possible additive presentation getter" allowance; no compatibility break
Objective: expose a controller-owned, revision-current syntax presentation snapshot that stays separate from exact parser state
Decision: public getter `presentationSyntax` returning frozen `readonly SyntaxSpan[]`; exact `languageResult` remains unchanged and is still the only scheduler-retained parser input
Evidence: `controller.ts:329-337` gates `languageResult` by lineage/revision; `ui/code-editor.ts:425-451` currently reads only `languageResult` for syntax and brackets; the issue names this conceptual getter
Rejected alternatives: internal WeakMap seam (hides state from hosts and tests for no compatibility benefit); mutating `languageResult` provisionally (violates exact semantics and scheduler retention safety)
Strongest counterargument: a future projector could read an internal seam without widening the public barrel
Confidence: High — additive, documented, and easy to inspect
Hardening: inline strongest-option check; not a complexity escalation
Policy version: 1
Root invocation ID: syntax-continuity-20261217-2312
Reopen triggers: a public API freeze forbids additive controller members, or hosts need no inspection seam and a smaller internal projection hook is required
```

### AR-03 — linear rebase and validation

```text
Authority: AI — delegated by --auto-design
Eligibility: implementation algorithm and data-structure mechanism inside the confirmed scope
Objective: keep unaffected syntax visually stable with bounded latency and no malformed or oversized output
Decision: one focused `syntax-rebase.ts` module validates exact syntax spans (safe integers, bounds, valid category, ordered and non-overlapping, bounded by `limits.decorations`) and rebases presentation spans in one ordered sweep over spans and edits using original-coordinate deltas
Evidence: hard limits are 100,000 decorations and 5,000 edits (`limits.ts:27-35`); `document/transaction.ts` sorts and validates atomic edits; issue requires linear complexity and original coordinates
Rejected alternatives: nested span-by-edit loop (multiplicative denial-of-service risk); reusing `languageResult` as mutable state (corrupts exact/parser semantics); speculative category creation/splitting (incorrect highlighting)
Strongest counterargument: an in-place mutation could allocate less but would expose mutable shared spans and still require the same sweep
Confidence: High — deterministic sweep with frozen detached output and direct property tests
Hardening: inline counterexample review across insertion/boundary/multi-edit matrices; no complexity escalation
Policy version: 1
Root invocation ID: syntax-continuity-20261217-2312
Reopen triggers: document transactions expose a different normalized edit representation, or span ordering/non-overlap invariants change
```

### AR-04 — lifecycle and degraded/rejected results

```text
Authority: AI — delegated by --auto-design
Eligibility: failure/recovery and lifecycle mechanism within issue-revised presentation behavior
Objective: never show stale or unrelated syntax while preserving exact parser state and safe degradation
Decision: validate exact ready syntax before installation; reject invalid exact results completely; treat exact degraded results through existing exact/degradation bookkeeping without replacing same-adapter provisional syntax and clear provisional syntax when the adapter changes; clear on `undefined`, reload, replacement, disposal, and out-of-band revision/lineage changes including undo/redo
Evidence: `setLanguageResult` currently accepts exact identity only (`controller.ts:391-434`); `#reloadExternalText` clears exact state (`controller.ts:1135-1190`); history actions call `document.undo/redo` outside `applyMutation` (`ui/editing-actions.ts:91-96`, `ui/command-events.ts:25-28`); projection normalizes invalid/overlapping syntax to empty
Rejected alternatives: replacing presentation with empty syntax on degradation (violates "degraded must not replace newer presentation snapshot"); keeping old lineage spans after replacement (unsafe styling); mutating history routing into the controller (explicitly out of scope)
Strongest counterargument: always clearing on degradation is simpler, but it recreates whole-document unhighlighting on a transient parser failure and contradicts the issue's degraded rule
Confidence: High — state includes lineage, revision, and adapter identity and is checked on every read and mutation
Hardening: inline strongest-option check against issue acceptance bullets; no complexity escalation
Policy version: 1
Root invocation ID: syntax-continuity-20261217-2312
Reopen triggers: history operations are routed through the controller, or degraded results are specified to clear all provisional presentation
```

### AR-09 — runtime performance optimization (runtime)

```text
Authority: AI — delegated by --auto-design
Eligibility: implementation data-structure and lifecycle performance mechanism inside confirmed issue scope; no new dependency, framework, or public behavior change
Objective: keep near-ceiling 100k-span edits and validation within bounded interaction costs while preserving public immutable presentation semantics
Decision: store mutable presentation spans only inside the controller snapshot, rebase them in place on accepted edits, lazily materialize/cache a detached frozen public `presentationSyntax` view, and let package-internal projection read the controller-owned spans through a non-barrel reader; clear stale exact language results on accepted mutation; descriptor-safe own-data validation with a category set plus frozen detached output; add 100k validation and offset-0 start-edit perf budgets and include the perf file in the serial gate
Evidence: phase 1 performance audit measured 100k-span offset-0 edits at p50 ~25ms/p95 ~69ms and 100k validation ~194ms; after optimization the same scenarios measured ~2ms p50 / ~4ms p95 for edits and ~14–21ms warm validation (~53ms including install); correctness review had no findings
Rejected alternatives: relaxing the 16ms interaction budget (masks the defect); mutating publicly returned frozen spans (breaks immutability); weakening validation to skip order/category/bounds checks (unsafe)
Strongest counterargument: lazy public freezing means a host reading the public getter after every edit pays an O(spans) copy; default CodeEditor projection uses the internal reader and hosts normally read inspection snapshots, not per-frame hot paths
Confidence: High — verified by focused tests and measured locally
Hardening: inline perf re-check; scoped independent performance re-review required for the fix diff
Policy version: 1
Root invocation ID: syntax-continuity-20261217-2312
Reopen triggers: public API requires the getter to expose live mutable storage, projection stops using the internal reader, or validation security tests require accessor non-revocation rather than guarded exception handling
```

### AR-07 — performance and gates

```text
Authority: AI — delegated by --auto-design
Eligibility: testing strategy, performance engineering, and verification sequencing within confirmed scope
Objective: prove linear behavior near configured ceilings and keep all existing gates green
Decision: add spec-first render continuity tests, implementation transform/lifecycle/Unicode/hostile tests, a performance test near hard ceilings and repeated typing, and run focused package/showcase/docs checks plus `yarn verify:local`; refresh generated skill API references and changelog/docs
Evidence: existing perf test conventions use `enforceCodeEditorPerformanceBudgets` (`test/performance-policy.ts`); package test config includes `*.perf.test.ts`; issue verification checklist requires focused code-editor checks, docs, performance, and showcase coverage
Rejected alternatives: extending only functional tests (does not guard multiplicative regressions); delaying docs/generated refresh (fails project gates)
Strongest counterargument: wall-clock budgets are noisy in shared CI, so authoritative timing stays in serial perf runs while regular tests keep functional bounds
Confidence: High — follows existing repository test patterns
Hardening: inline check; no complexity escalation
Policy version: 1
Root invocation ID: syntax-continuity-20261217-2312
Reopen triggers: performance harness changes or verified budgets require a different ceiling
```

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 8 candidates · 0 residual limits · Effort: high→inherited (inline coverage review) · Independence: uniform-effort · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #194, code-editor controller/scheduler/projection/showcase source, existing tests and docs

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Issue #194 affected surface, package boundary, docs/generated closure | None | AR-01, AR-02, AR-08 | Scope stays inside code-editor, showcase, docs/skill/generated surfaces | High |
| C2 | Behavior and edges | Rebase boundaries, multi-edit coordinates, Unicode UTF-16, degraded/stale/foreign/rejected/clear/replace/history, structural safety | None | AR-03, AR-04, AR-05 | Matrix covers start/middle/end, positive/zero/negative deltas, token boundaries, undo/redo | High |
| C3 | Technical and data | Presentation snapshot shape, exact `languageResult` separation, validation limits, scheduler previous-result contract | None | AR-02, AR-03 | Additive getter plus focused helper; no scheduler contract change | High |
| C4 | Risk and stakeholders | Performance near hard ceilings, retention, theme precedence, compatibility, showcase incremental reuse, gates | None | AR-06, AR-07 | Linear sweep, perf test, existing roles/precedence unchanged | High |

**Source note:** merged inline coverage review of issue #194 and repository evidence into AR-01–AR-08.
