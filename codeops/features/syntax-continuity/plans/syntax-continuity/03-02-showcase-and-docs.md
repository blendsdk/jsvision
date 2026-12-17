# Showcase and Documentation: Syntax Continuity

> **Document**: 03-02-showcase-and-docs.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Align the code-editor showcase with the documented incremental scheduler pattern and make the
syntax-continuity contract visible in consumer docs, changelog, and generated API references.
*(AR-06–AR-08)*

## Showcase Scheduling

### Current Implementation

`packages/examples/code-editor-demo/scenarios.ts` creates one scheduler per scenario and
`analyzeCurrentDocument()` runs:

```ts
return scheduler.analyze(adapter, document.text, document.identity).then((result) => {
  if (disposed) return;
  controller.setLanguageResult(result);
  editor.invalidate();
});
```

It never passes the previous exact result, so the Lezer adapter cannot reuse retained tree
fragments. Language switching calls `document.replaceDocument()` directly, changing lineage.

### Proposed Changes

- Retain `let previousLanguageResult: LocalLanguageResult | undefined` in scenario scope (or
  adjacent to `scheduler`/`analyzeCurrentDocument`).
- For each analysis, pass the previous result only when it matches both the selected adapter id and
  the current document lineage:

```ts
const previous =
  previousLanguageResult !== undefined &&
  previousLanguageResult.adapterId === adapter.id &&
  previousLanguageResult.identity.lineage === document.identity.lineage
    ? previousLanguageResult
    : undefined;
return scheduler.analyze(adapter, document.text, document.identity, previous).then((result) => {
  if (disposed) return;
  controller.setLanguageResult(result);
  if (
    result.state === 'ready' &&
    controller.languageResult?.identity.lineage === result.identity.lineage &&
    Number(controller.languageResult?.identity.revision) === Number(result.identity.revision)
  ) {
    previousLanguageResult = result;
  }
  editor.invalidate();
});
```

- When adapter is missing/plain, `controller.setLanguageResult(undefined)` already clears language
  state; clear `previousLanguageResult` as well when the adapter changes or document is replaced so
  later analyses cannot reuse an outdated retained object even if an adapter id recurs on a new
  lineage.
- Never pass provisional presentation spans to the scheduler; `presentationSyntax` is render-only.

## Showcase Test

Extend `packages/examples/code-editor-demo/code-editor-demo.impl.test.ts` case
`lays out the live editor, accepts typed input after Tab, and refreshes syntax by revision`:

- Keep `expect(editor.controller.languageResult).toBeUndefined()` immediately after accepted key.
- Before `await vi.waitFor(...)` settles fresh analysis, project the editor immediately and assert
  the rendered line still contains syntax roles outside the edited character (for example, `interface`
  remains a `keyword`/syntax role cell and other unaffected tokens retain their syntax roles while
  the inserted `Z` cell uses base/active-line role), proving no whole-document base-style flash.
- After settlement, keep existing assertions that exact `languageResult` matches current identity
  and syntax length > 0, and assert fresh exact roles are present.

## Documentation and Generated Surfaces

- Update `packages/docs-site/components/code-editor/languages-and-syntax.md` with a concise
  explanation/snippet of the host integration pattern: keep exact results revision-aware, pass the
  previous exact result for incremental parsing, and rely on controller presentation syntax between
  edits; note structural folds/brackets remain exact-only and degraded/plain states are safe.
- Add an Unreleased `Fixed` (and/or `Added`) entry to `CHANGELOG.md` describing uninterrupted syntax
  styling during stale analysis and additive `presentationSyntax`.
- Refresh generated skill API reference with `yarn skill:api` so `CodeEditorController.presentationSyntax`
  and its JSDoc lead sentence appear in `tools/jsvision-skill/references/api/code-editor.md`.
- JSDoc on the new getter is written for SDK consumers (what it is, exact-vs-provisional semantics,
  lifecycle clearing, and an `@example`), with no process/plan references. *(AR-08)*

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|------------|-------------------|--------|
| Previous result from old lineage/adapter | Do not pass to scheduler; clear retained reference on replacement/plain | AR-06 |
| Stale result settles after disposal or language switch | Existing `disposed` check plus controller exact-identity guard; do not retain stale result | AR-06 |
| Docs snippet drift | Snippet uses current public APIs and matches showcase test; docs checks/jsdocs stay green | AR-08 |

## Testing Requirements

- Showcase implementation test proves exact-result staleness and immediate syntax role continuity.
- Focused examples typecheck/tests, docs-site typecheck/focused tests, `yarn skill:api`/`yarn skill:check`,
  and `yarn check:docs` pass.
