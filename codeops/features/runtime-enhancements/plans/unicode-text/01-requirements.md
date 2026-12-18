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
- RD-02 R2.9–R2.10 — editor helper reuse, updated limitation tests/docs (including the deliberate
  requirements-driven update of the docs-site guide spec/impl oracle), and full spec/impl test
  coverage. *(Plan AR-07, AR-08)*
- RD-02 R2.11 — plain/simple-cluster performance fast paths, existing frame budgets, and the
  width-mode audit of public `Surface` and non-control text-measuring UI helpers.

### Deferred / out of this plan

- No RD-02 requirements are deferred. Terminal emoji-width probing, code-editor public API
  changes, and non-Input widget internal rewrites remain out of scope. *(Plan AR-09)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| Core text API names | `graphemeSegments`, `nextGraphemeBoundary`, `prevGraphemeBoundary`, `graphemeWidth`, `stringWidth` (plus expanded `charWidth(codepoint, widthMode = 'wcwidth')`) | Plan AR-03 |
| Data source/rules | `Intl.Segmenter` + strict generated Unicode 15.1 W/F/A/zero-width/emoji tables (no coarse overrides) + explicit emoji cluster rule | Plan AR-02 |
| Width propagation | Optional `widthMode` parameters + `LayoutMeasureContext` from `RenderRoot` caps; `ScreenBuffer` constructor/setter policy; `setCaps` marks reflow pending when `widthMode` changes; audit includes Surface, ProgressBar, editor geometry/dialogs, ButtonGroup, StatusItem, Calendar | Plan AR-04 |
| Input invariants | UTF-16 boundary indices; cluster-aware editing/render/mouse; display-column `firstPos` aligned to clusters; mouse clicks map to cluster starts; HR-58 truncate-at-cluster-boundary + whole-cluster cap | Plan AR-05 |
| Tests/docs | Keep component spec oracles; deliberately update the requirements-superseded docs-site Unicode guide spec/impl oracle, guide/lab copy, and Text/Input component pages; update old limitation impl tests; add spec/impl oracles and width-mode consistency tests | Plan AR-07, AR-08 |

## Acceptance Criteria

1. Grapheme width/segmentation matches the specified cluster examples and never splits clusters in
   cells, measurement, wrapping, clipping, or fallback; direct `set()` clusters/width-0 marks follow
   AR-06.
2. Rendering/layout/measurement agree for both width modes (including `RenderRoot.setCaps` width-mode
   relayout), and default calls remain `wcwidth`.
3. `Input` operations stay on cluster boundaries, never corrupt UTF-16, and render/map mouse/scroll
   in display columns per AR-05.
4. Existing component suites remain valid (with the deliberate docs-site guide oracle update and
   intentional limitation-test/doc updates documented), new spec/impl tests pass, docs/guide/component
   pages and generated API/skill surfaces are updated, and `yarn verify:local` passes.
