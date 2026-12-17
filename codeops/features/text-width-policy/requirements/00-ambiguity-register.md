# Text Width Policy Requirements Ambiguity Register

> **Status**: ✅ GATE PASSED — all 8 items resolved
> **Last Updated**: 2026-12-17 17:42
> **Auto-design**: Active — root invocation ID `text-width-policy-2026-12-17`, policy version 1
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Options Presented | Resolution | Authority | Status |
|---|---|---|---|---|---|---|
| AR-01 | Scope / naming | Feature folder, RD scope, and modification boundary for issue #212 | Nested feature `text-width-policy` with one RD and one full plan / issue-built full plan / mini-plan | Create nested feature `text-width-policy`, RD-01, and one full plan implementing `text-width-policy/RD-01` (issue #212); core text/render/capability docs + UI measurement/drawing propagation + tests/docs/benchmark; no new packages/dependencies | Issue #212 contract + repository nested convention | ✅ Resolved |
| AR-02 | Naming / public API | Policy type and helper signatures | `TextWidthPolicy` options object + resolver accepting legacy `WidthMode` / separate per-helper options / new wrapper class | Export `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`; helpers accept `WidthMode \| TextWidthPolicy`; `caps.unicode` is structurally compatible; existing args/defaults remain valid | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-03 | Behavioral | How emoji width is learned and what `narrow`/`wide`/`unknown` mean | A) keep caller/override/table-driven, no probe; B) add live terminal probe; C) table-only guesses | Option A: no live probe/env variable; existing override/env/table/runtime layers remain; `narrow` measures emoji-presentation clusters as 1 cell, `wide`/`unknown` as 2; non-emoji wide/ambiguous/zero-width rules unchanged; document resolution/fallback | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-04 | Technical | Bounded deterministic cache/reuse strategy | Single shared cache / two caches (segmentation + measurement) with LRU bounds / per-render cache only | Two package-internal bounded LRU caches: non-ASCII segmentation (256 entries, max 1024 code units) and per-normalized-policy measurement (512 entries, max 1024 code units); ASCII/overlong bypass retention; immutable primitive keys + normalized policy avoid stale collisions; reset helpers for tests | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-04b | Security / input validation | Runtime validation for custom/non-string inputs | Throw on invalid text; coerce; normalize policy safely | Text helpers validate primitive strings and throw `TypeError` before cache access; policy resolver never throws and normalizes unknown/invalid fields to defaults (`wcwidth`, `unknown`); caller object mutation cannot affect cached keys | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-05 | Integration | How emoji policy propagates through core/UI measurement and drawing | Core only / full caps policy through UI layout/draw/buffer | Add optional `emoji` to `LayoutMeasureContext`; `RenderRoot` passes full `caps.unicode` policy to reflow, buffers, `DrawContext`, and `Surface`; controls/geometry helpers use policy; `setCaps` reflow when widthMode or emoji changes; non-measurement caps changes stay recompose-only | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-06 | Compatibility | Additive API and `ScreenBuffer` policy behavior | Break existing signatures / additive legacy-compatible API | Keep legacy `WidthMode` calls/defaults byte- and width-compatible; add `setTextWidthPolicy` and policy-capable constructor/per-call overrides; `clone` preserves policy, `copyFrom` leaves target policy; no new runtime dependencies | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-07 | Scope exclusions | Specialist packages and probing/benchmark harness | Include datagrid/code-editor + probe; keep core/UI only; add committed harness | Exclude specialist packages (keep their width-mode contract), live emoji probes/env vars, new packages/dependencies, and committed benchmark harness/timing gate | Issue #212 title/proposed scope + repository conventions | ✅ Resolved |
| AR-08 | Verification / docs | Tests, superseded docs/oracles, generated surfaces, and benchmark evidence | Minimal tests / comprehensive spec-first + benchmark + docs | New core/UI spec and impl tests; deliberately update requirements-superseded advisory JSDoc/guide/oracle assertions; update guides/changelog; regenerate skill/API surfaces; record before/after benchmark in plan evidence; run focused checks, serial perf check, and `verify:local`; CI owns full verify | AI — delegated by `--auto-design` | ✅ Resolved |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 8 candidates · 0 residual limits · Effort: high/xhigh→inherited (inline review) · Independence: uniform-effort
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #212, core text/render/capability source, UI measure/draw/layout source, docs-site capability/unicode guides

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---|---|---|---|---|---|---|
| C1 | Product and scope | Issue summary/evidence/proposed scope/acceptance; core/UI boundary; docs scope | None | 2 (AR-01, AR-07) | Issue explicitly targets core/UI follow-ups; specialist packages remain out | High |
| C2 | Behavior and edges | narrow/wide/unknown semantics; CJK/ambiguous/zero-width/hostile inputs; UI measure/draw consistency; caps change reflow | None | 3 (AR-03, AR-05, AR-06) | Default `unknown` stays wide-compatible; narrow is explicit | High |
| C3 | Technical and data | Policy shape/naming; cache keying/bounds/eviction/invalidation; ScreenBuffer policy; resolver normalization | None | 3 (AR-02, AR-04, AR-04b) | Two bounded LRU caches with primitive normalized keys | High |
| C4 | Risk and stakeholders | Performance evidence, security/input validation, compatibility, docs drift, generated surfaces, gates | Wall-clock numbers are machine-dependent; recorded as informational with deterministic reuse test | 2 (AR-04b, AR-08) | No committed perf harness/timing gate | High |

