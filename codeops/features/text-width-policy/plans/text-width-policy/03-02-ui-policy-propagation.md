# UI Policy Propagation: Text Width Policy

> **Document**: 03-02-ui-policy-propagation.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

`caps.unicode` must drive UI measurement, layout, buffers, and drawing through the same policy so
auto-sized bounds, wrapping, alignment, and rendered cells agree for `narrow`, `wide`, and
`unknown` emoji widths. This component threads `TextWidthPolicy` (or its resolved fields) through
`LayoutMeasureContext`, `RenderRoot`, `DrawContext`, `Surface`, controls, and geometry helpers, and
reflows when measurement policy changes. *(AR-05–AR-07)*

## Architecture

### Current Architecture

- `LayoutMeasureContext` (`packages/ui/src/layout/types.ts`) contains only `widthMode: WidthMode`;
  `layout()` normalizes `{ widthMode: options?.widthMode ?? 'wcwidth' }` (`layout/layout.ts:62-64`).
- `RenderRoot` passes `caps.unicode.widthMode` into `ScreenBuffer` creation/resize, `reflow`, and
  `DrawContext` (via `caps`); `setCaps` reflows only when `unicode.widthMode` changes
  (`render-root.ts:267-296,333,386`).
- `DrawContext` (`view/draw-context.ts`) derives width mode from `caps.unicode.widthMode` for text
  writes, clipping, box titles, fill/masked writes; single-cell chrome writers pass `'wcwidth'`.
- `Surface` (`surface/surface.ts`) constructs buffers/measures/writes using
  `caps.unicode.widthMode`.
- Controls and geometry helpers accept optional trailing `widthMode: WidthMode` parameters in
  measure/helper entry points and read `ctx.caps.unicode.widthMode` in `draw`.
- `Calendar` caches metrics in `Map<WidthMode, CalendarMetrics>`; `DataGrid` precomputes auto widths
  for two width modes and `GridRows`/`GridHeader` key geometry by width mode; `TabStrip`/editor/input
  cache the last width mode.

### Proposed Changes

1. Add optional `emoji?: EmojiWidthMode` to `LayoutMeasureContext` (keeping `widthMode` required);
   `layout()` resolves and carries both fields in the context passed to `measure` callbacks.
2. Make UI measurement helpers accept `WidthMode | TextWidthPolicy` (default legacy `wcwidth`),
   delegating to core policy resolution/caching.
3. Derive `const policy = ctx.caps.unicode` in `DrawContext`; use it for text/grapheme width,
   clipping, box-title measure/center, fills, and `ScreenBuffer.set`/`text` policy overrides.
   Preserve explicit single-cell chrome writes (`'wcwidth'`) so box borders/block glyphs stay
   one cell under `ambiguous-wide` and narrow emoji.
4. `RenderRoot` constructs/resizes/commits buffers with the full `caps.unicode` policy, passes
   `{ widthMode, emoji }` into `reflow`, and in `setCaps` updates the existing buffer policy and
   marks reflow when either `widthMode` OR `emoji` changes; all other caps changes stay
   recompose-only and `setCaps` remains non-scheduling.
5. `Surface` constructs/resizes buffers and writes/measures rows with `caps.unicode` policy;
   per-call DrawContext caps overrides continue to work through `makeDrawContext`.
6. Audit controls/geometry helpers so every `stringWidth`/`wrapText`/`clipCellText`/`glyphWidth`/
   `graphemeWidth` call receives the active policy (caps in draw, layout context in measure, or
   optional trailing policy parameter in standalone helpers). Geometry caches key by normalized
   policy (`widthMode` + `emoji`) rather than width mode alone.

## Implementation Details

### Interfaces and helpers

```ts
// packages/ui/src/layout/types.ts
export interface LayoutMeasureContext {
  readonly widthMode: WidthMode;
  readonly emoji?: EmojiWidthMode; // default 'unknown'
}
```

`layout()` returns a context `{ widthMode: options?.widthMode ?? 'wcwidth', emoji: options?.emoji ?? 'unknown' }`
and passes it to every `measure` callback. Existing `{ widthMode }` callers/contexts remain valid.
`LayoutMeasureContext` is structurally assignable to `TextWidthPolicy`.

`controls/measure.ts` public/internal helpers become policy-aware:
- `glyphWidth(ch, policy?: WidthMode | TextWidthPolicy)`
- `stringWidth(s, policy?: WidthMode | TextWidthPolicy)`
- `clipCellText(text, width, policy?: WidthMode | TextWidthPolicy)`
- `wrapText(content, width, policy?: WidthMode | TextWidthPolicy)`
Each normalizes once at entry; defaults are legacy `'wcwidth'` with emoji `'unknown'`. `wrapText`
still pre-segments once per paragraph and preserves existing wrap rules; it uses policy-aware
cluster widths.

### Audit list (UI files)

