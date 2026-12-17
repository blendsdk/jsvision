# UI Width Mode & Layout: Unicode Text Correctness

> **Document**: 03-02-ui-layout-width-mode.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Make UI measurement, wrapping, layout, and drawing use the shared grapheme/width engine and the
active `caps.unicode.widthMode`, so auto-sized and wrapped text agrees with rendered cells. *(Plan
AR-03, AR-04, AR-06)*

## Architecture

### Current Architecture

UI `measure.ts` hardcodes `WIDTH_MODE='wcwidth'`; `layout`, `naturalSize`, `reflow`, and
`View.measure` carry no width policy; `DrawContext` hardcodes `wcwidth`; many widget measure/draw
helpers call `stringWidth` with no mode; `RenderRoot` creates a default `ScreenBuffer`. *(Plan AR-01,
AR-04)*

### Proposed Changes

- `stringWidth(text, widthMode='wcwidth')` and `wrapText(content, width, widthMode='wcwidth')`
  delegate to core; `wrapText` iterates clusters for width/word boundaries and preserves all
  existing whitespace/newline/word-wrap rules. `clipCellText(text, width, widthMode='wcwidth')`
  clips by cluster/columns.
- Add `LayoutMeasureContext { readonly widthMode: WidthMode }`:
  - `layout(root, viewport, options?: Partial<LayoutMeasureContext>): LayoutResult`;
  - `LayoutBox.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D`;
  - `View.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D`;
  - `naturalSize`/`layoutContainer` thread the context; `reflow(root, viewport, context?)` passes
    `{ widthMode }` from `RenderRoot.caps.unicode.widthMode`.
- `RenderRoot` sets its `ScreenBuffer`'s width-mode policy from `caps.unicode.widthMode` at
  construction/resize/`setCaps`; `makeDrawContext`/`DrawContext` use `caps.unicode.widthMode` for
  clip/title/box math (calls pass width mode to buffer where needed).
- Audit text-measuring UI code (`controls/text.ts`, `button.ts`, `label.ts`, `switch.ts`,
  `slider.ts`, dialogs/message-box/frame/tab/group-box/table/status/calendar helpers) and pass the
  active context/caps width mode where available; standalone geometry helpers accept an optional
  `widthMode` parameter defaulting to `'wcwidth'`.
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
- Wrap uses the same cluster iteration/width as core, supports explicit `\n`, blank lines,
  whitespace preservation/drop, whole-word preference, hard break at cluster boundaries; a cluster
  wider than available width emits alone (terminates).
- Leading zero-width mark behavior in wrap/clip matches core/string rules and existing tests.
- Box titles in `DrawContext.box` and window/dialog geometry use cluster widths and active mode so
  CJK/emoji/ambiguous titles center/clip correctly and never split a cell.
- No required new `DrawContext` interface members; widgets read `ctx.caps`/measure context.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Cluster wider than wrap width | Emit cluster alone on its own line; progress guaranteed | Plan AR-06 |
| Width mode with wide/ambiguous cell at clip boundary | Drop/omit whole cluster; never half cell | Plan AR-06 |
| Widget measure called without context | Default `widthMode='wcwidth'` preserves prior behavior | Plan AR-04 |
| Caps width mode changes via `RenderRoot.setCaps` | New buffer policy + recompose; layout/context updates | Plan AR-04 |
| Editor helper call sites | Delegated helpers preserve clamping/hostile input behavior | Plan AR-07 |

## Testing Requirements

UI `unicode-text.spec.test.ts` covers wrap/stringWidth cluster equality, `clipCellText`, layout
context/auto-size with `wcwidth` vs `ambiguous-wide`, DrawContext clipping/box titles, RenderRoot
caps propagation, and representative control auto-size/draw consistency.
`unicode-text.impl.test.ts` covers widget helper geometry surfaces, editor segment wrapper
compatibility, hostile lone surrogates, and combined wide/combining/ambiguous cases.
