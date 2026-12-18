# Current State: Unicode Text Correctness

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` (post RD-01 render pipeline)
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `charWidth(codepoint, widthMode)` requires an explicit mode and uses documented partial
  `ZERO_WIDTH` (missing U+FE0F and many combining marks; e.g. U+094D virama measured 1) and coarse
  `WIDE`/`AMBIGUOUS` ranges (`packages/core/src/engine/render/width.ts:28,52,108,161`).
  `charWidth(0xFE0F)` = 1; `charWidth(0x094D)` = 1; the coarse `0x2600-0x26ff` wide range can
  disagree with strict Unicode EastAsianWidth W/F classification.
- `ScreenBuffer.text`/`DrawContext.text` walk code points and compose zero-width marks only; no
  grapheme segmentation. `stringWidth('👨‍👩‍👧')` = 6; `wrapText('a👨‍👩‍👧b',2)` splits components;
  heart+VS16 stores two cells (`packages/core/src/engine/render/buffer.ts:229-257`;
  `packages/ui/src/view/draw-context.ts:96-122`; `packages/ui/src/controls/measure.ts:39,108`).
  `ScreenBuffer.set` currently stores a standalone zero-width mark as a width-1 cell
  (`buffer.ts:195-199`), while `text` drops leading marks (`buffer.ts:248-250`).
- RD-01 added `ScreenBuffer.copyFrom` and allocation-free `clone()` (`buffer.ts:364-420`), but the
  constructor takes `(width, height, fill)` with no width-mode policy (`buffer.ts:113`); only
  `set`/`text` accept per-call `widthMode` (`buffer.ts:174,229`), while `fillRect`/`box`/title math
  use `DEFAULT_WIDTH_MODE` (`buffer.ts:57-78,209,281-314`). Widening policy into `box`/`fillRect`
  and preserving it across `clone()`/`copyFrom()` is required; neither `clone()` nor `copyFrom()`
  has a policy parameter today.
- RD-01 added `RenderRoot.setCaps()` (`render-root.ts:433-437`) and reusable baseline snapshots.
  `setCaps()` is a non-scheduling state marker that marks recompose + baseline invalidation, but it
  does **not** mark a reflow; `flush()` calls `reflow` only when `wasReflow` (`render-root.ts:520-524`).
  Changing `caps.unicode.widthMode` therefore leaves auto-sized bounds stale unless `setCaps`
  records a pending reflow. `resize()` allocates a fresh default-mode `ScreenBuffer`
  (`render-root.ts:394`).
- UI `measure.ts` and `draw-context.ts` hardcode `WIDTH_MODE = 'wcwidth'`; layout/reflow/measure
  have no width-mode context (`layout/measure.ts:31`, `layout/layout.ts:59`, `view/reflow.ts:24`).
  `caps.unicode.widthMode` is only consumed by explicit `charWidth` callers and compared in
  `capsEqual` (`render-root.ts:302`); nested `caps.unicode.emoji` is only compared there too.
- Text-measuring call sites beyond the controls listed in `measure.ts` callers include
  `feedback/progress-bar.ts:191` (draw; plus `.length` centering at `:270`),
  `surface/surface.ts:45-47,92,109,129,185` (own `caps` + `ScreenBuffer` default mode),
  `editor/format.ts:73`, `editor/dialogs.ts:87,165,221,281`,
  `editor/buffer/navigate.ts:147`, `controls/button-group.ts:106` (child `button.measure()`),
  and `status/status-item.ts:93` (`.length`). `controls/label.ts` and `controls/slider.ts` have no
  text metric.
- `Input` editing/selection/render use UTF-16 code-unit offsets ±1 and `v.slice`/`v[idx]`
  (`controls/input-editing.ts:72-73`, `input-selection.ts:51-54`, `input-render.ts:65-69,97,108-128`);
  backspace twice from `"a😀b"` yields `"a\ud83d"`; caret/mouse/scroll split width-2 cells.
  `firstPos` is a UTF-16 value index (`input.ts:75,205,213-216,460-464`) and `mousePos` uses the
  code-unit formula (`input-selection.ts:99-103`).
- Existing UI editor already has `Intl.Segmenter('und',{granularity:'grapheme'})` boundary helpers
  (`packages/ui/src/editor/buffer/segment.ts:11`); its geometry helpers consume default `wcwidth`
  `stringWidth`.
- Docs explicitly document grapheme and Input wide-glyph limitations
  (`packages/docs-site/guide/text-unicode-and-cells.md:56-68,120-124,178-181,348-349,369`;
  `components/controls/text.md:134-136`; `components/controls/input.md:88-93,188-213`). The docs-site
  guide contract spec pins the old limitation (`text-unicode-and-cells-guide.spec.test.ts:168-175,237-255,384-385`),
  alongside implementation tests (`wrap-text.impl.test.ts`, `controls.input-selection.impl.test.ts`)
  and guide impl assertions (`text-unicode-and-cells-guide.impl.test.ts:28-36,226-232`).

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/render/width.ts` | Width tables/charWidth | Re-export/expand strict generated Unicode 15.1 data; `charWidth(codepoint, widthMode = 'wcwidth')`; grapheme width rules in new text module |
| `packages/core/src/engine/text/*` (new) | Grapheme/width/measurement core | Segmenter, boundaries, grapheme/string width, generator output |
| `packages/core/scripts/` | Dev-only generators | Add Unicode table generator (not shipped/runtime) |
| `packages/core/src/engine/render/buffer.ts` | ScreenBuffer writes/clone/box | Cluster-aware writes, width-0 `set` no-op, constructor/setter policy, fillRect/box/title clipping, `clone` policy preservation / `copyFrom` target-policy semantics |
| `packages/core/src/engine/render/serialize.ts`, `glyphs.ts` | Fallback/serialize | Verify/extend cell/cluster-width wide fallback footprint (existing padding at `serialize.ts:129,153`) |
| `packages/core/src/engine/index.ts` | Core barrel | Export new text helpers with docs/examples |
| `packages/ui/src/controls/measure.ts` | stringWidth/wrap/clip | Delegate to core; grapheme wrap; optional widthMode |
| `packages/ui/src/view/draw-context.ts`, `render-root.ts`, `view.ts`, `reflow.ts` | Draw/layout context | Use caps widthMode; thread layout context; buffer policy + `setCaps` widthMode pending reflow |
| `packages/ui/src/layout/types.ts`, `measure.ts`, `layout.ts`, `index.ts` | Layout engine | Add `LayoutMeasureContext`/options and pass to measure |
| `packages/ui/src/controls/input*.ts` | Input helpers/widget | Cluster-aware editing/selection/paste/render/mouse/display-column scroll/maxLength; update `Input` protected methods/draw/scroll/mouse paths |
| `packages/ui/src/editor/buffer/segment.ts` | Editor boundaries | Delegate/reuse core boundaries without changing behavior |
| `packages/ui/src/controls/text.ts`, `button.ts`, `switch.ts`, `button-group.ts`, `surface/surface.ts`, `feedback/progress-bar.ts`, `date/calendar*.ts`, `status/status-item.ts`, `window/frame.ts`, `group-box/group-box.ts`, `table/data-grid.ts`, `table/grid-rows.ts`, `tabs/tab-strip.ts`, `dialog/message-box.ts`, `editor/{format,dialogs,buffer/navigate}.ts`, `controls/label.ts`, `controls/slider.ts` | Measurement/draw geometry audit | Thread/accept active width mode where measuring text; explicit disposition for non-measuring or editor internal helpers; fix raw `.length` layout measurements |
| docs-site guide/lab, Text/Input component pages, docs-site guide spec/impl tests, CHANGELOG + UI/core tests | Contract docs/tests | Deliberately update requirements-superseded guide oracle and limitation copy/samples; add new spec/impl tests |

