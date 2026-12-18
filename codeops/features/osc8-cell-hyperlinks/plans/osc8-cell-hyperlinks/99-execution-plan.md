# Execution Plan: OSC 8 Cell Hyperlinks (Issue #214)

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 21:40
> **Progress**: 18/18 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Specification-first delivery of GitHub issue #214: add optional sanitized link metadata to core
cells/styles, teach `serialize()` to emit capability-gated OSC 8 runs with correct diffs and closes,
propagate links through UI DrawContext/masked replay/Surface, ship a kitchen-sink showcase, update
docs/generated surfaces, and verify with focused checks plus phase gates.

**🚨 Update this document after EACH completed task!**

---

## Implementation Phases

| Phase | Title | Tasks |
| ----- | ----- | ----- |
| 1 | Core cell link model, URL validation, and OSC 8 serializer | 8 |
| 2 | UI propagation, Surface lifecycle, and kitchen-sink showcase | 7 |
| 3 | Documentation, generated surfaces, and final verification | 3 |

**Total: 18 tasks across 3 phases** (no fabricated hour estimates — scope is bounded by the
task-size criteria in [quality-checklist.md](quality-checklist.md))

> **⚠️ EXECUTION RULE — APPLIES TO EVERY AGENT EXECUTING THIS PLAN:**
>
> The task checkboxes in the phase sections below are the **single source of truth** for progress.
> Every task line appears exactly once in this document. The executing agent MUST:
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

## Phase 1: Core cell link model, URL validation, and OSC 8 serializer

> **Phase baseline tree**: `c7472a6729552dccd592e4cc856315bfc4c6dc8a`
> **Lenses**: correctness, security, maintainability, standards, api-surface
> **Reasoning**: high — URL security boundary, additive public cell/style API, and serializer transition/diff correctness
> **Expected modification set**: `packages/core/src/engine/render/{types,osc,buffer,serialize,index}.ts`, `packages/core/src/engine/index.ts`, `packages/core/test/osc8-hyperlinks.spec.test.ts` (new), `packages/core/test/osc8-hyperlinks.impl.test.ts` (new), `codeops/features/osc8-cell-hyperlinks/plans/osc8-cell-hyperlinks/{99-execution-plan.md,05-findings.md,06-execution-evidence.md}` (plan-local), `codeops/file-size-decisions.md`

### Step 1.1: Specification tests (before implementation)

**Reference**: `03-01-core-hyperlinks.md` §New Types/Interfaces/§URL validation/§Buffer link lifecycle/§Serializer contract · `07-testing-strategy.md` ST-1–ST-7 · AR-02–AR-05
**Objective**: Author the immutable core specification oracle before any implementation change.

- [x] 1.1.1 `[spec-author]` Write `packages/core/test/osc8-hyperlinks.spec.test.ts` covering ST-1–ST-7: `sanitizeHyperlinkUrl` valid/invalid/hostile inputs and `hyperlink()` behavior, `Cell`/`Style` link writes/clears/wide sharing/clone/copyFrom, serializer capability gating, run coalescing, style/link/reset/wide/sync/frame-end close transitions, link changes/removals/overlap/out-of-order diffs, hostile/direct-mutation sanitization, and link-free byte parity. (gh:214) ✅ (completed: 2026-12-17 21:20; core OSC 8 spec oracle authored; baseline 53 tests pass)
- [x] 1.1.2 Run `packages/core/test/osc8-hyperlinks.spec.test.ts` and record the expected red failures before implementation. (gh:214) ✅ (completed: 2026-12-17 21:20; red: 10 failed, 1 passed (link-free baseline))

### Step 1.2: Implementation

**Reference**: `03-01-core-hyperlinks.md` §New Types/Interfaces/§URL validation/§Buffer link lifecycle/§Serializer contract · AR-02–AR-05
**Objective**: Implement the shared URL boundary, link metadata writes/lifecycle, and capability-gated OSC 8 serializer.

