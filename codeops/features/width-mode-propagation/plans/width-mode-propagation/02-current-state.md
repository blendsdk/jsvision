# Current State: Width Mode Propagation

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `d773769ff`
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

- `@jsvision/core` exports `stringWidth(text, widthMode?)`, `graphemeWidth`, `graphemeSegments` and
  boundary helpers; `@jsvision/ui` `stringWidth`/`wrapText`/`clipCellText` accept optional
  `widthMode` and `RenderRoot`/`DrawContext`/layout context propagate `caps.unicode.widthMode`.
- Datagrid calls `stringWidth`/`alignCell` with default `wcwidth` across geometry and draw paths
  (`grid.ts:581-582,1499-1500,1525`, `cell-draw.ts:59`, `sort-header.ts:321`,
  `footer-band.ts:120`, `editable-grid-rows.ts:974,1066,1164`, `filter-popup.ts:276-277`,
  `value-list-popup.ts:383,390`, `personalize-dialog.ts:119-130,353`).
- Code-editor document geometry hardcodes `charWidth(...,'wcwidth')` and measures graphemes with a
  local width helper (`document/visual-geometry.ts:1-19`, `document/line-extents.ts:198,338,410,419,454,489`,
  `document/positions.ts:101-219`), projection uses `graphemeDisplayWidth` without mode
  (`ui/projection.ts:291-300`), and presentation/assistance/status use default `stringWidth`.
- UI `ViewHost` has no width-mode accessor, so specialist views cannot initialize geometry from caps
  before their first draw (`packages/ui/src/view/view.ts:26-39`).

## Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/ui/src/view/view.ts`, `view/render-root.ts` | View host seam / render caps | Add optional `ViewHost.widthMode?()` implemented by RenderRoot |
| `packages/datagrid/src/grid.ts` | Grid geometry/autoWidths/partition/popups | Sync active width mode, measure with mode, pass providers |
| `packages/datagrid/src/{cell-draw,sort-header,footer-band,editable-grid-rows,quick-filter-row}.ts` | Datagrid bands/cells | Use `ctx.caps.unicode.widthMode` / mode-aware measure |
| `packages/datagrid/src/{filter-popup,value-list-popup,personalize-dialog,personalize}.ts` | Popups/dialog geometry | Accept/use active width mode for desired sizing/text |
| `packages/code-editor/src/document/{visual-geometry,line-extents,positions,model}.ts` | Document visual geometry | Width-mode-aware width/grapheme functions; model mode + `setWidthMode` |
| `packages/code-editor/src/ui/{projection,code-editor,code-editor-window,assistance,search-presentation}.ts` | Projection/presentation | Thread width mode from caps/editor/document |
| `packages/code-editor/src/i18n/presentation.ts` | Display clipping/status | Optional width-mode support |

## File-size verdicts

None — all touched existing source files remain under the 700-line threshold and tests under 300
lines (or are new test files); no split ruling required. `code-editor/src/ui/code-editor.ts` is
near/over 700 lines? Check before editing; if it crosses the threshold, keep changes small and add a
verdict before splitting.

## Gaps Identified

1. **Datagrid fixed-mode measurements**: auto-widths, alignment, clipping, popups and partition
   geometry use default `wcwidth`, so ambiguous-wide terminals misalign columns/cells.
2. **Code-editor fixed-mode geometry**: line extents/positions/projection/presentation hardcode
   `wcwidth`, so ambiguous-wide terminals misplace carets, selection, search/status rows and clip.
3. **Mount-time width mode**: specialist views cannot read active caps before first draw through the
   internals.
