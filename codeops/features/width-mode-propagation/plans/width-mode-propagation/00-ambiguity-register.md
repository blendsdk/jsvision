# Width Mode Propagation Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 6 items resolved
> **Last Updated**: 2026-12-17
> **Auto-design**: Inactive (issue-contract driven; no open product choices)
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Resolution | Authority | Status |
|---|---|---|---|---|---|
| AR-01 | Scope | Target issue, package set, and modification boundary | Issue-driven plan for GitHub issue #213: propagate `caps.unicode.widthMode` through `@jsvision/datagrid` and `@jsvision/code-editor`, plus the minimal internal UI host seam needed to expose active width mode at mount. No new packages or dependencies. | User issue #213 contract, 2026-12-17 | ✅ Resolved |
| AR-02 | Technical | Datagrid width-mode source and ownership | `EditableDataGrid` tracks active width mode from the render host at mount and `DrawContext.caps` at draw, keeps a reactive width-mode signal for auto-width/column/frozen-layout calculations, and passes width-mode providers/snapshots to popups. Drawing views use `ctx.caps.unicode.widthMode`; standalone components default to `wcwidth`. | Issue acceptance criteria; repository architecture | ✅ Resolved |
| AR-03 | Technical | Code-editor width-mode source and document geometry | `CodeEditorDocumentModel` owns the active width mode (optional create option + additive `setWidthMode`), defaulting to `wcwidth`; `CodeEditor`/`projectCodeEditor` sync it from `caps.unicode.widthMode`, and line extents/positions/projection/presentation use it. Geometry helpers accept optional trailing width mode defaulting to `wcwidth`. | Issue acceptance criteria; repository architecture | ✅ Resolved |
| AR-04 | Integration | UI mount-time width-mode seam | Add an optional internal `ViewHost.widthMode?()` implemented by `RenderRoot` returning `caps.unicode.widthMode`; no public barrel API change and existing hosts without it continue defaulting to `wcwidth`. | Existing `ViewHost` seam and additive compatibility requirement | ✅ Resolved |
| AR-05 | Verification | Test and verification strategy | Add spec-first tests for datagrid and code-editor width-mode behavior, implementation tests for internals/hostile cases, keep existing `wcwidth` tests green, update JSDoc/docs/changelogs where affected, run focused package typecheck/tests/check:docs and `yarn verify:local`. | Project CodeOps and AGENTS conventions | ✅ Resolved |
| AR-06 | Exclusions | Out-of-scope adjacent changes | No new dependencies, no renderer redesign, no changes to default `wcwidth` behavior, no selection/editing semantic changes, no unrelated specialist package rewrites, and no new public exports beyond additive width-mode methods/options documented with JSDoc/examples. | Issue scope + compatibility requirement | ✅ Resolved |

## Resolution notes

### AR-02 — datagrid surfaces

The datagrid already computes column/auto geometry in `EditableDataGrid` and passes shared geometry to
its child bands (`SortHeader`, `EditableGridRows`, `FooterBand`, `QuickFilterRow`). Width mode is a
grid-level measurement input: use `ViewHost.widthMode` at mount for the first layout, sync from
`DrawContext.caps` in `draw()`, make auto-width derivation depend on the width-mode signal, and use
`ctx.caps.unicode.widthMode` in every text-align/clip helper. Popups opened from the grid receive a
width-mode provider/snapshot so their desired sizing matches the grid.

### AR-03 — code-editor surfaces

The code-editor's `DocumentLineExtents` caches line widths/checkpoints and must be rebuilt when the
document width mode changes; `setWidthMode` does that only on an actual mode change. Projection and
presentation receive width mode from `caps`/the active editor mode; direct document helpers keep
optional trailing width-mode parameters defaulting to `wcwidth`.

### AR-04 — UI seam

`RenderRoot` already owns caps and implements `ViewHost`; exposing `widthMode()` there lets mounted
specialist views initialize geometry before first draw without changing public draw-context APIs.
