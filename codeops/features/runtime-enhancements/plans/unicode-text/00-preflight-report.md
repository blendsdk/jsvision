## Preflight Report: Unicode Text Correctness Plan — Iteration 2 (Final)

> **Status**: ✅ PREFLIGHT PASSED — all 12 findings resolved (0 critical, 6 major, 6 minor, 0 observations)
> **Iteration**: 2 (initial scan found PF-001..PF-012; delegated resolutions applied to the plan documents; re-scan verified all resolved with 0 new findings)
> **Artifact**: Implementation plan at `codeops/features/runtime-enhancements/plans/unicode-text/` (9 documents; initial manifest hash `sha256:4b6cbc4a0292720bff2de7aabead2135d3573908c72b36238c4598cfd0575358`; final manifest content hash `sha256:2af48229359f61bd0c48d028ffa6dc1edb0476c25ebd182981c247ed59a92f02`, computed over sorted per-file SHA-256 lines excluding this report)
> **Iteration History**: Iteration 1 found 12 findings (PF-001..PF-012); all fixes applied to the plan documents; Iteration 2 re-scanned all 13 dimensions and verified no residual/new findings.
> **Audit Target**: All documents in `codeops/features/runtime-enhancements/plans/unicode-text/` — `00-index.md`, `00-ambiguity-register.md`, `01-requirements.md`, `02-current-state.md`, `03-01-core-grapheme-width.md`, `03-02-ui-layout-width-mode.md`, `03-03-input-grapheme-editing.md`, `07-testing-strategy.md`, `99-execution-plan.md`
> **Context Documents**: `requirements/RD-02-unicode-grapheme-text.md`, `requirements/00-ambiguity-register.md`, `requirements/README.md`, root `AGENTS.md` (read to test claims; not audited as targets)
> **Codebase Grounded**: 45+ source/test/doc files examined, 60+ references verified against current HEAD `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` (0 unverifiable)
> **Independence**: uniform-effort — inline 13-dimension scan grounded in current code, one independent blind challenger for the MAJOR batch (same model family); artifact authored earlier in commit `1ad0ddcb7`, not in this session
> **Scope Mode**: strict (no `--explore-scope`)
> **Auto-design**: Active — root invocation ID `preflight-unicode-text-20261217-01`, policy version 1
> **Issue Capture**: Repo integration is off — `codeops/codeops.json` has no `repo` section (no issue candidate sections written; run `setup-repo` to enable issue capture and CI watching)
> **Auto-commit note**: `--auto-commit` is not a preflight option in the installed skill (it belongs to `exec-plan`); per the user objective it is treated as explicit authorization to apply the delegated plan resolutions, update the preflight report/roadmap, and commit the result.
> **Domain Lenses**: compiler-and-language (text segmentation/width semantics, boundary/error rules, compatibility and test corpus) applied; no persistent-schema/migration or network-domain lens selected.
> **Last Updated**: 2026-12-17

### Codebase Context Summary

**Tech Stack:** Node ≥22 ESM TypeScript monorepo; Yarn 1 workspaces; Turborepo; Vitest spec/impl split; ESLint + Prettier; VitePress docs; zero runtime dependencies; `Intl.Segmenter` available in Node baseline.

**Architecture:** `@jsvision/core` owns pure rendering primitives (`ScreenBuffer`, `serialize`, width tables, `sanitize`, capability/color/safety) and exports from `dist`. `@jsvision/ui` owns the retained view tree, layout/reflow, `DrawContext`, controls (including `Input`), `Surface`, editor geometry, and `RenderRoot` composition. Docs-site guide/component pages carry contract specs and live lab fixtures.

**Key Files Examined:**
- Core: `packages/core/src/engine/render/{width,buffer,serialize,glyphs}.ts`, `packages/core/src/engine/index.ts`, `packages/core/scripts/gen-eaw-table.mjs`, `packages/core/test/render-width.impl.test.ts`, `render-buffer*.test.ts`, `render-serialize*.test.ts`
- UI: `packages/ui/src/controls/{measure,text,button,switch,label,slider,button-group,input,input-editing,input-selection,input-clipboard,input-render}.ts`, `packages/ui/src/view/{draw-context,render-root,view,reflow}.ts`, `packages/ui/src/layout/{types,measure,layout,index}.ts`, `packages/ui/src/surface/surface.ts`, `packages/ui/src/feedback/progress-bar.ts`, `packages/ui/src/date/{calendar-metrics,calendar}.ts`, `packages/ui/src/status/status-item.ts`, `packages/ui/src/window/frame.ts`, `packages/ui/src/group-box/group-box.ts`, `packages/ui/src/table/{data-grid,grid-rows}.ts`, `packages/ui/src/tabs/tab-strip.ts`, `packages/ui/src/dialog/message-box.ts`, `packages/ui/src/editor/{format,dialogs,buffer/navigate,buffer/segment}.ts`, `packages/ui/src/index.ts`
- Tests/config/docs: `packages/ui/test/{wrap-text.spec,wrap-text.impl,controls.input-selection.spec,controls.input-selection.impl,controls.input.spec,controls.input.impl,controls.caret.spec,controls.input-clipboard.impl,controls.hardening.spec}.test.ts`, `packages/docs-site/guide/text-unicode-and-cells.md`, `packages/docs-site/components/controls/{text,input}.md`, `packages/docs-site/test/{text-unicode-and-cells-guide.spec,text-unicode-and-cells-guide.impl}.test.ts`, `packages/docs-site/src/example-fixtures/text-unicode-and-cells/cell-width-panel.ts`, `packages/docs-site/examples/guides/cell-width.ts`, root/core/ui manifests, `AGENTS.md`
- RD-01 post-baseline changes: `render-root.ts` (696 lines, `setCaps`/`resetFrame`/host-managed baseline), `buffer.ts` (421 lines, `copyFrom`/allocation-free `clone`), `host.ts`/`run.ts` effective caps/renderSerialized changes

