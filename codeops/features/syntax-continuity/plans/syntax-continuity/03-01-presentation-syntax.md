# Presentation Syntax Core: Syntax Continuity

> **Document**: 03-01-presentation-syntax.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Separate exact language analysis from revision-current syntax presentation. The controller owns a
single presentation snapshot built from validated exact parser syntax and linearly rebased across
accepted document mutations; structural data remains exact-only. *(AR-02–AR-05)*

## Architecture

### Current Architecture

- Exact `languageResult` getter gates stored result by lineage + revision.
- Projection receives `controller.languageResult?.syntax`, which becomes `undefined` immediately
  after every accepted mutation.
- `applyMutation` snapshots normalized edit inputs, creates/applies a document transaction, updates
  fold reconciliation metadata, queues one document event, and synchronizes LSP.

### Proposed Changes

#### `packages/code-editor/src/syntax-rebase.ts` (new)

Focused helper module with no controller dependency:

```ts
export interface SyntaxRebaseEdit {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

export function validateSyntaxSpans(
  value: unknown,
  documentLength: number,
  maximum: number,
): readonly SyntaxSpan[] | undefined;

export function rebaseSyntaxSpans(
  spans: readonly SyntaxSpan[],
  edits: readonly SyntaxRebaseEdit[],
  nextDocumentLength: number,
  maximum?: number,
): readonly SyntaxSpan[];
```

- `validateSyntaxSpans` reads only own data properties defensively, rejects non-array, over-limit,
  unsafe/non-integer coordinates, `from < 0`, `to > documentLength`, `from >= to`, unknown
  categories, unsorted spans (by `from`, then `to`), and overlapping spans (`next.from < prev.to`);
  returns a detached frozen array of frozen `SyntaxSpan` objects (or `undefined` when invalid).
  *(AR-03)*
- `rebaseSyntaxSpans` accepts validated ordered non-overlapping spans and ordered non-overlapping
  edits expressed in the transaction's original UTF-16 coordinates. It performs one sweep:
  - advance an edit pointer while `edit.to <= span.from`, accumulating `delta += edit.text.length -
    (edit.to - edit.from)`;
  - if the next edit has `edit.from < span.to` (after the pointer advance) the span intersects an
    edit — including a zero-width insertion strictly inside it — and is dropped;
  - otherwise emit `{ from: span.from + delta, to: span.to + delta, category: span.category }`;
  - boundary rules fall out naturally: a span ending at `edit.from` is before and unchanged; a
    span starting at a zero-width insertion `edit.from === edit.to` is after and shifts by the
    insertion length; a strict-interior insertion satisfies `edit.from < span.to && edit.to >
    span.from`.
  - Multiple edits use original coordinates throughout; output is naturally sorted, non-overlapping,
    and bounded by `nextDocumentLength`. Freeze output objects/array. If inputs fail defensive
    validation (non-array, invalid coordinates, unsorted/overlapping edits/spans, output bounds),
    return the frozen empty array instead of throwing or leaking malformed spans. *(AR-03)*
- Complexity is O(spans + edits): one advancing edit pointer and one check per span; sorted inputs
  never rescanned per span.

#### `CodeEditorController` changes (`packages/code-editor/src/controller.ts`)

Add internal snapshot:

```ts
interface PresentationSyntaxSnapshot {
  readonly lineage: string;
  revision: number;
  readonly adapterId: string;
  readonly spans: MutableSyntaxSpan[];
}
#presentationSyntax: PresentationSyntaxSnapshot | undefined;
#presentationSyntaxView: readonly SyntaxSpan[] | undefined;
```

- Public getter `presentationSyntax: readonly SyntaxSpan[]`: validates the snapshot
  lineage/revision/current identity, lazily materializes and caches a detached frozen view
  (`freezeSyntaxSpans`) so callers cannot observe or corrupt internal mutable span records, and
  clears stale snapshots on read. Internal terminal projection uses the package-internal
  `readCodeEditorPresentationSyntax(controller)` reader to avoid per-frame frozen copies while
  still rendering through `projectCodeEditor` normalization. JSDoc explains exact-vs-provisional
  separation and includes an `@example`. *(AR-02, AR-04, AR-09)*
