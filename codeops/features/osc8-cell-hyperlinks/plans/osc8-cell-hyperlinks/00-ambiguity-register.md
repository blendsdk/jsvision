# OSC 8 Cell Hyperlinks Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 10 items resolved (AR-10 runtime)
> **Last Updated**: 2026-12-17 21:34
> **Auto-design**: Active — root invocation ID `osc8-cell-hyperlinks-2026-12-17`, policy version 1
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Options Presented | Resolution | Authority | Status |
|---|---|---|---|---|---|---|
| AR-01 | Scope / naming | Target feature/plan folder and modification boundary | Nested feature `osc8-cell-hyperlinks` / reuse runtime-enhancements / mini-plan | Deliver `gh:214` in `codeops/features/osc8-cell-hyperlinks/plans/osc8-cell-hyperlinks/`; modify core render/cell/serializer, UI DrawContext/Surface, kitchen-sink story, docs-site guide/terminal guide, CHANGELOG, tests, and generated API/skill surfaces; no new packages or dependencies | Issue #214 contract + nested layout convention | ✅ Resolved |
| AR-02 | Technical / API | Where link metadata lives and how callers supply it | A) `Style.link?` flowing through existing `set`/`text`/`fillRect`/`box`/DrawContext APIs; B) new `DrawContext.linkText()` method only; C) separate link side-table | Option A: add `Cell.link?: string` and `Style.link?: string`; existing style-bearing writes apply the sanitized link to cells; no new DrawContext method; Surface/DrawContext propagate the same style contract | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-03 | Security / validation | URL validation and sanitization boundary | A) `sanitize()` only; B) strict allowlist (`http:`, `https:`, `mailto:`) with control/whitespace rejection and WHATWG URL validation; C) any string | Option B: add public `sanitizeHyperlinkUrl(url: unknown): string | undefined`; strip terminal controls via `sanitize`, trim, reject empty/whitespace/control content, require absolute `http:`, `https:`, or `mailto:` URL parsed by `new URL`, and return the cleaned original URL; invalid/non-string URLs drop the link (plain text) without throwing; `hyperlink()` uses the same helper and returns sanitized text when unsupported/invalid; serializer re-sanitizes cell links at emit time | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-04 | Behavioral / serializer | Exact OSC 8 emission, coalescing, closing, capability gating, and diff rules | A) Open a link once per frame and close at frame end; B) open/close per linked run, coalescing adjacent same-style same-link cells | Option B: `cellsEqual` compares `link` so link-only edits are damage; adjacent changed cells merge only when style and effective link match; each linked run emits OSC 8 open before SGR, glyphs, OSC 8 close before `SGR_RESET`; style/link/unchanged boundaries and wide continuation re-emission close and reopen appropriately; `caps.osc.hyperlink8=false` yields no OSC 8 sequences and plain text with identical layout; existing bytes for cells without links are unchanged; sync markers remain outer wrapper | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-05 | Technical / buffer state | Link lifecycle across clearing, wide cells, copy/clone, shadow, Surface resize, and masked writes | A) Only apply link on new writes, leave stale links on blanked/orphan cells; B) clear link on any plain write/blank/orphan repair, share on wide lead+continuation, preserve through clone/copyFrom/Surface resize, keep shadow colors-only | Option B: style writes set `link` to sanitized value or `undefined`; plain writes clear prior links; `blank()`/`clearOrphan()`/masked orphan repair clear link; wide lead and continuation carry the same sanitized link; `clone`/`copyFrom` copy link; `Surface.at` exposes link and `Surface.resize` preserves it; `shadow` changes colors only and preserves link; masked dirty replay writes/clears link exactly like unmasked writes | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-06 | UX / presentation | User-facing showcase coverage and how views expose links | A) No showcase because terminal handles clicks; B) kitchen-sink story drawing linked spans via `DrawContext` and showing capability/layout degradation | Option B: add `packages/examples/kitchen-sink/stories/hyperlinks.story.ts` (id `foundations/hyperlinks`, category `Foundations`) with linked spans, visible capability status/echo, and interaction hint; register in `stories/index.ts`; focused spec verifies registration, link metadata, OSC 8 gating, and layout parity | Issue #214 scope + kitchen-sink gate | ✅ Resolved |
| AR-07 | Verification / tests | Test files, task commands, and verification gates | A) Full suites per task; B) focused validated task commands + full package suites at phase gates + `yarn verify:local` | Option B: new core spec/impl tests, UI spec/impl tests, and example story spec test; task verify commands observed at authoring: core baseline 53 tests, UI baseline 42 tests, examples 73 tests, docs-site 51 tests; run full package suites at phase exits, focused docs checks, `yarn verify:local`; CI owns full `yarn verify`; no test map | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-08 | Documentation / generated surfaces | Docs-site guidance, changelog, and generated API/skill refresh | A) JSDoc only; B) docs-site guide section + terminal-capabilities note + changelog + regenerated surfaces | Option B: add an OSC 8 cell-link section with a concise public snippet to `guide/text-unicode-and-cells.md`, note capability gating in `guide/terminal-capabilities.md` and `guide/untrusted-text.md` where relevant, update `CHANGELOG.md`, and refresh `tools/jsvision-skill/references/api/` plus `packages/docs-site/api/` generated surfaces; keep existing guide catalog and its two live examples unchanged | AI — delegated by `--auto-design` | ✅ Resolved |
| AR-09 | Scope / exclusions | Adjacent work explicitly excluded | Extend widget APIs/terminal click handling/other packages vs bounded cell pipeline work | Exclude new widget props beyond existing `Style.link`, terminal pointer/click handling, link configuration/allowlist APIs, multiple/nested links per cell, specialist package changes, new packages, dependencies, or renderer redesign; one link per cell span and existing `hyperlink()` signature preserved | Issue #214 scope + compatibility requirement | ✅ Resolved |
| AR-10 | Technical (runtime) | Phase 2 review surfaced `SurfaceView.draw` dropping cell links and story status/parity tension (`identical text` vs a truthful capability status line) | Drop SurfaceView link propagation + static story text / propagate links through SurfaceView, keep story lines short/unclipped, and show truthful dynamic caps status while pinning layout geometry/shared-row parity | Propagate `cell.link` through `SurfaceView.draw`; keep story lines ≤ 52 cells at realistic 54×12 body size with dynamic supported/fallback status; update ST-12 oracle to assert width layout parity and identical non-status rows while the status row reflects caps; clip Surface resize links on dropped wide halves; remove dead DrawContext defaults and add accurate JSDoc examples | AI — delegated by `--auto-design` | ✅ Resolved |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 9 candidates · 0 residual limits · Effort: high/xhigh→inherited (inline coverage review) · Independence: uniform-effort · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #214, core render/cell/osc/serialize/buffer source, UI DrawContext/Surface/RenderRoot source, kitchen-sink story contract, docs-site guides/tests

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---|---|---|---|---|---|---|
| C1 | Product and scope | Issue #214 scope; cell/style API; showcase requirement; docs/generated closure | None | AR-01, AR-06, AR-08 | Scope is core/UI cell pipeline plus showcase and guide guidance | High |
| C2 | Behavior and edges | URL validation; link changes/removal; run boundaries; wide/emoji; sync; unsupported caps; masked replay; Surface resize | None | AR-03, AR-04, AR-05 | Per-run open/close and link-aware diff pinned before implementation | High |
| C3 | Technical and data | Cell/Style shape; URL helper signature; write/clear/orphan semantics; serializer transitions; clone/copy | None | AR-02, AR-03, AR-04, AR-05 | Additive optional field and public helper; no new architecture | High |
| C4 | Risk and stakeholders | Injection safety, compatibility of link-free bytes, existing OSC/serialize specs, verification gates | None | AR-03, AR-07 | Sanitizer + allowlist at write and emit boundaries; existing specs remain green | High |