**Key Observations:**
- Current `ScreenBuffer` has no width-mode policy (constructor has no `widthMode`; `fillRect`/`box` hardcode default; `clone` creates default buffer; `copyFrom` no policy); `set()` stores a standalone zero-width mark as a width-1 cell while `text()` drops leading marks.
- Current `RenderRoot.setCaps()` is a non-scheduling state marker that marks recompose/baseline invalidation only; it does not set a pending reflow, so width-mode changes otherwise leave auto-sized bounds stale.
- Current `wrapText`, `DrawContext`, `Surface`, `ProgressBar`, editor geometry/dialogs, `ButtonGroup`, `StatusItem`, and `Calendar` contain text-measurement paths beyond the plan's original audit list.
- The docs-site guide contract spec/impl tests explicitly pin the old code-point limitation (`stringWidth('👩‍💻') === 4`, ZWJ/skin-tone wrapping, Input limitation prose, lab frame copy) and conflict with RD-02's required behavior; multiple existing UI impl tests also pin the old limitation.
- `docs-site/guide`/component pages and generated API/skill surfaces are checked by package checks; codebase current HEAD is post-RD-01 so baseline line counts and file-size verdicts required refresh.

### Summary by Dimension

| # | Dimension | Findings | Highest Severity |
|---|-----------|----------|------------------|
| 1 | Ambiguities | 4 (PF-005, PF-008, PF-009, PF-012) | 🟠 MAJOR |
| 2 | Implicit Assumptions | 0 | — |
| 3 | Logical Contradictions | 0 (co-filed in PF-006) | — |
| 4 | Completeness Gaps | 0 (co-filed in PF-003) | — |
| 5 | Dependency Issues | 0 | — |
| 6 | Feasibility Concerns | 1 (PF-004) | 🟠 MAJOR |
| 7 | Testability | 1 (PF-002) | 🟠 MAJOR |
| 8 | Security Blind Spots | 0 | — |
| 9 | Edge Cases | 2 (PF-006, PF-010) | 🟠 MAJOR |
| 10 | Scope Creep Indicators | 0 | — |
| 11 | Ordering & Sequencing | 0 | — |
| 12 | Consistency | 1 (PF-011) | 🟡 MINOR |
| 13 | Codebase Alignment | 3 (PF-001, PF-003, PF-007) | 🟠 MAJOR |

### Summary by Severity

| Severity | Count | Status |
|----------|-------|--------|
| 🔴 CRITICAL | 0 | — |
| 🟠 MAJOR | 6 | ✅ all resolved (delegated, plan updated, Iteration 2 verified) |
| 🟡 MINOR | 6 | ✅ all resolved (delegated, plan updated, Iteration 2 verified) |
| 🔵 OBSERVATION | 0 | — |

---

## Findings

### PF-001: Requirements-superseded docs-site guide spec/impl oracle and component limitation pages are omitted from the plan 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Test Impact) / 4 Completeness / 12 Consistency
**Location:** `00-ambiguity-register.md` AR-07; `07-testing-strategy.md` Testing Overview/Checklist; `99-execution-plan.md` Phase 3 expected modification set and Success Criteria 2; `01-requirements.md` Acceptance Criteria 4
**Codebase Evidence:**
- `packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts:168-175` requires guide prose that wrapping/Input are not grapheme-aware and ZWJ/skin-tone may split; `:237-255` asserts `stringWidth('👩‍💻') === 4` and `wrapText('👩‍💻',2)`/skin-tone split into code points; `:384-385` asserts lab frame text `Wrap boundary: code points (not graphemes)`.
- `packages/docs-site/test/text-unicode-and-cells-guide.impl.test.ts:28-36,226-232` pins lab `COMPLETE_COPY`/labels and old guide limitation assertions.
- `packages/docs-site/guide/text-unicode-and-cells.md:56-68,120-124,178-181,348-349,369`; `packages/docs-site/components/controls/text.md:134-136`; `packages/docs-site/components/controls/input.md:88-93,188-213` all document old limitations.
- RD-02 R2.5/R2.7/R2.10 requires new grapheme-aware behavior and updated docs/guides/tests; the plan says update guide/lab/docs but AR-07/checklist said "keep existing spec oracles valid" and omitted the guide spec/impl tests and component pages.

**The Problem:** Implementation cannot turn the existing immutable docs-site guide spec green while satisfying RD-02; the plan's modification set/tasks omit the needed requirements-driven oracle update and Text/Input component pages, so execution would either fail or silently deviate.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Explicitly extend the plan's modification set/tasks to update `text-unicode-and-cells-guide.spec.test.ts`/`.impl.test.ts` and Text/Input component pages as a recorded requirements-driven oracle update; qualify "existing spec expectations intact" to exclude this guide contract test and keep component specs unchanged | Aligns plan with RD-02 R2.10; preserves all other component oracles; transparent audit trail | Requires a deliberate spec-oracle edit (justified by the approved requirements change) |
| B | Only add new tests and leave guide spec/docs unchanged | Avoids touching an oracle | Impossible: old guide assertions contradict RD-02; docs stay wrong |
| C | Keep old code-point behavior to keep the guide spec green | No oracle edit | Violates approved RD-02 R2.5/R2.7/R2.10 |

**Recommendation:** Option A — explicitly authorize the requirements-driven guide oracle/page update and qualify the untouched-component-spec claim.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Testing/documentation strategy for a behavior already approved in RD-02; no new product behavior or scope
- **Objective:** Make plan docs and verification agree with RD-02's approved grapheme/Input behavior while preserving all unaffected oracles
- **Decision:** Option A — add guide spec/impl oracle and Text/Input component pages to modification set and Phase 3 tasks; mark guide contract oracle update as deliberate/requirements-driven; update AR-01/AR-07/07/99 accordingly
- **Evidence:** Guide/component/test file lines above; RD-02 R2.5/R2.7/R2.10; AGENTS spec-oracle rule requiring explicit justification
- **Rejected alternatives:** B (impossible with RD-02); C (violates RD-02)
- **Strongest counterargument:** Editing a `*.spec.test.ts` conflicts with the project's immutable-oracle rule; rebuttal: RD-02 explicitly supersedes the old documented limitation, and the change is recorded as requirements-driven rather than implementation-driven
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** RD-02 removes the documentation-oracle requirement or guide spec is retired/replaced
- **Applied:** Updated `00-index.md`, `00-ambiguity-register.md` AR-01/AR-07, `01-requirements.md`, `02-current-state.md`, `03-02`/`03-03` docs text, `07-testing-strategy.md`, `99-execution-plan.md`

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-002: Core/UI test ownership is wrong for wrapText and DrawContext, with ST-5 duplicated 🟠 MAJOR