- `setLanguageResult(result)`:
  - `result === undefined`: clear exact state and presentation snapshot exactly as existing clear
    path does, increment parserRuns/recover parser as before, queue coalesced presentation event.
  - non-undefined with lineage/revision not matching current document: ignore entirely (existing
    stale/foreign behavior); no state, counters, or event changes.
  - exact current result: validate syntax with `validateSyntaxSpans(result.syntax,
    document.text.length? snapshot.length, this.limits.decorations)`; if invalid return without
    changing exact/presentation state (rejected). Validate/filter folds through existing
    `validateFoldableRegions` path.
  - If `result.state === 'ready'`: install exact result as today and replace presentation snapshot
    with mutable copies of `validatedSyntax`, invalidating the cached frozen public view.
  - If `result.state === 'degraded'`: install exact degraded result/folds/degradation through
    existing path; do not replace a same-lineage/same-adapter presentation snapshot (a newer
    provisional snapshot survives transient failure); clear presentation snapshot if its adapterId
    differs from the degraded result's adapterId (no unrelated syntax). *(AR-04)*
  - After any accepted install/clear, queue the existing coalesced presentation event
    (`#queueEvent({kind:'presentation', presentation:this.#presentation})`) so views repaint. *(AR-04)*
- `applyMutation`:
  - capture `before` as today; after `result.accepted`, determine ordered accepted edits from the
    detached snapshot (linear order check; sort copy only when input order is unsorted). Rebase
    snapshot only when snapshot lineage matches `before.lineage` and snapshot revision equals
    `before.revision`; otherwise clear snapshot (out-of-band revision/lineage drift such as
    undo/redo or direct document mutation).
  - call `rebaseMutableSyntaxSpans(snapshot.spans, orderedEdits, this.document.snapshot.length)`
    to mutate/compact internal spans in place, update snapshot revision, and invalidate the cached
    frozen public view.
  - clear the exact `#languageResult` reference after rebasing so prior-generation syntax arrays
    are not retained alongside presentation state. *(AR-09)*
  - rejected/read-only/stale/over-cap mutations never reach rebase, so presentation is unchanged.
  - existing fold reconciliation, LSP sync, event queue, and structural behavior remain untouched.
- Syntax validation walks untrusted spans with descriptor-safe own-data reads (never invoking
  accessors or accepting inherited span properties), validates ordering/bounds/categories via a
  category set, and returns a detached frozen copy; pure `rebaseSyntaxSpans` shares the normalized
  edit/sweep core and freezes detached output. Perf tests cover near-ceiling validation and
  offset-0 100k-span edits in addition to the 100k/5k linear sweep;
  `scripts/check-performance.mjs` includes the new perf file. *(AR-03, AR-09)*
- `#reloadExternalText`: clear presentation snapshot along with exact/fold state.
- `dispose`: clear presentation snapshot.
- Direct `document.replaceDocument` changes lineage without controller notification; getter and
  next accepted mutation detect mismatch and expose/clear empty presentation state. *(AR-04)*
- History bypass (`document.undo()`/`redo()`): revision advances without `applyMutation`; getter
  detects revision mismatch and returns empty; next accepted mutation clears instead of rebasing
  stale coordinates. No history routing change. *(AR-04)*

#### Projection (`packages/code-editor/src/ui/code-editor.ts`)

- In `project`, pass `syntax: readCodeEditorPresentationSyntax(this.controller)` (the internal
  controller-owned spans) instead of `this.controller.languageResult?.syntax`; keep bracket lookup
  on exact `languageResult` so bracket highlighting disappears immediately when stale.
  `projectCodeEditor` normalization, precedence, live theme resolution, and rendering remain
  unchanged. *(AR-02, AR-05, AR-09)*
- Editing `invalidateLayout`/`onDocumentChange` ordering stays as-is: accepted edit queues a
  document event and triggers synchronous local repaint that now reads rebased syntax.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|------------|-------------------|--------|
| Invalid/hostile exact syntax result (bad coords, category, order, overlap, >limit) | Reject result; leave exact/presentation unchanged | AR-03 |
| Stale or foreign-lineage result | Ignore entirely; no event/counter change | AR-04 |
| Degraded exact result | Existing exact/degradation bookkeeping; never overwrite same-adapter presentation; clear different-adapter provisional spans | AR-04 |
| `setLanguageResult(undefined)` / plain language | Clear exact + presentation state | AR-04 |
| Reload/replace/dispose | Clear snapshot; direct lineage change invalidates on read/next mutation | AR-04 |
| Undo/redo out-of-band revision drift | Getter returns empty; next mutation clears rather than rebasing stale spans | AR-04 |
| Rejected/read-only/stale mutation | No document change, no rebase, no parser/LSP/assistance counters | AR-04 |
| Invalid helper input / output bounds | Defensive validation returns frozen empty spans | AR-03 |

## Testing Requirements

- Specification tests from `07-testing-strategy.md` ST-1, ST-2, ST-4, ST-7: immediate render
  continuity, exact replacement, structural staleness, lifecycle/stale/foreign/clear/replace/dispose.
  *(ST-1–ST-8)*
- Implementation tests for transformation boundaries, multi-edit coordinates, UTF-16 Unicode,
  hostile/excessive input, immutable output, history clearing, and unchanged metrics.
- Performance test near 100k spans/5k edits and repeated single-character typing.
