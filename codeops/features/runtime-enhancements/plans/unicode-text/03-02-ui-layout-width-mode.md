# UI Width Mode & Layout: Unicode Text Correctness

> **Document**: 03-02-ui-layout-width-mode.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Make UI measurement, wrapping, layout, and drawing use the shared grapheme/width engine and the
active `caps.unicode.widthMode`, so auto-sized and wrapped text agrees with rendered cells across
all public text-measuring surfaces. *(Plan AR-03, AR-04, AR-06)*

## Architecture

### Current Architecture

UI `measure.ts` hardcodes `WIDTH_MODE='wcwidth'`; `layout`, `naturalSize`, `reflow`, and
`View.measure` carry no width policy; `DrawContext` hardcodes `wcwidth`; many widget measure/draw
helpers call `stringWidth` with no mode; `RenderRoot` creates default-mode `ScreenBuffer`s and its
`setCaps` currently marks recompose/baseline invalidation only (not a pending reflow);
`Surface`, `ProgressBar`, editor geometry/dialog helpers, `ButtonGroup`, `StatusItem`, and
`Calendar` measure text outside the originally listed controls. *(Plan AR-01, AR-04; refreshed after
RD-01)*

### Proposed Changes

- `stringWidth(text, widthMode='wcwidth')` and `wrapText(content, width, widthMode='wcwidth')`
  delegate to core; `wrapText` iterates clusters for width/word boundaries and preserves all
  existing whitespace/newline/word-wrap rules. `clipCellText(text, width, widthMode='wcwidth')`
  clips by cluster/columns (stays UI-internal).
- Add `LayoutMeasureContext { readonly widthMode: WidthMode }`:
  - `layout(root, viewport, options?: Partial<LayoutMeasureContext>): LayoutResult`;
  - `LayoutBox.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D`;
  - `View.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D`;
  - `naturalSize`/`layoutContainer` thread the context; `reflow(root, viewport, context?)` passes
    `{ widthMode }` from `RenderRoot.caps.unicode.widthMode`.
- `RenderRoot` sets its `ScreenBuffer` width-mode policy (`new ScreenBuffer(..., caps.unicode.widthMode)`)
  at construction and resize, and calls `setWidthMode` on `setCaps`. When `setCaps` changes
  `unicode.widthMode`, it also marks a pending reflow (`needsReflow`-style state) together with
  recompose/baseline invalidation, keeping `setCaps` a non-scheduling state marker per RD-01: the
  next `flush()` reflows and recomposes so auto-sized bounds follow measurement. Non-width-mode caps
  changes stay recompose-only. `makeDrawContext`/`DrawContext` use `caps.unicode.widthMode` for
  text/clip/box-title math.
- Expand the text-measuring audit and modification set to cover: `controls/text.ts`, `button.ts`,
  `switch.ts`, `button-group.ts` (`measureButtonGroup`/child `measure` context), `surface/surface.ts`
  (caps-driven `ScreenBuffer` policy and `Surface.from` display width), `feedback/progress-bar.ts`
  (draw stringWidth and label centering), `dialog/message-box.ts`, `editor/dialogs.ts`,
  `editor/format.ts`, `editor/buffer/navigate.ts`, `window/frame.ts`, `tabs/tab-strip.ts`,
  `group-box/group-box.ts`, `table/data-grid.ts`, `table/grid-rows.ts`, `status/status-item.ts`,
  `date/calendar-metrics.ts`, `date/calendar.ts`; `controls/label.ts` and `controls/slider.ts` are
  audited and have no text metric (no change implied). Pass active context/caps width mode where
  available; standalone geometry helpers accept an optional `widthMode` defaulting to `'wcwidth'`.
  UI editor geometry helpers (`formatLine`/`charPos`) accept optional `widthMode`/context and
  callers with caps thread it; no editor navigation/grapheme-internal rewrite and no code-editor
  public changes.
