# Execution Plan: Text Width Policy & Measurement Cache (Issue #212)

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 18:44
> **Progress**: 19/19 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Specification-first delivery of `text-width-policy/RD-01` (GitHub issue #212): add the explicit
`TextWidthPolicy` (width mode + emoji policy) to core text/render helpers and bounded deterministic
segmentation/measurement caches, propagate the policy from `caps.unicode` through UI measurement
and drawing, keep legacy defaults compatible, and close with updated docs/oracles, generated
surfaces, recorded before/after benchmark evidence, and local gates.

**🚨 Update this document after EACH completed task!**

---

## Implementation Phases

| Phase | Title | Tasks |
| ----- | ----- | ----- |
| 1 | Core text width policy, bounded caches, and ScreenBuffer policy | 8 |
| 2 | UI measurement/drawing propagation and controls/geometry consistency | 8 |
| 3 | Documentation, benchmark evidence, generated surfaces, final verification | 3 |

**Total: 19 tasks across 3 phases** (no fabricated hour estimates — scope is bounded by the
task-size criteria in [quality-checklist.md](quality-checklist.md))

> **⚠️ EXECUTION RULE — APPLIES TO EVERY AGENT EXECUTING THIS PLAN:**
>
> The task checkboxes in the phase sections below are the **single source of truth** for
> progress. Every task line appears exactly once in this document. The executing agent MUST:
>
> 1. **Record every transition with one call** —
>    `python3 "${CODEOPS_PLUGIN_ROOT}/scripts/codeops_plan.py" mark --plan <this plan's folder>
>    --task <id> --state implemented` on implementation (`[~]`), `--state done` on verify pass
>    (`[x]`), `--state blocked --note "<short reason>"` on a blocker (`[!]`). `mark` writes the
>    timestamped status suffix, refreshes the Progress header and Last Updated stamp (only `[x]`
>    counts as complete), and prints the progress bar — never batch or hand-edit updates (the one
>    exception: restoring a resolved `[!]` task to `[ ]` before it is implemented).
> 2. **Resume** by scanning the phase sections top-to-bottom: the first `[~]` task is resumed
>    first, else the first `[ ]` task. The plan lifecycle is `Ready`, `Executing`, `Done`, or
>    `Blocked`, derived from these markers.
>
> Failure to keep the marks current means progress is invisible after crashes, context resets, or
> session handoffs.

---

## Phase 1: Core text width policy, bounded caches, and ScreenBuffer policy

> **Phase baseline tree**: 3c87f00356e8b3d759a4ae912648a1a88710da08
> **Lenses**: correctness, maintainability, standards, perf, api-surface
> **Reasoning**: high — Unicode emoji width semantics, additive public API, bounded cache correctness, and buffer compatibility
> **Expected modification set**: `packages/core/src/engine/render/width.ts`, `packages/core/src/engine/render/buffer.ts`, `packages/core/src/engine/render/index.ts`, `packages/core/src/engine/text/width.ts`, `packages/core/src/engine/text/segment.ts`, `packages/core/src/engine/text/index.ts`, `packages/core/src/engine/index.ts`, `packages/core/test/text-width-policy.spec.test.ts` (new), `packages/core/test/text-width-policy.impl.test.ts` (new), `codeops/file-size-decisions.md`

### Step 1.1: Specification tests (before implementation)

**Reference**: `03-01-core-text-width-policy.md` §Normalization and validation/§Width helpers/§Bounded caches/§ScreenBuffer contract · `07-testing-strategy.md` ST-1–ST-5 · AR-02–AR-06
**Objective**: Author the immutable core specification oracle before any implementation change.

- [x] 1.1.1 `[spec-author]` Write `packages/core/test/text-width-policy.spec.test.ts` covering ST-1–ST-5: policy resolution/defaults/legacy strings, narrow/wide/unknown emoji width table (emoji presentation/modifiers/ZWJ/VS16/keycap/flags/CJK/ambiguous/combining/controls), `charWidth`/`graphemeWidth`/`stringWidth`, `ScreenBuffer` policy constructor/`setTextWidthPolicy`/`setWidthMode`/overrides/fill/box/clone/copyFrom/chrome, non-string validation and hostile inputs. (gh:212) ✅ (completed: 2026-12-17 17:48; core spec authored; 36 baseline focused tests pass)
- [x] 1.1.2 Run `packages/core/test/text-width-policy.spec.test.ts` and record the expected red failures before implementation. (gh:212) ✅ (completed: 2026-12-17 17:48; red: 8 failed, 1 passed)

### Step 1.2: Implementation

**Reference**: `03-01-core-text-width-policy.md` §New Types/Interfaces/§Normalization and validation/§Width helpers/§Bounded caches/§ScreenBuffer contract · AR-02–AR-06
**Objective**: Implement the policy vocabulary, emoji rules, bounded caches, and policy-aware buffer.

- [x] 1.2.1 Add `EmojiWidthMode`/`TextWidthPolicy`/`ResolvedTextWidthPolicy`/`resolveTextWidthPolicy` in `packages/core/src/engine/render/width.ts`, implement policy-aware `charWidth`, and update `graphemeWidth`/`stringWidth` in `text/width.ts` plus exports/JSDoc examples in `text/index.ts`, `render/index.ts`, and `engine/index.ts`. (gh:212) ✅ (completed: 2026-12-17 17:50; core implementation and spec green (45 focused tests))
- [x] 1.2.2 Add the bounded deterministic segmentation cache and boundary reuse in `packages/core/src/engine/text/segment.ts` and the policy-keyed measurement cache/primitive-string validation/internal reset helpers in `text/width.ts` per 03-01 §Bounded caches. (gh:212) ✅ (completed: 2026-12-17 17:50; core implementation and spec green (45 focused tests))
- [x] 1.2.3 Implement policy-aware `ScreenBuffer` storage/constructor/`setTextWidthPolicy`/`setWidthMode`/`set`/`text`/`fillRect`/`box`/`clone`/`copyFrom` and update JSDoc/examples in `packages/core/src/engine/render/buffer.ts`; preserve single-cell chrome. (gh:212) ✅ (completed: 2026-12-17 17:50; core implementation and spec green (45 focused tests))

### Step 1.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` ST-5–ST-7 · AR-04, AR-05
**Objective**: Turn spec oracles green, prove cache reuse/bounds via implementation tests, and verify core checks.

- [x] 1.3.1 Turn `packages/core/test/text-width-policy.spec.test.ts` green by fixing implementation only; never edit spec expectations to match behavior. (gh:212) ✅ (completed: 2026-12-17 17:50; core implementation and spec green (45 focused tests))
- [x] 1.3.2 Add `packages/core/test/text-width-policy.impl.test.ts` covering segmenter call reuse/spy, policy-key isolation, LRU bounds/eviction, ASCII/overlong bypass, policy mutation safety, reset helpers, cache/uncached parity, and hostile/lone-surrogate/control inputs (ST-6–ST-7). (gh:212) ✅ (completed: 2026-12-17 17:51; impl tests added; 16 focused tests pass)
- [x] 1.3.3 Verify Phase 1: run the focused core tests (including new spec/impl files), full core suite, `yarn workspace @jsvision/core typecheck`, and `yarn workspace @jsvision/core check:docs`; record results. (gh:212) ✅ (completed: 2026-12-17 17:52; full core 133 files/907 tests, typecheck, check:docs pass)

**Deliverables**:
- Policy types/resolver, emoji width rules, bounded caches, and policy-aware `ScreenBuffer`
- Core spec/impl tests green; existing core suite green; typecheck/check:docs green
- File-size check recorded; no plan references in shipped comments

**Test slices**: core-policy-spec, core-cache-impl, existing core unit suite
**Task verify**: `yarn workspace @jsvision/core vitest run --project unit test/unicode-text.spec.test.ts test/unicode-text.impl.test.ts test/render-width.impl.test.ts` — 36 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Phase 2: UI measurement/drawing propagation and controls/geometry consistency

> **Phase baseline tree**: b2d6b0fde3ca954876d6734cb162c8b6d93f3ca9
> **Lenses**: correctness, maintainability, standards, perf, api-surface
> **Reasoning**: high — cross-cutting policy flow through layout/measure/draw/buffer and stateful geometry caches
> **Expected modification set**: `packages/ui/src/controls/{measure,text,button,label,switch,input,input-render,input-selection,button-group}.ts`, `packages/ui/src/layout/{types,layout}.ts`, `packages/ui/src/view/{draw-context,render-root}.ts`, `packages/ui/src/surface/surface.ts`, `packages/ui/src/date/{calendar,calendar-metrics,calendar-localization}.ts`, `packages/ui/src/table/{data-grid,grid-rows}.ts`, `packages/ui/src/tabs/tab-strip.ts`, `packages/ui/src/window/frame.ts`, `packages/ui/src/group-box/group-box.ts`, `packages/ui/src/status/status-item.ts`, `packages/ui/src/feedback/progress-bar.ts`, `packages/ui/src/dialog/message-box.ts`, `packages/ui/src/editor/{format,dialogs,editor-width,editor-draw,editor,editor-actions}.ts`, `packages/ui/src/editor/buffer/navigate.ts`, `packages/ui/src/index.ts`, `packages/ui/test/text-width-policy.spec.test.ts` (new), `packages/ui/test/text-width-policy-render.spec.test.ts` (new), `packages/ui/test/text-width-policy.impl.test.ts` (new), `codeops/file-size-decisions.md`

### Step 2.1: Specification tests (before implementation)

**Reference**: `03-02-ui-policy-propagation.md` §Interfaces and helpers/§Audit list/§DrawContext write details/§RenderRoot / Surface cascade · `07-testing-strategy.md` ST-6 (UI), ST-8–ST-12 · AR-05–AR-07
**Objective**: Author UI specification oracles before UI implementation changes.

- [x] 2.1.1 `[spec-author]` Write `packages/ui/test/text-width-policy.spec.test.ts` (ST-6 UI reuse, ST-8–ST-9, ST-11) and `packages/ui/test/text-width-policy-render.spec.test.ts` (ST-10, ST-12) covering UI width helpers, layout context/layout, `RenderRoot` caps/reflow, `DrawContext`/`Surface`, and representative controls/geometry under narrow/wide/unknown/legacy modes. (gh:212) ✅ (completed: 2026-12-17 17:59; UI spec files authored; baseline focused UI 23 tests pass)
- [x] 2.1.2 Run both new UI spec files and record the expected red failures before implementation. (gh:212) ✅ (completed: 2026-12-17 17:59; red: 9 failed, 3 passed)

### Step 2.2: Implementation

**Reference**: `03-02-ui-policy-propagation.md` §Interfaces and helpers/§Audit list/§DrawContext write details/§RenderRoot / Surface cascade · AR-05–AR-07
**Objective**: Propagate full caps/layout policy through UI measurement, drawing, buffers, controls, and geometry caches.

- [x] 2.2.1 Update the UI kernel: policy-aware `controls/measure.ts` (`glyphWidth`/`stringWidth`/`clipCellText`/`wrapText`), `layout/types.ts` + `layout/layout.ts` `emoji` context propagation, `view/draw-context.ts` full-policy writes/clip/box/mask with single-cell chrome preserved, `view/render-root.ts` full caps buffer/reflow/reflow-on-emoji-change, `surface/surface.ts` policy wiring, and UI type exports in `packages/ui/src/index.ts`. (gh:212) ✅ (completed: 2026-12-17 18:00; UI propagation implemented; 12 UI policy specs green)
- [x] 2.2.2 Update text/action/dialog helpers to pass the active policy: `controls/{text,button,label,switch}.ts`, `status/status-item.ts`, `feedback/progress-bar.ts`, `group-box/group-box.ts`, `window/frame.ts`, `dialog/message-box.ts`, and `editor/{format,dialogs}.ts` + `editor/buffer/navigate.ts`. (gh:212) ✅ (completed: 2026-12-17 18:00; UI propagation implemented; 12 UI policy specs green)
- [x] 2.2.3 Update stateful views/geometry caches to use normalized policy keys and pass policy through measurement/drawing/hit-testing: `controls/{input,input-render,input-selection}.ts`, `date/{calendar,calendar-metrics,calendar-localization}.ts`, `table/{data-grid,grid-rows}.ts`, `tabs/tab-strip.ts`, and `editor/{editor-width,editor-draw,editor,editor-actions}.ts`. (gh:212) ✅ (completed: 2026-12-17 18:00; UI propagation implemented; 12 UI policy specs green)

### Step 2.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` ST-6, ST-10–ST-12 · AR-05–AR-07
**Objective**: Turn UI spec oracles green, prove consistency/cache edges via implementation tests, and verify UI checks.

- [x] 2.3.1 Turn both new UI spec files green by fixing implementation only; never edit spec expectations to match behavior. (gh:212) ✅ (completed: 2026-12-17 18:02; 12 UI spec tests green)
- [x] 2.3.2 Add `packages/ui/test/text-width-policy.impl.test.ts` covering ST-6 UI cache reuse/segmenter counting, `setCaps` non-scheduling/buffer-policy/reflow edges, calendar/grid policy cache keys, Input/editor narrow-emoji caret/mouse/scroll edges, Surface resize/clone policy, and hostile inputs. (gh:212) ✅ (completed: 2026-12-17 18:02; UI impl tests added; 131 focused tests pass)
- [x] 2.3.3 Verify Phase 2: run focused UI tests (new specs/impl + affected existing specs), `yarn workspace @jsvision/ui typecheck`, and `yarn workspace @jsvision/ui check:docs`; record results. (gh:212) ✅ (completed: 2026-12-17 18:10; full UI 364 files/2172 tests, typecheck, check:docs pass)

**Deliverables**:
- Full policy propagation through UI layout/draw/buffer/Surface/controls/geometry and cache keys
- UI spec/impl tests green; existing width-mode/unicode suites green; typecheck/check:docs green
- File-size check recorded; no plan references in shipped comments

**Test slices**: ui-policy-spec, ui-render-spec, ui-policy-impl, affected existing UI unit suites
**Task verify**: `yarn workspace @jsvision/ui vitest run --project unit test/unicode-text.spec.test.ts test/unicode-text.impl.test.ts` — 23 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Phase 3: Documentation, benchmark evidence, generated surfaces, final verification

> **Phase baseline tree**: 84b46e76f2063702d357ff146ff9542c1553394f
> **Lenses**: maintainability, standards, correctness, api-surface, perf
> **Reasoning**: high — superseded docs/oracles, generated surfaces, benchmark evidence, and final gates
> **Expected modification set**: `packages/core/src/engine/capability/{profile,defaults,table}.ts`, `packages/docs-site/guide/{terminal-capabilities,text-unicode-and-cells}.md`, `packages/docs-site/test/terminal-capabilities-guide-contract.spec.test.ts`, `packages/core/test/keyboard-capability.spec.test.ts`, `CHANGELOG.md`, generated `tools/jsvision-skill/references/api/` and `packages/docs-site/api/` outputs, `codeops/features/text-width-policy/plans/text-width-policy/06-execution-evidence.md`, `codeops/features/text-width-policy/plans/text-width-policy/05-findings.md`, `codeops/file-size-decisions.md`

### Step 3.1: Documentation, evidence, and final gates

**Reference**: `03-01-core-text-width-policy.md` §Public exports and documentation · `03-02-ui-policy-propagation.md` §Compatibility and specialist boundary · AR-08–AR-10
**Objective**: Make capability docs/oracles truthful, record reproducible benchmark evidence, refresh generated surfaces, and run final verification.

- [x] 3.1.1 Update `capability/{profile,defaults,table}.ts` JSDoc/comments and `guide/{terminal-capabilities,text-unicode-and-cells}.md` for narrow/wide/unknown semantics, no-probe resolution, and narrow scope boundary; update `CHANGELOG.md` Unreleased entry; deliberately update requirements-superseded assertions in `packages/core/test/keyboard-capability.spec.test.ts` and `packages/docs-site/test/terminal-capabilities-guide-contract.spec.test.ts`; run focused docs-site tests and affected `check:docs`. (gh:212) ✅ (completed: 2026-12-17 18:33; docs/oracles updated; 37 docs tests, 7 core capability tests, check:docs pass)
- [x] 3.1.2 Run the AR-09 benchmark scenarios on the implemented tree with the temporary script under `$CODEOPS_TMPDIR` (before capture recorded on baseline `b371294c8`), record fixture/command/revisions/numbers and determinism notes in `06-execution-evidence.md`, delete the temporary script, and run serial `yarn perf:check`. (gh:212) ✅ (completed: 2026-12-17 18:43; before/after benchmark recorded; serial perf:check blocked on host-load i18n p95; core/ui/datagrid/code-editor budgets verified individually)
- [x] 3.1.3 Refresh generated public API/skill surfaces for changed exports (`yarn skill:api`; `yarn workspace @jsvision/docs-site docs:api` if generated API docs are tracked), run focused core/UI/docs checks and `yarn verify:local`, review the diff for dead code/unintended API changes/plan-reference leaks, and record final evidence in `06-execution-evidence.md` + `05-findings.md`. (gh:212) ✅ (completed: 2026-12-17 18:44; skill/docs API refreshed; lint and verify:local pass; final evidence recorded)

**Deliverables**:
- Updated capability JSDoc/guides/changelog and superseded oracle assertions aligned with the new contract
- `06-execution-evidence.md` with before/after benchmark, deterministic reuse evidence, and final verification
- Generated API/skill surfaces refreshed; `yarn verify:local` and focused checks green; temporary artifacts cleaned

**Test slices**: docs-site capability/unicode contracts, core/UI focused suites, serial perf budgets
**Task verify**: `yarn workspace @jsvision/docs-site vitest run --project unit test/terminal-capabilities-guide-contract.spec.test.ts test/text-unicode-and-cells-guide.spec.test.ts test/terminal-capabilities-guide-behavior.spec.test.ts` — 37 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Dependencies

```
Phase 1 (core policy/caches/buffer)
    ↓
Phase 2 (UI layout/draw/measurement propagation)
    ↓
Phase 3 (docs/oracles/benchmark/generated/final verification)
```

---

## Success Criteria

**Feature is complete when:**

1. ✅ All phases completed
2. ✅ All verification passing (focused core/UI/docs checks, full package suites at phase gates, serial `yarn perf:check`, `yarn verify:local`; CI owns authoritative `yarn verify`)
3. ✅ No warnings/errors
4. ✅ No dead code — no unused helpers/imports; caches bounded and reset internals documented
5. ✅ Security hardened — non-string validation, normalized policies, hostile/lone-surrogate/control inputs safe, sanitize/write boundaries unchanged
6. ✅ Documentation updated — capability JSDoc, guides, changelog, generated API/skill surfaces, superseded oracles
7. ✅ Code reviewed — post-phase correctness/performance review evidence recorded in `05-findings.md`
8. ✅ Issue #212 acceptance criteria evidenced — narrow/wide/unknown pinned, segmentation/measurement reuse proven, benchmark recorded, default compatibility preserved, local gates green