- [x] 1.2.1 Add `sanitizeHyperlinkUrl` in `packages/core/src/engine/render/osc.ts`, route `hyperlink()` through it with JSDoc/examples, add optional `link?: string` to `Style`/`Cell` in `render/types.ts`, and export the helper from `render/index.ts` and `engine/index.ts`. (gh:214) ✅ (completed: 2026-12-17 21:22; URL helper, Cell/Style link, exports implemented; spec green)
- [x] 1.2.2 Update `packages/core/src/engine/render/buffer.ts` so `set`/`text`/`fillRect`/`box`/`writeChrome` apply sanitized links, `blank`/orphan repair clear links, wide lead+continuation share links, `shadow` preserves colors-only behavior, and `clone`/`copyFrom` copy links; update JSDoc/examples. (gh:214) ✅ (completed: 2026-12-17 21:22; buffer link write/clear/wide/clone/copy implemented; spec green)
- [x] 1.2.3 Update `packages/core/src/engine/render/serialize.ts` for link-aware damage equality and run grouping, capability-gated coalesced OSC 8 open/close per linked run, close before `SGR_RESET`/frame end/sync end, wide continuation link handling, and unchanged link-free output; update serializer JSDoc. (gh:214) ✅ (completed: 2026-12-17 21:22; capability-gated OSC 8 serializer implemented; spec green)

### Step 1.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` ST-1–ST-7 · AR-03–AR-05
**Objective**: Turn core spec oracles green, add implementation coverage, and verify core checks.

- [x] 1.3.1 Turn `packages/core/test/osc8-hyperlinks.spec.test.ts` green by fixing implementation only; never edit spec expectations to match behavior. (gh:214) ✅ (completed: 2026-12-17 21:22; 11 core OSC 8 specs green)
- [x] 1.3.2 Add `packages/core/test/osc8-hyperlinks.impl.test.ts` covering serializer transition internals, link-free byte parity fixtures, direct cell mutation defense, wide continuation-only link change, link clear/orphan/blank, clone/copyFrom, hostile/multiline URLs, and extra buffer/serializer edge cases (ST-7/ST-8 internals). (gh:214) ✅ (completed: 2026-12-17 21:23; 10 core OSC 8 impl tests pass)
- [x] 1.3.3 Verify Phase 1: run focused core tests (new spec/impl plus baseline OSC/serialize/security/buffer suites), full core suite, `yarn workspace @jsvision/core typecheck`, and `yarn workspace @jsvision/core check:docs`; record results. (gh:214) ✅ (completed: 2026-12-17 21:23; core focused 74, full 135 files/929 tests, typecheck, check:docs pass)

**Deliverables**:
- Shared URL sanitizer/validator, additive `Cell.link`/`Style.link`, link-aware buffer lifecycle, and capability-gated OSC 8 serializer
- Core spec/impl tests green; existing core suite/typecheck/check:docs green
- File-size check recorded; no plan references in shipped comments

**Test slices**: core-osc8-spec, core-osc8-impl, existing core OSC/serialize/security/buffer suites
**Task verify**: `yarn workspace @jsvision/core vitest run --project unit test/render-osc.spec.test.ts test/render-osc.impl.test.ts test/render-serialize.spec.test.ts test/render-serialize.impl.test.ts test/render-security.spec.test.ts test/render-buffer.spec.test.ts test/render-buffer.impl.test.ts` — 53 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Phase 2: UI propagation, Surface lifecycle, and kitchen-sink showcase

> **Phase baseline tree**: `43da80730b2cc032165507c2c7bb56f8193a08ef`
> **Lenses**: correctness, security, maintainability, standards, api-surface
> **Reasoning**: high — masked dirty replay/caps gating/Surface lifecycle and mandatory user-facing showcase
> **Expected modification set**: `packages/ui/src/view/{draw-context,types}.ts`, `packages/ui/src/surface/surface.ts`, `packages/examples/kitchen-sink/stories/{hyperlinks.story.ts,index.ts}`, `packages/ui/test/osc8-hyperlinks.spec.test.ts` (new), `packages/ui/test/osc8-hyperlinks.impl.test.ts` (new), `packages/examples/test/hyperlinks-story.spec.test.ts` (new), `codeops/features/osc8-cell-hyperlinks/plans/osc8-cell-hyperlinks/{99-execution-plan.md,05-findings.md,06-execution-evidence.md}` (plan-local), `codeops/file-size-decisions.md`

### Step 2.1: Specification tests (before implementation)

**Reference**: `03-02-ui-hyperlinks.md` §DrawContext and masked writes/§Surface preservation/§Kitchen-sink story · `07-testing-strategy.md` ST-8–ST-12 · AR-02, AR-04–AR-06
**Objective**: Author UI and showcase specification oracles before UI/showcase implementation changes.

