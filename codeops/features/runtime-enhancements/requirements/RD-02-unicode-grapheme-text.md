# RD-02: Unicode Grapheme Text, Width Mode & Input Correctness

> **Document**: RD-02-unicode-grapheme-text.md
> **Status**: Approved
> **Created**: 2026-12-17
> **Project**: JSVision Runtime Enhancements (`@jsvision/core` + `@jsvision/ui`)
> **Depends On**: — (soft relationship: consumes `caps.unicode.widthMode`)
> **Complexity**: L
> **CodeOps Artifact Schema**: 1

## Feature overview

Replace code-point-only text handling with a shared grapheme-aware cell/measurement model in
`@jsvision/core`, wire `caps.unicode.widthMode` through rendering, measurement, layout, and
drawing, and make `Input` cluster-aware for editing, caret, selection, mouse mapping, and paste.
Existing CJK/ASCII behavior stays compatible; emoji/ZWJ/variation-selector/Indic clusters and
ambiguous-width terminals become correct. *(AR-07–AR-10)*

## Functional requirements

### Must have

- **R2.1 — Shared grapheme segmentation.** Core shall provide one reusable grapheme segmenter
  (`Intl.Segmenter('und',{granularity:'grapheme'})`, no new dependency) and helpers to iterate
  clusters with UTF-16 indices and step to next/previous cluster boundary, safe against lone
  surrogates and malformed strings. *(AR-08, AR-09)*
- **R2.2 — Complete width tables.** Expand the code-point width data from Unicode 15.1 UCD
  (EastAsianWidth W/F/A, zero-width combining/format/variation/ZWJ/emoji properties) via a checked-in
  dev-only generator script in the existing `gen-eaw-table.mjs` style. No runtime dependency or
  Unicode file I/O at runtime. *(AR-08)*
- **R2.3 — Grapheme width rules.** `graphemeWidth` shall return 0 for zero-width-only clusters, 2
  for emoji-presentation/ZWJ/VS16/keycap/regional-indicator-pair clusters, otherwise the max
  code-point width with the active `widthMode`; `charWidth` keeps single-code-point semantics with
  expanded tables. `caps.unicode.emoji` remains advisory metadata (documented by RD-03) and does not
  alter these widths. *(AR-08, AR-14)*
- **R2.4 — Cell rendering.** `ScreenBuffer.set`/`text` and `DrawContext.text` shall treat a
  grapheme cluster as one cell unit: width-2 clusters produce lead (`width:2`) + continuation
  (`width:0`) cells; combining/VS/ZWJ marks stay with their base cluster rather than creating split
  cells; clipping drops/omits an over-wide cluster whole; control bytes remain inert single spaces
  at the write boundary; `fallbackGlyph`/`serialize` preserve a wide cluster's 2-column footprint
  when it degrades to a narrow fallback. Sanitization remains the only boundary for untrusted text.
  *(AR-06)*
- **R2.5 — Grapheme-aware measurement and wrapping.** `stringWidth` and `wrapText` shall count and
  break on whole grapheme clusters, never splitting surrogate pairs, combining marks, ZWJ/VS16
  emoji, flags, or other clusters. Existing word-wrap rules (verbatim slices, last whole word,
  hard break, spaces dropped at break, explicit newline, blank line, width ≤ 0) remain unchanged.
  `clipCellText` retains complete clusters and clips on cell width. Both helpers accept an optional
  trailing `widthMode` defaulting to `'wcwidth'`. *(AR-03, AR-06)*
- **R2.6 — Width-mode propagation.** `RenderRoot` shall construct/configure its `ScreenBuffer`
  with `caps.unicode.widthMode`; `DrawContext` (text, box titles, clipping) uses the active width
  mode; UI layout/reflow passes a measurement context `{ widthMode }` through
  `layout(root, viewport, options?)` / `View.measure(available, context?)` /
  `LayoutBox.measure(available, context?)` so auto-size and geometry agree with drawing. Standalone
  `stringWidth`/`wrapText` default to `wcwidth`; widgets/geometry helpers that measure text use
  the active context width mode when available and accept optional width mode otherwise. Existing
  one-argument calls remain compatible. *(AR-10)*
- **R2.7 — Grapheme-aware `Input` editing.** Left/Right/Home/End, Backspace/Delete, word delete,
  select-all, Shift extension, copy/cut, and paste shall operate on whole grapheme clusters.
  Public `caretPos`/`selection` remain UTF-16 code-unit offsets that always land on cluster
  boundaries. Inserting a cluster calls the validator/fill path with the whole cluster; existing
  single-code-point (ASCII/BMP) behavior stays compatible. `maxLength` remains a UTF-16 code-unit
  cap and must reject/truncate only at whole clusters (never store a lone surrogate or half of a
  cluster). Copy/cut returns exact original cluster text. *(AR-05)*