**Dimension:** 7 Testability / 12 Consistency
**Location:** `07-testing-strategy.md` ST-5/ST-6 and Test Categories table; `03-01-core-grapheme-width.md` Testing Requirements; `03-02-ui-layout-width-mode.md` Testing Requirements; `99-execution-plan.md` Phase 1/2 spec tasks
**Codebase Evidence:** Core plan additions are `graphemeSegments`, boundary helpers, `graphemeWidth`, `stringWidth`, `charWidth` (03-01 Implementation Details); `wrapText` is UI-only at `packages/ui/src/controls/measure.ts:108` and exported from `packages/ui/src/index.ts:233`; `DrawContext` is UI-only at `packages/ui/src/view/draw-context.ts:66` (core has only `ScreenBuffer.box` at `buffer.ts:281`). `07-testing-strategy.md` assigned ST-5 (includes UI wrap) and ST-6 (DrawContext) to `packages/core/test/unicode-text.spec.test.ts` while UI spec also claimed ST-5.
**The Problem:** Core tests cannot exercise UI-only `wrapText`/`DrawContext` without cross-package imports or moving API out of approved scope; duplicated ownership would leave coverage gaps or wrong-package tests.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Split ST-5/ST-6 ownership: core spec covers core `stringWidth` and `ScreenBuffer.box` titles; UI spec covers `wrapText`/`clipCellText` and `DrawContext`/box clipping; update tables/tasks/tests | Matches real package boundaries and RD API scope; no duplication | Requires splitting two ST rows across test files |
| B | Move `wrapText` into core | Centralizes wrapping | Expands public core API beyond RD-02; UI already owns/export `wrapText`; unnecessary |
| C | Keep duplicate assignment | No table edit | Core cannot import UI layer cleanly; duplicate/gap coverage |

**Recommendation:** Option A — split by real module ownership.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Testing/file ownership layout inside authorized RD-02 scope; no product/API change
- **Objective:** Assign each ST case to the package that owns the API under test without duplicate or impossible coverage
- **Decision:** Option A — core spec ST-1..ST-4 + core `stringWidth`/box-title parts of ST-5/6; UI spec UI wrap/clip + DrawContext/box + layout/controls; update 03-01/03-02/07/99 wording
- **Evidence:** `measure.ts:108`, `ui/src/index.ts:233`, `draw-context.ts:66`, `buffer.ts:281`, 03-01 API list
- **Rejected alternatives:** B (out-of-scope API move); C (duplicated/impossible tests)
- **Strongest counterargument:** The plan's broad ST-5/ST-6 wording was convenient; splitting adds precise ownership rows, which is required for correct red/green ordering
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed; also flagged direct `set()` cluster wording/coverage, addressed in PF-011)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** `wrapText` becomes a core public API or a shared cross-package test harness is introduced
- **Applied:** Updated 03-01/03-02 testing requirements, 07 ST/categories/impl table, 99 Phase 1/2 tasks

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-003: Width-mode audit and modification set omit active text-measuring surfaces (`Surface`, `ProgressBar`, editor geometry/dialogs, `ButtonGroup`, `StatusItem`, `Calendar`) 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Impact Blindness) / 4 Completeness Gaps
**Location:** `03-02-ui-layout-width-mode.md` Proposed Changes audit list; `00-index.md` Related Files; `02-current-state.md` audit notes; `99-execution-plan.md` Phase 2 expected modification set/task 2.2.2
**Codebase Evidence:**
- `packages/ui/src/surface/surface.ts:45-47,92,95,109,129,185` creates `ScreenBuffer`s/hardcodes `displayWidth` wcwidth while accepting `caps`.
- `packages/ui/src/feedback/progress-bar.ts:191` uses `stringWidth` in draw and `:269-277` uses `.length` for label centering.
- `packages/ui/src/editor/format.ts:73`, `editor/dialogs.ts:87,165,221,281`, `editor/buffer/navigate.ts:147` measure text outside the plan's earlier list.
- `packages/ui/src/controls/button-group.ts:106` calls `button.measure().width` without a width-mode context; `packages/ui/src/status/status-item.ts:93,124` uses `.length` for width; `date/calendar.ts:160,187` computes metrics from `calendar-metrics.ts` using `stringWidth`/`clipCellText` with default mode.
- The plan's original list named controls/text/button/label/switch/slider and dialogs/frame/tab/group-box/table/status/calendar helpers but omitted the above paths; `label.ts`/`slider.ts` have no text metric.
**The Problem:** RD-02 R2.6's width-mode consistency invariant applies to any text-measuring rendering/layout path; silently omitting these leaves `ambiguous-wide` measurement/drawing mismatches (and existing `.length` bugs) outside tests/tasks.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Expand audit/modification set and tasks to cover all found call sites; thread active caps/context width mode where available, add optional trailing widthMode/context defaults for standalone helpers, update Surface buffer policy/from width, fix raw `.length`, explicitly document label/slider as no-metric and editor geometry as optional-mode without navigation rewrite | Closes R2.6 gaps and surfaces real bugs; bounded to existing helpers | Larger modification list and extra tests |
| B | Leave omitted paths on default wcwidth and narrow the claimed invariant in docs | Smaller diff | Violates RD-02 R2.6 consistency promise for public Surface/controls; leaves `.length` grapheme bugs |
| C | Rewrite Editor/CodeEditor internals for grapheme-aware geometry | Broadest | Out of scope per AR-09; unnecessary for optional mode threading |

**Recommendation:** Option A — complete the audit with explicit disposition for every found call site.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Implementation/testing scope inside RD-02 R2.6's authorized width-mode propagation; no new product capability
- **Objective:** Ensure every UI text-measuring path either honors active width mode or has an explicit documented `wcwidth`-only disposition
- **Decision:** Option A — add Surface/ProgressBar/editor geometry+dialogs/ButtonGroup/StatusItem/Calendar/frame/message-box/group-box/table/tab-strip to audit/mod set/tests; thread active mode/optional widthMode; Surface configures buffer mode and from-width; remove raw `.length` measures; document label/slider no-metric and editor no-navigation-rewrite
- **Evidence:** File/line evidence above; RD-02 R2.6 consistency invariant; existing tests/docs
- **Rejected alternatives:** B (breaks R2.6/leaves bugs); C (scope expansion beyond approved boundary)
- **Strongest counterargument:** Threading mode into editor internals could brush AR-09's no-editor-rewrite exclusion; optional widthMode on geometry helpers with default wcwidth is minimal and preserves navigation behavior
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed; also flagged ProgressBar/StatusItem `.length` and Surface's own buffer/caps)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** A public UI text-measuring helper is added after this plan or Surface/editor ownership moves to another package
- **Applied:** Updated 00-index/AR-01/AR-04/01-requirements/02-current-state/03-02/07/99 with expanded audit, explicit dispositions, and tests

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-004: `RenderRoot.setCaps` width-mode changes only recompose, leaving auto-sized layout stale 🟠 MAJOR