- [x] 2.1.1 `[spec-author]` Write `packages/ui/test/osc8-hyperlinks.spec.test.ts` covering ST-8–ST-11 (DrawContext linked text/fill/box/clip/wide, masked replay link writes/clears/orphan repair, RenderRoot dirty repaint/caps gating, Surface at/resize/clear/write/version lifecycle, hostile UI links) and `packages/examples/test/hyperlinks-story.spec.test.ts` covering ST-12 (story registration/metadata/rendered linked cells/OSC 8 gating/layout parity). (gh:214) ✅ (completed: 2026-12-17 21:40; UI and example story spec oracles authored; red state recorded in 2.1.2)
- [x] 2.1.2 Run new UI spec, examples story spec, and related baseline UI tests; record the expected red failures before implementation. (gh:214) ✅ (completed: 2026-12-17 21:24; red: UI 5 failed/5, examples story 3 failed/3)

### Step 2.2: Implementation

**Reference**: `03-02-ui-hyperlinks.md` §DrawContext and masked writes/§Surface preservation/§Kitchen-sink story · AR-02, AR-05, AR-06
**Objective**: Propagate link metadata through UI/Surface and add the kitchen-sink showcase.

- [x] 2.2.1 Update `packages/ui/src/view/draw-context.ts` masked/plain write and orphan-repair paths to sanitize/apply/clear `Style.link`, update DrawContext JSDoc in `packages/ui/src/view/types.ts`, and update `packages/ui/src/surface/surface.ts` (`at`, `resize`, writes/draw-context propagation) to expose/preserve links. (gh:214) ✅ (completed: 2026-12-17 21:26; UI DrawContext/Surface link propagation implemented; UI specs green)
- [x] 2.2.2 Add kitchen-sink story `packages/examples/kitchen-sink/stories/hyperlinks.story.ts` (foundations/hyperlinks: linked spans, visible capability echo, interaction hint, unclipped layout) and register it in `packages/examples/kitchen-sink/stories/index.ts`. (gh:214) ✅ (completed: 2026-12-17 21:26; hyperlinks kitchen-sink story registered; story specs green)

### Step 2.3: Green, implementation tests, verification

**Reference**: `07-testing-strategy.md` ST-8–ST-12 · AR-04–AR-06
**Objective**: Turn UI/showcase spec oracles green, add implementation coverage, and verify UI/examples checks.

- [x] 2.3.1 Turn `packages/ui/test/osc8-hyperlinks.spec.test.ts` and `packages/examples/test/hyperlinks-story.spec.test.ts` green by fixing implementation only; never edit spec expectations to match behavior. (gh:214) ✅ (completed: 2026-12-17 21:26; UI 5 specs, examples 3 specs green)
- [x] 2.3.2 Add `packages/ui/test/osc8-hyperlinks.impl.test.ts` covering masked replay link write/clear/orphan edges, RenderRoot caps toggle/damage/frame-end closure, Surface resize/at/clear/version edges, and hostile DrawContext/Surface inputs (ST-8–ST-11 internals). (gh:214) ✅ (completed: 2026-12-17 21:26; 4 UI OSC 8 impl tests pass)
- [x] 2.3.3 Verify Phase 2: run focused UI tests (new spec/impl plus baseline DrawContext/RenderRoot/Surface suites), full UI suite, `yarn workspace @jsvision/ui typecheck`, `yarn workspace @jsvision/ui check:docs`, examples story/kitchen-sink tests, and `yarn workspace @jsvision/examples typecheck`; record results. (gh:214) ✅ (completed: 2026-12-17 21:28; UI focused 51, full 366 files/2184 tests, examples 77 tests, typecheck/check:docs pass)

**Deliverables**:
- Link propagation through DrawContext/masked replay/RenderRoot/Surface; kitchen-sink story registered and passing
- UI/examples spec/impl tests green; existing suites/typecheck/check:docs green
- File-size check recorded; no plan references in shipped comments

**Test slices**: ui-osc8-spec, ui-osc8-impl, examples-hyperlinks-story, existing UI draw/surface suites
**Task verify**: `yarn workspace @jsvision/ui vitest run --project unit test/surface.impl.test.ts test/surface.spec.test.ts test/view.drawcontext.spec.test.ts test/view.drawcontext.impl.test.ts test/view.render.spec.test.ts test/view.render.impl.test.ts` — 42 tests observed 2026-12-17 at authoring; `yarn workspace @jsvision/examples vitest run --project unit test/kitchen-sink.smoke.spec.test.ts` — 73 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Phase 3: Documentation, generated surfaces, and final verification

