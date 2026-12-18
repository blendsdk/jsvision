# Testing Strategy: Width Mode Propagation

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Test Cases

| # | Scenario | Expected Behavior |
|---|---|---|
| ST-1 | Datagrid under `wcwidth` vs `ambiguous-wide` caps with auto-width column containing ambiguous chars (`¡`, `→`, etc.) | Auto width/title/content measurement is 1 column per char under wcwidth and 2 under ambiguous-wide; columns apportion and header/body/footer align without clipping. |
| ST-2 | Datagrid `alignCell`/custom cell render clipping and popups under ambiguous-wide | Aligned cell text fits column width; custom cell text clips by active width; filter/value-list desired widths expand appropriately; personalize dialog cells use active mode. |
| ST-3 | Datagrid width mode switch via `RenderRoot.setCaps` / remount | Grid geometry recomputes from new caps (no stale wcwidth widths); standalone component without caps remains wcwidth. |
| ST-4 | Code-editor document geometry under `ambiguous-wide`: `visualColumnAt`, `offsetAtVisualColumn`, `textToVisualColumn`, max visual column | Ambiguous chars count 2 columns; round-trip column/offset matches; default helpers remain wcwidth. |
| ST-5 | `CodeEditor`/`projectCodeEditor` under ambiguous-wide caps: projected cells, caret, selection, mouse offset mapping, search/status rows, assistance popup sizing, window status | Ambiguous text occupies 2 cells; caret/selection/mouse use 2-column geometry; search/status/assistance/status formatting measures with active mode. |
| ST-6 | `setWidthMode` on document model / `replaceDocument` | Mode change updates geometry without changing text/revision/selection/history; replaceDocument preserves current mode unless explicitly set; invalid inputs fail safely. |

## Test Files

- `packages/datagrid/test/width-mode.spec.test.ts`, `width-mode.impl.test.ts` (new)
- `packages/code-editor/src/document/width-mode.spec.test.ts`, `width-mode.impl.test.ts` (new)
- `packages/code-editor/src/ui/width-mode.spec.test.ts`, `width-mode.impl.test.ts` (new)

## Verification

Run focused package tests/typecheck, `yarn check:docs`, then `yarn verify:local`; existing package
suites guard `wcwidth` compatibility. CI owns authoritative `yarn verify`.
