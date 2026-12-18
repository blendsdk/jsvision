# Testing Strategy: Syntax Continuity

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

### Coverage Goals

| Code type | Target |
|---|---|
| Core controller/helper logic | 90% |
| Projection/showcase integration | 80% |
| Docs/examples | 60% |

- Test names state behavior: `should [expected behavior] when [condition]`.
- Integration tests cover editor projection, showcase scheduling, and lifecycle boundaries; E2E is
  N/A (headless deterministic Vitest oracles cover the feature; manual TTY check is recorded in
  execution evidence).

## Test Slices & Groups

N/A — full verify only (no test map or scoped `**Task verify**` command declared). Focused package
commands are run during tasks for fast feedback; `**Verify**` gates use `yarn verify:local` and CI
owns full `yarn verify`.

## 🚨 Specification Test Cases (MANDATORY — NON-NEGOTIABLE)

> Derived from `01-requirements.md`, `03-01`, `03-02`, and `00-ambiguity-register.md`. In-code
> traceability comments quote the plain-language behavior, never ST/AR/Req IDs or plan paths.

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|------------------|----------------------------|--------|
| ST-1 | Highlighted TypeScript document; render before edit; type one character inside a token without awaiting parser; render immediately | Unaffected tokens elsewhere retain syntax roles; edited/intersected token uses base or active-line style (no guessed category); caret and source text update immediately; exact `languageResult` is `undefined` | R1.1, R1.4, AR-02, AR-04 |
| ST-2 | After ST-1, settle fresh exact analysis and install exact result | Exact syntax roles replace provisional output; no frame where all unaffected syntax reverts to base; `languageResult` identity matches current revision; provisional spans match unbounded rebased result | R1.1, R1.6, AR-03, AR-04 |
| ST-3 | Insertions at document start/middle/end; deletions at start/middle/end; replacements with positive, zero, and negative length deltas | Spans entirely before edit keep coordinates; spans entirely after shift by UTF-16 length delta; intersecting spans are removed; no category invented | R1.2, AR-03 |
| ST-4 | Insert inside highlighted token; insert at token start boundary; insert at token end boundary; single edit spanning multiple syntax categories | Strict-interior insertion removes that token span; boundary insertion preserves span on original side and shifts following span; multi-category intersection removes every intersecting span; output remains sorted non-overlapping | R1.2, AR-03 |
| ST-5 | Multi-edit transaction (including one before and one inside/after another span) and Unicode text around edit boundaries (surrogate pairs, combining characters, wide characters, ASCII) | All edits interpreted in transaction original UTF-16 coordinates; output sorted/non-overlapping; arithmetic uses UTF-16 code-unit lengths not code-point or cell widths; no `from < 0`, `to > document.length`, or `from >= to` | R1.2, AR-03 |
| ST-6 | Empty/rejected/read-only/stale/over-limit mutation; hostile exact result (bad coords/category/order/overlap/over-limit) | Failed mutations leave presentation syntax unchanged; hostile result is rejected and does not replace newer presentation or exact state; parserRun/LSP/assistance counters unchanged by presentation work | R1.2, R1.3, R1.6, AR-03, AR-04 |
| ST-7 | Stale/superseded result after newer edit; foreign-lineage result; degraded exact result same/different adapter; `setLanguageResult(undefined)`; document reload/replace; disposal; undo/redo out-of-band revision | Stale/foreign/rejected results cannot overwrite newer presentation; degraded never replaces same-adapter newer snapshot and clears unrelated adapter spans; undefined/plain/reload/replace/dispose clear presentation; out-of-band revision drift yields empty and next mutation clears; exact `languageResult` remains exact-only | R1.3, R1.5, AR-04 |
| ST-8 | Folds and bracket pairs installed before an edit; showcase typed input; near-hard-limit spans/edits and repeated single-character typing | Folds and bracket highlighting disappear immediately after edit until exact analysis; showcase supplies previous exact result only for same lineage+adapter and keeps immediate continuity assertion; rebase near 100,000 spans/5,000 edits and repeated typing stays within budget with one retained snapshot and unchanged parser/LSP/assistance counts | R1.5, R1.6, AR-05–AR-07 |

## Test Categories

### Specification Tests (from ST-cases above)

> Written BEFORE implementation; filed as `syntax-continuity.spec.test.ts`.

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/code-editor/src/ui/syntax-continuity.spec.test.ts` | ST-1, ST-2, ST-4, ST-6, ST-7, ST-8 (projection/lifecycle/structural) | CodeEditor + controller |

### Implementation Tests (edge cases, internals)

> Written AFTER implementation; filed as `syntax-rebase.impl.test.ts` plus updated existing test.

| Test File | Description | Priority |
|---|---|---|
| `packages/code-editor/src/syntax-rebase.impl.test.ts` | Rebase table/boundaries/multi-edit/UTF-16/hostile/immutable output; controller lifecycle, stale/foreign/degraded/rejected/clear/reload/dispose/history, counter invariants | High |
| `packages/code-editor/src/ui/code-editor.impl.test.ts` | Existing stale result case updated: exact `languageResult` undefined while presentation syntax survives | High |
| `packages/examples/code-editor-demo/code-editor-demo.impl.test.ts` | Showcase previous-result reuse and immediate syntax continuity render before fresh analysis | High |
| `packages/code-editor/src/syntax-rebase.perf.test.ts` | Worst-case 100k spans × 5k edits linear bound; repeated single-character edits over large span collection; retention/counter checks | High |

### Integration Tests

| Test | Components | Description |
|---|---|---|
| Syntax continuity spec | CodeEditor projection, controller mutation, exact install | Type without awaiting analysis; verify immediate roles and exact replacement |
| Showcase implementation | Demo scenario, scheduler, controller, view | Type in TypeScript window; exact result stale but rendered syntax roles persist |
| Docs/API checks | Docs-site syntax page, skill API generator, JSDoc | Snippet compiles conceptually; `presentationSyntax` documented/generated |

### End-to-End Tests

N/A — no new TTY/process boundary; manual TTY check of `yarn workspace @jsvision/examples demo:code-editor` is recorded in execution evidence.

## Test Data

### Fixtures Needed

- Deterministic TypeScript/JS/PostgreSQL/plain snippets with multiple token categories and known
  UTF-16 offsets.
- Synthetic macro/numeric/wide/combining strings around edit boundaries.
- Ordered non-overlapping span sets (small tables plus generated 100,000-span fixture and 5,000-edit
  transaction).

### Mock Requirements

Prefer real `CodeEditor`, `CodeEditorController`, `CodeEditorDocumentModel`, and deterministic
`LanguageScheduler`; no external mocks required. Use custom adapters only to produce controlled
degraded/stale results.

## Verification Checklist

- [ ] All ST-1–ST-8 cases defined with concrete input/output pairs
- [ ] Every ST case traces to requirement/spec/AR entry
- [ ] Specification tests written BEFORE implementation
- [ ] Specification tests verified to FAIL before implementation (red phase)
- [ ] All specification tests pass after implementation (green phase)
- [ ] Implementation tests written for edges, lifecycle, Unicode, hostile/perf
- [ ] Focused package/showcase/docs checks pass; `yarn verify:local` passes
- [ ] No regressions in existing tests