**Source note:** merged inline review of issue #212 and repository evidence into AR-01–AR-08.

## Resolution notes

### AR-02 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Additive internal/public API design within issue #212's named `TextWidthPolicy` scope.
- **Objective:** Give core/UI helpers one explicit width-policy vocabulary without breaking existing calls.
- **Decision:** Export `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`; helpers accept `WidthMode | TextWidthPolicy`; `caps.unicode` is structurally assignable.
- **Evidence:** Existing core helpers accept optional trailing `WidthMode` (`packages/core/src/engine/text/width.ts:42,93`), UI helpers mirror that (`packages/ui/src/controls/measure.ts:21,47,63,117`), and `UnicodeCaps` already carries `widthMode`/`emoji` (`packages/core/src/engine/capability/profile.ts:43-48`).
- **Rejected alternatives:** Separate per-helper option objects create redundant shapes; a wrapper class adds allocation/API weight; breaking existing string signatures violates compatibility.
- **Strongest counterargument:** A required `emoji` field on `TextWidthPolicy` would be stricter, but optional fields let `{ widthMode }` and partial policy objects remain valid.
- **Confidence:** High — additive and structurally grounded.
- **Hardening:** In-context reframing; no high-stakes challenger required for this standard-tagged decision.
- **Policy version:** 1.
- **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Existing public signatures must change or a separate width-policy module is required.

### AR-03 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Technical behavior mechanism inside the issue's explicit "decide whether..." scope.
- **Objective:** Make `caps.unicode.emoji` influence measurement/drawing with truthful resolution/fallback and no unsafe probing.
- **Decision:** Keep emoji width caller/override/table-driven with no new live probe or env var; `narrow` measures emoji-presentation clusters as 1 cell, `wide`/`unknown` as 2; keep CJK/ambiguous/zero-width rules; document that `unknown` is a conservative wide-compatible fallback and overrides control narrow terminals.
- **Evidence:** No standard terminal query advertises emoji-cell width; existing width probe is bounded chrome-glyph cursor probing (`packages/core/src/engine/host/width-probe.ts`), and conservative defaults/table mark emoji unknown (`packages/core/src/engine/capability/defaults.ts:17`, `table.ts:11-13`). Current `graphemeWidth` forces 2 (`packages/core/src/engine/text/width.ts:42-70`).
- **Rejected alternatives:** A live probe adds terminal-state risk, I/O timing, and a new support surface requiring complexity escalation; table guesses invent unsupported facts.
- **Strongest counterargument:** Users on known narrow-emoji terminals must pass an override; that is explicit evidence rather than magic, matching the capability model.
- **Confidence:** High — no standard probe exists and the issue allows caller/table-driven resolution.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1.
- **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** A standardized bounded emoji-width probe is adopted or a required host requires automatic narrow detection.