**Dimension:** 6 Feasibility / 13 Codebase Alignment (Architecture Mismatch) / 3 Logical Contradiction
**Location:** `03-02-ui-layout-width-mode.md` Proposed Changes/Implementation Details/Error Handling/ST-8; `00-ambiguity-register.md` AR-04; `99-execution-plan.md` Phase 2 task 2.2.1; `07-testing-strategy.md` ST-8
**Codebase Evidence:** `packages/ui/src/view/render-root.ts:433-437` `setCaps()` updates caps, sets `pendingRecompose = true`, `baselineInvalid = true`, but does not mark `needsReflow`; `flush()` (`render-root.ts:520-524`) calls `reflow()` only when `wasReflow` is true, otherwise only `fullCompose()` using cached bounds. `render-root.ts` is non-scheduling by RD-01 contract for `setCaps`; `resize()` at `:394` creates fresh buffer.
**The Problem:** When `caps.unicode.widthMode` changes from `wcwidth` to `ambiguous-wide` (or back), auto-sized `Text`/controls have new measured widths, but `setCaps` only recomposes at old bounds; rendering/measurement disagree, violating RD-02 R2.6 and ST-8's promised agreement.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | In `setCaps`, when `unicode.widthMode` changes, update existing buffer policy and mark `needsReflow`/pending reflow along with recompose+baseline invalidation, keeping setCaps non-scheduling so next flush reflows+recomposes; resize constructs buffer with current mode; ST-8 tests auto-sized bounds both directions | Fixes layout consistency while preserving RD-01's non-scheduling contract; cheap for non-width caps changes | Adds a conditional pending-reflow state to RenderRoot; must keep `resetFrame` baseline semantics |
| B | Leave setCaps recompose-only and change ST-8/tests to fixed-size layouts | No code change | Fails R2.6 invariant for auto-sized views; documented contract still misleading |
| C | Recreate RenderRoot on caps change | Simple mental model | Heavy allocation/lifecycle churn, breaks host/render-root identity and existing API |

**Recommendation:** Option A — conditional pending reflow in `setCaps` for widthMode changes, non-scheduling.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal RenderRoot state mechanics within RD-02 R2.6; preserves RD-01 non-scheduling setCaps contract
- **Objective:** Keep auto-size/layout columns in agreement with active caps width mode after `setCaps`
- **Decision:** Option A — setCaps updates buffer policy and marks pending reflow when `unicode.widthMode` changes (plus recompose/baseline invalidation), non-scheduling; non-width changes remain recompose-only; resize constructor mode; ST-8 asserts bounds update
- **Evidence:** `render-root.ts:433-437,520-524,394`; RD-02 R2.6; RD-01 non-scheduling contract
- **Rejected alternatives:** B (violates R2.6/ST-8); C (heavy/API-breaking)
- **Strongest counterargument:** RD-01 documented setCaps as recompose-only; forcing reflow could surprise callers and cost layout work. Rebuttal: widthMode is a measurement input, and only widthMode changes pay reflow; non-width caps remain recompose-only
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed; recommended gating on widthMode-only changes)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** RenderRoot.setCaps becomes scheduling/async with a different lifecycle contract, or widthMode no longer affects layout measurement
- **Applied:** Updated AR-04, 03-02 Proposed Changes/Error/Testing, 07 ST-8, 99 task 2.2.1; clarified alignment with RD-01 non-scheduling state marker

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-005: `ScreenBuffer` active width-mode policy API and clone/copy/box semantics are unspecified/inconsistent 🟠 MAJOR

**Dimension:** 1 Ambiguities / 13 Codebase Alignment
**Location:** `00-ambiguity-register.md` AR-04; `03-01-core-grapheme-width.md` Proposed Changes/Implementation Details; `03-02-ui-layout-width-mode.md` Proposed Changes; `99-execution-plan.md` Phase 1/2
**Codebase Evidence:** `packages/core/src/engine/render/buffer.ts`: constructor `(width,height,fill)` (`:113`), no widthMode; only `set`/`text` accept trailing widthMode (`:174,229`); `displayWidth`/`clipToWidth`/`fillRect`/`box` use `DEFAULT_WIDTH_MODE` (`:57-78,209,281-314`); `box` calls `set`/`text` without mode; `clone()` creates default ScreenBuffer (`:406-420`); `copyFrom()` (`:364-381`) copies cells only; `RenderRoot.setCaps` needs to update existing buffer policy (`render-root.ts:433-437`). AR-04 wrongly states "(constructor/per-call already exists)".
**The Problem:** The plan says `ScreenBuffer` gains a policy and RenderRoot configures it at construction/resize/setCaps, but gives no exact additive API/behavior for constructor/setter, box/fillRect/title, clone/copyFrom, or policy updates; implementers could diverge or miss policy propagation, leaving width-mode behavior untestable/inconsistent.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Define additive contract: optional trailing constructor `widthMode = 'wcwidth'`; `setWidthMode(widthMode)` for existing buffers; active policy governs `set`/`text`/`fillRect`/`box`/title; per-call `set`/`text` override; `clone` preserves policy; `copyFrom` leaves target policy unchanged; clusters use grapheme width in `set` | Complete, testable, additive; covers RenderRoot setCaps/resize and Surface; no breaking existing calls | Adds small public API surface (constructor param/setter) and docs |
| B | Keep per-call widthMode only and have DrawContext pass explicit mode | No stored mutable policy | Cannot fix `box`/`fillRect`/RenderRoot `setCaps` policy requirement or clone consistency; misses RD-02 R2.6 |
| C | Infer active policy from first write or cap-only global | Minimal API | Hidden mutable global behavior; impossible for clone/copy/setCaps; rejected |

