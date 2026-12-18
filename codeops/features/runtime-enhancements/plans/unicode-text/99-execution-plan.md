# Execution Plan: Unicode Text Correctness

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 13:48
> **Progress**: 15/15 tasks (100%)
> **Preflight**: Refined 2026-12-17 — see [00-preflight-report.md](00-preflight-report.md)
> **CodeOps Artifact Schema**: 1

## Overview

Implement RD-02 in three specification-first phases: core grapheme/width/cell engine, UI
measurement/layout width-mode propagation, then grapheme-aware Input plus docs/generated closure.

## Execution rule

Mark the active task `[~]` and `[x]` only after its stated verification using the CodeOps plan
marker tool; resume the first `[~]` or `[ ]`. Every phase follows spec tests → red → implement →
green → implementation tests → verify. Never alter spec expectations to match code; the sole
deliberate oracle update is the requirements-superseded docs-site Unicode guide spec/impl contract
recorded in Phase 3 (RD-02 R2.10), with existing component spec expectations intact.

## Phase summary

| Phase | Outcome | Tasks |
|---|---|---:|
| 1 | Core grapheme segmentation, Unicode width tables, cell/serialize integration | 5 |
| 2 | UI measurement/wrap/layout/draw width-mode propagation | 5 |
| 3 | Grapheme-aware Input, test/doc updates, generated surfaces, verification | 5 |
|  | **Total** | **15** |

## Phase 1: Core grapheme, width, and cell engine

> **Phase baseline tree**: ac428d676196d38054477b07ae4840b2ccdfdff4
> **Reasoning**: high — Unicode data generation, width rules, and shared cell semantics
> **Expected modification set**: new `packages/core/src/engine/text/`, dev generator under
> `packages/core/scripts/`, `render/width.ts`, `render/buffer.ts`, `render/serialize.ts`,
> `render/glyphs.ts`, `engine/index.ts`, core specs/impl tests

**Reference**: 03-01 · ST-1..ST-4, core `stringWidth`/box-title parts of ST-5–ST-6 · Plan AR-02,
AR-03, AR-06

### Step 1.1: Specification tests

- [x] 1.1.1 `[spec-author]` Add `packages/core/test/unicode-text.spec.test.ts` covering ST-1–ST-4 ✅ (completed: 2026-12-17 12:44; core unicode spec test added)
  plus core `stringWidth` contracts and core `ScreenBuffer.box` title clipping: boundaries/
  segmentation, strict-table `charWidth` + default mode, `graphemeWidth` table examples,
  ScreenBuffer cluster/wide/clip/fallback, direct `set()` multi-code-point clusters and width-0
  no-op, active policy/per-call overrides/clone/copyFrom, and core `stringWidth` widths/modes (no UI
  `wrapText`/`DrawContext` cases in core).
- [x] 1.1.2 Run focused core unicode specs and record expected red failures before production ✅ (completed: 2026-12-17 12:44; red: 17 failed, 3 passed)
  changes.

### Step 1.2: Implementation

- [x] 1.2.1 Add the dev-only Unicode 15.1 table generator emitting strict sorted/merged W/F/A + ✅ (completed: 2026-12-17 12:45; focused core unicode spec green)
  zero-width/emoji tables (no coarse overrides) and checked-in tables plus the core text module
  (`graphemeSegments`, boundary helpers, `graphemeWidth`, `stringWidth`,
  `charWidth(codepoint, widthMode = 'wcwidth')`) with fast paths for simple ASCII and
  malformed-input safety.
- [x] 1.2.2 Integrate cluster-aware writes, width-0 `set()` no-op, `ScreenBuffer` constructor/ ✅ (completed: 2026-12-17 12:45; focused core unicode spec green)
  `setWidthMode` policy governing `set`/`text`/`fillRect`/`box`/titles with per-call `set`/`text`
  overrides and documented `clone`/`copyFrom` policy behavior, box/clip math in `ScreenBuffer`, and
  verify/extend wide-cluster fallback padding in `serialize`/`glyphs`; export new core helpers with
  complete JSDoc/examples from `engine/index.ts`.

### Step 1.3: Green, implementation tests, and verification

- [x] 1.3.1 Turn Phase 1 specs green; add `packages/core/test/unicode-text.impl.test.ts` for lone ✅ (completed: 2026-12-17 12:54; 842 core tests, typecheck, docs, verify:local pass)
  surrogates, controls, generator/strict-table invariants, width-0/direct-set edges, clone/copyFrom
  policy, fallback edges, and fast-path equivalence (no wrap tests); run core
  typecheck/test/check:docs and `yarn verify:local`.

**Deliverable**: Shared core grapheme/width engine and cluster-correct cell/serialization behavior.