### AR-04 / AR-04b — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Performance/data-structure and validation mechanism inside confirmed scope.
- **Objective:** Reuse segmentation/measurement work for repeated non-ASCII text without unbounded memory or changed results.
- **Decision:** Package-internal deterministic LRU caches in core text modules: segmentation (256 entries, max 1024 code units, non-ASCII only) and per-normalized-policy width measurement (512 entries, max 1024 code units, non-ASCII only). Normalize policy values to primitives for cache keys; validate primitive strings and throw `TypeError` for non-strings; normalize invalid policy fields to defaults. Expose internal reset helpers for tests only.
- **Evidence:** `stringWidth` currently segments every non-ASCII call (`packages/core/src/engine/text/width.ts:93-107`); `graphemeSegments` uses one shared `Intl.Segmenter` (`segment.ts:18-65`); UI measure/draw calls repeat `stringWidth`/segmentation heavily (`packages/ui/src/controls/measure.ts`, `view/draw-context.ts`).
- **Rejected alternatives:** A single unbounded Map risks growth; per-render-only reuse misses repeated layout/draw cycles; a dependency cache adds unsupported machinery; WeakMap cannot key primitive strings.
- **Strongest counterargument:** Caches add retained strings; fixed entry × length bounds cap theoretical memory and LRU eviction avoids stale growth.
- **Confidence:** High — simple bounded data structures with deterministic keys.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1.
- **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Cache hit rates prove insufficient for large documents or memory budgets require configurable bounds.

### AR-05 / AR-06 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Integration/mechanism design within issue #212's UI propagation and compatibility scope.
- **Objective:** Keep UI measurement, layout, buffer writes, and drawing consistent for narrow emoji while preserving compatibility.
- **Decision:** Add optional `emoji` to `LayoutMeasureContext`; `RenderRoot` derives full policy from `caps.unicode` for reflow, buffer creation/resize, `setCaps` policy update, and reflow trigger on widthMode/emoji change; `DrawContext`/`Surface`/controls/geometry helpers use full policy; `ScreenBuffer` adds constructor/per-call policy support + `setTextWidthPolicy` while preserving legacy `WidthMode` calls/defaults and clone/copyFrom policy semantics.
- **Evidence:** Current caps propagation uses only `widthMode` in `RenderRoot`/`DrawContext` (`render-root.ts:267-296,333,386`, `draw-context.ts:283`), `LayoutMeasureContext` only has `widthMode` (`layout/types.ts:29-32`), and `ScreenBuffer` stores only `activeWidthMode` (`buffer.ts:109`).
- **Rejected alternatives:** Threading a second unrelated `emojiWidth` argument everywhere duplicates policy state; updating only core would leave UI measure/draw disagreeing under narrow caps.
- **Strongest counterargument:** Touching many UI controls widens the diff; most helpers simply pass the policy instead of the width mode and existing defaults remain unchanged.
- **Confidence:** High — direct extension of the existing width-mode seam.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1.
- **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Layout context or DrawContext gains a broader rendering-policy abstraction, or specialist packages must adopt emoji policy immediately.

### AR-07 / AR-08 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Scope boundary and verification strategy within issue #212's proposed scope.
- **Objective:** Keep delivery bounded to core/UI and produce verifiable evidence without unapproved machinery.
- **Decision:** Keep specialist package width-mode contracts unchanged; exclude live probes, new dependencies/packages, and committed benchmark harnesses. Add spec-first core/UI spec+impl tests; deliberately update superseded advisory capability docs/oracles; update guides/changelog and generated API/skill surfaces; record before/after measurements in execution evidence; run focused checks, serial `yarn perf:check`, and `yarn verify:local`; CI owns full `yarn verify`.
- **Evidence:** Issue title/proposed scope names `core,ui`; AGENTS defines local vs CI gates; docs guide/current tests pin old advisory wording (`packages/docs-site/guide/terminal-capabilities.md:359-362`, `packages/core/test/keyboard-capability.spec.test.ts:206-213`).
- **Rejected alternatives:** Extending datagrid/code-editor geometry and adding a committed benchmark gate expands scope and support surface; leaving old advisory docs would contradict behavior.
- **Strongest counterargument:** Specialist packages rendered through `RenderRoot` could disagree under an explicit narrow override; documenting that boundary prevents silent claims and keeps this issue scoped. (A follow-up issue can extend specialist geometry if needed.)
- **Confidence:** High — aligned with issue title, repository gates, and prior feature precedent.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1.
- **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Issue scope expands to specialist packages, a committed timing gate is authorized, or docs/oracle updates prove insufficient.

## Confirmed resolutions

All eligible requirements decisions were resolved under active `--auto-design` with complete
delegated provenance on 2026-12-17. No reserved-authority decision or complexity escalation remains
open.