> **Phase baseline tree**: _(recorded by the exec-plan skill from a temporary-index snapshot of committed, staged, unstaged, and untracked phase-start state)_
> **Lenses**: maintainability, standards, correctness, api-surface
> **Reasoning**: medium — documentation closure, generated public surfaces, and final local gates
> **Expected modification set**: `packages/docs-site/guide/{text-unicode-and-cells,terminal-capabilities,untrusted-text}.md`, `CHANGELOG.md`, generated `tools/jsvision-skill/references/api/` and `packages/docs-site/api/` outputs, `codeops/features/osc8-cell-hyperlinks/{00-roadmap.md,plans/osc8-cell-hyperlinks/06-execution-evidence.md,plans/osc8-cell-hyperlinks/05-findings.md,plans/osc8-cell-hyperlinks/99-execution-plan.md}`, `codeops/00-roadmap.md`, `codeops/file-size-decisions.md`

### Step 3.1: Documentation, evidence, and final gates

**Reference**: `01-requirements.md` R1.6/R1.7 · `03-01-core-hyperlinks.md` §URL validation/§Serializer contract · `03-02-ui-hyperlinks.md` §Kitchen-sink story · AR-06–AR-08
**Objective**: Document the capability truthfully, refresh generated surfaces, and run final verification.

- [x] 3.1.1 Update `packages/docs-site/guide/text-unicode-and-cells.md` with a concise public OSC 8 cell-link section/snippet, update `guide/terminal-capabilities.md` and `guide/untrusted-text.md` notes for capability gating/URL validation, update `CHANGELOG.md` Unreleased entry, and run focused docs-site guide tests. (gh:214) ✅ (completed: 2026-12-17 21:29; guides/changelog updated; docs focused 51 tests pass)
- [x] 3.1.2 Refresh generated public API/skill surfaces for changed exports/JSDoc (`yarn skill:api` and docs-site API generation as needed), run focused core/UI/examples/docs checks and `yarn verify:local`, and review the diff for dead code/plan-reference leaks/unintended API changes. (gh:214) ✅ (completed: 2026-12-17 21:40; generated API/skill refreshed; full package + focused checks and verify:local pass)
- [x] 3.1.3 Record final verification evidence, file-size check outcomes, and findings/review notes in `06-execution-evidence.md` and `05-findings.md`; sync feature and portfolio roadmap statuses; confirm issue #214 acceptance criteria evidence. (gh:214) ✅ (completed: 2026-12-17 21:40; evidence, findings, file-size and roadmap recorded; issue #214 acceptance evidenced)

**Deliverables**:
- Updated guides/changelog with OSC 8 cell-link guidance and URL/capability boundaries
- Generated API/skill surfaces refreshed; `yarn verify:local` and focused checks green
- `06-execution-evidence.md`/`05-findings.md`/roadmap updated; temporary artifacts cleaned

**Test slices**: docs-site text/capability/untrusted guides, core/ui/examples focused suites, generated API/skill checks
**Task verify**: `yarn workspace @jsvision/docs-site vitest run --project unit test/text-unicode-and-cells-guide.spec.test.ts test/untrusted-text-guide.spec.test.ts test/terminal-capabilities-guide-contract.spec.test.ts` — 51 tests observed 2026-12-17 at authoring
**Verify (gate)**: `yarn verify:local`

---

## Dependencies

```
Phase 1 (core link metadata + URL boundary + serializer)
    ↓
Phase 2 (UI DrawContext/masked replay + Surface + showcase)
    ↓
Phase 3 (docs + generated surfaces + final verification/evidence)
```

---

## Success Criteria

**Feature is complete when:**

1. ✅ All 18 tasks complete in specification-first order
2. ✅ All verification passing (focused core/UI/examples/docs checks, full package suites at phase gates, `yarn verify:local`; CI owns authoritative `yarn verify`)
3. ✅ No warnings/errors
4. ✅ No dead code — no unused helpers/imports; no new unbounded caches or dependencies
5. ✅ Security hardened — URL allowlist + sanitization at write and emit boundaries; hostile inputs degrade safely; no raw escape injection path
6. ✅ Documentation updated — public JSDoc/examples, docs-site guides, changelog, generated API/skill surfaces
7. ✅ Code reviewed — post-phase review evidence recorded in `05-findings.md`
8. ✅ Issue #214 acceptance criteria evidenced — linked public API, capability gating, sanitization, diff/transition/wide/emoji/sync correctness, kitchen-sink story, and local gates green