| Area | Files | Required policy use |
|---|---|---|
| Layout/Draw kernel | `layout/types.ts`, `layout/layout.ts`, `controls/measure.ts`, `view/draw-context.ts`, `view/render-root.ts`, `surface/surface.ts` | `LayoutMeasureContext.emoji`; full caps policy for buffer/layout/DrawContext/Surface; reflow on widthMode/emoji change |
| Text/action controls | `controls/text.ts`, `button.ts`, `switch.ts`, `button-group.ts`, `label.ts`, `status/status-item.ts`, `feedback/progress-bar.ts`, `group-box/group-box.ts`, `window/frame.ts`, `dialog/message-box.ts` | Measure with layout context/policy; draw with `ctx.caps.unicode`; frame/dialog helper policy parameter; label/status/box/progress text widths match draw |
| Input/editor | `controls/input.ts`, `input-render.ts`, `input-selection.ts`, `editor/editor-width.ts`, `editor/editor-draw.ts`, `editor/editor.ts`, `editor/editor-actions.ts`, `editor/format.ts`, `editor/buffer/navigate.ts`, `editor/dialogs.ts` | Store/compare full policy; pass policy to render/format/navigate/display helpers; caret/scroll/mouse column math uses policy |
| Geometry/data views | `date/calendar.ts`, `calendar-metrics.ts`, `calendar-localization.ts`, `table/data-grid.ts`, `table/grid-rows.ts`, `tabs/tab-strip.ts` | Accept/measure with policy; cache metrics/auto-widths/geometry by normalized policy `widthMode:emoji`; draw/hit-test use same policy |
| Public UI barrel | `packages/ui/src/index.ts` | Re-export `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `WidthMode` types if needed for UI consumers; update docs/comments |

`buttonGroup()` keeps its existing pure composition signature; `measureButtonGroup` continues to
pass `context` to each button's `measure`, so a context carrying `emoji` automatically sizes
buttons. `frameworkDialogGeometry` accepts optional policy and builds a context with both fields;
existing width-mode callers remain compatible. Editor/input helper functions accept
`WidthMode | TextWidthPolicy` and default to legacy `'wcwidth'`/`'unknown'`.

### DrawContext write details

- Resolve `const widthPolicy = resolveTextWidthPolicy(caps.unicode)` once in `buildDrawContext`.
- Use `widthPolicy` for grapheme segmentation checks, `graphemeWidth`, clipping, box-title
  measure/clip/center, fill/tile classification, and buffer/masked writes. For width-1 chrome
  (`putChromeGlyph`, `chromeText`, `chromeFillRect`, box borders) explicitly pass a single-cell
  `'wcwidth'` policy so chrome geometry stays one column per glyph; for text glyphs whose computed
  width is 1 under narrow emoji, pass `widthPolicy` (not legacy `'wcwidth'`) so the buffer agrees
  with narrow emoji width 1 instead of recomputing width 2.
- `maskedSet`/`maskedWriteKnown` accept the resolved policy and preserve existing mask/orphan/
  boundary semantics.

### RenderRoot / Surface cascade

- `RenderRoot` constructor/resize/baseline creation pass `caps.unicode` policy to `ScreenBuffer`.
- `setCaps`: compute `measurementChanged = widthModeChanged || emojiChanged`; update
  `this.current.setTextWidthPolicy(caps.unicode)`; set `needsReflow = true` when measurement
  changed; keep `pendingRecompose = true`, `baselineInvalid = true`; do not schedule.
- `flush` reflow context `{ widthMode: caps.unicode.widthMode, emoji: caps.unicode.emoji }`.
- `Surface` creates/resizes buffers with `this.caps.unicode`, `Surface.from` measures/writes rows
  with `(opts?.caps ?? DEFAULT_CAPS).unicode`, and `getDrawContext` passes caps through unchanged;
  `resize` copies cells and re-emits wide glyphs with the new buffer policy.

### Compatibility and specialist boundary

- Existing calls passing `WidthMode` strings keep wide-compatible emoji behavior and existing
  results. New policy objects are additive.
- `@jsvision/datagrid` and `@jsvision/code-editor` continue to use their existing width-mode
  contracts and are not modified by this plan; the boundary is documented in the capability/guide
  text so an explicit narrow override scope is clear. *(AR-10)*

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| `LayoutMeasureContext` without `emoji` | Defaults to `'unknown'` (wide-compatible); existing callers/tests remain valid | AR-07 |
| Invalid context/policy fields | Core resolver normalizes to `wcwidth`/`unknown`; no throw from layout/measure/write paths | AR-02, AR-05 |
| Non-string text passed to UI helpers | Delegated core validation throws `TypeError` where text helpers are called; existing caller contracts unchanged | AR-05 |
| `setCaps` with changed emoji/width mode | Immediate buffer policy update + pending reflow on next flush; still non-scheduling | AR-07 |
| `setCaps` with unrelated caps change | Recompose-only; no reflow/scheduling | AR-07 |
| Narrow emoji with ambiguous-wide + chrome glyphs | Text uses policy; single-cell chrome stays one column to protect frames | AR-03, AR-06 |

## Testing Requirements

- UI spec tests for `stringWidth`/`wrapText`/`clipCellText`/layout context policy propagation,
  `RenderRoot` narrow/wide/unknown caps drawing and `setCaps` emoji reflow, `DrawContext`/box/
  Surface policy, and representative controls/geometry consistency (ST-8–ST-12).
- UI implementation tests for cache reuse/segmentation through UI wrappers, `setCaps` edge cases
  (non-scheduling, buffer policy immediate, unrelated caps), calendar/grid policy cache keys,
  Input/editor narrow-emoji caret/mouse/scroll consistency, hostile inputs, and existing wcwidth
  regression coverage.
