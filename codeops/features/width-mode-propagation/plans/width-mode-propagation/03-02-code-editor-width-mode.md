# Code Editor Width Mode: Width Mode Propagation

> **Document**: 03-02-code-editor-width-mode.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema:** 1

## Overview

Make code-editor document/projection/presentation geometry use the active width mode from caps or
an explicit document mode while preserving `wcwidth` defaults. *(AR-03)*

## Architecture

- `visual-geometry.ts`: `graphemeDisplayWidth(grapheme, widthMode = 'wcwidth')` delegates to core
  `graphemeWidth`; keep `visualGraphemeSegments` for `.containing`/segment iteration where needed.
- `DocumentLineExtents` stores `widthMode` (constructor optional trailing arg, default `'wcwidth'`),
  rebuilds extents/checkpoints on `setWidthMode(mode)` when changed, and threads width mode through
  line measurement/update/scan helpers (`charWidth(..., widthMode)` / `graphemeDisplayWidth(...)`).
- `CodeEditorDocumentModel`: `CreateDocumentModelOptions` gains optional `widthMode?: WidthMode`;
  add getter `widthMode` and additive `setWidthMode(widthMode)` (rebuilds line extents only on
  actual change; text/revision/undo/selection unchanged; `replaceDocument` preserves current mode
  unless explicitly overridden).
- `positions.ts`: `offsetToVisualColumn`, `textToVisualColumn`, `visualColumnToOffset` accept
  optional trailing width mode (default `wcwidth`); snapshot checkpoint cache keys include mode.
- `projection.ts`: `projectCodeEditor` derives mode from `options.caps.unicode.widthMode`, syncs
  document via `setWidthMode`, and passes mode to line projection widths; `safeGlyph` unchanged.
- `CodeEditor`: overrides `mount()` to sync from host width mode if present; `project()` syncs
  document mode from caps and stores current mode; `draw()` passes `ctx.caps.unicode.widthMode` to
  search presentation; exposes additive read-only width mode if needed for window status.
- `CodeEditorWindow` status formatting and code-editor presentation helpers
  (`clipCodeEditorDisplayText`, `formatCodeEditorDiagnosticOverlay`, `formatCodeEditorStatus`,
  `projectCodeEditorSearchPresentation`, assistance `show`) accept optional trailing width mode
  (default `wcwidth`) and are called with active caps/mode from the view/draw path.
- No changes to editing semantics, syntax/language behavior, or document text/revision contracts.

## Error Handling

| Error Case | Handling Strategy |
|---|---|
| Default document/caps | `'wcwidth'` preserves existing geometry and snapshots. |
| Invalid/unknown runtime mode | Type-union guarded; treat non-`'ambiguous-wide'` as `'wcwidth'` |
| Mode change on large document | One-time rebuild of line extents; no text revision/history mutation |
| Document replacement with mode | Preserve current mode unless options specify a mode |
| Standalone project/format helpers | Omitted mode defaults to `'wcwidth'` |

## Testing Requirements

Spec tests cover document/positions/projection/caret/mouse/search/status/assistance under
`ambiguous-wide` vs `wcwidth`, window/document sync from caps, and mode switching without revision.
Impl tests cover cache keying, checkpoint rebuild, replaceDocument mode preservation, standalone
defaults, hostile/lone-surrogate inputs. Existing code-editor suite remains green.
