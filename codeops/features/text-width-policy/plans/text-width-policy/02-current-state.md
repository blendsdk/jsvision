# Current State: Text Width Policy & Measurement Cache

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- Core width truth: `charWidth(codepoint, widthMode)` uses strict Unicode 15.1 tables
  (`render/width.ts:69-75`); `graphemeWidth(cluster, widthMode)` forces emoji-presentation clusters
  to 2 cells and supports East-Asian Ambiguous widening (`text/width.ts:42-70`); `stringWidth`
  segments non-ASCII text on every call and sums `graphemeWidth` (`text/width.ts:93-107`).
- Segmentation: one lazily created `Intl.Segmenter` in `text/segment.ts`; no cache; boundary
  helpers re-segment the string on each call (`segment.ts:85-124`).
- Capabilities: `UnicodeCaps` exposes `{ utf8, widthMode, emoji }`; defaults are
  `{ utf8: false, widthMode: 'wcwidth', emoji: 'unknown' }`; comments and the capability guide state
  that `emoji` is advisory and not consumed by the renderer (`capability/profile.ts:36-49`,
  `defaults.ts:17`, `docs-site/guide/terminal-capabilities.md:357-362`).
- Screen rendering: `ScreenBuffer` stores only `activeWidthMode`; constructor/`setWidthMode`/`set`/
  `text` overrides accept `WidthMode`; `fillRect`/`box`/title math use active mode; single-cell
  chrome is forced one column (`render/buffer.ts:103-158,213-386,478-492`).