- **R2.8 — Grapheme-aware `Input` rendering and mouse.** Caret, selection band, horizontal
  scrolling, edge arrows, placeholder clipping, and `desiredCaret()` shall use display columns
  and never split a wide/cluster cell. Mouse column clicks/drags map to the cluster displayed at
  that cell (with scroll offset and width mode considered), clamped to value bounds. *(AR-05)*
- **R2.9 — Shared editor helper reuse.** The UI editor's cluster-boundary wrapper shall delegate
  to the core helpers (or keep its behavior pinned by tests), avoiding duplicate segmentation
  logic. No public code-editor API changes. *(AR-07, AR-09)*
- **R2.10 — Documentation and tests.** Update docs/guides and JSDoc that currently document the
  code-point limitation; update implementation tests that pin the old limitation; add new spec
  and implementation tests for all requirements above and adversarial inputs. *(AR-07, AR-08)*

### Should have

- **R2.11 — Performance.** Use a fast path for plain ASCII/single-code-point clusters where safe,
  avoid repeated segmentation per glyph drawn, and keep existing frame budgets green.
  *(AR-08, AR-10)*

### Won't have

- Terminal emoji-width probing; changing CodeEditor public APIs; rewriting editor/Memo internals
  beyond delegating the segment helper; inline/image/hyperlink protocols; new dependencies.
  *(AR-09, AR-15)*

## Technical requirements

### Public additive API sketches

```ts
// @jsvision/core (new/updated exports)
interface GraphemeSegment { readonly index: number; readonly segment: string }
function graphemeSegments(text: string): Iterable<GraphemeSegment>;
function nextGraphemeBoundary(text: string, index: number): number;
function prevGraphemeBoundary(text: string, index: number): number;
function graphemeWidth(cluster: string, widthMode?: WidthMode): 0 | 1 | 2;
function stringWidth(text: string, widthMode?: WidthMode): number;
function charWidth(codepoint: number, widthMode?: WidthMode): 0 | 1 | 2; // tables expanded

// @jsvision/ui
function stringWidth(text: string, widthMode?: WidthMode): number; // re-export/delegate
function wrapText(content: string, width: number, widthMode?: WidthMode): string[];
interface LayoutMeasureContext { readonly widthMode: WidthMode }
function layout(root: LayoutBox, viewport: Size2D, options?: Partial<LayoutMeasureContext>): LayoutResult;
// View.measure?(available: Size2D, context?: LayoutMeasureContext): Size2D
// ScreenBuffer optional width-mode policy (constructor/per-call), used by RenderRoot/DrawContext
```

Exact naming/JSDoc follow repository conventions and include examples; `caps.unicode.emoji` is
documented by RD-03 as advisory unless explicitly used by a caller-supplied width policy. *(AR-03,
AR-10)*

### Grapheme width examples (required behavior)

| Cluster example | Width (`wcwidth`) | Rule |
|---|---:|---|
| `A` | 1 | narrow base |
| `e\u0301` | 1 | combining mark composes, width 0 |
| `界` | 2 | East Asian Wide |
| `👩🏽‍💻` / `👨‍👩‍👧` | 2 | emoji ZWJ / modifier cluster |
| `❤️` (`\u2764\uFE0F`) | 2 | emoji presentation selector |
| `🇳🇱` (two regional indicators) | 2 | flag cluster |
| `नमस्ते` clusters | 1 per base cluster | Indic combining/virama marks zero-width |
| standalone combining mark | 0 | zero-width-only cluster; leading mark dropped at cell write |

Ambiguous punctuation widens to 2 only under `'ambiguous-wide'`, matching `charWidth`. *(AR-08,
AR-06)*

### Width-mode consistency invariant

For any text, the columns computed by layout/measurement/wrap and the columns stored by
`ScreenBuffer`/`DrawContext` under the same `widthMode` shall agree; a node auto-sized for a text
shall not overflow or underfill because of width-mode or cluster differences.

### Input invariants

- `caretPos`/`selection`/`anchor` are always cluster boundaries; no operation may leave a lone
  surrogate or split a cluster in `value`.
- Horizontal scroll positions and mouse mapping operate on display columns/cluster boundaries, not
  raw UTF-16 lengths.