## File-size verdicts

Current `develop` sizes (post RD-01): `render-root.ts` **696** lines (was 496 at plan baseline),
`buffer.ts` 421 (was 357), `input.ts` 499, `view.ts` 456, `surface.ts` 238, `progress-bar.ts` 287,
`calendar.ts` 447, `calendar-metrics.ts` 288, `grid-rows.ts` 469, `data-grid.ts` 172,
`tab-strip.ts` 348, `editor/dialogs.ts` 393, `editor/buffer/navigate.ts` 210, `editor/format.ts`
113, `dialog/message-box.ts` 329, `window/frame.ts` 233, `button-group.ts` 187, `status-item.ts` 148,
`measure.ts` 157, `layout.ts` 261, `draw-context.ts` 194, `input-render.ts` 132,
`input-selection.ts` 120, `input-editing.ts` 88, `segment.ts` 51. `render-root.ts` is already at the
~700-line assessment signal; the Phase 2 width-mode/policy/reflow additions must run the
`assess-file-size` skill and extract a small helper (or record a keep-whole decision) rather than
grow past 700 silently. No other touched source file is near 700; existing touched tests are below
the 300-line test signal (`wrap-text.spec` 147, `controls.input-selection.impl` 134,
`controls.input.spec` 134, `wrap-text.impl` 53).