- UI measurement/drawing: `LayoutMeasureContext` carries only `{ widthMode }`; `RenderRoot` derives
  buffer/layout/DrawContext behavior from `caps.unicode.widthMode`; `setCaps` reflows only when
  `widthMode` changes; `DrawContext` reads caps width mode for text/clip/box/mask math; `Surface`
  creates buffers with width mode; controls/geometry helpers take optional `widthMode` strings and
  read `ctx.caps.unicode.widthMode` during draw.

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/render/width.ts` | `WidthMode`, `charWidth`, range helper | Add `EmojiWidthMode`/`TextWidthPolicy`/resolver; policy-aware `charWidth` |
| `packages/core/src/engine/text/width.ts` | `graphemeWidth`/`stringWidth` | Policy-aware rules; bounded measurement cache; validation |
| `packages/core/src/engine/text/segment.ts` | Segmenter/boundaries | Bounded segmentation cache; primitive-string validation; reuse in boundaries |
| `packages/core/src/engine/render/buffer.ts` | Cell buffer writes | Store normalized policy; policy-aware constructor/setter/overrides/fill/box; clone/copyFrom semantics |
| `packages/core/src/engine/{text,render}/index.ts`, `engine/index.ts` | Public barrels | Export new types/resolver; keep public docs examples |
| `packages/core/src/engine/capability/{profile,defaults,table}.ts` | Capability model/comments | Update emoji-width JSDoc/comments truthfully (Phase 3) |
| `packages/ui/src/layout/types.ts`, `layout/layout.ts` | Authored measurement context | Add optional `emoji`; normalize context |
| `packages/ui/src/view/draw-context.ts` | Clipped paint facade | Use full caps policy for text/clip/box/mask; preserve chrome one-cell behavior |
| `packages/ui/src/view/render-root.ts` | Buffer/layout/recompose owner | Use full caps policy; reflow on widthMode or emoji change; update buffer policy |
| `packages/ui/src/surface/surface.ts` | Offscreen buffer + paint facade | Buffer/display/text use caps policy |
| `packages/ui/src/controls/measure.ts` | UI width helpers | Accept `WidthMode \| TextWidthPolicy`; delegate/resolve |
| UI controls/geometry (`controls/*`, `date/*`, `table/*`, `tabs/*`, `window/frame.ts`, `group-box/*`, `status/*`, `feedback/*`, `dialog/message-box.ts`, `editor/*`) | Measurement/drawing/geometry | Pass full policy from `ctx.caps.unicode`/layout context; cache geometry by normalized policy |
| `packages/core/test/keyboard-capability.spec.test.ts`, `packages/docs-site/test/terminal-capabilities-guide-contract.spec.test.ts` | Existing advisory-wording assertions | Requirements-superseded: update alongside docs |

### Code Analysis

`stringWidth` performs an ASCII scan then segments and calls `graphemeWidth` for every cluster; the
300-cluster emoji sample in issue #212 costs ~1.15 µs/cluster before any caching. Repeated UI
measure/draw cycles call `stringWidth`/segmentation for the same labels. `caps.unicode.emoji`
currently has no path into `graphemeWidth`, `ScreenBuffer`, layout context, or DrawContext.
`RenderRoot.setCaps` compares `unicode.widthMode` only for reflow, and `ScreenBuffer` has no emoji
policy storage.

## File-size verdicts

None — all touched existing files are under the project size thresholds (`source` 700 lines, `test`
300 lines) per planning-time measurement (e.g. `measure.ts` 179, `draw-context.ts` 595,
`render-root.ts` 514, `buffer.ts` 493, `calendar-metrics.ts` 312 source; `keyboard-capability.spec.test.ts`
236 and `terminal-capabilities-guide-contract.spec.test.ts` 259 test). New files are designed under
the thresholds.

## Gaps Identified

### Gap 1: Emoji width capability is advisory only
**Current Behavior:** `caps.unicode.emoji` is detected/stored but never consulted; emoji-presentation
clusters always measure/draw as 2 columns.
**Required Behavior:** `TextWidthPolicy` carries width mode + emoji policy; `narrow` measures
emoji-presentation clusters as 1, while `wide`/`unknown` stay 2; caps propagate through core
buffers and UI measurement/drawing; `unknown` is documented as wide-compatible fallback.
**Fix Required:** Core policy types/resolver/rules; `ScreenBuffer` policy; UI context/caps
propagation; docs/tests/benchmarks. *(AR-02–AR-07)*

### Gap 2: Repeated non-ASCII measurement re-segments every call
**Current Behavior:** `stringWidth` and boundary helpers segment every non-ASCII input; UI
measure/draw cycles repeat this work for identical labels.
**Required Behavior:** Bounded deterministic reuse of segmentation/measurement keyed by immutable
text + normalized policy, without changing widths or growth in memory; hostile/non-string inputs
validated; ASCII fast paths unaffected.
**Fix Required:** Bounded LRU caches in core text modules + tests/benchmark evidence.
*(AR-04, AR-05, AR-09)*

### Gap 3: Capability docs and oracles claim emoji is advisory
**Current Behavior:** `profile.ts`, `terminal-capabilities.md`, `keyboard-capability.spec.test.ts`,
and the docs-site capability contract test assert emoji is advisory/not consumed.
**Required Behavior:** Docs/JSDoc explain narrow/wide/unknown semantics, no-probe resolution, and
override usage; superseded assertions updated with new spec coverage.
**Fix Required:** Capability JSDoc/comments, guides, changelog, generated surfaces, and deliberate
oracle updates. *(AR-08)*

## Dependencies

### Internal Dependencies

- Existing Unicode 15.1 width/emoji tables (`packages/core/src/engine/text/tables.ts`).
- Existing `Intl.Segmenter` lifecycle (`packages/core/src/engine/text/segment.ts`).
- Existing `WidthMode`, `LayoutMeasureContext`, `DrawContext.caps`, `RenderRoot.setCaps`, and
  `ScreenBuffer` policy seams.

### External Dependencies

- None new; Node ≥22 ESM, TypeScript strict NodeNext, zero runtime dependencies.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Measure/draw mismatch under narrow emoji | Medium | High | Propagate full policy through layout/DrawContext/buffer/controls; UI consistency spec tests |
| Cache changes width results/staleness | Low | High | Normalize policy to primitive keys; validation and cache parity/eviction tests; frozen cached segments |
| Memory growth from cache | Low | Medium | Fixed entry and text-length caps with deterministic LRU; ASCII/overlong bypass |
| Existing docs/oracle assertions conflict with new truth | High | Medium | Deliberately update requirements-superseded assertions with new tests; record in plan |
| Broad UI diff introduces regressions | Medium | Medium | Mechanical policy pass-through; focused + full package suites at phase gates |
| Specialist packages still width-mode-only | Low | Medium | Explicit scope boundary/documentation; no silent claim that they consume emoji policy |
