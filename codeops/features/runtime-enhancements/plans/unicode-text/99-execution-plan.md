# Execution Plan: Unicode Text Correctness

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 03:35
> **Progress**: 0/15 tasks (0%)
> **CodeOps Artifact Schema**: 1

## Overview

Implement RD-02 in three specification-first phases: core grapheme/width/cell engine, UI
measurement/layout width-mode propagation, then grapheme-aware Input plus docs/generated closure.

## Execution rule

Mark the active task `[~]` and `[x]` only after its stated verification using the CodeOps plan
marker tool; resume the first `[~]` or `[ ]`. Every phase follows spec tests → red → implement →
green → implementation tests → verify. Never alter spec expectations to match code.

## Phase summary

| Phase | Outcome | Tasks |
|---|---|---:|
| 1 | Core grapheme segmentation, Unicode width tables, cell/serialize integration | 5 |
| 2 | UI measurement/wrap/layout/draw width-mode propagation | 5 |
| 3 | Grapheme-aware Input, test/doc updates, generated surfaces, verification | 5 |
|  | **Total** | **15** |

## Phase 1: Core grapheme, width, and cell engine

> **Phase baseline tree**: recorded by exec-plan at phase start
> **Reasoning**: high — Unicode data generation, width rules, and shared cell semantics
> **Expected modification set**: new `packages/core/src/engine/text/`, dev generator under
> `packages/core/scripts/`, `render/width.ts`, `render/buffer.ts`, `render/serialize.ts`,
> `render/glyphs.ts`, `engine/index.ts`, core specs/impl tests

**Reference**: 03-01 · ST-1..ST-6 · Plan AR-02, AR-03, AR-06

### Step 1.1: Specification tests

- [ ] 1.1.1 `[spec-author]` Add `packages/core/test/unicode-text.spec.test.ts` covering ST-1–ST-6:
  boundaries/segmentation, expanded `charWidth`, `graphemeWidth` table examples, ScreenBuffer
  cluster/wide/clip/fallback behavior, stringWidth/wrapText cluster rules and width modes,
  DrawContext/box title clipping.
- [ ] 1.1.2 Run focused core unicode specs and record expected red failures before production
  changes.

### Step 1.2: Implementation

- [ ] 1.2.1 Add the dev-only Unicode 15.1 table generator and checked-in tables plus the core text
  module (`graphemeSegments`, boundary helpers, `graphemeWidth`, `stringWidth`, expanded
  `charWidth`) with fast paths for simple ASCII and malformed-input safety.
- [ ] 1.2.2 Integrate cluster-aware writes, active width-mode policy, box/clip math in
  `ScreenBuffer`/`DrawContext`, and wide-cluster fallback padding in `serialize`/`glyphs`; export
  new core helpers with complete JSDoc/examples from `engine/index.ts`.

### Step 1.3: Green, implementation tests, and verification

- [ ] 1.3.1 Turn Phase 1 specs green; add `packages/core/test/unicode-text.impl.test.ts` for lone
  surrogates, controls, generator/table invariants, wrap edges, and fast-path equivalence; run core
  typecheck/test/check:docs and `yarn verify:local`.

**Deliverable**: Shared core grapheme/width engine and cluster-correct cell/serialization behavior.

**Verify**: `yarn verify:local`

## Phase 2: UI measurement, layout, and width-mode propagation

> **Phase baseline tree**: recorded by exec-plan at phase start
> **Reasoning**: high — cross-cutting width-mode flow through layout/measurement/drawing
> **Expected modification set**: `packages/ui/src/controls/measure.ts`, text/control geometry
> helpers, `view/draw-context.ts`, `view/render-root.ts`, `view/view.ts`, `view/reflow.ts`,
> `layout/*`, `editor/buffer/segment.ts`, `ui/src/index.ts`, UI specs/impl tests

**Reference**: 03-02 · ST-5, ST-7, ST-8, ST-13 · Plan AR-03, AR-04, AR-06, AR-07

### Step 2.1: Specification tests

- [ ] 2.1.1 `[spec-author]` Add `packages/ui/test/unicode-text.spec.test.ts` covering ST-5/7/8/13:
  grapheme wrap/stringWidth, `clipCellText`, layout/auto-measure width-mode consistency,
  DrawContext/box titles, RenderRoot caps propagation, and editor segment delegation behavior.
