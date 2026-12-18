# Text Width Policy Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 10 items resolved
> **Last Updated**: 2026-12-17 17:45
> **Auto-design**: Active — root invocation ID `text-width-policy-2026-12-17`, policy version 1
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Options Presented | Resolution | Authority | Status |
|---|---|---|---|---|---|---|
| AR-01 | Scope / naming | Target RD, feature/plan folder, and modification boundary | New nested feature `text-width-policy` + plan / reuse runtime-enhancements / mini-plan | Implement `text-width-policy/RD-01, gh:212` in `codeops/features/text-width-policy/plans/text-width-policy/`; touch core text/render/capability docs, UI layout/draw/measurement/controls/geometry/tests, docs-site guides/oracles, changelog, and generated API/skill surfaces; no new packages/dependencies | RD-01 + issue #212 contract + nested convention | ✅ Resolved |
| AR-02 | Technical / API | Exact core policy types, resolver, and helper signatures | `TextWidthPolicy` + resolver accepting legacy `WidthMode` / separate overloads / class | Export `WidthMode`, `EmojiWidthMode`, `TextWidthPolicy { widthMode?; emoji? }`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy(policy?)`; `charWidth`/`graphemeWidth`/`stringWidth` accept `WidthMode \| TextWidthPolicy`; `caps.unicode` structurally assignable; legacy calls unchanged | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-03 | Behavioral / data | Exact emoji width rule for `narrow`/`wide`/`unknown` and non-emoji code points | A) narrow=1/wide=2/unknown=2 with emoji-specific constituents; B) scale all cluster widths; C) unsupported error | Option A: emoji-presentation clusters (Emoji_Presentation base, emoji modifier, ZWJ/VS16/keycap, regional flag pair) measure 1 under `narrow`, 2 under `wide`/`unknown`; CJK/ambiguous code points keep normal code-point widths (CJK 2, ambiguous by `widthMode`); zero-width-only clusters stay 0; default unknown remains wide-compatible | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-04 | Technical / performance | Cache structure, keys, bounds, eviction, and invalidation | One unbounded Map / bounded LRU caches (segmentation + per-policy measurement) / per-render cache only | Two module-private deterministic LRU caches: non-ASCII segmentation (max 256 entries, max text length 1024 code units) and width measurement keyed by text + canonical resolved policy identity (max 512 entries, max text length 4096 code units); ASCII and over-length strings bypass retention; cached values frozen/read-only; internal reset helpers for tests; no timers or external state | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-05 | Security / validation | Validation of non-string text and custom/invalid policy inputs | Throw on non-string / coerce / normalize silently | Public text helpers throw `TypeError` for non-primitive-string input before cache access (`graphemeSegments`, boundaries, `graphemeWidth`, `stringWidth`, UI wrappers); `resolveTextWidthPolicy` accepts `WidthMode \| TextWidthPolicy \| undefined` and safely normalizes non-string/invalid fields to defaults (`wcwidth`, `unknown`); caller policy mutation cannot poison normalized cache keys; controls keep sanitize/write boundaries unchanged | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-06 | Technical / integration | `ScreenBuffer` active policy and per-call override compatibility | Extend `setWidthMode` only / add policy-aware constructor+setter+overrides | Constructor and `set`/`text` accept `WidthMode \| TextWidthPolicy`; add `setTextWidthPolicy(policy)`; `setWidthMode(widthMode)` keeps active emoji policy unchanged; `fillRect`/`box`/titles/chrome use active policy with single-cell chrome preserved; `clone()` preserves policy; `copyFrom()` leaves target policy unchanged; existing string calls unchanged | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-07 | Technical / integration | UI propagation path and reflow trigger | Core-only / caps policy through layout context, DrawContext, RenderRoot, Surface, controls, and helpers | Add optional `emoji` to `LayoutMeasureContext`; `layout()` normalizes `{ widthMode, emoji }`; `RenderRoot` supplies full `caps.unicode` policy to reflow/buffers/DrawContext and marks reflow when widthMode OR emoji changes in `setCaps()` (updating buffer policy immediately, still non-scheduling); `Surface`/controls/geometry helpers pass full policy; controls/guided helper audit list in 03-02 | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-08 | Verification / docs | Test files, superseded oracle updates, docs/generated surfaces | Focused tests only / spec-first core+UI spec/impl + updated superseded docs/oracles + generated surfaces | New `packages/core/test/text-width-policy.spec.test.ts` and `.impl.test.ts`; new `packages/ui/test/text-width-policy.spec.test.ts` and `.impl.test.ts` (each ≤300 lines); deliberately update requirements-superseded assertions in `packages/core/test/keyboard-capability.spec.test.ts` and `packages/docs-site/test/terminal-capabilities-guide-contract.spec.test.ts` together with capability JSDoc/guide updates; update `text-unicode-and-cells.md`, `CHANGELOG.md`, and regenerate skill/API surfaces | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-09 | Non-functional / evidence | Task and gate verification commands; before/after benchmark protocol | Full package tests per task / focused task command + phase/full gates / committed harness | Task verify: core `yarn workspace @jsvision/core vitest run --project unit test/unicode-text.spec.test.ts test/unicode-text.impl.test.ts test/render-width.impl.test.ts` (36 tests observed 2026-12-17), UI `yarn workspace @jsvision/ui vitest run --project unit test/unicode-text.spec.test.ts test/unicode-text.impl.test.ts` (23 tests observed 2026-12-17), docs-site `yarn workspace @jsvision/docs-site vitest run --project unit test/terminal-capabilities-guide-contract.spec.test.ts test/text-unicode-and-cells-guide.spec.test.ts test/terminal-capabilities-guide-behavior.spec.test.ts` (37 tests observed 2026-12-17), plus full package suites at phase gates (core 131 files/891 tests, UI 361 files/2153 tests baseline observed 2026-12-17); before capture on baseline `b371294c8` and after capture on implemented tree using temporary script under `$CODEOPS_TMPDIR` (scenarios: 300-cluster emoji `stringWidth`, repeated non-ASCII UI `stringWidth`, `Text.measure`, 40-label `RenderRoot.mount`, `Button.measure`); record results in `06-execution-evidence.md`; run serial `yarn perf:check`; gate `yarn verify:local`; CI owns full `yarn verify`; no committed harness/gate | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-10 | Scope / exclusions | Specialist packages and adjacent work | Extend datagrid/code-editor now / keep them out of scope | Keep `@jsvision/datagrid` and `@jsvision/code-editor` geometry/APIs on their existing width-mode contract; document the boundary; exclude live emoji probing, new environment variables, packages, dependencies, renderer redesign, and public compatibility breaks | Issue #212 core/UI scope + RD-01 R1.6/R1.7/Won't Have | ✅ Resolved |
| AR-11 | Technical (runtime) | Measurement cache max text length vs the issue's 300-cluster emoji benchmark | Keep 1024 / raise measurement to 4096 while segmentation stays 1024 / raise both | Raise the measurement cache bound to 4096 UTF-16 code units so the 300-cluster emoji sample (2400 code units) benefits from repeated-measurement caching; keep segmentation cache bound at 1024 to bound segment-object retention; update RD/plan documentation and tests | AI — delegated by `--auto-design` | ✅ Resolved |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 10 candidates · 0 residual limits · Effort: high/xhigh→inherited (inline coverage review) · Independence: uniform-effort
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #212, RD-01, core text/render/capability source, UI measure/draw/layout source, docs-site guides/oracles

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---|---|---|---|---|---|---|
| C1 | Product and scope | Issue #212/RD-01 scope; core/UI boundary; specialist exclusion; docs/generated closure | None | 2 (AR-01, AR-10) | Scope explicitly core/UI; specialist packages unchanged | High |
| C2 | Behavior and edges | narrow/wide/unknown; CJK/ambiguous/zero-width/emoji modifiers/flags/keycaps; hostile inputs; UI measure/draw/reflow consistency | None | 3 (AR-03, AR-05, AR-07) | Default unchanged; narrow explicit; non-string TypeError; policy normalized | High |
| C3 | Technical and data | Policy shape; resolver; `ScreenBuffer` policy; cache keys/bounds/eviction/frozen results/reset internals; UI helper audit/caches | None | 4 (AR-02, AR-04, AR-06, AR-07) | Bounded deterministic caches with primitive normalized keys | High |
| C4 | Risk and stakeholders | Performance evidence protocol, validation/security, compatibility, docs oracle updates, generated surfaces, gates | Wall-clock numbers machine-dependent; informational with deterministic reuse test | 3 (AR-04, AR-08, AR-09) | No committed harness/timing gate; CI owns full verify | High |

**Source note:** merged inline review of issue #212/RD-01 and repository evidence into AR-01–AR-10.

## Resolution notes

All eligible technical decisions were resolved under active `--auto-design` with the provenance below.
No reserved-authority decision or complexity escalation remains open.

### AR-01, AR-10 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Delivery layout and scope boundary fixed by RD-01 and issue #212's stated core/UI scope.
- **Objective:** Deliver the issue as one bounded feature/plan without expanding into specialist packages or unsupported probing.
- **Decision:** One nested feature/plan `text-width-policy`, implementing `text-width-policy/RD-01, gh:212`; specialist packages keep width-mode contracts; exclude live probes, new dependencies/packages, and committed harnesses.
- **Evidence:** Issue #212 title/proposed scope names `core,ui`; RD-01 R1.6/R1.7/Won't Have; `packages/datagrid/src/width-mode-view.ts` and `packages/code-editor/src/document/model.ts` are separate contracts.
- **Rejected alternatives:** Extending specialist geometry broadens scope; adding a live probe/new harness is unapproved support machinery.
- **Strongest counterargument:** Specialist views rendered through `RenderRoot` can disagree under an explicit narrow override; documenting the boundary prevents silent misrepresentation.
- **Confidence:** High — directly grounded in issue and RD scope.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Issue scope expands to specialist packages or an approved probe/harness.

### AR-02, AR-03 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** API naming and width-rule mechanism within the issue's explicit `TextWidthPolicy` and emoji-policy scope.
- **Objective:** Give callers one additive policy vocabulary and deterministic narrow/wide/unknown behavior with compatible defaults.
- **Decision:** `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`; helpers accept `WidthMode | TextWidthPolicy`; emoji-presentation clusters narrow→1, wide/unknown→2; emoji modifiers/flags/keycaps/ZWJ/VS16 included; CJK stays 2 and ambiguous follows `widthMode`; zero-width stays 0; no live probe.
- **Evidence:** `packages/core/src/engine/text/width.ts:42-70`, `packages/core/src/engine/render/width.ts:69-75`, `packages/core/src/engine/capability/profile.ts:36-49`, `packages/core/src/engine/capability/defaults.ts:17`; no standard emoji-width terminal query.
- **Rejected alternatives:** Scaling all cluster widths breaks CJK; separate per-helper option shapes duplicate API; live probing adds unsupported machinery/risk; erroring unsupported policy breaks rendering.
- **Strongest counterargument:** Optional fields mean a caller can omit emoji; defaults intentionally preserve wide-compatible behavior and docs/tests pin normalization.
- **Confidence:** High — deterministic rules directly extend existing Unicode tables.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Narrow emoji should change non-emoji CJK/ambiguous widths or a standard probe is adopted.

### AR-04, AR-05 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Cache/validation mechanism within confirmed performance/security requirements.
- **Objective:** Reuse repeated non-ASCII segmentation/measurement deterministically with bounded memory and safe inputs.
- **Decision:** Module-private LRU caches for non-ASCII segmentation (256 entries/1024 code units) and per-canonical-policy width (512 entries/4096 code units); ASCII/overlong bypass; cached segments frozen; internal reset exports for tests; non-string text throws `TypeError`; invalid policy fields normalize to defaults; no timers/external state.
- **Evidence:** `packages/core/src/engine/text/width.ts:93-107`, `segment.ts:18-65`; repeated UI calls in `packages/ui/src/controls/measure.ts`, `view/draw-context.ts`; issue #212's unbounded/validation acceptance concern.
- **Rejected alternatives:** Unbounded Map risks memory; WeakMap cannot key strings; coerce/ignore non-string hides caller bugs; a new dependency violates zero-dependency rule.
- **Strongest counterargument:** Retained strings consume memory; bounded entry × length constants cap worst-case retention and LRU evicts old entries.
- **Confidence:** High — small deterministic structures with explicit tests.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Measured hit rate/memory requires different bounds or configurable caching.

### AR-06, AR-07 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Buffer/UI integration mechanism within RD-01's compatibility and propagation scope.
- **Objective:** Ensure measure, layout, buffer writes, and draws agree under the active caps policy without breaking existing callers.
- **Decision:** `ScreenBuffer` policy constructor/setter/per-call overrides + clone/copyFrom semantics; `LayoutMeasureContext.emoji?`; `RenderRoot` full caps policy to reflow/buffers/DrawContext; `setCaps` reflow on widthMode or emoji change; `Surface` and audited UI controls/helpers pass full policy; single-cell chrome stays `wcwidth` single-cell.
- **Evidence:** `packages/core/src/engine/render/buffer.ts:103-158,213,257,300,353-385,478-492`; `packages/ui/src/view/render-root.ts:267-296,333,386`; `view/draw-context.ts:283,311-353,458-470,527-528`; `layout/types.ts:29-32`; `layout/layout.ts:62-64`; `ui/src/controls/measure.ts`, `surface/surface.ts`, and audited UI files in 03-02.
- **Rejected alternatives:** Core-only propagation leaves UI geometry inconsistent; separate emoji argument everywhere duplicates state; changing defaults breaks compatibility.
- **Strongest counterargument:** Updating many UI call sites is broad; each change is mechanical policy pass-through and covered by existing + new tests.
- **Confidence:** High — direct extension of the existing width-mode seam.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** DrawContext/layout context gains a broader policy abstraction or specialist packages must adopt it.

### AR-08, AR-09 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Verification strategy, superseded-oracle handling, and performance-evidence protocol within project conventions.
- **Objective:** Produce spec-first proof, truthful docs, reproducible benchmark evidence, and project-aligned gates without new infrastructure.
- **Decision:** New core/UI spec+impl tests; deliberate updates to superseded advisory assertions in `keyboard-capability.spec.test.ts` and `terminal-capabilities-guide-contract.spec.test.ts` with capability/guide docs; update unicode guide/changelog; regenerate skill/API surfaces; focused task commands + full package suites at phase gates; temporary benchmark script under `$CODEOPS_TMPDIR` with before capture on baseline `b371294c8` recorded in `06-execution-evidence.md`; serial `yarn perf:check`; `yarn verify:local`; CI full `yarn verify`.
- **Evidence:** Existing oracles pin advisory wording (`core/test/keyboard-capability.spec.test.ts:206-213`, `docs-site/test/terminal-capabilities-guide-contract.spec.test.ts:218`); AGENTS local/CI gate ladder; prior feature evidence precedent; focused core 36 tests and docs-site 37 tests observed during authoring.
- **Rejected alternatives:** Leaving stale docs/oracles fails truthful documentation; per-task full UI suite adds heavy time; committed timing harness is unapproved support machinery and machine-sensitive.
- **Strongest counterargument:** Updating existing spec assertions could mask regressions; only requirements-superseded wording assertions are updated, with new spec tests pinning the new contract.
- **Confidence:** High — follows project gate ladder and issue acceptance.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** AGENTS gate changes, a test map is added, or a committed performance gate is authorized.

### AR-11 — delegated decision provenance (runtime)

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Cache bound tuning inside the accepted bounded-cache performance mechanism; no API or product scope change.
- **Objective:** Let the issue's 300-emoji-cluster repeated-measurement sample benefit from the measurement cache while keeping memory bounded.
- **Decision:** `MEASURE_CACHE_MAX_LENGTH = 4096` (entries stay 512); `SEGMENT_CACHE_MAX_LENGTH` stays 1024 (entries 256). Cache lookups remain bounded by the fixed entry and length caps.
- **Evidence:** The issue's benchmark uses 300 ZWJ clusters (~2400 UTF-16 units), which exceeded the initial 1024 bound; after the change the recorded core benchmark improves from ~0.266 ms to cache-hit latency while worst-case retained text remains bounded.
- **Rejected alternatives:** Keeping 1024 leaves the issue's motivating sample uncached; raising segmentation to 4096 would multiply retained segment objects; unbounded caching is forbidden.
- **Strongest counterargument:** Larger retained text increases worst-case memory; the fixed 512-entry × 4096-unit cap bounds it to a small in-memory budget and eviction remains deterministic.
- **Confidence:** High — bounded constant change with benchmark evidence.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `text-width-policy-2026-12-17`.
- **Reopen triggers:** Memory profiling shows cache pressure or larger documents require configurable bounds.
