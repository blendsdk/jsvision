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
  - `maxLength` remains a UTF-16 code-unit cap: preserve existing HR-58 truncate-and-accept-what-fits
    behavior, but truncate only at whole-cluster boundaries; a typed/pasted cluster that would
    cross the cap is omitted whole (never store a partial surrogate/cluster); validator/fill output
    truncated to the cap drops an incomplete trailing cluster;
  - paste iterates grapheme clusters; sanitizes tab/CR/LF→space and drops other C0/DEL inside each
    cluster; calls validator/fill with each whole cluster; preserves per-cluster drop/accept behavior
    for invalid/over-cap clusters;
  - `Input` state (`curPos`, `selStart`, `selEnd`, `anchor`) remains UTF-16 boundaries; all state
    writes clamp to cluster boundaries and refresh `hasSelection` as before.
- Rendering and mouse/scroll (`paintInput`, `displayedPos`, `glyphAt`, `canScrollRight`,
  `desiredCaret`, `adjustScroll`, and `Input`'s `handleMouse`/`posFromMouse`/`caretCell` paths):
  - compute display columns with active width mode (`ctx.caps.unicode.widthMode`, default
    `wcwidth`); `displayedPos(pos)` returns the 0-based display column of a cluster-boundary index;
  - keep protected `firstPos` as the horizontal-scroll offset measured in **display columns**, always
    aligned to a cluster start (not a UTF-16 index); `adjustScroll`, `caretCell`, `desiredCaret`,
    and edge-arrow clicks update it in whole-cluster display steps so wide clusters are never
    sliced by the left/right edge or arrows; update `InputPaintState.firstPos` docs accordingly
    (protected/internal only; no public API change);
  - draw visible text by cluster cells; selection band covers full cluster/display cells; caret
    reverses the cell under it; placeholder clips by cell width;
  - map a mouse column to the UTF-16 start boundary of the cluster displayed at that cell (lead and
    continuation cells of a wide cluster both resolve to that cluster's start; cells past the last
    cluster clamp to `value.length`); columns 0 and `w-1` remain arrow gutters per existing
    semantics; click/drag/select-all follow existing semantics.

## Implementation Details

- Public `Input` APIs unchanged: `selection`/`caretPos` return UTF-16 boundary offsets; `value`
  signal receives exact valid strings; `hasSelection`/`valid`/`invalid` unchanged.
- `insertFilled` keeps signature and validator contract; validator `fill` output is treated as
  trusted content, validated as before, and truncated at whole-cluster boundaries when it exceeds
  `maxLength` (the typed caret advancement rule remains unchanged; an incomplete trailing cluster
  from truncation is dropped).
- Word deletion remains space-delimited as pinned by current tests; no word-boundary behavior
  change for ASCII; cluster boundary stepping prevents splitting non-ASCII words.
- `Input` placeholder/`paintInput` width math uses display columns; `firstPos` is display-column
  scroll state aligned to cluster boundaries (protected fields only; no public API change). Tests
  checking `firstPos` indirectly via rendered arrows retain behavior for ASCII and are extended for
  wide clusters per the mapping above; existing pure-helper impl tests updated for the new
  `mousePos`/display-column inputs.
- `Input` state clamping also applies on external value-signal updates so `curPos`/`selStart`/
  `selEnd`/`anchor` never land inside a cluster.
- Editor `packages/ui/src/editor/buffer/segment.ts` reuse is internal; its existing editor tests
  remain oracle. Editor geometry helpers accept optional width mode where callers have caps; no
  editor navigation behavior rewrite.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Backspace/Delete on emoji/ZWJ/combining | Remove whole cluster; never leave lone surrogate/partial cluster | Plan AR-05 |
| `maxLength` boundary inside cluster/surrogate | Truncate/omit whole cluster at a cluster boundary; preserve HR-58 accept-what-fits; value remains valid UTF-16 | Plan AR-05 |
| Validator rejects cluster/selection edit | Leave value/caret/selection unchanged | Plan AR-05 |
| Paste with controls/over-cap/invalid cluster | Sanitize whole cluster; drop invalid/over-cap clusters per existing semantics | Plan AR-05 |
| Wide/combining cluster at viewport edge | Do not split cell; scroll/clip via display columns; arrow click scrolls a whole cluster | Plan AR-05 |
| Mouse column over lead/continuation cell | Resolve to the displayed cluster's start boundary; clamp to `[0,value.length]`; past-end cells clamp to end | Plan AR-05 |
| Lone surrogate in bound value | Treat as single-unit cluster at boundaries; rendering sanitizes as before | Plan AR-05 |

## Testing Requirements

UI `input-unicode.spec.test.ts` covers cluster navigation/delete/selection/copy-cut/paste/validators/
maxLength (including HR-58 fill truncation at cluster boundaries)/render/caret/mouse/scroll with
emoji, ZWJ, combining, wide CJK, and placeholders, including lead/continuation mouse clicks and
display-column arrow steps. `input-unicode.impl.test.ts` covers hostile strings, custom
validators/fill, scroll edges, bounds, and existing ASCII behavior compatibility. Existing Input
specs remain green; existing impl tests that pin the old limitation are updated deliberately; the
docs-site Unicode guide/component docs and its guide spec/impl oracle are updated in Phase 3 per
07.
