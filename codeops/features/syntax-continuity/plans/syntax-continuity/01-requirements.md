# Requirements: Syntax Continuity (Issue #194)

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [GitHub issue #194](https://github.com/blendsdk/jsvision/issues/194) — the owning issue
> **CodeOps Artifact Schema**: 1

## Issue sources

| Ref | External | Provenance |
|-----|----------|------------|
| gh:194 | no | Repository issue; diagnosed on `feat/codeeditor-fixes-1` at `e29f31d0b6ef7f0038a62da19cc161af5e4a0aef`; paraphrased here |

## Scope

Implement GitHub issue #194: keep unaffected syntax presentation stable during accepted typing
edits while local language analysis is stale, without weakening exact-result or structural safety.

### In scope

- **R1.1 — Revision-current presentation syntax.** Controller owns a separate syntax-presentation
  snapshot that is installed from validated exact ready results and linearly rebased across
  accepted atomic mutations using original UTF-16 coordinates; exact `languageResult` retains
  exact lineage/revision semantics. *(AR-02–AR-04)*
- **R1.2 — Edit correctness.** Insertions, deletions, replacements, token boundaries,
  intersections, multi-edit transactions, surrogate pairs, combining characters, wide characters,
  and hostile/excessive input produce frozen sorted non-overlapping bounded spans with no guessed
  categories. *(AR-03)*
- **R1.3 — Lifecycle and structural safety.** Stale/foreign/invalid results do not overwrite newer
  presentation state; degraded results never replace a newer presentation snapshot and unrelated
  adapter syntax is cleared; `setLanguageResult(undefined)`, reload, replacement, disposal, plain
  language, and out-of-band revision drift (including undo/redo) clear provisional syntax. Folds and
  bracket pairs remain exact-revision-only. *(AR-04, AR-05)*
- **R1.4 — Projection and immediate edit rendering.** `CodeEditor`/`projectCodeEditor` projects
  `presentationSyntax` for syntax styles while caret, source, selection, viewport updates, bracket
  matching, and repaint remain immediate; presentation precedence and live theme resolution are
  unchanged. *(AR-02, AR-05)*
- **R1.5 — Showcase incremental reuse.** The code-editor showcase retains the last exact result
  accepted for the same lineage and adapter and passes it as the fourth `LanguageScheduler.analyze()`
  argument; its test keeps exact-result staleness assertion and adds an immediate syntax-continuity
  render assertion before fresh analysis settles. *(AR-06)*
- **R1.6 — Performance and coverage.** Rebase is linear in ordered spans plus edits and tested near
  the 100,000-decoration and 5,000-edit hard ceilings plus repeated single-character typing and
  retention/counter invariants; spec/impl/Unicode/showcase/docs checks pass. *(AR-07)*
- **R1.7 — Compatibility and documentation.** `languageResult` and existing consumers keep exact
  semantics; additive `presentationSyntax` getter gets JSDoc/example; docs-site syntax guidance,
  changelog, and generated skill API reference are refreshed. *(AR-08)*

### Out of scope

Redesigning `LanguageScheduler` to publish syntax/folds/brackets progressively; consolidating the
built-in adapter's separate syntax/fold/bracket scans; moving language scheduling ownership into
`CodeEditorController`; guessing categories for inserted/intersected source; provisionally
transforming folds or bracket pairs; delaying source/caret repaint until parsing completes;
redesigning undo/redo history routing; new dependencies or packages. *(AR-08)*

## Functional Requirements

### Must Have

- Accepted edits never erase unaffected syntax roles from currently projected cells.
- A token intersecting an edit temporarily uses base/active-line styling until exact analysis.
- Exact parser output replaces provisional spans without a whole-document base-style frame.
- Continuous rapid typing leaves unaffected syntax visible while analysis is superseded.
- `languageResult` remains exact-revision-only; folds/bracket pairs disappear immediately when stale.
- All lifecycle, Unicode, hostile-input, and performance acceptance items in
  `07-testing-strategy.md` ST-1–ST-8 hold.

### Should Have

- Hosts can inspect the revision-current spans through `controller.presentationSyntax`.
- Showcase and docs demonstrate the previous-exact-result incremental integration pattern.

### Won't Have

All items listed under Out of scope above.

## Technical Requirements

### Performance

- Rebase is O(number of ordered spans + number of edits); no nested span-by-edit loop.
- Bounded worst-case near 100,000 spans and 5,000 edits stays within repository interaction budgets;
  repeated typing retains one replaced snapshot, not prior arrays or parser generations.
- Parser-run, LSP-request, and assistance-request counts do not increase due to provisional
  presentation.

### Compatibility

- Existing `LocalLanguageResult`, `languageResult`, projection precedence, themes, and public
  signatures remain compatible; only an additive getter is added.
- JavaScript, TypeScript, PostgreSQL, and plain-language behavior are covered where applicable.

### Security

- Syntax validation rejects malformed/hostile span objects without invoking untrusted accessors or
  leaking out-of-bounds data; projected text remains sanitized and bounded by existing limits.
- No new external input or trust boundary; rebase only transforms already validated parser output
  from the trusted controller boundary.

## Scope Decisions

| Decision | Options Considered | Chosen | Rationale | AR Ref |
|----------|--------------------|--------|-----------|--------|
| Presentation API | Public getter / internal-only seam | Public `presentationSyntax` getter | Matches issue concept, enables host/test inspection, additive compatibility | AR-02 |
| Rebase implementation | Focused linear module / nested loop in controller | Focused linear `syntax-rebase.ts` | Keeps controller small, enforces linear worst case, testable in isolation | AR-03 |
| Degraded result behavior | Replace presentation with empty / preserve same-adapter snapshot and clear unknown adapter | Preserve same-adapter, clear different adapter | Honors "degraded must not replace newer snapshot" and "no unrelated syntax" | AR-04 |
| Structural data | Rebase provisionally / keep exact-only | Keep exact-only | Prevents wrong folds/brackets and hidden/mis-matched source | AR-05 |
| Showcase reuse | Pass last result always / retain same lineage+adapter only | Same lineage+adapter only | Matches scheduler retained-state contract and avoids cross-document reuse | AR-06 |

## Acceptance Criteria

1. An accepted edit in a highlighted document keeps unaffected syntax roles in the immediately
   projected frame; intersected token renders base until fresh analysis; exact output replaces
   provisional spans without a base-style flash.
2. Insert/delete/replace, boundary, multi-edit, Unicode UTF-16, hostile/excessive input, and output
   invariants match `07-testing-strategy.md` ST-2–ST-6.
3. Stale/foreign/rejected/degraded/cleared/replaced/disposed/history behavior matches ST-7;
   folds and brackets remain exact-revision-only.
4. Performance and counter/retention invariants match ST-8; showcase incremental reuse and
   immediate continuity assertion pass.
5. Focused code-editor/showcase/docs checks, generated skill API refresh, `yarn lint:fix`, and
   `yarn verify:local` pass (CI owns full `yarn verify`).