- Validators observe the same value transitions as before for single-code-point inputs; cluster
  input is validated as a whole; rejected edits leave value/caret/selection unchanged.
- Existing public `InputOptions` shapes remain unchanged.

## Integration points

| Integration | Contract |
|---|---|
| Core text module ↔ render buffer/serialize | Width tables, segmentation, and grapheme width are single source of truth for cell writes/fallback/serialization. |
| UI layout/reflow ↔ measure/draw | `RenderRoot` passes `caps.unicode.widthMode` into `reflow`/layout context and buffer; `DrawContext` uses caps. |
| UI `Input` controls ↔ pure helpers | Editing/selection/render helpers use core grapheme boundaries and width mode; input tests pin public index/selection behavior. |
| UI editor segment helper | Delegates boundary functions to core; no public API change. |
| Docs-site guide/examples ↔ core helpers | Guide examples and PlayExample copy/samples remain unclipped and consistent with new behavior. |

## Scope decisions

| Decision | Options considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Segmentation source | Hand-rolled UAX #29 / `Intl.Segmenter` / dependency | Built-in `Intl.Segmenter` + dev-generated width tables | Zero dependencies, existing editor already uses Segmenter; generated tables keep widths auditable | AR-08 |
| `Input` index model | Switch to grapheme indices / keep UTF-16 offsets at cluster boundaries | Keep UTF-16 offsets at boundaries | Avoids breaking public `caretPos`/`selection`/signals while making navigation cluster-correct | AR-07, AR-09 |
| Width-mode propagation | Global fixed wcwidth / per-helper only / layout context + caps | Thread optional context from RenderRoot caps; helpers default wcwidth | Keeps existing API calls stable while making UI layout/drawing consistent on ambiguous-wide terminals | AR-10 |
| `maxLength` unit | UTF-16 units / grapheme count | UTF-16 units, reject/truncate only whole clusters | Preserves existing cap contract and prevents invalid strings | AR-05 |
| Editor/code-editor sharing | Rewrite editor/code-editor / reuse helper in UI only | UI editor helper delegates to core; code-editor untouched | Smallest scope avoiding unrelated package risk | AR-09 |

## Security considerations

- **Data sensitivity:** Text may include untrusted app/network content; no logging, persistence, or
  new data leaves introduced.
- **Input validation:** All buffer/DrawContext text still passes `sanitize`; control bytes remain
  inert spaces/dropped. Grapheme helpers must terminate on lone surrogates, hostile long strings,
  and malformed UTF-16; no unbounded recursion.
- **Injection:** No shell/HTML/network/path operations; sanitizer boundaries unchanged.
- **Auth/authorization/encryption/rate limiting:** Not applicable to in-process text handling.
- **Infrastructure/secrets:** No new infrastructure or secrets.

## Acceptance criteria

1. [ ] The width table covers representative combining marks (including VS16 and Indic virama),
   Wide/Fullwidth and Ambiguous ranges from the pinned Unicode 15.1 source; `charWidth` tests pass
   and added examples return the table's values.
2. [ ] `stringWidth('👨‍👩‍👧') === 2`, `stringWidth('👩🏽‍💻') === 2`, `stringWidth('❤️') === 2`,
   `stringWidth('🇳🇱') === 2`, `stringWidth('e\u0301') === 1`, and `wrapText` never splits any of
   these clusters; existing wrap contract cases still pass.
3. [ ] `ScreenBuffer.text` stores an emoji/ZWJ/combining cluster in one lead cell (plus one
   continuation when width 2), never separate component cells; wide/ambiguous clipping respects
   `widthMode`; fallback-to-narrow serialization preserves two columns for a wide cluster.
4. [ ] With `caps.unicode.widthMode === 'ambiguous-wide'`, `Text`/control auto-measure, wrap, and
   rendered cell widths agree for ambiguous text; with `'wcwidth'` they match existing behavior;
   standalone helpers default to `'wcwidth'`.
5. [ ] In a focused `Input`, emoji/combining/CJK input moves and deletes by whole clusters, copy/cut
   returns exact cluster text, selection and caret stay on boundaries, rendering uses display
   columns without splitting wide cells, and mouse clicks/drags land on the displayed cluster.
6. [ ] `maxLength` rejects/truncates only at cluster boundaries; no operation yields a lone
   surrogate or partial cluster for the hostile/edge corpus.
7. [ ] Existing test suites (including updated old-limitation implementation tests) pass; new spec
   cases cover all changes; docs guide/Input docs and generated API/skill references are updated;
   focused package checks and `yarn verify:local` pass.