**Source note:** merged inline review of issue #214 and repository evidence into AR-01–AR-09.

## Resolution notes

All eligible technical decisions were resolved under active `--auto-design` with provenance below. No reserved-authority decision or complexity escalation remains open.

### AR-01, AR-09 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Delivery layout and boundary fixed by issue #214's stated core/UI cell-pipeline scope.
- **Objective:** Deliver issue #214 as one bounded feature/plan without expanding into widgets, terminal click handling, or specialist packages.
- **Decision:** Nested feature/plan `osc8-cell-hyperlinks`; one link per cell; existing public `hyperlink()` signature preserved; no new packages, dependencies, configuration, or renderer redesign.
- **Evidence:** Issue title `feat(core,ui)`; `packages/core/src/engine/render/types.ts:63-70` has no link field; `packages/core/src/engine/render/buffer.ts` owns writes and `serialize.ts:78` owns damage output; `packages/ui/src/view/draw-context.ts` owns clipped paints.
- **Rejected alternatives:** Extending individual widget props or specialist packages broadens scope; terminal click handling is terminal-owned and not observable in a TUI renderer.
- **Strongest counterargument:** A dedicated DrawContext helper might be more discoverable, but `Style.link` reaches every existing style-bearing writer with one contract and no duplicate surfaces.
- **Confidence:** High — directly grounded in the issue and current API.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** Issue scope expands to widget-specific link props, multiple links per span, or terminal click routing.

