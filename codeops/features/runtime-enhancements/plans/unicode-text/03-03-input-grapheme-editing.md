# Input Grapheme Editing: Unicode Text Correctness

> **Document**: 03-03-input-grapheme-editing.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Make `Input` edit, select, paste, render, and hit-test whole grapheme clusters while keeping public
UTF-16 index APIs and existing options/signals/validation behavior. *(Plan AR-05, AR-07)*

## Architecture

### Current Architecture

`Input` helpers use UTF-16 offsets ±1 and `slice`/`v[idx]`; `maxLength` and paste operate on code
points/UTF-16 slicing; `paintInput` renders by string indices; mouse maps columns 1:1 to value
indices. Emoji deletion corrupts strings; wide/combining clusters misalign caret/selection. *(Plan
AR-01)*

### Proposed Changes

- Pure helpers (`input-editing.ts`, `input-selection.ts`, `input-clipboard.ts`, `input-render.ts`):
  - caret motions use core `nextGraphemeBoundary`/`prevGraphemeBoundary` over the value;
    Home/End remain 0/length; word motions scan cluster/class boundaries preserving existing
    space-delimited word semantics for ASCII;
  - delete/backspace remove the previous/next whole cluster (or selection); `selection` deletes
    exact cluster-aligned range;
  - `maxLength` remains a UTF-16 code-unit cap: insertion candidate/fill is accepted or
    truncated only at whole cluster boundaries; a cluster that would exceed the cap is rejected
    without storing partial surrogate/cluster;
  - paste iterates grapheme clusters; sanitizes tab/CR/LF→space and drops other C0/DEL inside each
    cluster; calls validator/fill with each whole cluster; preserves per-cluster drop/accept behavior
    for invalid/over-cap clusters;
  - `Input` state (`curPos`, `selStart`, `selEnd`, `anchor`) remains UTF-16 boundaries; all state
    writes clamp to cluster boundaries and refresh `hasSelection` as before.
- Rendering (`paintInput`, `displayedPos`, `glyphAt`, `canScrollRight`, `desiredCaret`,
  `adjustScroll`):
  - compute display columns with active width mode (`ctx.caps.unicode.widthMode`, default
    `wcwidth`); horizontal viewport scroll tracks display/cluster position so wide clusters are not
    sliced by the left/right edge or arrows;
  - draw visible text by cluster cells; selection band covers full cluster/display cells; caret
    reverses the cell under it; placeholder clips by cell width;
  - mouse column maps to the cluster displayed at that cell, clamped to bounds; click/drag/select-all
    follow existing semantics.

## Implementation Details

- Public `Input` APIs unchanged: `selection`/`caretPos` return UTF-16 boundary offsets; `value`
  signal receives exact valid strings; `hasSelection`/`valid`/`invalid` unchanged.
- `insertFilled` keeps signature and validator contract; appends fill output safely (if fill returns
  partial surrogate/cluster? treat fill as trusted validator output but still cap at cluster
  boundaries; document).
- Word deletion remains space-delimited as pinned by current tests; no word-boundary behavior
  change for ASCII; cluster boundary stepping prevents splitting non-ASCII words.
- `Input` placeholder/`paintInput` width math uses display columns; scroll offset is internally
  display/cluster based (protected fields only; no public API change). Tests checking `firstPos`
  indirectly via rendered arrows retain behavior.
- Editor `packages/ui/src/editor/buffer/segment.ts` reuse is internal; its existing editor tests
  remain oracle.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Backspace/Delete on emoji/ZWJ/combining | Remove whole cluster; never leave lone surrogate/partial cluster | Plan AR-05 |
| `maxLength` boundary inside cluster/surrogate | Reject/truncate whole cluster; value remains valid UTF-16 | Plan AR-05 |
| Validator rejects cluster/selection edit | Leave value/caret/selection unchanged | Plan AR-05 |
| Paste with controls/over-cap/invalid cluster | Sanitize whole cluster; drop invalid/over-cap per existing semantics | Plan AR-05 |
| Wide/combining cluster at viewport edge | Do not split cell; scroll/clip via display columns | Plan AR-05 |
| Mouse column over continuation/wide cell | Resolve to that cluster boundary, clamp to [0,length] | Plan AR-05 |
| Lone surrogate in bound value | Treat as single-unit cluster at boundaries; rendering sanitizes as before | Plan AR-05 |

## Testing Requirements

UI `input-unicode.spec.test.ts` covers cluster navigation/delete/selection/copy-cut/paste/validators/
maxLength/render/caret/mouse/scroll with emoji, ZWJ, combining, wide CJK, and placeholders.
`input-unicode.impl.test.ts` covers hostile strings, custom validators/fill, scroll edges, bounds,
and existing ASCII behavior compatibility. Existing Input specs remain green; existing impl tests
that pin the old limitation are updated deliberately.