**Verify**: `yarn verify:local`

## Phase 2: UI measurement, layout, and width-mode propagation

> **Phase baseline tree**: 402b8fb955572133e2115760e1d20f226d9c2a60
> **Reasoning**: high — cross-cutting width-mode flow through layout/measurement/drawing
> **Expected modification set**: `packages/ui/src/controls/{measure,text,button,switch,button-group}.ts`,
> `view/{draw-context,render-root,view,reflow}.ts`, `layout/*`, `surface/surface.ts`,
> `feedback/progress-bar.ts`, `date/calendar*.ts`, `status/status-item.ts`, `window/frame.ts`,
> `group-box/group-box.ts`, `table/{data-grid,grid-rows}.ts`, `tabs/tab-strip.ts`,
> `dialog/message-box.ts`, `editor/{format,dialogs}.ts`, `editor/buffer/{navigate,segment}.ts`,
> audited non-measuring `controls/{label,slider}.ts`, `ui/src/index.ts`, UI specs/impl tests;
> `render-root.ts` file-size assessment (696 lines at baseline);
> expansion recorded during execution: `view/caps-equal.ts`, `editor/{editor,editor-draw,editor-actions,editor-width}.ts`,
> chrome width-mode hardening in `controls/cluster.ts`, `scroll/scroll-bar.ts`, `list/list-rows.ts`,
> `tree/tree-rows.ts`, `menu/popup.ts`, `dropdown/popup.ts`, `color/color-swatch.ts`,
> `split/splitter.ts`, `desktop/desktop.ts`, `surface/surface-view.ts`

**Reference**: 03-02 · UI parts of ST-5–ST-6, ST-7, ST-8, ST-13 · Plan AR-03, AR-04, AR-06, AR-07

### Step 2.1: Specification tests

- [x] 2.1.1 `[spec-author]` Add `packages/ui/test/unicode-text.spec.test.ts` covering UI ✅ (completed: 2026-12-17 12:57; UI unicode spec red: 10 failed, 1 passed)
  `wrapText`/`clipCellText` (ST-5), DrawContext/box title clipping (ST-6), ST-7/ST-8/ST-13:
  grapheme wrap/stringWidth, layout/auto-measure width-mode consistency, RenderRoot caps
  propagation including `setCaps` widthMode pending reflow and auto-sized bounds update,
  representative audited control/surface width-mode consistency, leading zero-width wrap/clip
  rules, and editor segment/geometry delegation behavior.
- [x] 2.1.2 Run focused UI unicode specs and record expected red failures before production changes. ✅ (completed: 2026-12-17 12:57; UI unicode spec red: 10 failed, 1 passed)

### Step 2.2: Implementation

- [x] 2.2.1 Update UI `measure.ts` (`stringWidth`/`wrapText`/`clipCellText` cluster+width-mode ✅ (completed: 2026-12-17 13:10; UI spec green; width-mode audit applied)
  support), add `LayoutMeasureContext` through layout types/measure/layout/reflow/View.measure, and
  configure `RenderRoot`/`ScreenBuffer`/`DrawContext` width mode from caps: construct/resize buffers
  with current mode, update existing buffer policy in `setCaps`, and mark a reflow pending when
  `unicode.widthMode` changes while keeping `setCaps` non-scheduling (non-width caps changes stay
  recompose-only).
- [x] 2.2.2 Expand the width-mode audit and update text-measuring UI controls/geometry helpers ✅ (completed: 2026-12-17 13:10; UI spec green; width-mode audit applied)
  (`controls/text,button,switch,button-group`, `Surface`, `ProgressBar`, `Calendar/metrics`,
  `StatusItem`, `frame`, `message-box`, `group-box`, `table` helpers, `tab-strip`, editor
  `format`/`navigate`/`dialogs`) to use active context/caps mode where available and optional
  trailing `widthMode` defaulting `wcwidth` otherwise; fix raw `.length` layout measures; explicitly
  record `label.ts`/`slider.ts` as no-metric audits; delegate editor segment helpers to core; run
  `assess-file-size` for `render-root.ts` and extract a helper/record a keep-whole decision if it
  crosses 700 lines; export/add JSDoc examples for new UI APIs in `packages/ui/src/index.ts`.

### Step 2.3: Green, implementation tests, and verification

- [x] 2.3.1 Turn Phase 2 specs green; add `packages/ui/test/unicode-text.impl.test.ts` for ✅ (completed: 2026-12-17 13:28; UI tests 2100/2100, typecheck, docs, verify:local; review resolved)
  widget/geometry helper width modes (Surface/ProgressBar/ButtonGroup/StatusItem/Calendar/editor
  helper), editor wrapper, caps-change including setCaps reflow, leading zero-width edges, and
  hostile-string cases; run UI typecheck/test/check:docs and `yarn verify:local`.