### AR-02, AR-05 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Cell metadata representation and write/clear lifecycle mechanism within the approved cell-pipeline scope.
- **Objective:** Make link metadata additive, width/clear-safe, and consistent across buffer, DrawContext, dirty replay, and Surface.
- **Decision:** Add `Cell.link?: string` and `Style.link?: string`; sanitize at the write boundary; clear links on plain writes/orphan blanks; wide lead+continuation share the link; copy/clone/resize preserve it; shadow stays colors-only.
- **Evidence:** `packages/core/src/engine/render/buffer.ts:210-236` write/blank/clearOrphan; `buffer.ts:469-538` copyFrom/clone; `packages/ui/src/view/draw-context.ts:107-235` masked write/orphan helpers; `packages/ui/src/surface/surface.ts:131-176` resize/at.
- **Rejected alternatives:** Leaving stale metadata on blanked cells would create phantom clickable spaces; a write-only path that ignores masked replay would drop links after partial repaints.
- **Strongest counterargument:** Adding link to `Style` widens a common object; the field is optional and ignored unless explicitly set, so existing style objects remain valid.
- **Confidence:** High — direct extension of existing cell/style contracts.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** Links must be owned separately from styles or survive shadow painting as new links.

### AR-03 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Security validation mechanism within the issue's explicit URL validation/sanitization requirement.
- **Objective:** Prevent terminal-control injection through OSC 8 URLs while keeping rendering resilient and deterministic.
- **Decision:** `sanitizeHyperlinkUrl` strips controls with `sanitize`, trims, rejects whitespace/control remnants and non-strings, requires absolute `http:`, `https:`, or `mailto:` URLs validated by `new URL`, and returns the cleaned original string or `undefined`; invalid links degrade to plain text; `hyperlink()` and the serializer reuse the helper.
- **Evidence:** `packages/core/src/engine/safety/sanitize.ts:35` strips ESC/BEL/C0/C1 but preserves tab/newline; `packages/core/src/engine/render/osc.ts:37-41` currently wraps sanitized URLs without scheme validation; serializer emits raw OSC frames.
- **Rejected alternatives:** `sanitize()` alone allows tab/newline and unsafe schemes; accepting any URL scheme violates allowlist security; throwing on invalid input would break rendering of untrusted data.
- **Strongest counterargument:** Users may want other schemes such as `file:`, but limiting the initial cell-link surface to web/mail schemes is the safer allowlist and can be widened deliberately later.
- **Confidence:** High — small pure validation with defense-in-depth at serialize time.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** A concrete use case requires another scheme or configurable allowlist.