**Recommendation:** Option A — pin the additive policy contract and document clone/copy semantics.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Additive rendering API mechanism explicitly foreseen by RD-02/RD-02 sketch; implementation contract choice inside authorized scope
- **Objective:** Make ScreenBuffer width-mode policy explicit, consistent across all writes/clipping/box titles/copies, and configurable by RenderRoot/Surface
- **Decision:** Option A — constructor optional 4th `widthMode` default `wcwidth`, `setWidthMode(mode)`; policy drives set/text/fillRect/box/title, per-call set/text overrides win; clone preserves policy, copyFrom leaves target policy (documented); set uses grapheme cluster width; JSDoc/examples/tests
- **Evidence:** `buffer.ts:57-78,113,174,209,229,281-314,364-420`; `render-root.ts:394,433-437`; RD-02 public API sketch "ScreenBuffer optional width-mode policy (constructor/per-call)"
- **Rejected alternatives:** B (insufficient for box/RenderRoot/clone); C (hidden global/inference behavior)
- **Strongest counterargument:** A mutable per-buffer policy plus public setter expands API slightly; but RenderRoot needs to update existing buffers on setCaps/resize and Surface/callers need consistent box/title math, which per-call-only cannot provide
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed at low end; flagged `set()` must use whole-cluster width)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** RD-02 chooses a different ScreenBuffer policy API or a global caps-only width policy; set/text per-call override is removed
- **Applied:** Updated AR-04, 03-01 API/details/error/tests, 03-02 buffer config, 01 decisions, 99 Phase 1 task 1.2.2

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-006: `ScreenBuffer.set` stores a standalone zero-width mark as a width-1 cell, contradicting the plan's "dropped as before" and risking column drift 🟠 MAJOR

**Dimension:** 9 Edge Cases / 3 Logical Contradictions
**Location:** `03-01-core-grapheme-width.md` Proposed Changes and Error Handling; `07-testing-strategy.md` ST-4
**Codebase Evidence:** `packages/core/src/engine/render/buffer.ts:174-200` creates `clearOrphan`, gets `w=charWidth(cp,widthMode)`; for `w !== 2` (including 0) writes `char` as width-1 cell. By contrast `text()` at `:248-250` drops leading `charWidth===0` marks. `width.ts:28-40,161-167` gives U+0301/U+200D zero width. The plan text said "leading standalone zero-width mark dropped as before" and Error Handling said "Drop at cell write", but `set()` behavior was not a drop.
**The Problem:** If implementation trusts "as before", direct `set()` writes a zero-width glyph with `cell.width=1`; serialization emits zero-width output while column math advances one column, desyncing terminal rows. The plan also lacks an explicit rule/test for `set()` width-0 input.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Define `set()` with a width-0 cluster as a no-op before child orphan repair/write (cell untouched); `text()` drops leading marks and composes trailing marks; add tests for direct set/combining/VS16/ZWJ | Fixes column invariant; matches "leading mark dropped at cell write"; simple total behavior | Caller cannot intentionally write a lone mark via set (zero-width has no cell) |
| B | Compose the mark onto an existing base cell at (x,y) | Preserves mark visually | `set(x,y)` has no base-cell context; may hit continuation/another view's cell; surprising side effect on prior content |
| C | Retain width-1 storage | No code change | Violates width-0 rule, causes terminal column drift, contradicts plan text |

**Recommendation:** Option A — width-0 `set()` no-op; keep text/draw composition/drop rules explicit.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Cell-write edge behavior within RD-02 R2.4/R2.6; no new product surface
- **Objective:** Keep cell width metadata consistent with terminal display width for all zero-width inputs
- **Decision:** Option A — `set` returns early for graphemeWidth 0 (no write/orphan repair), `text` drops leading mark/composes trailing, tests cover direct set/width-0 and cluster composition; update plan text away from "as before"
- **Evidence:** `buffer.ts:174-200,248-250`; `width.ts:28-40,161-167`; RD-02 R2.4 example "standalone combining mark = 0; leading mark dropped at cell write"
- **Rejected alternatives:** B (unexpected mutation/hit continuation); C (column drift/inconsistency)
- **Strongest counterargument:** Option B could retain a leading mark when callers expect composition; however `set(x,y)` is an overwrite primitive with no base context and may target continuation cells, so composing would be unsafe; text APIs remain the composition path
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed at lowest stakes, required in Phase 1)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** A public `set`-based compose-onto-cell API is required by product scope or cell storage stops distinguishing standalone zero-width input
- **Applied:** Updated AR-06, 03-01 proposed/details/error/testing, 07 ST-4/impl, 99 task 1.2.2

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-007: Current-state baseline and file-size verdicts are stale after RD-01; fallback-padding claim is inaccurate 🟡 MINOR

**Dimension:** 13 Codebase Alignment (Stale Assumptions)
**Location:** `02-current-state.md` baseline/Existing Implementation/File-size verdicts/Gaps; `99-execution-plan.md` Phase 1/2 expected modification sets; `00-ambiguity-register.md` AR-04
**Codebase Evidence:** Artifact baseline was `72fe7c55a` (pre-RD-01); current HEAD is `7eb3dbbac`. Current `render-root.ts` is 696 lines (plan said 496) with `setCaps`/`resetFrame`/host baseline; `buffer.ts` is 421 (plan said 357) with `copyFrom`/allocation-free `clone`; `serialize.ts` already pads narrow fallback for width-2 cells via `cell.width` (`:129,153`), so "fallback decides padding from character length" is inaccurate. Plan's "no touched file exceeds 700, no splits required" misses that 03-02 must modify render-root at 696 lines.
**The Problem:** Stale baseline/file-size data could miss the 700-line assessment gate for render-root, misstate existing fallback work, and omit RD-01 state interactions (setCaps/buffer copy) from current-state reasoning.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Rebaseline current-state to HEAD, refresh line counts, record file-size assessment task/decision for render-root, correct serialize/fallback description and RD-01 changes | Accurate recon and gate compliance | Small plan-document churn |
| B | Keep old baseline; treat line counts as historical | Minimal edits | Stale file-size verdict and misleading current-state claims |

**Recommendation:** Option A — refresh current-state facts and add the render-root file-size assessment task.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Planning/documentation accuracy and file-size assessment sequencing inside authorized plan
- **Objective:** Keep plan grounded in current HEAD and prevent silent breach of the ~700-line assessment signal
- **Decision:** Option A — update baseline/lines/current-state, add `assess-file-size`/helper extraction task for render-root, correct serialize/fallback note, include RD-01 setCaps/copyFrom context
- **Evidence:** `git rev-parse HEAD` 7eb3dbbac; `wc -l` output; `render-root.ts:394,433-437,520-524`; `serialize.ts:129,153`
- **Rejected alternatives:** B (stale baseline)
- **Strongest counterargument:** Line counts are documentation detail; however render-root is 4 lines from the formal assessment threshold and RD-01 changed its lifecycle, so stale verdict is material
- **Confidence:** High
- **Hardening:** In-context check; no challenger required for MINOR
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** Another plan executes changes above 700 lines before this plan starts or current HEAD diverges further
- **Applied:** Updated 02-current-state baseline/lines/file-size/evidence/gaps/risks and 99 Phase 2 expected set/task 2.2.2

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-008: Input display-column scroll/mouse semantics and `Input.ts` protected call-site scope are under-specified 🟡 MINOR