## Gaps Identified

### Gap 1: Code-point-only segmentation in cells/wrap/measure

**Current Behavior:** Emoji ZWJ/VS16/flags/Indic clusters split or measure wrong; standalone
zero-width `set()` stores a width-1 cell.
**Required Behavior:** One shared grapheme/width engine used by all text paths; no split clusters;
width-0 `set()` is a no-op.
**Fix Required:** Core text module + strict generator + renderer/wrap/measure integration.

### Gap 2: Incomplete width tables

**Current Behavior:** Missing VS16/combining marks/scripts; `charWidth(0xFE0F)` 1; coarse ranges
can disagree with UCD W/F.
**Required Behavior:** Strict Unicode 15.1 derived tables with generated provenance; grapheme
width rules; optional default `charWidth` mode.
**Fix Required:** Dev-only generator and checked-in strict tables; tests for representative scripts
and boundaries.

### Gap 3: Width mode unused outside isolated calls

**Current Behavior:** UI/drawing/measurement hardcode `wcwidth`; `caps.unicode.widthMode` ignored;
`ScreenBuffer` has no active policy; `RenderRoot.setCaps` does not request reflow; Surface,
ProgressBar, editor geometry/dialog helpers, ButtonGroup, StatusItem, and Calendar are outside the
initial audit list.
**Required Behavior:** Active width mode flows from caps to buffer/draw/layout/measure and audited
helpers; standalone defaults stay `wcwidth`; width-mode caps change reflows auto-sized layout on
next flush.
**Fix Required:** `LayoutMeasureContext`, ScreenBuffer constructor/setter policy, width-mode
config/reflow in RenderRoot/DrawContext, expanded helper/widget/component audit.

### Gap 4: Input corrupts/edits by UTF-16 units

**Current Behavior:** Backspace deletes half a surrogate; caret/selection/mouse split clusters/wide
cells; `firstPos` is a UTF-16 index.
**Required Behavior:** Cluster-boundary editing, grapheme navigation, display-column scroll/caret/
selection/mouse mapping, safe maxLength/paste/validators with HR-58 truncation at cluster boundaries.
**Fix Required:** Rework `input-editing.ts`, `input-selection.ts`, `input-clipboard.ts`,
`input-render.ts`, `input.ts` with core helpers and exact display-column/mouse rules.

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
| Existing spec tests expect old code-point behavior | Med | High | Existing component spec cases stay valid and new spec cases are added; the requirements-superseded docs-site guide spec/impl oracle and impl limitation tests/docs are deliberately updated with recorded justification |
| Grapheme width rules differ across terminals | Med | Med | Document rules; pin representative examples; widthMode and capability metadata explicit |
| Layout width-mode threading misses a geometry helper | Med | High | Expand audit to Surface/ProgressBar/editor geometry/dialogs/ButtonGroup/StatusItem/Calendar; consistency spec for representative controls/dialogs; default fallback preserves old behavior |
| Input index/selection API break | Low | High | Keep UTF-16 indices at cluster boundaries; preserve `InputOptions`/public signals; add boundary/maxLength specs |
| Performance regression from segmentation | Med | Med | ASCII/simple fast paths; segment once per text unit/cluster; existing perf budgets |
| Docs/lab drift | Med | Med | Update guide, lab copy/samples, JSDoc, generated API/skill in same phase and run docs checks |