### AR-04 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Serializer transition algorithm within the issue's explicit run/close/diff/gating requirements.
- **Objective:** Emit valid OSC 8 transitions with damage-correct output, zero change for unlinked cells, and safe degradation.
- **Decision:** `cellsEqual` includes `link`; run merging requires equal style and equal effective link; each linked run opens OSC 8 before SGR, emits glyphs, closes OSC 8 before `SGR_RESET`; unsupported caps treat all links as absent for run merging/emission; sync markers remain outermost; wide continuation re-emission uses the changed continuation's link.
- **Evidence:** `packages/core/src/engine/render/serialize.ts:45-51` cell equality/run merge; `serialize.ts:99-160` row runs and continuation branch; existing `SYNC_BEGIN`/`SYNC_END` wrapping at `serialize.ts:165-169`.
- **Rejected alternatives:** Frame-wide open/close cannot handle differing adjacent links; omitting close before resets risks leaked link state; changing link-free output would break the existing byte-compatibility requirement.
- **Strongest counterargument:** Per-run close/open emits more bytes for long linked spans than frame-wide state, but runs are coalesced per contiguous same-link style and guarantees close on every boundary.
- **Confidence:** High — localized serializer change with direct oracle cases.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** A spec requires cross-row coalescing or terminals need different OSC 8 parameters.

### AR-10 — delegated decision provenance (runtime)

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** UI propagation and showcase presentation details within the confirmed cell-pipeline and showcase scope; no product scope or API break.
- **Objective:** Keep end-to-end links visible through SurfaceView, keep the showcase honest and unclipped at realistic sizes, and resolve the status/parity oracle tension.
- **Decision:** Forward sanitized `cell.link` through `SurfaceView.draw`; render short (≤ 52-cell) story lines with dynamic supported/fallback status; pin width-layout parity and identical non-status rows with the status row reflecting caps; drop links on clipped wide halves during Surface resize; remove unused DrawContext defaults and add accurate JSDoc examples.
- **Evidence:** Review of `packages/ui/src/surface/surface-view.ts:148` (style dropped link), story output at 54×12 showed mid-word slices, `packages/examples/test/hyperlinks-story.spec.test.ts` oracle conflict, `surface.ts:134-140` shrink path, and `draw-context.ts` unused defaults.
- **Rejected alternatives:** Static status text loses truthful capability evidence; keeping hard slices violates kitchen-sink unclipped UX; ignoring SurfaceView leaves the primary Surface display path unlinked.
- **Strongest counterargument:** Comparing non-status rows rather than all text relaxes one oracle, but the story's capability status is intentionally caps-dependent and the layout contract remains pinned cell-for-cell.
- **Confidence:** High — direct local fixes with targeted spec/impl coverage.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** Story layout requirements change or status must be static for docs screenshots.

### AR-06, AR-07, AR-08 — delegated decision provenance

- **Authority:** AI — delegated by `--auto-design`.
- **Eligibility:** Showcase, verification strategy, and documentation closure within confirmed project conventions and issue acceptance criteria.
- **Objective:** Provide user-visible proof, spec-first regression coverage, truthful docs, and refreshed public surfaces without growing the curriculum or harness.
- **Decision:** Add `foundations/hyperlinks` kitchen-sink story plus focused story spec; new core/UI spec+impl tests and example story spec; focused task commands and full package suites at phase gates; update `text-unicode-and-cells.md`, `terminal-capabilities.md`, `untrusted-text.md`, `CHANGELOG.md`; refresh skill/docs API surfaces; keep existing guide catalog/live examples unchanged.
- **Evidence:** AGENTS kitchen-sink gate; `packages/examples/test/kitchen-sink.smoke.spec.test.ts`; `packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts` section/snippet constraints; observed baseline task counts (core 53, UI 42, examples 73, docs-site 51).
- **Rejected alternatives:** Docs-only delivery skips the showcase gate for a user-facing capability; adding a third docs live example expands the guide catalog unnecessarily; per-task full repo verify is too heavy locally.
- **Strongest counterargument:** Adding a third guide lab could demonstrate links interactively, but hyperlinks are terminal-owned and the kitchen-sink story plus guide snippet already prove the capability honestly.
- **Confidence:** High — follows project conventions and issue acceptance.
- **Hardening:** In-context reframing; no high-stakes challenger required.
- **Policy version:** 1. **Root invocation ID:** `osc8-cell-hyperlinks-2026-12-17`.
- **Reopen triggers:** Guide catalog requirements demand a dedicated lab or CI cannot run generated-surface checks.