**Dimension:** 1 Ambiguities / 9 Edge Cases / 13 Impact Blindness
**Location:** `03-03-input-grapheme-editing.md` Proposed Changes/Implementation Details/Error Handling/Testing; `07-testing-strategy.md` ST-12; `99-execution-plan.md` task 3.2.1
**Codebase Evidence:** `packages/ui/src/controls/input.ts:75` documents `firstPos` as "First visible character index"; `:205` caret uses `displayedPos(curPos)-firstPos+1`; `:213-216` `adjustScroll` uses code-unit arithmetic; `:460-464` arrow clicks increment `firstPos` by 1; `input-selection.ts:99-103` `mousePos(localX, firstPos, length)` uses code-unit formula; `input-render.ts:106` slices by string index. Plan says scroll offset becomes display/cluster based and mouse maps to displayed cluster, but did not define lead vs continuation mapping, display-column representation, arrow step, or explicitly list `Input.handleMouse`/`posFromMouse`/`caretCell` changes.
**The Problem:** Implementers/tests could diverge on whether `firstPos` is columns or indices, where clicking a wide continuation cell lands, and whether arrows scroll one column/cluster; then `Input` clipping/caret/mouse tests could lock inconsistent behavior.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Pin: `displayedPos` = 0-based display column; `firstPos` = display-column scroll offset aligned to cluster starts; arrow clicks step whole clusters; mouse click maps to displayed cluster's start boundary (lead/continuation same start; past-end clamps to value.length); explicitly update `Input` methods/`InputPaintState` docs + tests | Deterministic, matches existing ASCII click-before-glyph convention and RD-02; no public API change | Continuation cell click cannot place caret after cluster except clicking next cell/End; documented |
| B | Map lead cell to start and continuation cell to cluster end (half-cell behavior) | More intuitive mid-glyph click | More complex edge rules, conflicts with existing ASCII left-edge cell mapping convention; tests need extra cases |
| C | Leave choice to implementation | Smallest plan edit | Tests/behavior can diverge; risks wrong public UX |

**Recommendation:** Option A — pin display-column `firstPos` and cluster-start mouse mapping for all covered cells.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** UI Input internal coordinate mechanism/test contract within approved RD-02 R2.8; no new product scope
- **Objective:** Make cluster-safe scroll/caret/mouse mapping deterministic and testable while preserving public UTF-16 boundary indices and ASCII behavior
- **Decision:** Option A — display-column `firstPos` aligned to clusters, cluster-sized arrow steps, lead/continuation cells resolve to cluster start, past-end clamp length; update `Input.handleMouse`/`posFromMouse`/`adjustScroll`/`caretCell`/`desiredCaret` and `InputPaintState` docs/tests
- **Evidence:** `input.ts:75,205,213-216,460-464`; `input-selection.ts:99-103`; `input-render.ts:106`; existing ASCII cursor/mouse specs
- **Rejected alternatives:** B (extra complexity/unlike existing click-before cell convention); C (divergence risk)
- **Strongest counterargument:** Clicking the right half of a wide glyph will not place the caret after it; the documented rule still permits reliable positioning via next cell/End/arrow and preserves cluster atomicity
- **Confidence:** High
- **Hardening:** In-context layers; no separate challenger required for MINOR (Input behavior edge aligned with AR-05)
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** Product requires half-cell click disambiguation or Input exposes scroll offset publicly
- **Applied:** Updated AR-05, 03-03 proposed/details/error/testing, 07 ST-12/models, 99 task 3.2.1

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-009: Strict UCD 15.1 table policy vs current coarse ranges and `charWidth` default are not stated 🟡 MINOR

**Dimension:** 1 Ambiguities / 13 Codebase Alignment (Stale Assumption)
**Location:** `00-ambiguity-register.md` AR-02/AR-03; `03-01-core-grapheme-width.md` Proposed Changes/Implementation Details; `01-requirements.md` decisions; `02-current-state.md` width notes
**Codebase Evidence:** `packages/core/src/engine/render/width.ts:52-101` WIDE includes coarse blocks (`0x2600-0x26ff` all width 2 etc.) and `:28-41` partial ZERO_WIDTH; `gen-eaw-table.mjs` notes checked-in table coarsens blocks; `charWidth(codepoint, widthMode)` at `:161` currently requires second argument. Plan says generated tables from EastAsianWidth W/F/A + zero-width/emoji properties but did not explicitly say whether coarse overrides are retained, nor state `charWidth`'s optional default in all locations (API sketch `widthMode?`, AR-03 says charWidth expands).
**The Problem:** Implementers could preserve coarse overrides while adding generated tables, leaving `charWidth`/documentation inconsistent with "complete Unicode 15.1 tables" and unclear default mode; boundary tests for changed values could fail or be missing.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | State strict generated Unicode 15.1 W/F/A + zero-width/emoji tables replace coarse overrides; `charWidth(codepoint, widthMode = 'wcwidth')` optional default; test representative old coarse/Unicode boundaries and updated docs as affected | Single auditable source; deterministic; matches RD-02 R2.2/R2.3 and generator | Some symbol/emoji-base code-point widths change from coarse values (documented/tested) |
| B | Keep coarse overrides atop generated tables | Preserves a few historical symbol widths | Not complete UCD derivation; harder to audit; conflicts with "complete width tables" |
| C | Leave policy unspecified | No edit | Implementer/test ambiguity and potential stale behavior |

**Recommendation:** Option A — use strict UCD 15.1 tables and make `charWidth` mode optional default `wcwidth`.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Width data implementation detail within RD-02 R2.2/R2.3 and approved generated-table approach
- **Objective:** Make code-point width tables complete/auditable and public `charWidth` contract consistent
- **Decision:** Option A — strict UCD 15.1 W/F/A + zero-width/emoji tables without coarse overrides; `charWidth(codepoint, widthMode = 'wcwidth')`; update docs/tests for boundary changes
- **Evidence:** `width.ts:28-41,52-101,161`; `gen-eaw-table.mjs` notes; RD-02 R2.2/R2.3; `render-width.impl.test.ts`
- **Rejected alternatives:** B (auditability/complete-table conflict); C (ambiguous)
- **Strongest counterargument:** Removing coarse overrides can narrow some historical symbol widths; however RD-02 explicitly calls for complete Unicode 15.1 UCD tables and emoji clusters get width 2 via grapheme rules, so strict tables plus tests/documentation are correct
- **Confidence:** Med-High — dependent on exact UCD dataset/generator output; boundary corpus pins it
- **Hardening:** In-context layers; no separate challenger required for MINOR
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** Existing consumer tests require retaining a specific coarse range or Unicode version pin changes
- **Applied:** Updated AR-02/AR-03, 01 decisions, 02 current-state gaps, 03-01 proposed/implementation/testing, 07 ST-2

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-010: `maxLength` / validator-fill truncation wording conflicts with existing HR-58 behavior and cluster atomicity 🟡 MINOR

