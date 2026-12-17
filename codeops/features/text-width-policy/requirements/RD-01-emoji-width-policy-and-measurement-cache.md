# RD-01: Emoji Width Policy & Bounded Text Measurement Cache

> **Document**: RD-01-emoji-width-policy-and-measurement-cache.md
> **Status**: Approved
> **Created**: 2026-12-17
> **Project**: Text Width Policy & Measurement Cache (GitHub issue #212)
> **Depends On**: — (consumes the existing grapheme/width engine)
> **Complexity**: M
> **CodeOps Artifact Schema**: 1

## Feature Overview

After the grapheme text engine landed, two follow-ups remain from GitHub issue #212. First,
`caps.unicode.emoji` is exposed by capability detection as `'narrow' | 'wide' | 'unknown'` but is
advisory only: measurement and drawing always treat emoji-presentation clusters as 2 columns, so a
terminal or explicit override reporting narrow emoji cannot influence geometry. Second,
`stringWidth` segments every non-ASCII string on every call; repeated labels measured during UI
measure/draw cycles re-segment the same text.

This feature defines an explicit `TextWidthPolicy` (width mode plus emoji policy) across core text
helpers and propagates it from `caps.unicode` through UI measurement and drawing, while keeping
existing calls/defaults compatible. It also adds bounded, deterministic segmentation and
measurement caches so repeated non-ASCII measurement is measurably faster. *(AR-01–AR-08)*

## Functional Requirements

### Must Have

- [ ] **R1.1 — Explicit text width policy.** Core exports `EmojiWidthMode`, `TextWidthPolicy`,
  `ResolvedTextWidthPolicy`, and `resolveTextWidthPolicy()`. Existing core helpers
  (`charWidth`, `graphemeWidth`, `stringWidth`) and UI measurement helpers accept either a legacy
  `WidthMode` string or a `TextWidthPolicy` object; omitted/invalid policy fields normalize to
  `{ widthMode: 'wcwidth', emoji: 'unknown' }`. *(AR-02)*
- [ ] **R1.2 — Emoji-width semantics.** Under `emoji: 'narrow'`, emoji-presentation clusters
  (Emoji_Presentation base, emoji modifier, ZWJ, VS16, keycap, regional-indicator flag pair) measure
  1 column; under `'wide'` or `'unknown'` they measure 2 columns. Non-emoji East-Asian Wide/Fullwidth
  code points stay 2 columns, zero-width-only clusters stay 0, and `widthMode` ambiguous widening
  remains unchanged. *(AR-03)*
- [ ] **R1.3 — Capability resolution and rendering use.** `caps.unicode.emoji` is resolved through
  the existing override/env/table/runtime layers and consumed by the policy derived from
  `caps.unicode`; no new terminal probe is added. `'unknown'` falls back to wide-compatible
  measurement and is documented as such. `RenderRoot` applies the caps policy to `ScreenBuffer`,
  `DrawContext`, and layout measurement. *(AR-03, AR-05)*
- [ ] **R1.4 — UI propagation.** `LayoutMeasureContext` gains an optional `emoji` field (existing
  `{ widthMode }` contexts remain valid). `layout()`, `reflow()`, `RenderRoot`, `DrawContext`,
  `Surface`, text-measuring controls, and geometry helpers measure and draw with the same policy;
  changing `caps.unicode.emoji` (or width mode) marks a pending reflow in `RenderRoot.setCaps()` and
  updates existing buffer policy; non-measurement caps changes stay recompose-only. *(AR-05)*
- [ ] **R1.5 — Bounded deterministic caching.** Core caches non-ASCII grapheme segmentation and
  measured string widths for repeated identical text under a normalized policy. Entries are bounded
  by both entry count and text length with deterministic LRU eviction; policy changes never collide;
  mutating a caller policy object after a call cannot corrupt results; ASCII fast paths bypass the
  cache. Non-string text inputs fail fast with `TypeError` before cache access; invalid/custom policy
  values normalize safely. *(AR-04)*
- [ ] **R1.6 — Compatibility.** Default `wcwidth` + emoji behavior is unchanged; existing one- and
  two-argument calls remain valid; existing `ScreenBuffer` constructor/`setWidthMode`/per-call
  overrides remain compatible with additive policy support (`setTextWidthPolicy`); zero new runtime
  dependencies; specialist packages (`datagrid`, `code-editor`) keep their width-mode contract in
  this change. *(AR-06, AR-07)*
- [ ] **R1.7 — Tests, docs, and benchmark.** Add spec-first core/UI tests and implementation tests
  for policy normalization, narrow/wide/unknown widths, UI propagation/reflow, cache reuse,
  boundedness/eviction, hostile inputs, and representative controls; update requirements-superseded
  advisory docs/oracles, JSDoc/examples, guides, changelog, and generated API/skill surfaces;
  record before/after measurements for repeated label/list/grid scenarios. *(AR-08)*

### Should Have

- [ ] **R1.8 — Measurable repeated-measurement improvement.** Repeated `stringWidth`/control
  measurements for identical non-ASCII text show a clear before/after improvement in the recorded
  benchmark while deterministic tests prove segmentation reuse through the shared segmenter.

### Won't Have (Out of Scope)

- Live terminal emoji-width probing, new environment variables, or table-wide emoji guesses — emoji
  width remains caller/override/table-driven with conservative defaults. *(AR-03)*
- Updating `@jsvision/datagrid` or `@jsvision/code-editor` geometry/APIs to consume emoji policy;
  they keep their existing width-mode contract. *(AR-07)*
- New packages, runtime dependencies, committed benchmark harness/timing gate, renderer redesign,
  or changing default width results. *(AR-06, AR-08)*

## Technical Requirements

### Public additive API sketch

```ts
// @jsvision/core
export type WidthMode = 'wcwidth' | 'ambiguous-wide';
export type EmojiWidthMode = 'narrow' | 'wide' | 'unknown';

export interface TextWidthPolicy {
  readonly widthMode?: WidthMode;   // default 'wcwidth'
  readonly emoji?: EmojiWidthMode;  // default 'unknown' (wide-compatible)
}

export interface ResolvedTextWidthPolicy {
  readonly widthMode: WidthMode;
  readonly emoji: EmojiWidthMode;
}

export function resolveTextWidthPolicy(
  policy?: WidthMode | TextWidthPolicy,
): ResolvedTextWidthPolicy;

export function charWidth(codepoint: number, policy?: WidthMode | TextWidthPolicy): 0 | 1 | 2;
export function graphemeWidth(cluster: string, policy?: WidthMode | TextWidthPolicy): 0 | 1 | 2;
export function stringWidth(text: string, policy?: WidthMode | TextWidthPolicy): number;

// Additive ScreenBuffer policy support
new ScreenBuffer(width, height, fill, policy?: WidthMode | TextWidthPolicy);
buf.setTextWidthPolicy(policy: WidthMode | TextWidthPolicy): void;
buf.set(x, y, char, style, policy?: WidthMode | TextWidthPolicy): void;
buf.text(x, y, str, style, policy?: WidthMode | TextWidthPolicy): number;
```

`caps.unicode` is structurally compatible with `TextWidthPolicy` (it provides both `widthMode` and
`emoji`), so callers can pass `caps.unicode` directly.

### Emoji width table

| Cluster | `emoji: 'narrow'` | `emoji: 'wide'` / `'unknown'` | Rule |
|---|---:|---:|---|
| `A`, `e\u0301`, `¡` (`wcwidth`) | 1 | 1 | Non-emoji base width |
| `界`, `¡` (`ambiguous-wide`) | 2 / 2 | 2 / 2 | CJK/ambiguous width mode unchanged |
| `😀` (Emoji_Presentation) | 1 | 2 | Emoji-presentation base |
| `👨‍👩‍👧`, `👩🏽‍💻` | 1 | 2 | ZWJ/modifier emoji cluster |
| `❤️` (`U+2764 U+FE0F`) | 1 | 2 | VS16 emoji presentation |
| `🇳🇱` | 1 | 2 | Regional-indicator flag pair |
| `1\ufe0f\u20e3` | 1 | 2 | Keycap emoji presentation |
| `\u0301`, controls | 0 | 0 | Zero-width-only/control cluster |

### Cache requirements

- Segmentation cache: keyed by immutable string, bounded entries (256) and max text length (1024
  UTF-16 code units), deterministic LRU; only non-ASCII strings are cached. Over-length strings
  segment without retention.
- Measurement cache: keyed by immutable string and normalized `widthMode:emoji` policy key, bounded
  entries (512) and max text length (1024 UTF-16 code units), deterministic LRU; ASCII and
  over-length strings compute without retention.
- Results are identical with or without cache hits. No external invalidation is required because
  keys are immutable primitives and policy values are normalized to primitives; caches are
  package-internal and resettable for tests.

### UI integration

- `LayoutMeasureContext` carries `{ widthMode: WidthMode; emoji?: EmojiWidthMode }`; `layout()`
  normalizes to `{ widthMode, emoji }` (`'unknown'` default) and passes it through measure callbacks.
- `RenderRoot` derives `{ widthMode, emoji }` from `caps.unicode`: creates/resizes buffers with it,
  passes it to `reflow()`, updates buffer policy in `setCaps()`, and marks a reflow when either
  `widthMode` or `emoji` changes.
- `DrawContext` uses the full caps policy for text writes, clipping, box-title math, and masked
  writes while preserving single-cell chrome writes.
- `Surface`, text controls, and geometry helpers accept/use the same policy in their measurement and
  drawing paths; standalone calls keep `wcwidth`/`unknown` defaults.

## Integration Points

| Integration | Contract |
|---|---|
| Core text ↔ render buffer | `stringWidth`/`graphemeWidth`/`charWidth` and `ScreenBuffer` share the normalized policy and emoji rules. |
| RenderRoot ↔ UI measure/draw | `caps.unicode` is the single source for layout context, buffer policy, and `DrawContext` writes. |
| Capability resolution ↔ docs | `unicode.emoji` remains resolved by existing layers; docs describe narrow/wide/unknown semantics and caller/override control without claiming a live probe. |
| Existing docs/oracles | The prior advisory wording in capability JSDoc/guide and its pinning assertions are requirements-superseded and updated deliberately. |
| Specialist packages | Continue using `WidthMode` and existing APIs; no behavior change required by this RD. |

## Scope Decisions

| Decision | Options Considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Policy API shape | Separate policy object; overloaded positional options; string-only width mode | `TextWidthPolicy` options object + resolver, helpers accept `WidthMode \| TextWidthPolicy` | Additive, explicit, structurally matches `caps.unicode`, preserves existing calls | AR-02 |
| Emoji resolution | Live terminal probe; table guesses; caller/override-driven | Caller/override/table-driven, no new probe; `unknown` wide-compatible | No standard safe query; keeps defaults/compatibility and avoids complexity escalation | AR-03 |
| Cache design | Single global cache; per-policy nesting; weak maps | Two bounded deterministic LRU caches (segmentation + measurement) | Small, bounded, testable reuse without global state or new dependencies | AR04 |
| UI propagation | Core-only; full caps policy through UI layout/draw/buffer | Full caps policy through `LayoutMeasureContext`/`RenderRoot`/`DrawContext`/`Surface`/controls/helpers | Prevents measure/draw divergence when emoji policy is narrow | AR-05 |
| Compatibility boundary | Break old signatures; keep additive | Legacy `WidthMode` second argument and defaults unchanged; additive policy support and types | Preserves all existing callers and width results | AR-06 |
| Specialist packages | Extend now; defer/document | Out of scope; keep existing width-mode contract | Issue targets core/UI; avoids unapproved cross-package expansion | AR-07 |
| Verification/docs | Focused only; full local | Spec-first core/UI tests, updated superseded oracles/docs, recorded benchmark, focused checks + `verify:local`, CI full verify | Matches project gate ladder and evidence needs | AR-08 |

> **Traceability:** Every scope decision references the Ambiguity Register entry that resolved it.
> See `00-ambiguity-register.md`.

## Security Considerations

- **Data sensitivity:** Text and policy inputs are in-process strings/objects; no logging,
  persistence, or external data flow is added. Diagnostics never include text content.
- **Input validation:** Public text helpers validate primitive-string input (non-string fails fast
  with `TypeError`); policy normalization accepts only known literal values and falls back safely on
  invalid/custom shapes. Controls remain sanitized at buffer/DrawContext boundaries.
- **Injection:** No shell, network, filesystem, path, or HTML operations. Terminal escape
  sanitization stays unchanged; narrow emoji writes still pass through existing write boundaries.
- **Authentication/authorization, encryption, rate limiting:** Not applicable to in-process text
  measurement.
- **Infrastructure/secrets:** None; caches are in-memory with fixed entry/length bounds and no
  secrets.

## Acceptance Criteria

1. [ ] `TextWidthPolicy`/resolver and `ScreenBuffer` policy APIs are exported/documented with
   `@example`s; `narrow`/`wide`/`unknown` behavior matches the R1.2 table and is pinned by tests.
2. [ ] `caps.unicode.emoji` resolved through `override` (or caller policy) changes UI measurement and
   rendered cell widths; changing it via `RenderRoot.setCaps` triggers reflow; defaults remain
   `wcwidth`/wide-compatible.
3. [ ] Repeated identical non-ASCII `stringWidth`/control measurements reuse segmentation/measurement
   work deterministically (segmenter call test) and show measured before/after speedup; caches stay
   bounded under unique/hostile/overlong inputs and never change results.
4. [ ] Hostile/lone-surrogate/control inputs remain safe and bounded; non-string/policy validation
   tests pass; existing core/UI suites and focused docs checks pass; `yarn verify:local` passes.
5. [ ] Advisory capability docs/guide/oracles, changelog, and generated API/skill surfaces are
   updated consistently; benchmark evidence is recorded in the plan's execution evidence.
