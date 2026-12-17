# Testing Strategy: Unicode Text Correctness

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

| Code type | Target |
|---|---|
| Core segmentation/width/cell logic | 90% |
| UI layout/measurement/Input logic | 85% |
| Docs/glue | 60% |

- Spec tests are derived from RD-02 and the component specs, written before implementation, and
  never adjusted to match code. Implementation tests cover internals/edges after green.
- Test slices: N/A — full verify only. Local gate `yarn verify:local`; focused core/ui/docs commands
  in tasks; CI owns authoritative `yarn verify`.

## Specification Test Cases

### Core text, cells, serialization

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `graphemeSegments('a👨‍👩‍👧e\u0301')`, next/prev boundaries, lone surrogate | Yields clusters with correct UTF-16 indices (`a`, family, `é`); boundary helpers return cluster edges; lone surrogate is one cluster and terminates | RD-02 R2.1 / Plan AR-02, AR-03 |
| ST-2 | `charWidth` on U+0301, U+FE0F, U+094D, U+4E00, U+00A1 with both modes | Combining/VS16/virama → 0; CJK → 2; ambiguous punctuation 1 vs 2 per mode | RD-02 R2.2, R2.3 / Plan AR-02 |
| ST-3 | `graphemeWidth` on `A`, `e\u0301`, `界`, `👩🏽‍💻`, `👨‍👩‍👧`, `❤️`, `🇳🇱`, Indic cluster, lone combining mark | 1, 1, 2, 2, 2, 2, 2, 1 per base, 0 (with VS16/ZWJ/flag rules) | RD-02 R2.3 / Plan AR-02 |
| ST-4 | `ScreenBuffer.text` of emoji/ZWJ/combining/CJK into fixed width; clipping at edge; overwrite; fallback serialization | Cluster stored in lead cell (+continuation for width 2); combining cluster in one cell; over-wide edge cluster omitted/spaced not split; fallback narrow pads to 2 columns | RD-02 R2.4 / Plan AR-06 |
| ST-5 | `stringWidth`/`wrapText` on family emoji, combining text, CJK, long words, newlines, widths; `widthMode='ambiguous-wide'` | Family width 2; wrap never splits clusters and preserves all existing word-wrap/whitespace/newline rules; ambiguous text width changes per mode; default single-arg behavior unchanged | RD-02 R2.5 / Plan AR-03, AR-06 |
| ST-6 | `DrawContext.text`/box title clipping with clusters and wide glyphs | Per-cell clipping omits partial wide/cluster cells; box title centers/clips by display columns | RD-02 R2.4 / Plan AR-06 |

### UI layout, width mode, Input

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-7 | `layout`/`Text.measure` with auto-sized ambiguous string under `wcwidth` and `ambiguous-wide`; standalone `stringWidth` | Layout width equals active width-mode string width; standalone helper defaults to `wcwidth`; drawn text fits measured width | RD-02 R2.6 / Plan AR-04 |
| ST-8 | `RenderRoot` with caps width modes: compose/wrap/box/CJK title; `setCaps` mode change | Rendering and measurement agree for both modes; `setCaps` recomposes with new policy | RD-02 R2.6 / Plan AR-04 |
| ST-9 | `Input` value `a👨‍👩‍👧e\u0301世`: Left/Right/Home/End, Backspace/Delete, word delete | Caret stops only on cluster boundaries; deleting removes whole clusters; value never contains lone surrogate/partial cluster | RD-02 R2.7 / Plan AR-05 |
| ST-10 | Select-all/shift-extend/copy/cut on emoji/combining value; paste of cluster text; validator reject/auto-fill | Selection boundaries align to clusters; copy/cut returns exact cluster text; paste inserts whole clusters; validator sees whole cluster; rejection leaves state unchanged | RD-02 R2.7 / Plan AR-05 |
| ST-11 | `Input` with `maxLength` around surrogate/emoji/combining boundaries; typing/paste over cap | Result length ≤ maxLength and remains valid whole clusters; no partial cluster/lone surrogate stored | RD-02 R2.7 / Plan AR-05 |
| ST-12 | Narrow `Input` with wide/emoji/cluster value: draw cells, caret/selection/placeholder, scroll arrows, mouse click/drag | Wide cluster uses lead+continuation cells; caret/selection align to cluster cells; scroll never splits a cell; mouse column resolves to displayed cluster boundary | RD-02 R2.8 / Plan AR-05 |
| ST-13 | UI editor `nextClusterEnd`/`prevClusterStart`/`isClusterStart` on emoji/combining/line text | Existing editor oracle behavior preserved via core helper delegation | RD-02 R2.9 / Plan AR-07 |
| ST-14 | Docs/guide cell-width examples and lab copy; JSDoc examples | Guide no longer claims code-point-only ZWJ limitation; updated examples agree with tests/checks; generated API/skill synchronized | RD-02 R2.10 / Plan AR-07, AR-08 |

## Test Categories

### Specification Tests

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/unicode-text.spec.test.ts` | ST-1–ST-6 | Core text/cells/serialize |
| `packages/ui/test/unicode-text.spec.test.ts` | ST-7–ST-8, ST-13 | UI measure/layout/width mode |
| `packages/ui/test/input-unicode.spec.test.ts` | ST-9–ST-12 | Input grapheme behavior |

### Implementation Tests

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/unicode-text.impl.test.ts` | Lone surrogates, controls, generator/table invariants, wrap edges, width fast paths | High |
| `packages/ui/test/unicode-text.impl.test.ts` | Widget geometry helpers, editor wrapper edges, caps changes, hostile strings | High |
| `packages/ui/test/input-unicode.impl.test.ts` | Scroll boundaries, validator/fill, mouse edges, maxLength focus cases, ASCII compatibility | High |

### Integration Tests

Representative UI control auto-size/draw consistency under width modes in
`unicode-text.spec.test.ts`; existing docs-site guide/lab tests updated for new copy.

### End-to-End Tests

N/A — no new harness; existing UI integration and docs-site tests cover the integration.

## Test Data

- Fixed capability profiles via `resolveCapabilities` overrides with `'wcwidth'` and
  `'ambiguous-wide'` modes.
- Cluster corpus: ASCII, combining `é`, Indic `नमस्ते`, CJK, single emoji `😀`, skin-tone `👍🏽`,
  ZWJ `👨‍👩‍👧`/`👩🏽‍💻`, VS16 `❤️`, flags `🇳🇱`, keycap `1️⃣`, lone high/lower surrogates, controls.
- Input fixtures mounted through real `createEventLoop`/`Group` with fixed width like existing
  Input tests; mouse through real loop coordinates.

## Verification Checklist

- [ ] All ST cases defined with input/output and traced sources
- [ ] Spec tests written and verified red before implementation
- [ ] Spec tests green after implementation without expectation edits
- [ ] Implementation tests cover internals/hostile inputs
- [ ] Old limitation-pinning impl tests/docs updated deliberately; existing spec expectations intact
- [ ] Focused core/ui/docs checks and `yarn verify:local` pass; CI runs authoritative `yarn verify`
