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
  never adjusted to match code. Implementation tests cover internals/edges after green. The one
  existing docs-site guide contract oracle (`text-unicode-and-cells-guide.spec.test.ts`/`.impl.test.ts`)
  is requirements-superseded by RD-02 R2.10 (it explicitly asserts the old code-point limitation);
  its deliberate update is part of this plan, while existing component spec expectations stay
  intact.
- Test slices: N/A — full verify only. Local gate `yarn verify:local`; focused core/ui/docs commands
  in tasks; CI owns authoritative `yarn verify`.

## Specification Test Cases

### Core text, cells, serialization

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `graphemeSegments('a👨‍👩‍👧e\u0301')`, next/prev boundaries, lone surrogate | Yields clusters with correct UTF-16 indices (`a`, family, `é`); boundary helpers return cluster edges; lone surrogate is one cluster and terminates | RD-02 R2.1 / Plan AR-02, AR-03 |
| ST-2 | `charWidth` on U+0301, U+FE0F, U+094D, U+4E00, U+00A1, strict-table boundaries (e.g. coarse older range) with both modes/default | Combining/VS16/virama → 0; CJK → 2; ambiguous punctuation 1 vs 2 per mode; strict Unicode 15.1 W/F/A values; omitted mode defaults to `wcwidth` | RD-02 R2.2, R2.3 / Plan AR-02, AR-03 |
| ST-3 | `graphemeWidth` on `A`, `e\u0301`, `界`, `👩🏽‍💻`, `👨‍👩‍👧`, `❤️`, `🇳🇱`, Indic cluster, lone combining mark | 1, 1, 2, 2, 2, 2, 2, 1 per base, 0 (with VS16/ZWJ/flag rules) | RD-02 R2.3 / Plan AR-02 |
| ST-4 | `ScreenBuffer.set`/`text`/`fillRect`/`box` of emoji/ZWJ/VS16/combining/CJK into fixed width; clipping at edge; overwrite; width-0 direct `set`; active policy + per-call override; clone/copyFrom policy; fallback serialization | Cluster stored in lead cell (+continuation for width 2); multi-code-point cluster via direct `set()` stays one cell; width-0 `set()` leaves cell untouched; combining cluster in one cell; over-wide edge cluster omitted/spaced not split; box/fillRect/title use active policy; per-call override wins; clone preserves policy/copyFrom leaves target; fallback narrow pads to 2 columns | RD-02 R2.4 / Plan AR-06 |
| ST-5 | `stringWidth`/`wrapText` on family emoji, combining text, CJK, long words, newlines, widths; `widthMode='ambiguous-wide'` | Family width 2; UI `wrapText` never splits clusters and preserves all existing word-wrap/whitespace/newline/hard-break rules; ambiguous text width changes per mode; single-arg API/`widthMode='wcwidth'` default unchanged while cluster outputs deliberately change (family width 2, ZWJ/skin-tone/flag intact) | RD-02 R2.5 / Plan AR-03, AR-06 |
| ST-6 | Core `ScreenBuffer.box` title clipping and UI `DrawContext.text`/box title clipping with clusters and wide glyphs | Per-cell clipping omits partial wide/cluster cells; box/window titles center/clip by display columns and active width mode; never split a cell | RD-02 R2.4 / Plan AR-06 |

