# Current State: Syntax Continuity

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `9fbb1145f`
> **Reviewed**: 2026-12-17 23:12
> **CodeOps Artifact Schema**: 1

## Existing Implementation

- `CodeEditorController` stores one `#languageResult` and `get languageResult` returns it only when
  both lineage and revision match the current document (`packages/code-editor/src/controller.ts:329-337`).
  `setLanguageResult` accepts `undefined` or an exact lineage/revision result, validates/filters
  folds, stores frozen result, updates degradation, and increments `parserRuns`; it does not validate
  syntax or maintain a separate presentation snapshot (`controller.ts:391-434`).
- `CodeEditor.project` reads bracket pairs from exact `languageResult` and passes
  `syntax: this.controller.languageResult?.syntax` into `projectCodeEditor`
  (`packages/code-editor/src/ui/code-editor.ts:438-453`). After an accepted edit invalidates layout
  and calls `onDocumentChange` (`code-editor.ts:655-663`, `723-731`), the exact result is stale, so
  projection receives `undefined` syntax and normalizes it to empty spans.
- Accepted mutations flow through `CodeEditorController.applyMutation` using a detached snapshot
  of validated edit inputs plus `document.createTransaction`/`document.apply`; transaction input
  normalization sorts edits in `document/transaction.ts:151-180` but the sorted normalized list is
  not exposed. `snapshotCodeEditorMutationInput` preserves input order.
- `LanguageScheduler.analyze(adapter, text, identity, previous?, options?)` retains parser state in a
  WeakMap keyed by the previous exact `LocalLanguageResult` object and rejects superseded
  generations; each capability yields before running (`languages/scheduler.ts:45-160`).
- The code-editor showcase calls `scheduler.analyze(adapter, document.text, document.identity)`
  without the previous result (`packages/examples/code-editor-demo/scenarios.ts:313`). Its test
  currently asserts `languageResult` is undefined right after typing and only waits for fresh
  syntax afterward (`code-editor-demo.impl.test.ts:170-200`).
- `editing-actions.ts` and `command-events.ts` call `document.undo()`/`redo()` directly outside
  `applyMutation`; controller cannot observe those revisions except through document identity.

## Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/code-editor/src/controller.ts` | Controller state/mutation/lifecycle | Store presentation snapshot (lineage/revision/adapter/spans), validate/install/clear, rebase on accepted edits, expose getter, queue repaint |
| `packages/code-editor/src/syntax-rebase.ts` (new) | Focused syntax validation/rebase helper | Export validation and linear ordered rebase with UTF-16 edit deltas |
| `packages/code-editor/src/ui/code-editor.ts` | Terminal projection | Pass `presentationSyntax` for syntax; keep brackets exact |
| `packages/code-editor/src/ui/code-editor.impl.test.ts` | Existing stale-syntax case | Keep exact result unavailable assertion, add presentation survival assertion |
| `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` (new) | Spec oracle | Render/type/render/analyze continuity and lifecycle/structural behavior |
| `packages/code-editor/src/syntax-rebase.impl.test.ts` (new) | Implementation tests | Boundary, multi-edit, Unicode, hostile, lifecycle, counters |
| `packages/code-editor/src/syntax-rebase.perf.test.ts` (new) | Performance test | Near 100k spans/5k edits, repeated typing, bounded retention |
| `packages/examples/code-editor-demo/scenarios.ts` | Showcase scheduling | Retain previous exact same-lineage+adapter result; pass fourth arg |
| `packages/examples/code-editor-demo/code-editor-demo.impl.test.ts` | Showcase test | Add immediate syntax-continuity render assertion before fresh result |
| `packages/docs-site/components/code-editor/languages-and-syntax.md` | Consumer guidance | Document continuity/lifecycle and incremental scheduler reuse |
| `CHANGELOG.md` | Release notes | Unreleased fixed/added entry |
| `tools/jsvision-skill/references/api/code-editor.md` | Generated skill API | Regenerate with `yarn skill:api` for `presentationSyntax` |

## Code Analysis

The flicker is an all-or-nothing gating problem, not a renderer problem: exact identity gating is
correct for folds/brackets but too coarse for syntax. Syntax spans can be transformed safely across
known edits because edits are normalized, ordered, non-overlapping, and translated in UTF-16
document offsets. The new state must therefore be a presentation-only snapshot with its own
lineage/revision/adapter provenance, never passed back to the scheduler as exact parser state.

## File-size verdicts

| Path | Lines | Verdict | Reason / AR |
| ---- | ----- | ------- | ----------- |
| `packages/code-editor/src/controller.ts` | 1296 | keep-whole | Single controller facade; issue moves new rebase logic to a focused module and splitting shared lifecycle state is out of scope |
| `packages/code-editor/src/ui/code-editor.ts` | 785 | keep-whole | Single terminal view choreography class; change swaps one projection source and splitting shared viewport and routing state is out of scope |

Other touched existing files are under the 700/300-line thresholds (`scenarios.ts` 681,
`code-editor-demo.impl.test.ts` 217, `code-editor.impl.test.ts` 190) or excluded docs; new files are
designed with one concern and measured at phase end.

## Gaps Identified

1. **Stale syntax blanking**: projection reads syntax only from exact `languageResult`, so every
   accepted edit paints a base-style frame until async analysis completes.
2. **No provisional rebase**: no module validates or linearly transforms spans across atomic edits.
3. **Lifecycle coverage**: clearing/replacement/history drift need explicit invalidation to avoid
   styling wrong coordinates after out-of-band mutations.
4. **No incremental showcase reuse**: showcase omits the previous exact result, lengthening the
   analysis gap and missing the documented integration pattern.
5. **Test codifies flicker**: existing stale-syntax test only asserts exact result removal; needs
   separate presentation survival coverage and immediate showcase render assertion.

## Dependencies

### Internal Dependencies

- `CodeEditorDocumentModel` identity/transactions and UTF-16 offsets.
- `LanguageScheduler` retained WeakMap and exact `LocalLanguageResult` contract.
- `projectCodeEditor` syntax normalization/precedence and `CodeEditor` projection.
- Showcase `scenarios.ts` scheduling and docs-site language guide/skill generator.

### External Dependencies

None new. Existing `@codemirror/state` transaction validation and Lezer retained fragments remain
unchanged.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Multiplicative rebase cost near 100k spans × 5k edits | Medium | High | Ordered linear sweep with explicit perf test near ceilings |
| Stale/wrong spans after undo/redo or document replacement | Medium | High | Snapshot lineage/revision/adapter validation; clear on mismatch/reload/replace/dispose |
| Degraded/foreign result overwriting current presentation | Medium | Medium | Exact-identity gate, validation rejection, adapter check, never replace newer snapshot |
| Showcase retains stale parser result across language switch | Low | Medium | Retain only same lineage+adapter accepted exact result |
| Adding public member breaks API docs | Low | Low | Additive JSDoc/example, refresh skill API, keep compatibility tests green |