**Dimension:** 1 Ambiguities / 9 Edge Cases
**Location:** `03-03-input-grapheme-editing.md` Proposed Changes/Implementation Details/Error Handling; `07-testing-strategy.md` ST-11; `99-execution-plan.md` Phase 3
**Codebase Evidence:** `packages/ui/src/controls/input-clipboard.ts:49-54` truncates `filled.slice(0, maxLength)` after validator fill; `packages/ui/test/controls.hardening.spec.test.ts:177-182` (spec ST-8.k/HR-58) asserts autoFill over maxLength clamps and accepts what fits (`picture('#-')`, maxLength 1, input '5' → value '5'); `controls.input-clipboard.impl.test.ts:53-56` pins paste per-code-point cap/drop; `input.ts` `insertFilled` path. Plan used both "rejected" and "truncate" language and asked to document partial validator fill output.
**The Problem:** Existing immutable HR-58 spec requires truncate-and-accept-what-fits; the plan's "a cluster that would exceed the cap is rejected" could be read as rejecting the whole keystroke/fill differently, and validator fill returning a partial cluster needs explicit boundary handling so no partial surrogate/cluster is stored.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Preserve HR-58 prefix-truncate-and-accept semantics, truncating only at whole-cluster boundaries; typed/pasted clusters crossing cap omitted whole; validator fill output truncated at cluster boundary, dropping incomplete trailing cluster; keep caret rule; add tests | Compatible with immutable HR-58/specs; no partial clusters; clear deterministic behavior | Small wording/implementation precision around prefix truncation vs per-cluster insertion |
| B | Reject entire edit/cluster if candidate exceeds cap | Simpler rejection rule | May conflict with HR-58 accept-what-fits and existing fill behavior; changes ASCII compatibility |
| C | Keep code-unit slice | Existing implementation | May split cluster/surrogate; violates RD-02 R2.7 |

**Recommendation:** Option A — preserve HR-58 truncation semantics at whole-cluster boundaries, document partial fill handling.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Input cap mechanism/test contract within RD-02 R2.7 compatibility requirement
- **Objective:** Keep existing HR-58/single-code-point behavior while preventing partial clusters/surrogates
- **Decision:** Option A — prefix-truncate to maxLength at whole-cluster boundaries, omit crossing cluster/partial trailing fill, preserve caret/validator rules, add HR-58/partial-fill tests; update plan wording
- **Evidence:** `input-clipboard.ts:49-54`; `controls.hardening.spec.test.ts:177-182`; `controls.input-clipboard.impl.test.ts:53-56`; RD-02 R2.7
- **Rejected alternatives:** B (risks HR-58/ASCII compatibility); C (violates cluster/surrogate invariant)
- **Strongest counterargument:** Prefix truncation can drop trailing existing characters after a mid-string insertion at cap, as HR-58-compatible code currently does; preserving existing behavior is required, while cluster boundaries prevent corruption
- **Confidence:** High
- **Hardening:** In-context layers; no separate challenger required for MINOR
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** HR-58 behavior is retired/replaced by reject-only maxLength semantics or Input text insertion changes to grapheme-cluster commands
- **Applied:** Updated 03-03 proposed/details/error/testing, 07 ST-11/impl/models, 99 Phase 3 tasks

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-011: ST-5 "default single-arg behavior unchanged" contradicts required cluster outputs; ST-4 lacks direct `set()` cluster coverage 🟡 MINOR

**Dimension:** 12 Consistency / 7 Testability
**Location:** `07-testing-strategy.md` ST-4/ST-5; `03-02-ui-layout-width-mode.md` backward-compatibility bullet; `03-01-core-grapheme-width.md` testing requirements
**Codebase Evidence:** Current `stringWidth('👩‍💻')` returns 4 and `wrapText('👩‍💻',2)` splits (`packages/ui/src/controls/measure.ts:39-42,108-156`; `packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts:245,248-255`); RD-02 requires `stringWidth('👩‍💻') === 2` and wrap non-splitting. ST-5 said "default single-arg behavior unchanged" while also expecting family width 2; ST-4 focused on `ScreenBuffer.text` and omitted direct `set()` multi-code-point cluster cases even though `DrawContext` routes clusters through `set()`.
**The Problem:** The blanket "default single-arg behavior unchanged" wording can be misread as requiring old outputs for cluster inputs, and missing direct `set()` tests would leave the primitive used by DrawContext under-pinned.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Clarify that single-arg API/`widthMode='wcwidth'` default is unchanged while cluster outputs intentionally change per RD-02; add direct `set()` multi-code-point cluster cases to core ST-4 | Precise compatibility statement; closes primitive test gap | Small wording/test additions |
| B | Keep old wording | No edit | Ambiguous/contradictory expected behavior for cluster inputs |

**Recommendation:** Option A — state API compatibility vs deliberate cluster-output change; add direct `set()` corpus.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Test/contract wording inside authorized RD-02; no product change
- **Objective:** Remove contradiction and cover the cell primitive used by DrawContext
- **Decision:** Option A — qualify ST-5 compatibility as API/default-mode while cluster results change; add direct `set()` multi-code-point (ZWJ/VS16/combining) cases to ST-4/core spec
- **Evidence:** `measure.ts:39-42,108-156`; guide spec `:245,248-255`; `draw-context.ts` calls buffer.set; `buffer.ts:174-200`
- **Rejected alternatives:** B (ambiguous)
- **Strongest counterargument:** "unchanged" could be intended only for non-cluster strings; making that explicit is clearer and testable
- **Confidence:** High
- **Hardening:** Independent blind challenger identified both wording/direct-set gaps; accepted and verified
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** Public stringWidth/wrapText return contract diverges from RD-02 cluster width rules
- **Applied:** Updated 03-02 compatibility bullet, 07 ST-4/ST-5, 03-01 testing requirements

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-012: Leading zero-width mark behavior in wrap/clip/writes is vague ("matches core/string rules") 🟡 MINOR