### UI layout, width mode, Input

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-7 | `layout`/`Text.measure` with auto-sized ambiguous string under `wcwidth` and `ambiguous-wide`; standalone `stringWidth`; leading zero-width wrap/clip rules | Layout width equals active width-mode string width; standalone helper defaults to `wcwidth`; drawn text fits measured width; wrap keeps leading marks verbatim while clip drops a leading mark with no base | RD-02 R2.6 / Plan AR-04 |
| ST-8 | `RenderRoot` with caps width modes: compose/wrap/box/CJK title; `setCaps` mode change including auto-sized bounds; representative controls (Surface, ProgressBar, ButtonGroup, StatusItem, Calendar, dialogs) | Rendering and measurement agree for both modes; `setCaps` width-mode change updates buffer policy + marks reflow pending so next flush recomposes and re-lays-out auto-sized bounds; non-width caps change recomposes only; audited call sites honor active mode | RD-02 R2.6 / Plan AR-04 |
| ST-9 | `Input` value `a👨‍👩‍👧e\u0301世`: Left/Right/Home/End, Backspace/Delete, word delete | Caret stops only on cluster boundaries; deleting removes whole clusters; value never contains lone surrogate/partial cluster | RD-02 R2.7 / Plan AR-05 |
| ST-10 | Select-all/shift-extend/copy/cut on emoji/combining value; paste of cluster text; validator reject/auto-fill | Selection boundaries align to clusters; copy/cut returns exact cluster text; paste inserts whole clusters; validator sees whole cluster; rejection leaves state unchanged | RD-02 R2.7 / Plan AR-05 |
| ST-11 | `Input` with `maxLength` around surrogate/emoji/combining boundaries; typing/paste over cap; HR-58 auto-fill over cap | Result length ≤ maxLength and remains valid whole clusters; HR-58 accept-what-fits preserved with truncation only at whole-cluster boundaries; validator fill suffix/typed cluster never partial; no lone surrogate stored | RD-02 R2.7 / Plan AR-05 |
| ST-12 | Narrow `Input` with wide/emoji/cluster value: draw cells, caret/selection/placeholder, scroll arrows, mouse click/drag | Wide cluster uses lead+continuation cells; caret/selection align to cluster cells; `firstPos` display-column scroll aligned to clusters and arrow clicks step whole clusters; scroll never splits a cell; lead/continuation cell click resolves to displayed cluster start boundary, past-end clamps to length | RD-02 R2.8 / Plan AR-05 |
| ST-13 | UI editor `nextClusterEnd`/`prevClusterStart`/`isClusterStart` on emoji/combining/line text; optional width-mode editor geometry helpers | Existing editor oracle behavior preserved via core helper delegation; editor geometry optional mode defaults `wcwidth` and preserves existing results | RD-02 R2.9 / Plan AR-07 |
| ST-14 | Docs/guide cell-width examples and lab copy; Text/Input component pages; JSDoc examples; docs-site guide spec/impl oracle | Guide/lab/component pages no longer claim code-point/Input limitation; updated examples agree with tests/checks; docs-site guide spec/impl oracle updated deliberately with requirements justification; generated API/skill synchronized | RD-02 R2.10 / Plan AR-07, AR-08 |

## Test Categories

### Specification Tests

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/unicode-text.spec.test.ts` | ST-1–ST-4, core `stringWidth` part of ST-5, core `ScreenBuffer.box`/title part of ST-6 | Core text/cells/serialize |
| `packages/ui/test/unicode-text.spec.test.ts` | UI `wrapText`/`clipCellText` part of ST-5, ST-6 (DrawContext), ST-7–ST-8, ST-13, representative control/surface width-mode consistency | UI measure/layout/draw/width mode |
| `packages/ui/test/input-unicode.spec.test.ts` | ST-9–ST-12 | Input grapheme behavior |

### Implementation Tests

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/unicode-text.impl.test.ts` | Lone surrogates, controls, generator/strict table invariants, width fast paths, direct `set` width-0, clone/copyFrom policy edges, fallback edge cases | High |
| `packages/ui/test/unicode-text.impl.test.ts` | Widget/geometry helper width modes, Surface/ProgressBar/ButtonGroup/StatusItem/Calendar/editor helper edges, editor segment wrapper, caps change including setCaps reflow, hostile strings | High |
| `packages/ui/test/input-unicode.impl.test.ts` | Display-column scroll/mouse edges, validator/fill (partial-cluster), maxLength HR-58 focus cases, ASCII compatibility | High |

### Integration Tests

Representative UI control/surface auto-size/draw consistency under width modes in
`unicode-text.spec.test.ts`; existing docs-site guide spec/impl oracle and guide/lab copy are
deliberately updated for the requirements-superseded behavior, while existing component-page
expectations remain valid.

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
- [ ] Component spec tests written and verified red before implementation; green without expectation edits (the requirements-superseded docs-site guide spec/impl oracle is the only deliberate spec-oracle update, recorded with RD-02 justification)
- [ ] Implementation tests cover internals/hostile inputs, including direct `set()` width-0/cluster and `clone`/`copyFrom` policy edges
- [ ] Old limitation-pinning impl tests/docs and the docs-site guide/component limitation pages updated deliberately; existing component spec expectations intact
- [ ] Width-mode audit call sites (Surface, ProgressBar, editor geometry/dialogs, ButtonGroup, StatusItem, Calendar, controls/boxes/tables) have tests or explicit documented disposition
- [ ] `RenderRoot.setCaps` width-mode change reflows auto-sized bounds on next flush; non-width caps remain recompose-only
- [ ] Focused core/ui/docs checks and `yarn verify:local` pass; CI runs authoritative `yarn verify`