- `packages/ui/src/editor/buffer/segment.ts` delegates `nextClusterEnd`/`prevClusterStart`/
  `isClusterStart` to core boundary helpers (behavior preserved; no code-editor changes).

## Implementation Details

```ts
// @jsvision/ui public additions
export interface LayoutMeasureContext { readonly widthMode: WidthMode }
export function layout(root: LayoutBox, viewport: Size2D, options?: Partial<LayoutMeasureContext>): LayoutResult;
export function stringWidth(text: string, widthMode?: WidthMode): number;
export function wrapText(content: string, width: number, widthMode?: WidthMode): string[];
// View.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D
```

- Backward compatibility: existing callers/overrides with one parameter keep compiling and default
  to `wcwidth`; `layout(root, viewport)` unchanged; `RenderRoot` uses its caps mode for UI.
  Single-argument API compatibility is preserved even though cluster outputs deliberately change
  (e.g. `stringWidth('👩‍💻')` becomes 2 instead of 4).
- Wrap uses the same cluster iteration/width as core, supports explicit `\n`, blank lines,
  whitespace preservation/drop, whole-word preference, hard break at cluster boundaries; a cluster
  wider than available width emits alone (terminates).
- Leading zero-width marks: `stringWidth` counts 0; `wrapText` keeps source text verbatim (a
  zero-width mark consumes no width and never forces a break on its own); `clipCellText` drops a
  leading zero-width mark with no preceding visible base; `ScreenBuffer.text`/`DrawContext.text`
  drop leading marks at cell writes and compose trailing marks onto their base cluster.
- Box titles in `DrawContext.box` and window/dialog geometry use cluster widths and active mode so
  CJK/emoji/ambiguous titles center/clip correctly and never split a cell.
- Text-measuring widgets/helpers use active `ctx.caps`/measure context mode; `Surface` passes its
  caps mode to its `ScreenBuffer` and `Surface.from` width calculation; `ProgressBar`/`StatusItem`
  replace raw `.length` layout math with cluster display width; `measureButtonGroup` accepts an
  optional width mode/context to measure child buttons consistently.
- No required new `DrawContext` interface members; widgets read `ctx.caps`/measure context.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Cluster wider than wrap width | Emit cluster alone on its own line; progress guaranteed | Plan AR-06 |
| Width mode with wide/ambiguous cell at clip boundary | Drop/omit whole cluster; never half cell | Plan AR-06 |
| Widget measure called without context | Default `widthMode='wcwidth'` preserves prior behavior | Plan AR-04 |
| Caps width mode changes via `RenderRoot.setCaps` | Update existing buffer policy, mark reflow pending + recompose/baseline invalidation (non-scheduling); next flush reflows and updates layout/context | Plan AR-04 |
| Caps non-width change via `RenderRoot.setCaps` | Recompute only; no forced relayout | Plan AR-04 |
| Editor helper call sites | Optional widthMode defaults `wcwidth`; delegated helpers preserve clamping/hostile input behavior | Plan AR-07 |
| Leading zero-width mark in wrap/clip/text | Keep in verbatim wrap output; drop when clipping/text writing with no preceding base | Plan AR-06 |

## Testing Requirements

UI `unicode-text.spec.test.ts` covers `stringWidth`/`wrapText`/`clipCellText` cluster equality and
width modes, layout context/auto-size with `wcwidth` vs `ambiguous-wide`, `DrawContext` text/box
title clipping, RenderRoot caps propagation and `setCaps` widthMode reflow (auto-sized bounds update),
and representative control/surface auto-size/draw consistency (Text, Button, Switch, Surface,
ProgressBar, ButtonGroup, StatusItem, Calendar, dialogs/frame/group-box/table). UI
`unicode-text.impl.test.ts` covers widget/geometry helper width-mode surfaces, editor geometry
helpers and segment wrapper compatibility, hostile lone surrogates, and combined
wide/combining/ambiguous cases. Core covers direct ScreenBuffer box-title clipping in the core spec.
