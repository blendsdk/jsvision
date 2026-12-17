# Requirements: Unicode Text Correctness

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [RD-02](../../requirements/RD-02-unicode-grapheme-text.md) — the OWNING requirements doc
> **CodeOps Artifact Schema**: 1

## Scope of this plan (delta view)

### In this plan

- RD-02 R2.1–R2.6 — shared segmentation/width tables, cell rendering, measurement/wrapping, and
  width-mode propagation through rendering/layout/drawing. *(Plan AR-01–AR-04, AR-06)*
- RD-02 R2.7–R2.8 — grapheme-aware `Input` editing, paste/validators/maxLength, rendering, caret,
  selection, and mouse mapping. *(Plan AR-05)*
- RD-02 R2.9–R2.10 — editor helper reuse, updated limitation tests/docs, and full spec/impl test
  coverage. *(Plan AR-07, AR-08)*
- RD-02 R2.11 — plain/simple-cluster performance fast paths and existing frame budgets.

### Deferred / out of this plan

- No RD-02 requirements are deferred. Terminal emoji-width probing, code-editor public API
  changes, and non-Input widget internal rewrites remain out of scope. *(Plan AR-09)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| Core text API names | `graphemeSegments`, `nextGraphemeBoundary`, `prevGraphemeBoundary`, `graphemeWidth`, `stringWidth` (plus expanded `charWidth`) | Plan AR-03 |
| Data source/rules | `Intl.Segmenter` + Unicode 15.1 generated width/zero-width tables + explicit emoji cluster rule | Plan AR-02 |
| Width propagation | Optional `widthMode` parameters + `LayoutMeasureContext` from `RenderRoot` caps; `ScreenBuffer` active width-mode policy | Plan AR-04 |
| Input invariants | UTF-16 boundary indices; cluster-aware editing/render/mouse; `maxLength` UTF-16 with whole-cluster cap | Plan AR-05 |
| Tests/docs | Update old-limitation tests/docs; add spec/impl oracles and width-mode consistency tests | Plan AR-07, AR-08 |

## Acceptance Criteria

1. Grapheme width/segmentation matches the specified cluster examples and never splits clusters in
   cells, measurement, wrapping, clipping, or fallback.
2. Rendering/layout/measurement agree for both width modes and default calls remain `wcwidth`.
3. `Input` operations stay on cluster boundaries, never corrupt UTF-16, and render/map mouse in
   display columns.
4. Existing suites (with intentional limitation-test updates), new spec/impl tests, docs/guide
   updates, generated API/skill surfaces, and `yarn verify:local` pass.
