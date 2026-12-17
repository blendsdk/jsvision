# Datagrid Width Mode: Width Mode Propagation

> **Document**: 03-01-datagrid-width-mode.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Make every datagrid measurement/draw path use the active width mode from the render root/caps while
preserving standalone `wcwidth` defaults. *(AR-02)*

## Architecture

- Add optional `widthMode?(): WidthMode` to internal `ViewHost`; `RenderRoot` returns
  `caps.unicode.widthMode`.
- `EditableDataGrid`:
  - owns `widthModeSig = signal<WidthMode>('wcwidth')`;
  - overrides `mount()` to sync from `host?.widthMode?.()` before `super.mount()` (first layout
    uses correct mode);
  - overrides `draw(ctx)` to sync from `ctx.caps.unicode.widthMode` then call `super.draw(ctx)`;
  - auto-width derivation, `autoFitColumn`, `declaredWidth`, and partition width resolution use
    `stringWidth(text, widthModeSig())`;
  - exposes width mode to popups/dialog via an optional provider (`() => widthModeSig()`).
- Datagrid child views (`SortHeader`, `FooterBand`, `EditableGridRows`, `cellContext`) use
  `ctx.caps.unicode.widthMode` when aligning/clipping text; grid-provided `autoWidths` is already
  mode-reactive, so geometry and event hit-testing use the same widths. Standalone components default
  to `wcwidth` when not drawn.
- `FilterPopup`/`ValueList` configs accept optional `widthMode?: () => WidthMode`; desired sizing
  reads the current provider. `PersonalizeDialog` reads the grid's active width mode for header/cell
  widths. Grid passes providers when opening popups.
- No visual redesign; keep existing constants and layout structure.

## Error Handling

| Error Case | Handling Strategy |
|---|---|
| Standalone components without caps | Default `'wcwidth'` preserves old behavior. |
| Width mode changes after mount | Grid signal updates and derived geometry recomputes; views repaint from new caps. |
| Popup opened before width mode synced | Popup provider falls back to current grid mode (`wcwidth`), then updates on later sizing. |

## Testing Requirements

Spec tests cover ambiguous-wide vs wcwidth auto widths, alignment/clipping, header/body/footer,
quick-filter/custom render clipping, filter/value-list desired width, personalize sizing; impl tests
cover host mount sync, width-mode signal/provider changes, standalone defaults, frozen columns,
autoFit. Existing datagrid suites remain green.