**Dimension:** 1 Ambiguities
**Location:** `03-02-ui-layout-width-mode.md` Implementation Details; `03-01-core-grapheme-width.md` ScreenBuffer writes; `07-testing-strategy.md` ST-7
**Codebase Evidence:** `measure.ts:55-70` `clipCellText` skips leading glyphs whose width is 0 when result is empty; `measure.ts:108-156` `wrapText` retains source slices including leading zero-width characters (width 0 adds no columns); `buffer.ts:248-250` `text()` drops a leading zero-width mark when no base cell exists; `buffer.ts:267-272` appends marks to prior base; existing `text-unicode-and-cells-guide.impl.test.ts:109-121` expects text drop behavior.
**The Problem:** "matches core/string rules and existing tests" does not define whether `wrapText`/`clipCellText` preserve/drop leading standalone marks; implementer could change clipping/wrapping text content or create a test mismatch.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | State explicit rule: `stringWidth` counts standalone zero-width marks 0; `wrapText` preserves source text verbatim (width 0 never forces a break); `clipCellText` drops a leading mark with no preceding visible base; `ScreenBuffer.text`/`DrawContext.text` drop leading marks and compose trailing marks onto base | Matches existing behavior/tests, deterministic, preserves wrapping text content | Must document/test across helpers |
| B | Drop leading marks everywhere (including wrapText) | One uniform drop rule | Changes wrap output content; may break verbatim-slice contract/tests |
| C | Keep vague wording | Minimal edit | Ambiguous behavior/tests |

**Recommendation:** Option A — pin existing helper-specific semantics explicitly in plan/ST.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Text helper edge contract within RD-02 R2.4/R2.5 compatibility rules
- **Objective:** Make leading zero-width behavior deterministic without breaking verbatim wrapping or existing text-drop behavior
- **Decision:** Option A — explicit helper-specific rules and tests (wrap verbatim, clip/text drop leading with no base, stringWidth 0)
- **Evidence:** `measure.ts:55-70,108-156`; `buffer.ts:248-250,267-272`; guide impl test `:109-121`
- **Rejected alternatives:** B (changes wrap contract); C (ambiguity)
- **Strongest counterargument:** Dropping marks uniformly seems simpler, but wrapText's public contract is verbatim source slices and tests rely on preservation; explicit split is safest
- **Confidence:** High
- **Hardening:** In-context layers; no separate challenger required for MINOR
- **Policy version:** 1
- **Root invocation ID:** `preflight-unicode-text-20261217-01`
- **Reopen triggers:** Public wrapText contract stops promising verbatim slices or clip behavior changes by product decision
- **Applied:** Updated AR-06, 03-02 details/error/testing, 07 ST-7, 03-01 text write rules

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

## Resolution Ledger

| Finding | Severity | Decision | Fix status |
|---|---|---|---|
| PF-001 | 🟠 MAJOR | Explicit requirements-driven guide spec/impl oracle + component-page updates; qualify existing-spec claim | ✅ Resolved — applied & Iteration 2 verified |
| PF-002 | 🟠 MAJOR | Split ST-5/ST-6 ownership: core vs UI specs; remove duplicate/impossible assignment | ✅ Resolved — applied & Iteration 2 verified |
| PF-003 | 🟠 MAJOR | Expand width-mode audit/modification set to Surface/ProgressBar/editor geometry+dialogs/ButtonGroup/StatusItem/Calendar etc.; explicit dispositions | ✅ Resolved — applied & Iteration 2 verified |
| PF-004 | 🟠 MAJOR | `RenderRoot.setCaps` marks pending reflow on widthMode change (non-scheduling), updates buffer policy; ST-8 bounds test | ✅ Resolved — applied & Iteration 2 verified |
| PF-005 | 🟠 MAJOR | Pin additive ScreenBuffer constructor `widthMode` + `setWidthMode`; policy covers set/text/fillRect/box; clone preserves/copyFrom target policy | ✅ Resolved — applied & Iteration 2 verified |
| PF-006 | 🟠 MAJOR | Width-0 `set()` no-op; text drops leading/composes trailing; tests; remove false "as before" claim | ✅ Resolved — applied & Iteration 2 verified |
| PF-007 | 🟡 MINOR | Rebaseline 02-current-state to HEAD; refresh line counts/file-size verdict; render-root assessment task; correct serialize/fallback note | ✅ Resolved — applied & Iteration 2 verified |
| PF-008 | 🟡 MINOR | Pin display-column `firstPos` / cluster-sized arrow steps / cluster-start mouse mapping and Input protected call sites/tests | ✅ Resolved — applied & Iteration 2 verified |
| PF-009 | 🟡 MINOR | Strict Unicode 15.1 W/F/A + zero-width/emoji tables (no coarse overrides); `charWidth` optional mode default wcwidth; boundary tests | ✅ Resolved — applied & Iteration 2 verified |
| PF-010 | 🟡 MINOR | Preserve HR-58 truncate-and-accept-what-fits at whole-cluster boundaries; partial fill truncation documented/tested | ✅ Resolved — applied & Iteration 2 verified |
| PF-011 | 🟡 MINOR | Clarify single-arg API/default-mode compatibility vs intentional cluster output changes; add direct `set()` cluster cases | ✅ Resolved — applied & Iteration 2 verified |
| PF-012 | 🟡 MINOR | Pin leading zero-width rules per helper (wrap verbatim; clip/text drop with no base; stringWidth 0) | ✅ Resolved — applied & Iteration 2 verified |

**Pass tier:** ✅ PREFLIGHT PASSED — all 12 findings resolved (0 critical, 6 major, 6 minor, 0 observations); Iteration 2 found 0 new findings. Roadmap synchronized: `unicode-text` advanced to `Plan Preflighted` (🔬).

### Iteration 2 Verification

- Re-read all nine plan documents after edits; verified each finding's required change is present and no prior contradiction remains (grep/diff checks for stale baseline hashes, removed "width models"/false "as before"/duplicated ST ownership patterns, and updated test/docs task scopes).
- Re-checked codebase grounding claims against HEAD `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` (line/file counts, `render-root`/`buffer`/`measure`/`DrawContext`/guide-spec evidence).
- Deliberate requirements-driven oracle update and expanded width-mode audit are recorded in the plan and report; no remaining critical/major finding. Document verification: `git diff --check` clean; `yarn verify:local` run before commit (CI owns authoritative `yarn verify`).