**Deliverable**: Consistent grapheme/width-mode measurement, wrapping, layout, and drawing across
core/ui.

**Verify**: `yarn verify:local`

## Phase 3: Grapheme-aware Input, docs, and closure

> **Phase baseline tree**: e8509074de7a557e825aee57d4dd4afb55504b68
> **Reasoning**: high — editing state, UTF-16 boundary invariants, mouse/render geometry
> **Expected modification set**: `packages/ui/src/controls/input*.ts`, `input-unicode` specs/impl,
> existing limitation impl tests (`wrap-text.impl.test.ts`, `controls.input-selection.impl.test.ts`),
> docs-site Unicode guide/lab fixture, component pages (`components/controls/text.md`,
> `components/controls/input.md`), deliberate requirements-driven updates to
> `packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts`/`.impl.test.ts`, public
> docs/API/skill generated surfaces, CHANGELOG, new Input specs/impl tests

**Reference**: 03-03 · ST-9..ST-14 · Plan AR-05, AR-07, AR-08

### Step 3.1: Specification tests

- [x] 3.1.1 `[spec-author]` Add `packages/ui/test/input-unicode.spec.test.ts` covering ST-9–ST-12: ✅ (completed: 2026-12-17 13:29; input-unicode spec added)
  cluster navigation/delete/selection/copy-cut/paste/validators/maxLength (HR-58 fill truncation at
  cluster boundaries), rendering/caret/selection/display-column scroll/lead-continuation mouse
  mapping, and placeholder clipping.
- [x] 3.1.2 Run focused Input unicode specs and record expected red failures before production ✅ (completed: 2026-12-17 13:29; red: 10 failed, 1 passed)
  changes.

### Step 3.2: Implementation and documentation

- [x] 3.2.1 Implement cluster-aware Input editing/selection/clipboard/render/mouse/scroll helpers ✅ (completed: 2026-12-17 13:31; Input unicode helpers/state green; focused input tests 100/100)
  and `Input` state clamping/maxLength/paste behavior, updating `Input` protected scroll/caret/mouse
  call sites (`firstPos` display-column aligned to clusters, `handleMouse` arrow steps, `posFromMouse`,
  `adjustScroll`, `desiredCaret`, `caretCell`, external-value clamping) with complete JSDoc; keep
  public UTF-16 boundary index contracts.
- [x] 3.2.2 Update old limitation-pinning impl tests, docs-site `text-unicode-and-cells.md` and its ✅ (completed: 2026-12-17 13:36; Input/guide/component docs, limitation tests, CHANGELOG, API/skill surfaces updated)
  cell-width lab fixture/copy, `components/controls/text.md` and `input.md`, and the
  requirements-superseded docs-site guide spec/impl tests (justified deliberate oracle update);
  update Input/public JSDoc examples, CHANGELOG, and regenerate API/skill surfaces (`yarn docs:api`,
  `yarn skill:api`).

### Step 3.3: Green, implementation tests, and verification

- [x] 3.3.1 Turn Phase 3 specs green; add `packages/ui/test/input-unicode.impl.test.ts` for ✅ (completed: 2026-12-17 13:48; UI 2120/2120, typecheck/check:docs/verify:local; review resolved)
  display-column scroll/mouse/validator/fill-partial-cluster/maxLength HR-58/ASCII compatibility/
  hostile cases; run focused core/ui/docs tests and checks, then `yarn verify:local`; review and
  complete quality review.

**Deliverable**: Grapheme-correct cells, layout, wrapping, and Input editing/rendering with updated
tests/docs and generated surfaces.

**Verify**: `yarn verify:local`

## Dependencies

```text
Phase 1 core engine/cells
    ↓
Phase 2 UI width-mode/layout/audited helpers
    ↓
Phase 3 Input + docs/closure
```

## Success Criteria

1. All 15 tasks complete in specification-first order with evidence.
2. RD-02 acceptance criteria pass; existing component spec expectations remain valid; the
   requirements-driven docs-site guide spec/impl oracle update and intentional limitation-test/docs
   updates are evidenced.
3. Grapheme clusters never split in cells/wrap/layout/Input; width-0 `set` is a no-op; Input never
   yields lone surrogates or partial clusters under edits/paste/maxLength.
4. Width mode agrees across layout/measurement/drawing for representative controls and audited
   surfaces, including `RenderRoot.setCaps` width-mode reflow.
5. Public JSDoc/examples, docs guide/lab/component pages, generated API/skill surfaces, focused
   tests/checks, and `yarn verify:local` pass; CI owns authoritative `yarn verify`.
