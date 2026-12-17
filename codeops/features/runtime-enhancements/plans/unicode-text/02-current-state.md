# Current State: Unicode Text Correctness

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `72fe7c55a50c98429e5d29eb60f637dca1e2e97f`
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `charWidth(codepoint, widthMode)` uses documented partial `ZERO_WIDTH` (missing U+FE0F and many
  combining marks; e.g. U+094D virama measured 1) and coarse `WIDE`/`AMBIGUOUS` ranges
  (`packages/core/src/engine/render/width.ts:28,52,108,161`). `charWidth(0xFE0F)` = 1;
  `charWidth(0x094D)` = 1.
- `ScreenBuffer.text`/`DrawContext.text` walk code points and compose zero-width marks only; no
  grapheme segmentation. `stringWidth('👨‍👩‍👧')` = 6; `wrapText('a👨‍👩‍👧b',2)` splits components;
  heart+VS16 stores two cells (`packages/core/src/engine/render/buffer.ts:211-234`;
  `packages/ui/src/view/draw-context.ts:96-118`; `packages/ui/src/controls/measure.ts:39,108`).
- UI `measure.ts` and `draw-context.ts` hardcode `WIDTH_MODE = 'wcwidth'`; layout/reflow/measure
  have no width-mode context (`layout/measure.ts`, `layout/layout.ts:59`, `view/reflow.ts`).
  `caps.unicode.widthMode` is only consumed by explicit `charWidth` callers.
- `Input` editing/selection/render use UTF-16 code-unit offsets ±1 and `v.slice`/`v[idx]`
  (`controls/input-editing.ts:72-73`, `input-selection.ts:51-54`, `input-render.ts:65-69,97,108-128`);
  backspace twice from `"a😀b"` yields `"a\ud83d"`; caret/mouse/scroll split width-2 cells.
- Existing UI editor already has `Intl.Segmenter('und',{granularity:'grapheme'})` boundary helpers
  (`packages/ui/src/editor/buffer/segment.ts:11`).
- Docs explicitly document grapheme and Input wide-glyph limitations
  (`docs-site/guide/text-unicode-and-cells.md`), and impl tests pin them
  (`wrap-text.impl.test.ts`, `controls.input-selection.impl.test.ts`).

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/render/width.ts` | Width tables/charWidth | Re-export/expand generated Unicode 15.1 data; grapheme width rules in new text module |
| `packages/core/src/engine/text/*` (new) | Grapheme/width/measurement core | Segmenter, boundaries, grapheme/string width, generator output |
| `packages/core/scripts/` | Dev-only generators | Add Unicode table generator (not shipped/runtime) |
| `packages/core/src/engine/render/buffer.ts` | ScreenBuffer writes/clone/box | Cluster-aware writes, width-mode policy, box/title clipping |
| `packages/core/src/engine/render/serialize.ts`, `glyphs.ts` | Fallback/serialize | Preserve wide cluster footprint on narrow fallback |
| `packages/core/src/engine/index.ts` | Core barrel | Export new text helpers with docs/examples |
| `packages/ui/src/controls/measure.ts` | stringWidth/wrap/clip | Delegate to core; grapheme wrap; optional widthMode |
| `packages/ui/src/view/draw-context.ts`, `render-root.ts`, `view.ts`, `reflow.ts` | Draw/layout context | Use caps widthMode; thread layout context; optional buffer policy |
| `packages/ui/src/layout/types.ts`, `measure.ts`, `layout.ts`, `index.ts` | Layout engine | Add `LayoutMeasureContext`/options and pass to measure |
| `packages/ui/src/controls/input*.ts` | Input helpers/widget | Cluster-aware editing/selection/paste/render/mouse/scroll/maxLength |
| `packages/ui/src/editor/buffer/segment.ts` | Editor boundaries | Delegate/reuse core boundaries without changing behavior |
| `packages/ui/src/controls/text.ts`, `button.ts`, `label.ts`, `switch.ts`, `slider.ts`, dialogs/geometry helpers | Measurement/draw geometry | Use active width mode where measuring text |
| docs-site guide/lab + UI/core tests | Contract docs/tests | Update limitation text/samples; add new spec/impl tests |

## File-size verdicts

None — no touched existing source file exceeds the 700-line threshold or test file the 300-line
threshold. Key touched existing files: `input.ts` 499, `render-root.ts` 496, `view.ts` 456,
`buffer.ts` 357, `index.ts` (ui) 322, `layout.ts` ~? (<500), `measure.ts` 157, `input-render.ts`
132, `input-selection.ts` 120, `input-editing.ts` 88, `segment.ts` ~53; tests
`wrap-text.spec` 147, `controls.input-selection.impl` 134, `controls.input.spec` 134. No splits
required.

## Gaps Identified

### Gap 1: Code-point-only segmentation in cells/wrap/measure

**Current Behavior:** Emoji ZWJ/VS16/flags/Indic clusters split or measure wrong.
**Required Behavior:** One shared grapheme/width engine used by all text paths; no split clusters.
**Fix Required:** Core text module + generator + renderer/wrap/measure integration.

### Gap 2: Incomplete width tables

**Current Behavior:** Missing VS16/combining marks/scripts; `charWidth(0xFE0F)` 1.
**Required Behavior:** Unicode 15.1 derived tables with generated provenance; grapheme width rules.
**Fix Required:** Dev-only generator and checked-in tables; tests for representative scripts.

### Gap 3: Width mode unused outside isolated calls

**Current Behavior:** UI/drawing/measurement hardcode `wcwidth`; `caps.unicode.widthMode` ignored.
**Required Behavior:** Active width mode flows from caps to buffer/draw/layout/measure; standalone
defaults stay `wcwidth`.
**Fix Required:** `LayoutMeasureContext`, width-mode config in RenderRoot/ScreenBuffer/DrawContext,
helper/widget signatures.

### Gap 4: Input corrupts/edits by UTF-16 units

**Current Behavior:** Backspace deletes half a surrogate; caret/selection/mouse split clusters/wide cells.
**Required Behavior:** Cluster-boundary editing, grapheme navigation, display-column rendering/mouse,
safe maxLength/paste/validators.
**Fix Required:** Rework `input-editing.ts`, `input-selection.ts`, `input-clipboard.ts`,
`input-render.ts`, `input.ts` with core helpers.

## Dependencies

### Internal Dependencies

- Core renderer/buffer/serializer consumers of width and cell model.
- UI layout/measurement/widget geometry and Input controls.
- Existing UI editor cluster segment wrapper and docs-site Unicode guide/lab.

### External Dependencies

None — `Intl.Segmenter` is built into Node ≥22; Unicode data is checked in.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Existing spec tests expect old code-point behavior | Med | Med | Keep existing spec cases valid; add new spec cases; only update impl tests/docs that pin the old limitation |
| Grapheme width rules differ across terminals | Med | Med | Document rules; pin representative examples; widthMode and capability metadata explicit |
| Layout width-mode threading misses a geometry helper | Med | High | Audit text-measuring call sites; consistency spec for representative controls/dialogs; default fallback preserves old behavior |
| Input index/selection API break | Low | High | Keep UTF-16 indices at cluster boundaries; preserve `InputOptions`/public signals; add boundary/maxLength specs |
| Performance regression from segmentation | Med | Med | ASCII/simple fast paths; segment once per text unit/cluster; existing perf budgets |
| Docs/lab drift | Med | Med | Update guide, lab copy/samples, JSDoc, generated API/skill in same phase and run docs checks |
