# Width Mode Propagation Implementation Plan

> **Feature**: Propagate active Unicode width mode through `@jsvision/datagrid` and `@jsvision/code-editor`
> **Status**: Implementation Complete
> **Created**: 2026-12-17
> **Implements**: GH-213 — [GitHub issue #213](https://github.com/blendsdk/jsvision/issues/213)
> **CodeOps Artifact Schema**: 1

## Overview

The core/UI grapheme work made `RenderRoot`, layout, drawing, controls, and `Input` honor
`caps.unicode.widthMode`. The specialist packages still measure with the fixed `'wcwidth'` model:
datagrid column/header/body/footer/popup geometry and code-editor document/projection/presentation
geometry. This plan threads the active width mode through both packages while preserving their
existing `'wcwidth'` defaults for standalone callers. *(AR-01–AR-06)*

## Minimum-Sufficient Baseline

**Original goal:** Implement GitHub issue #213: datagrid and code-editor geometry/rendering and
hit-testing agree with the active Unicode width mode, with existing `wcwidth` behavior intact.
**Smallest viable design:** Reuse the existing core `stringWidth`/`graphemeWidth` width-mode API,
thread a width-mode provider/field through existing datagrid and code-editor geometry helpers, and
add one optional internal `ViewHost.widthMode` seam. No new packages, dependencies, or rendering
paths.
**Excluded machinery:** None — no new framework, dependency, or broader specialist rewrite.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 3 inline candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #213, current datagrid/code-editor/ui source

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Issue #213 datagrid + code-editor scope | None | AR-01 | No unrelated packages | High |
| C2 | Behavior and edges | Auto widths, headers/body/footer/popups, document geometry, caret/mouse, caps changes | None | AR-02, AR-03 | Default `wcwidth` preserved | High |
| C3 | Technical and data | Host width-mode seam, document `setWidthMode`, width providers | None | AR-04 | Additive, no new public barrel break | High |
| C4 | Risk and verification | Compatibility, performance, docs, focused/full checks | None | AR-05, AR-06 | Existing tests as regression baseline | High |

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Confirmed scope and design decisions |
| 00 | [Index](00-index.md) | Overview and navigation |
| 01 | [Requirements](01-requirements.md) | Issue-derived requirements and acceptance |
| 02 | [Current State](02-current-state.md) | Repository-grounded analysis and gaps |
| 03-01 | [Datagrid Width Mode](03-01-datagrid-width-mode.md) | Grid/band/popup width-mode propagation |
| 03-02 | [Code Editor Width Mode](03-02-code-editor-width-mode.md) | Document geometry, projection, presentation |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered task checklist |

## Quick Reference

```ts
// In a rendered app, width mode comes from caps.unicode.widthMode automatically.
// Standalone helpers keep the current default unless a mode is supplied:
stringWidth('¡');                    // 1 — default wcwidth
stringWidth('¡', 'ambiguous-wide');  // 2
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Datagrid mode source | Host width mode at mount + `DrawContext.caps` at draw/layout; reactive grid signal drives auto-width/partition geometry |
| Code-editor mode source | `CodeEditorDocumentModel` owns active mode (`setWidthMode`), synced by `CodeEditor`/projection from caps; helpers accept optional mode |
| Compatibility | All existing calls/APIs keep `wcwidth` default; new parameters/methods additive with JSDoc examples |
| UI seam | Optional internal `ViewHost.widthMode?()` implemented by `RenderRoot` |

## Specialist Agents

**None** — targeted cross-package integration using existing width-mode APIs, existing tests, and
standard reviewers. Evidence: `packages/ui/src/controls/measure.ts`, `packages/datagrid/src/`,
`packages/code-editor/src/document/`.

## Related Files

- `packages/ui/src/view/view.ts`, `render-root.ts`
- `packages/datagrid/src/grid.ts`, `cell-draw.ts`, `sort-header.ts`, `footer-band.ts`,
  `editable-grid-rows.ts`, `quick-filter-row.ts`, `filter-popup.ts`, `value-list-popup.ts`,
  `personalize-dialog.ts`, `personalize.ts`
- `packages/code-editor/src/document/model.ts`, `line-extents.ts`, `positions.ts`,
  `visual-geometry.ts`, `packages/code-editor/src/ui/projection.ts`, `code-editor.ts`,
  `code-editor-window.ts`, `assistance.ts`, `search-presentation.ts`, `i18n/presentation.ts`
- Focused tests in `packages/datagrid/test/` and `packages/code-editor/src/`