- [ ] 2.1.2 Run focused UI unicode specs and record expected red failures before production changes.

### Step 2.2: Implementation

- [ ] 2.2.1 Update UI `measure.ts` (`stringWidth`/`wrapText`/`clipCellText` cluster+width-mode
  support), add `LayoutMeasureContext` through layout types/measure/layout/reflow/View.measure, and
  configure `RenderRoot`/`ScreenBuffer`/`DrawContext` width mode from caps.
- [ ] 2.2.2 Audit and update text-measuring UI controls/geometry helpers to use active width mode
  where available (optional width mode when standalone), delegate editor segment helpers to core,
  and export/add JSDoc examples for new UI APIs in `packages/ui/src/index.ts`.

### Step 2.3: Green, implementation tests, and verification

- [ ] 2.3.1 Turn Phase 2 specs green; add `packages/ui/test/unicode-text.impl.test.ts` for widget
  geometry/editor wrapper/caps-change/hostile-string cases; run UI typecheck/test/check:docs and
  `yarn verify:local`.

**Deliverable**: Consistent grapheme/width-mode measurement, wrapping, layout, and drawing across
core/ui.

**Verify**: `yarn verify:local`

## Phase 3: Grapheme-aware Input, docs, and closure

> **Phase baseline tree**: recorded by exec-plan at phase start
> **Reasoning**: high — editing state, UTF-16 boundary invariants, mouse/render geometry
> **Expected modification set**: `packages/ui/src/controls/input*.ts`, existing limitation
> impl tests (`wrap-text.impl.test.ts`, `controls.input-selection.impl.test.ts`), docs-site Unicode
> guide/lab fixture, public docs/API/skill generated surfaces, CHANGELOG, new Input specs/impl tests

**Reference**: 03-03 · ST-9..ST-14 · Plan AR-05, AR-07, AR-08

### Step 3.1: Specification tests

- [ ] 3.1.1 `[spec-author]` Add `packages/ui/test/input-unicode.spec.test.ts` covering ST-9–ST-12:
  cluster navigation/delete/selection/copy-cut/paste/validators/maxLength, rendering/caret/selection/
  scroll/mouse mapping, and placeholder clipping.
- [ ] 3.1.2 Run focused Input unicode specs and record expected red failures before production
  changes.

### Step 3.2: Implementation and documentation

- [ ] 3.2.1 Implement cluster-aware Input editing/selection/clipboard/render/mouse/scroll helpers
  and `Input` state clamping/maxLength/paste behavior with complete JSDoc; keep public UTF-16
  boundary index contracts.
- [ ] 3.2.2 Update old limitation-pinning impl tests, docs-site `text-unicode-and-cells.md` and its
  cell-width lab fixture/copy, Input/public JSDoc examples, CHANGELOG, and regenerate API/skill
  surfaces (`yarn docs:api`, `yarn skill:api`).

### Step 3.3: Green, implementation tests, and verification

- [ ] 3.3.1 Turn Phase 3 specs green; add `packages/ui/test/input-unicode.impl.test.ts` for scroll/
  validator/fill/mouse/maxLength/ASCII compatibility/hostile cases; run focused core/ui/docs tests
  and checks, then `yarn verify:local`; review and complete quality review.

**Deliverable**: Grapheme-correct cells, layout, wrapping, and Input editing/rendering with updated
tests/docs and generated surfaces.

**Verify**: `yarn verify:local`

## Dependencies

```text
Phase 1 core engine/cells
    ↓
Phase 2 UI width-mode/layout
    ↓
Phase 3 Input + docs/closure
```

## Success Criteria

1. All 15 tasks complete in specification-first order with evidence.
2. RD-02 acceptance criteria pass; existing spec expectations remain valid; intentional
   limitation-test/docs updates are evidenced.
3. Grapheme clusters never split in cells/wrap/layout/Input; Input never yields lone surrogates or
   partial clusters under edits/paste/maxLength.
4. Width mode agrees across layout/measurement/drawing for representative controls.
5. Public JSDoc/examples, docs guide/lab, generated API/skill surfaces, focused tests/checks, and
   `yarn verify:local` pass; CI owns authoritative `yarn verify`.
