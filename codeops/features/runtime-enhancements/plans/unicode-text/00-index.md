# Unicode Text Correctness Implementation Plan

> **Feature**: Shared grapheme/width engine, cell/measurement/layout width-mode propagation, and grapheme-aware `Input`
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: runtime-enhancements/RD-02
> **CodeOps Artifact Schema**: 1

## Overview

Text handling in `@jsvision/core` and `@jsvision/ui` is code-point based. Emoji ZWJ/VS16/flags and
Indic combining sequences are split across cells, wrapped incorrectly, or measured inaccurately;
`Input` uses UTF-16 code units directly, so deleting an emoji can leave a lone surrogate; and
`caps.unicode.widthMode` is detected but unused by rendering/layout. This plan introduces one
shared grapheme/width engine in core, updates cell/measurement/wrap/layout/drawing to use it and
the active width mode, and makes `Input` editing/caret/selection/mouse/paste cluster-correct while
keeping its public UTF-16 index API. *(AR-01–AR-09)*

## Minimum-Sufficient Baseline

**Original goal:** Fix Unicode rendering, wrapping, measurement, and Input editing correctness
using one shared core implementation.
**Smallest viable design:** Existing `Intl.Segmenter` pattern (already used by the UI editor), a
dev-only generated Unicode 15.1 table pair, existing render/layout/measure/Input helpers, and
optional trailing width-mode parameters/context.
**Excluded machinery:** No new package/dependency, no terminal width probing, no code-editor
public API changes, no new UI framework.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 5 candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: RD-02, existing width/editor/Input code

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Full grapheme cells + Input + widthMode | None | AR-01, AR-09 | No new packages or dependencies | High |
| C2 | Behavior and edges | Combining/emoji/Indic, caret/mouse/paste/maxLength, hostile input | None | AR-05, AR-06 | Cluster boundaries are UTF-16 indices; controls remain inert | High |
| C3 | Technical and data | UCD 15.1 tables, Segmenter, layout context, ScreenBuffer policy | None | AR-02, AR-03, AR-04 | Existing editor segmenter pattern reused | High |
| C4 | Risk and stakeholders | Spec/docs drift, width-mode layout consistency, generated surfaces | None | AR-07, AR-08 | Existing limitation docs updated deliberately | High |

**Source note:** inline coverage review of RD-02 technical design.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Zero-Ambiguity Gate decisions (audit trail) |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Delta view of the owning RD |
| 02 | [Current State](02-current-state.md) | Grounded analysis of current width/text/Input code |
| 03-01 | [Core Grapheme & Width Engine](03-01-core-grapheme-width.md) | Core text APIs, Unicode tables, cells, serializer/fallback |
| 03-02 | [UI Width Mode & Layout](03-02-ui-layout-width-mode.md) | Measurement/wrap/layout/draw width-mode propagation |
| 03-03 | [Input Grapheme Editing](03-03-input-grapheme-editing.md) | Editing, selection, paste, render, mouse, editor helper reuse |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered task checklist |

## Quick Reference

```ts
import { graphemeWidth, stringWidth, nextGraphemeBoundary } from '@jsvision/core';

graphemeWidth('👨‍👩‍👧');                 // 2
stringWidth('👨‍👩‍👧');                  // 2
stringWidth('あ', 'ambiguous-wide');     // 2 (ambiguous range example)
nextGraphemeBoundary('a👨‍👩‍👧b', 1);      // index of 'b' (after the whole family cluster)
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Segmentation/width data | One core `Intl.Segmenter` + checked-in strict Unicode 15.1 W/F/A + zero-width/emoji property tables from dev-only generator (no coarse hand overrides); `charWidth(codepoint, widthMode = 'wcwidth')` |
| Cell model | One cell unit per grapheme cluster; wide cluster = lead + continuation; fallback pad preserves width; width-0 `set()` is a no-op and leading marks are dropped in text writes |
| Width mode | Optional trailing `widthMode` + `LayoutMeasureContext` from caps; standalone default `wcwidth`; `ScreenBuffer` constructor/setter policy; `RenderRoot.setCaps` requests relayout when `widthMode` changes |
| Input indices | Public `caretPos`/`selection` remain UTF-16 offsets at cluster boundaries; `maxLength` UTF-16 cap without partial clusters; scroll/mouse use display columns and cluster starts |
| Scope boundary | UI editor segment helper delegates to core; optional width-mode threading in editor geometry helpers; no code-editor public or navigation changes |
| Test/docs boundary | Existing component spec oracles stay valid; the requirements-superseded docs-site Unicode guide spec/impl oracle and component limitation pages are deliberately updated with the guide/lab work |

## Specialist Agents

**None** — no specialist gap: existing `Intl.Segmenter` and editor/Input tests establish the
pattern; the protocol/text-corpus details are covered by the compiler-and-language domain lens.
Evidence: `packages/ui/src/editor/buffer/segment.ts:11`,
`packages/ui/src/editor/buffer/navigate.ts`, `packages/core/test/render-width.impl.test.ts`,
`packages/ui/test/wrap-text.spec.test.ts`, `controls.input-selection.spec.test.ts`.

## Related Files

- `packages/core/src/engine/render/width.ts`, `buffer.ts`, `serialize.ts`, `glyphs.ts`
- `packages/core/src/engine/text/` (new), `packages/core/scripts/` (new dev generator)
- `packages/core/src/engine/index.ts`
- `packages/ui/src/controls/measure.ts`, `text.ts`, `button.ts`, `switch.ts`, `button-group.ts`,
  `input*.ts`; audited non-measuring `label.ts`/`slider.ts`
- `packages/ui/src/view/draw-context.ts`, `render-root.ts`, `view.ts`, `reflow.ts`
- `packages/ui/src/layout/types.ts`, `measure.ts`, `layout.ts`, `index.ts`
- `packages/ui/src/surface/surface.ts`, `feedback/progress-bar.ts`, `date/calendar-metrics.ts`,
  `date/calendar.ts`, `status/status-item.ts`, `editor/format.ts`, `editor/dialogs.ts`,
  `editor/buffer/navigate.ts`, `editor/buffer/segment.ts`
- `packages/ui/src/dialog/message-box.ts`, `window/frame.ts`, `tabs/tab-strip.ts`,
  `group-box/group-box.ts`, `table/data-grid.ts`, `table/grid-rows.ts`
- `packages/docs-site/guide/text-unicode-and-cells.md`, its cell-width lab fixture/copy,
  `packages/docs-site/components/controls/text.md`, `components/controls/input.md`, and the
  deliberate requirements-driven updates to
  `packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts` and `.impl.test.ts`
- `packages/ui/src/index.ts`, `packages/ui/test/wrap-text.impl.test.ts`,
  `controls.input-selection.impl.test.ts`, new spec/impl test files below
