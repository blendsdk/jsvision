## Preflight Report: Render Pipeline Performance Plan — Iteration 3 (Final)

> **Status**: ✅ PREFLIGHT PASSED — all 18 findings resolved (previous iteration: 15 findings — all resolved; this iteration: 0 new)
> **Iteration**: 3 (final re-scan after Iteration 2 fixes; initial scan was Iteration 1)
> **Artifact**: Implementation plan at `codeops/features/runtime-enhancements/plans/render-pipeline/` (8 documents; final manifest content hash `sha256:a33077866f28a0a1ff6c3e7e25eb133e5bfc8005a32da1d76d0404a47b0556c3`, computed over the sorted per-file SHA-256 lines; initial scan hash `sha256:4a72e96bc6371f36a882c3c51f18fcaa89b6c3a9fcbfe6f37e4275737a75aa16`)
> **Iteration History**: Iteration 1 found 15 findings (PF-001..PF-015); Iteration 2 verified fixes and found 3 follow-up findings (PF-016..PF-018); Iteration 3 verified all 18 resolved with zero new findings.
> **Audit Target**: All documents in `codeops/features/runtime-enhancements/plans/render-pipeline/` — `00-index.md`, `00-ambiguity-register.md`, `01-requirements.md`, `02-current-state.md`, `03-01-core-frame-host.md`, `03-02-ui-render-root-run.md`, `07-testing-strategy.md`, `99-execution-plan.md`
> **Context Documents**: `requirements/RD-01-render-pipeline-performance.md`, `requirements/00-ambiguity-register.md`, `requirements/README.md`, root `AGENTS.md` (read to test claims; not audited as targets)
> **Codebase Grounded**: 25 source files examined, 38 references verified (0 unverifiable)
> **Independence**: uniform-effort — inline scan, 5 fresh-context cluster auditors, 1 independent blind challenger for the initial batch, 1 fresh-context Iteration 2 verifier, and 1 late blind challenger for the baseline-mode decision (same model family; artifact was not authored in this session)
> **Scope Mode**: strict (no `--explore-scope`)
> **Auto-design**: Active — root invocation ID `preflight-render-pipeline-20261217-01`, policy version 1
> **Suggested Reasoning Effort**: high (no `--auto-effort` active)
> **Issue Capture**: Repo integration is off — `codeops/codeops.json` has no `repo` section (no issue candidate sections written; run `setup-repo` to enable issue capture and CI watching)
> **Last Updated**: 2026-12-17

### Codebase Context Summary

**Tech Stack:** Node ≥22 ESM TypeScript monorepo; Yarn 1 workspaces; Turborepo; Vitest; ESLint + Prettier; VitePress docs; zero runtime dependencies.

**Architecture:** `@jsvision/core` owns the pure rendering primitives (`ScreenBuffer`, `serialize`, capability/color/safety, `createHost` lifecycle and signals). `@jsvision/ui` owns the retained view tree (`RenderRoot` composition/diff, `EventLoop` dispatch/paint frame callbacks, `Application.run` host wiring). `@jsvision/core` exports from `packages/core/dist`; `@jsvision/ui` consumes those package exports. Generated API and skill references derive from public JSDoc and barrels.

**Key Files Examined:**
- Core: `packages/core/src/engine/render/buffer.ts`, `serialize.ts`, `color/encode.ts`, `safety/sanitize.ts`, `safety/errors.ts`, `host/host.ts`, `host/types.ts`, `host/signals.ts`, `capability/profile.ts`, `engine/index.ts`, `bench/frame-bench.mjs`
- UI: `packages/ui/src/view/render-root.ts`, `view/types.ts`, `view/view.ts`, `event/event-loop.ts`, `app/run.ts`, `app/application.ts`, `status/statusline.ts`, `menu/menubar.ts`, `ui/src/index.ts`
- Tests/config/docs/scripts: `packages/core/test/{host.spec,host.impl,host-width-adapt.spec,host-width-adapt.impl,render-serialize.spec,render-serialize.impl,render-buffer-clone.spec,perf-budget.spec,api-stability.spec,docs-presence.spec}.test.ts`, `packages/ui/test/{app-shell.lifecycle.spec,app-shell.lifecycle.impl,app-shell.adapt.spec,app-shell.composition.spec,event.loop.impl,out-of-tick-repaint.spec,view.render.spec,view.packaging.spec}.test.ts`, test doubles, root/core/ui `package.json`, `turbo.json`, `scripts/{verify-local,check-performance,check-jsdoc,gen-api,gen-skill-api,check-skill}.mjs`, `packages/docs-site/{guide/testing-headlessly.md,reference/architecture/system-overview.md}`

**Key Observations:**
- `EventLoop.resize()` (`event-loop.ts:406-419`) calls `renderRoot.flush()` twice whenever `onResize` is set, and `createApplication` always installs `onResize` (`application.ts:529-533`); `onFrame` fires once after both flushes.
- `RenderRoot.flush()` snapshots the previous frame on every call (`render-root.ts:353-405`), and `serialize()` forces a flush when `scheduled` is true (`render-root.ts:458-461`). Composition can schedule follow-up work during a flush (`render-root.ts:359-366`, `view.ts:331-335`).
- `createApplication()` mounts synchronously and attaches menu/status bars whose `onMount` binds schedule deferred paints; `host.start()` becomes `ready` synchronously when the width probe is skipped (e.g., ASCII-safe caps/`JSVISION_ASCII`).
- Serializer damage comparison checks only cell fields (`serialize.ts:42-49`); glyph fallback, color depth, and sync wrapping affect bytes at serialize time, so a caps-only change can recompose identical cells and emit an empty diff against an unchanged baseline.
- `@jsvision/core` exports point to `dist`; direct workspace UI commands do not trigger Turbo's build dependency; `verify:local` runs only git diff/prettier/eslint on changed files.
- Existing serializer tests assert counts/substrings or xterm-rendered screens, not exact full byte strings; `yarn bench` measures only core compose+diff/single-cell/serialize-only.
- `Host` and `RenderRoot` are exported interfaces; only the SDK factories implement them in this repository.

### Summary by Dimension

| # | Dimension | Findings | Highest Severity |
|---|---|---|---|
| 1 | Ambiguities | 1 | 🟡 MINOR |
| 2 | Implicit Assumptions | 0 | — |
| 3 | Logical Contradictions | 2 | 🟠 MAJOR |
| 4 | Completeness Gaps | 1 | 🟡 MINOR |
| 5 | Dependency Issues | 1 | 🟠 MAJOR |
| 6 | Feasibility Concerns | 0 | — |
| 7 | Testability | 2 | 🟠 MAJOR |
| 8 | Security Blind Spots | 1 | 🟡 MINOR |
| 9 | Edge Cases | 2 | 🟠 MAJOR |
| 10 | Scope Creep Indicators | 0 | — |
| 11 | Ordering & Sequencing | 1 | 🟡 MINOR |
| 12 | Consistency | 2 | 🟡 MINOR |
| 13 | Codebase Alignment | 5 | 🔴 CRITICAL |

### Summary by Severity

| Severity | Count | Status |
|---|---:|---|
| CRITICAL | 1 | 1 resolved (plan updated + Iteration 3 verified) |
| MAJOR | 6 | 6 resolved (plan updated + Iteration 3 verified) |
| MINOR | 10 | 10 resolved (plan updated + Iteration 3 verified) |
| OBSERVATION | 1 | Resolved (out-of-scope note added) |

**Domain-lens check:** Requirements selected compiler/language and data/migration lenses (`requirements/README.md:42-50`). Applicable to this plan: data/migration for serialized-byte and public-API compatibility, and compiler/language for serializer byte equivalence/escape-sequence output. Both were audited as part of dimensions 5, 7, 12, and 13; no extra domain lens is missing.

**Verification-gate note:** `--auto-commit` is not a preflight option in the installed or cached CodeOps skills (it belongs to `exec-plan`). After Iteration 1, the user explicitly requested fixing the findings ("I want to fix these the best way possible"); the plan documents were updated, re-scanned, and this report was updated with Iteration 2/3 evidence. No commit was made; the roadmap was synchronized after the final pass.

---

## Findings

### PF-001: Frame bytes are lost when a paint flushes more than once or `onFrame` reads the force-flushing `serialize()` 🔴 CRITICAL

**Dimension:** 13 Codebase Alignment (also affects 3 Logical Contradictions, 9 Edge Cases, 11 Ordering)

**Location:** `03-02-ui-render-root-run.md:22-33,49-65,72`; `00-index.md:59-65,78-82`; `07-testing-strategy.md:42`; `99-execution-plan.md:91-95`; `00-ambiguity-register.md:12,14,16` (AR-01, AR-03, AR-05)

**Codebase Evidence:**
- `packages/ui/src/event/event-loop.ts:406-419` — `resize()` calls `renderRoot.flush()` at line 409, invokes `onResize` and calls `renderRoot.flush()` again at lines 413-416, then calls `onFrame` once at line 417.
- `packages/ui/src/app/application.ts:529-533` — `createApplication` always installs `loop.onResize`, which changes overlay layout and desktop window geometry.
- `packages/ui/src/view/render-root.ts:353-405,458-461` — every `flush()` snapshots the previous frame and overwrites `lastFrame`; `serialize()` calls `flush()` whenever `scheduled` is true.
- `packages/core/src/engine/render/serialize.ts:81-82` and `packages/core/src/engine/render/buffer.ts:78-81` — full paint only occurs when `previous` is `null` or dimensions differ; dimensions are immutable, so `copyFrom` cannot carry a resize baseline.
- Existing tests mask the loss: `packages/ui/test/app-shell.lifecycle.impl.test.ts:83-97` checks only output length growth (a caret-only write satisfies it); `app-shell.lifecycle.spec.test.ts:114-120` checks only buffer dimensions.
- Recon probe on the current tree: after `app.loop.resize({ width: 12, height: 4 })`, the live buffer is `12x4` but `app.loop.renderRoot.serialize().length === 0` because the second flush diffed the final buffer against the first un-emitted frame.

**The Problem:** The plan assumes one `flush()` precedes `onFrame` and that `renderRoot.serialize()` returns that frame's bytes. On resize, flush 1 produces the full resized frame and advances the baseline; flush 2 produces only the `onResize` adjustment diff against that un-emitted intermediate frame (usually `''` if cells are unchanged) and overwrites `lastFrame`. `runApplication` then writes only the second result, so the terminal never receives the full resized frame. Separately, if composition during a flush schedules follow-up work (`onMount`/effect invalidation), the `serialize()` call inside `onFrame` forces a nested flush, advances the baseline again, and replaces the bytes the host receives. The resize baseline also cannot be implemented as a same-size blank buffer: with `previous` non-null and equal dimensions, `serialize` skips default cells and does not perform the promised full frame.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Make the EventLoop own the paint boundary: each `flush()` exposes its produced bytes through a package-internal seam, `EventLoop.paint()/resize()` accumulate all flushes belonging to one paint and deliver one combined byte string without calling `serialize()` from `onFrame`; invalidate the resize baseline so the first post-resize flush is full | Correct for any multi-flush paint; keeps one host-visible frame; preserves standalone `flush()`/`serialize()` semantics and avoids a public `onFrame` API change | Requires updating AR-01/the plan modification set and a file-size assessment for `event-loop.ts` (1036 lines > 700); needs a package-internal byte handoff |
| B | Keep EventLoop untouched and make RenderRoot accumulate/retain per-paint bytes until host consumption | No `event-loop.ts` change | RenderRoot does not own paint boundaries; changes public `flush()`/`serialize()` semantics or adds an internal consumption API; standalone callers could accumulate bytes indefinitely |
| C | Keep EventLoop untouched and have `Host`/`runApplication` re-serialize the final buffer against the host's previous frame | No new frame seam | Restores duplicate serialization in the app path, violating R1.1/R1.4 and the single-owner goal |

**Recommendation:** Option A — with a package-internal paint-boundary accumulator/handoff (no public `EventLoop` API change), resize baseline invalidation, updated AR-01/modification set and file-size assessment, and explicit ST-10 resize and re-entrant-schedule oracles.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal architecture/frame-emission mechanism and implementation sequencing within RD-01's confirmed goal; no product behavior or API surface change (package-internal seam), and AR-01 explicitly permits a plan update when execution evidence requires `event-loop.ts`
- **Objective:** Guarantee that one painted frame's serialized bytes reach the host exactly once and correctly after resize and re-entrant scheduling
- **Decision:** Option A — EventLoop accumulates per-flush bytes for one paint via a package-internal RenderRoot seam; `runApplication` consumes the combined paint bytes without calling force-flushing `serialize()`; resize invalidates baseline for a full frame; add the EventLoop task and file-size assessment to the plan
- **Evidence:** `event-loop.ts:406-419`, `application.ts:529-533`, `render-root.ts:353-405,458-461`, `serialize.ts:81-82`, recon probe showing `serialize().length === 0` after resize, and existing tests that only check length/dimensions
- **Rejected alternatives:** B (RenderRoot aggregation without paint boundary; semantics/accumulation risk); C (host re-serialization; duplicates serializer ownership)
- **Strongest counterargument:** Touching `event-loop.ts` requires a plan/AR update and a file-size ruling; using a public `onFrame` extra argument would conflict with RD-01's "no `event-loop.ts` API changes"; the package-internal seam avoids the public API change
- **Confidence:** Med-High — depends on the plan updating AR-01 and implementing the internal seam without adding a public callback parameter
- **Hardening:** One independent blind challenger — **Challenger: converged** (recommended Option A with package-internal seam and resize baseline invalidation; flagged the public-API-change and file-size constraints)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** EventLoop paints only one flush by contract; `RenderRoot` gains an explicit paint-boundary API; RD-01 intentionally allows an `onFrame` API change

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3 (implementation mechanism refined to host-managed deferred baseline mode, see Iteration 2/3 Verification); verified in Iteration 3.

---

### PF-002: Startup caps sync races queued deferred paints and schedules an extra post-startup paint 🟠 MAJOR

**Dimension:** 9 Edge Cases (also 2 Implicit Assumptions, 13 Codebase Alignment)

**Location:** `03-02-ui-render-root-run.md:29-33,47-50,59-64`; `00-index.md:61-65`; `00-ambiguity-register.md:16` (AR-05); `07-testing-strategy.md:42` (ST-10); `99-execution-plan.md:93-95`

**Codebase Evidence:**
- `packages/ui/src/app/run.ts:119-134,163-165` installs `onFrame`/`onCaret` before `await host.start()` and paints first frame after it resolves.
- `packages/core/src/engine/host/host.ts:203-281` sets `ready = true` synchronously when the width probe is skipped (including `JSVISION_ASCII`/ASCII-safe caps).
- `packages/ui/src/app/application.ts:470,484-505` mounts the root and attaches menu/status after mount; `statusline.ts:101` and `menubar.ts:69` bind in `onMount`; `view.ts:331-335` effect invalidation schedules work; `event-loop.ts:309-331,337-346` queues a deferred paint.
- `packages/ui/src/view/render-root.ts:347-351` `scheduleFlush()` feeds the EventLoop scheduler; a direct `renderRoot.flush()` in `runApplication` does not clear EventLoop's private `flushPending`.

**The Problem:** When `host.start()` completes without an internal suspension, an already-queued deferred paint runs during the `await host.start()` yield when `ready === true` but before `setCaps(host.effectiveCaps)`/`resetFrame()`. It can call `host.renderSerialized` with the render root's original caps, violating "first paint uses effective caps/full frame". Additionally, if `setCaps`/`resetFrame` schedule a flush via the EventLoop scheduler (like `markRelayout`), the explicit startup `flush()` leaves the loop's private `flushPending` queued, producing a later extra `onFrame`/caret-only `renderSerialized` write.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Add an EventLoop cancel/drain seam that suppresses pending paints during startup and gates frame callbacks | Robust for custom microtask schedulers too | Larger internal surface; touches event-loop beyond the PF-001 boundary |
| B | Make `setCaps()`/`resetFrame()` non-scheduling state markers; gate `onFrame`/`onCaret` until startup sync, baseline reset, and first paint finish, then activate and initialize the caret explicitly | Smallest fix; eliminates extra loop-scheduled microtask paint; keeps startup first frame authoritative | Changes scheduling expectation vs `setTheme()`; callers who omit `flush()` see stale output and need clear docs/tests; custom pre-start callbacks still need the gate |

**Recommendation:** Option B — define `setCaps`/`resetFrame` as non-scheduling state markers, gate startup frame emission until sync/first paint completes, and explicitly initialize the caret after activation.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Startup/lifecycle mechanism and implementation sequencing within RD-01; no product scope or public API expansion
- **Objective:** Ensure the first host write is exactly one full frame using `host.effectiveCaps`, with no pre-sync or post-startup duplicate frame/caret writes
- **Decision:** Option B — make `setCaps`/`resetFrame` non-scheduling; gate `onFrame`/`onCaret` until sync/reset/first paint complete; document explicit-flush semantics and test a queued mount/setup invalidation with adapted caps
- **Evidence:** `run.ts:119-134,163-165`, `host.ts:203-281`, `application.ts:470,484-505`, `statusline.ts:101`, `menubar.ts:69`, `event-loop.ts:309-331,337-346`
- **Rejected alternatives:** A (heavier cancel/drain seam; only needed if custom pre-start scheduling proves required); leaving handlers active as planned (fails first-paint caps/one-write contract)
- **Strongest counterargument:** Public `setCaps`/`resetFrame` no longer mimic `setTheme` auto-scheduling; callers that forget `flush()` see no repaint until the next frame. Mitigate with JSDoc/tests and explicit startup flush; a custom `scheduleMicrotask` seam can still queue a pre-start callback, so the gate must stay active until startup completes
- **Confidence:** Med-High — depends on documenting the schedule semantics and keeping the startup gate active through the first write
- **Hardening:** One independent blind challenger — **Challenger: converged** (Option B; flagged the `setTheme` scheduling difference and initial-caret requirement)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Requirement mandates auto-scheduling for `setCaps`/`resetFrame`; startup adopts a custom scheduler that can invoke callbacks synchronously

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-003: `RenderRoot.setCaps()` does not invalidate the baseline, so caps-only changes emit empty diffs 🟠 MAJOR

**Dimension:** 3 Logical Contradictions (also 1 Ambiguities, 13 Codebase Alignment)

**Location:** `03-02-ui-render-root-run.md:27-28,47-50,73`; `07-testing-strategy.md:41` (ST-9); `00-ambiguity-register.md:13,14` (AR-02, AR-03); `00-index.md` Key Decisions

**Codebase Evidence:**
- `packages/core/src/engine/render/serialize.ts:42-49,77-78,104,130,146` — diff compares only `char/fg/bg/attrs/width`; glyph fallback (`fallbackGlyph`), color depth (`encodeStyle`), and sync wrapping are applied at serialize time.
- `packages/core/src/engine/render/glyphs.ts:92-110`, `packages/ui/src/view/draw-context.ts:47,134-151`, `packages/core/src/engine/color/encode.ts:128-134` — width adaptation changes glyph flags; box drawing stores Unicode cells, and color depth changes SGR bytes without changing cells.
- `03-02:73` claims "Full recompose; diff against previous produces equivalent adapted frame"; ST-9 expects "New caps affect serialize/output" after `setCaps(adaptedCaps)` + flush without `resetFrame`. Full recompose redraws identical cells, so the diff is empty unless the previous baseline is invalidated.
- `03-02:47-50` leaves equality ("compares object/fields reasonably"), scheduling ("schedules/flushes as existing API semantics require"), recompose vs relayout, and `resetFrame` baseline representation undefined.

**The Problem:** `setCaps()` cannot produce adapted output through recomposition alone when the new profile changes only serializer-level behavior. Calling it without `resetFrame()` emits nothing (or omits unchanged cells), contradicting ST-9, the error-handling table, and R1.3/R1.4 expectations. The undefined equality/scheduling rules also leave same-value no-op and pending-work behavior untestable.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | On a real caps change, invalidate the previous-frame baseline as well as mark full recompose; define structural equality over all `CapabilityProfile` fields (reference fast path); make `setCaps`/`resetFrame` non-scheduling, with `resetFrame` only dropping baseline/forcing a full-frame flag (no reflow/recompose/reallocation) and coalescing pending calls | Fixes caps-only output and ST-9; preserves reusable buffer; clear equality/scheduling rules | Caps changes force a full repaint/full compose even if cells look unchanged; structural compare is a small helper |
| B | `setCaps` only recomposes; every caller must call `resetFrame()`/flush for caps-only adaptation; update ST-9/error table/startup docs | Simpler internal model | Caller-order trap; ST-9/AC2 fail unless callers remember an undocumented second call; error table remains wrong |

**Recommendation:** Option A — invalidate baseline on real caps change, use structural profile equality, make both controls non-scheduling state markers, and define `resetFrame` as baseline invalidation/full-frame flag without recompose or buffer reallocation.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Public-method implementation semantics inside the authorized additive `RenderRoot` API; no new product behavior or scope
- **Objective:** Ensure caps changes produce adapted full serialized output and that lifecycle controls have deterministic, testable pending semantics
- **Decision:** Option A — caps change = full recompose + baseline invalidation; structural `CapabilityProfile` equality with reference fast path; `setCaps`/`resetFrame` non-scheduling; `resetFrame` sets baseline-invalid/full-frame flag without reflow, recompose, or reallocation; update ST-9 and error handling; `serialize()`/explicit `flush()` applies pending state
- **Evidence:** `serialize.ts:42-49,77-78,104,130,146`, `draw-context.ts:47,134-151`, `encode.ts:128-134`, ST-9 and 03-02 error table
- **Rejected alternatives:** B (mandatory caller ordering; contradicts ST-9/AC2 and hides a failure when `resetFrame` is omitted)
- **Strongest counterargument:** Caps changes now pay a full compose/full repaint even for visually identical cells, and structural comparison adds code; correctness of the byte contract requires both
- **Confidence:** High
- **Hardening:** One independent blind challenger — **Challenger: converged** (Option A; recommended structural equality and a baseline-invalidation flag for `resetFrame`)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Serializer diff becomes caps-aware; `RenderRoot` is redesigned to diff caps at compose time

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-004: Phase 2 consumes stale `@jsvision/core/dist` because no task rebuilds core after Phase 1 🟠 MAJOR

**Dimension:** 5 Dependency Issues (also 11 Ordering & Sequencing)

**Location:** `99-execution-plan.md:61-64,82-103`; `07-testing-strategy.md:19-20,80-82`

**Codebase Evidence:**
- `packages/core/package.json:33-38` exports `@jsvision/core` from `./dist/engine/index.js` and `.d.ts`; `packages/ui/package.json` depends on `@jsvision/core` and imports it in `packages/ui/src/view/render-root.ts:15-16`.
- `turbo.json` build dependencies (`dependsOn: ["build", "^build"]`) apply only when running through Turbo; direct `yarn workspace @jsvision/ui test`/`typecheck` do not build core.
- `scripts/verify-local.mjs:39-58` runs only git diff/prettier/eslint on changed files; `yarn docs:api` (`package.json:47`) is the first root command performing a build, scheduled late at task 2.2.3.

**The Problem:** Phase 1 changes core source (`render-pipeline` methods, `Host.renderSerialized`, `Host.effectiveCaps`, `ScreenBuffer.copyFrom`) but never rebuilds `packages/core/dist`. Phase 2 UI specs, typecheck, and tests can resolve stale core declarations/runtime without the new methods, breaking red/green verification and typechecking until `yarn docs:api` happens to build later.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Add `yarn workspace @jsvision/core build` at Phase 1 closure and at Phase 2 start before UI specs/typecheck/tests; update phase verification commands | Deterministic, minimal, matches package exports | Manual build step can be forgotten if tasks are skipped |
| B | Switch focused task commands to Turbo filters with dependency-aware build (e.g., `yarn turbo run test/typecheck --filter=@jsvision/ui`) | Self-healing dependency graph | Changes many task commands; less direct for single-file red-spec runs; heavier invocation |

**Recommendation:** Option A — explicit core build at the phase boundary and before Phase 2 UI verification; state it in the task commands.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Build/verification sequencing mechanism inside the authorized plan; no new tooling or dependency
- **Objective:** Ensure Phase 2 consumes freshly built core exports after Phase 1 changes
- **Decision:** Option A — add explicit core build at Phase 1 closure and Phase 2 start; update task verification commands and evidence notes
- **Evidence:** `packages/core/package.json:33-38`, UI core imports, `turbo.json`, `scripts/verify-local.mjs:39-58`, `99-execution-plan.md` phases
- **Rejected alternatives:** B (self-healing Turbo filters are reasonable but broaden every command and reduce single-file iteration ergonomics)
- **Strongest counterargument:** A manual build command can go stale or be skipped; keep it in the plan's task list and failure evidence, or adopt Turbo for package gates if command churn is acceptable
- **Confidence:** Med — depends on execution following the explicit build step; Option B would be more automatic
- **Hardening:** One independent blind challenger — **Challenger: converged** (Option A; noted Option B is a reasonable alternative)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Workspace resolution switches to source aliases; focused commands switch to Turbo or `pnpm/yarn` dependency orchestration

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-005: No concrete byte-identical serializer oracle exists for ST-3 🟠 MAJOR

**Dimension:** 7 Testability (also 13 Codebase Alignment)

**Location:** `07-testing-strategy.md:30` (ST-3); `03-01-core-frame-host.md:25-26,65-77`; `01-requirements.md:35-36,41-42` (AC1/AC5); `00-ambiguity-register.md:17` (AR-06)

**Codebase Evidence:**
- `packages/core/test/render-serialize.spec.test.ts:48-143` and `render-serialize.impl.test.ts` assert counts, substrings, and boundary positions, not full raw bytes.
- `packages/core/test/render-glyphs.spec.test.ts`, `color-serialize.spec.test.ts`, `render-hardening.spec.test.ts`, and `golden-screen.spec.test.ts` check rendered/xterm outcomes or counts, not complete ANSI byte strings; no test pins a full non-empty serialized frame.
- `createApplication`/app tests do not capture exact serializer bytes either.

**The Problem:** R1.7/AC5 require changed-frame bytes to remain byte-identical to baseline, but ST-3 only tests self-determinism ("two serializations ... identical") and existing suites tolerate SGR order/reset placement/run-merge/wide-glyph padding/sync-wrapper changes as long as rendered cells/counts look right. A cache or row-access optimization can alter bytes while every existing oracle stays green.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Before modifying the serializer, capture checked-in exact pre-change byte expected strings/fixtures under the spec-author task; assert exact equality for full/partial/wide-glyph/fallback/sync/default+custom encoder/repeated-style cases | Directly proves R1.7/AC5; cheap, deterministic; no new harness | Fixtures are deliberately brittle if the byte format is intentionally changed later (that is the requirement here) |
| B | Rely on existing count/substring/xterm golden-screen tests plus new self-comparisons | No fixture maintenance | Does not prove byte identity; would allow byte regressions |

**Recommendation:** Option A — capture exact pre-change byte fixtures/expected strings before serializer edits and assert full exact bytes for ST-3 cases.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Testing strategy/verification oracle within the authorized plan; no product or scope change
- **Objective:** Prove changed-frame serialized bytes remain byte-identical to the pre-change baseline
- **Decision:** Option A — record checked-in exact expected byte strings/fixtures from the current serializer before Phase 1 implementation and assert exact equality in ST-3; include default/custom encoder, full/partial, wide glyphs, sync on/off, fallback, and repeated styles
- **Evidence:** Existing serializer tests assert counts/substrings/xterm outcomes; `07-testing-strategy.md:30` promises byte identity without a baseline fixture
- **Rejected alternatives:** B (existing oracles and self-comparison cannot detect byte-only regressions)
- **Strongest counterargument:** Exact snapshots are brittle for future intentional serializer format changes; here R1.7 explicitly makes that brittleness the acceptance oracle, and only those cases are pinned
- **Confidence:** High
- **Hardening:** One independent blind challenger — **Challenger: converged** (Option A; emphasized capturing fixtures before implementation, not at runtime from the modified serializer)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** An approved serializer-format change supersedes byte identity for listed cases

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-006: Structural/mechanism oracles for R1.1/R1.5/R1.6/R1.7 are missing or underspecified 🟡 MINOR

**Dimension:** 7 Testability

**Location:** `07-testing-strategy.md:40,42,71` (ST-8, ST-10, Test Data); `03-01-core-frame-host.md:65-77,107-111`; `03-02-ui-render-root-run.md:83-90`; `02-current-state.md:116`; `99-execution-plan.md:53-64,101-106`

**Codebase Evidence:**
- `packages/ui/src/view/render-root.ts:15,353-405,458-461` imports the module-level `serialize` directly; no test spies serializer call count. Existing spies in tests target public object methods (`draw`, `Host` writes, `clone`), and test doubles capture output chunks (`packages/ui/test/app-shell.fixtures.ts:184-218`).
- Current `serialize()` calls `rows()` twice (`serialize.ts:79-82`), `Host.render` clones every frame (`host.ts:322-338`), `RenderRoot.flush()` clones every flush (`render-root.ts:353-405`); ST-1/ST-2/ST-3/ST-6/ST-8 do not assert row-access avoidance, default SGR cache call counts, Host snapshot reuse, or no-op `copyFrom`/serialization skip. Test Data line 71 lists only draw/Host-write/clone spies.
- `packages/core/test` has no assertion that `copyFrom` dimension mismatch behavior is a spec-level contract (only the impl-test description names dimension errors); `packages/ui/src/event/event-loop.ts:586-591` fires `onFrame` after every flush, but ST-8/ST-10 do not explicitly test a no-state-change tick.

**The Problem:** The plan's headline requirements can remain unimplemented (e.g., app path still serializing twice through `Host.render` with snapshot reuse, or `serialize` still copying rows) while output-based tests pass. The file list and spies do not observe the structural mechanisms the plan promises, and `copyFrom` mismatch acceptance criterion 4 lacks a spec oracle.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Add deterministic test-only observability: wrapper/spy around serializer (e.g., `vi.mock` importActual) counting calls per steady-state app frame and asserting zero on no-op; spy `ScreenBuffer.prototype.rows` for `serialize`; assert Host.render snapshot reuse via `copyFrom`/zero `clone()` after first frame; assert no `copyFrom`/serialize on no-op flush; explicit no-op tick asserting `onFrame` once + `serialize() === ''` + caret-only write; add mismatch contract to ST cases | Directly verifies R1.1/R1.5/R1.6/R1.7 mechanisms; uses existing Vitest patterns | Adds test-only wrappers/spies; keep them narrow to avoid brittle internals |
| B | Keep output-only tests and rely on code review/benchmarks | Less test coupling | Bench excludes these paths; structural requirements can regress silently |

**Recommendation:** Option A — add these deterministic mechanism oracles, including a spec-level `copyFrom` mismatch case.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Testing strategy mechanism inside the authorized plan; no runtime product change
- **Objective:** Make the single-serialization, no-op skip, allocation-free snapshot, and row-access claims observable in tests
- **Decision:** Option A — add narrow test-only serializer-call wrapper, `rows`/`copyFrom`/`clone` spies, no-op tick `onFrame`/caret assertions, and a spec-level `copyFrom` mismatch contract; rely on existing Vitest only
- **Evidence:** `render-root.ts:15,353-405,458-461`, `serialize.ts:79-82`, `host.ts:322-338`, `event-loop.ts:586-591`, Test Data spies
- **Rejected alternatives:** B (output-only tests plus informational bench cannot prove the mechanisms)
- **Strongest counterargument:** Spying module-level functions can add test coupling and wrapper maintenance; keep the wrapper minimal and assert call counts rather than internal sequence details
- **Confidence:** High
- **Hardening:** In-context review only (minor finding; independent challenger not required)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Serializer/API extraction changes the observable module seam used by the wrapper

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-007: SGR cache keyed by `styleKey` can collide on malformed colors containing `|` 🟡 MINOR

**Dimension:** 9 Edge Cases (also 13 Codebase Alignment)

**Location:** `03-01-core-frame-host.md:68-70,95`; `00-ambiguity-register.md:15` (AR-04); `99-execution-plan.md:53-55`

**Codebase Evidence:**
- `packages/core/src/engine/color/encode.ts:155-156` builds `styleKey` as `${fg}|${bg}|${attrs}`.
- `packages/core/src/engine/render/types.ts:30` defines `Color` as `` `#${string}` `` plus named colors, so malformed runtime strings can contain `|`.
- `packages/core/src/engine/color/color.ts:66-70` throws `InvalidColorError`; `encode.ts:65-72` catches it and degrades to no color (`[]`), making `|`-containing malformed values intentionally handled runtime inputs.
- Example collision: `(fg: '#a|#b', bg: '#ccc')` and `(fg: '#a', bg: '#b|#ccc')` both key as `#a|#b|#ccc|0`, yet the first emits a valid background SGR while the second should emit no color SGR.

**The Problem:** Caching `encodeStyle` results by `styleKey` can return a different malformed style's SGR string, changing changed-frame bytes relative to baseline for inputs the existing encoder handles crash-safely. R1.7 requires byte identity for all existing inputs.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Use a collision-free local cache key inside `serialize` (nested map by fg/bg/attrs, length-prefixed key, or equivalent) or skip caching malformed colors; add a malformed `|`-containing color byte-equivalence test | Preserves byte identity and cache performance; local blast radius | Slight key-building complexity; must keep cache per call |
| B | Change public `styleKey` itself to a collision-free encoding | Fixes all potential caching callers | Changes a public helper's returned string key; broader compatibility impact and docs/tests need review |

**Recommendation:** Option A — keep the collision-free key local to the serializer cache (or bypass cache for malformed colors) and pin the malformed-color byte case; leave public `styleKey` behavior unchanged.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Serializer implementation mechanism and test case inside authorized R1.7 scope; no public API change
- **Objective:** Keep default SGR caching byte-identical for malformed as well as valid colors
- **Decision:** Option A — local collision-free cache key or skip cache for malformed colors; add malformed `|` test
- **Evidence:** `encode.ts:155-156`, `render/types.ts:30`, `encode.ts:65-72`, constructed collision example
- **Rejected alternatives:** B (wider blast radius on public `styleKey` output)
- **Strongest counterargument:** Malformed colors are edge misuse; still, the SDK explicitly degrades them crash-safely and R1.7 promises byte-identity for all existing inputs
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** `styleKey` is itself changed to a collision-free encoding with compatibility approval

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-008: `ScreenBuffer.copyFrom` dimension-mismatch error contract is ambiguous 🟡 MINOR

**Dimension:** 1 Ambiguities

**Location:** `03-01-core-frame-host.md:48-51,88-96`; `07-testing-strategy.md:28,58`; `99-execution-plan.md:61-64`

**Codebase Evidence:** `packages/core/src/engine/safety/errors.ts:31-42` defines `TuiError` as the SDK error base; `packages/docs-site/reference/architecture/api-design.md:25,109` documents thrown errors as extending/subclassing `TuiError`; no buffer-dimension error exists; existing misuse paths such as `packages/ui/src/view/view.ts:328` throw `new TuiError(...)`.

**The Problem:** "`TuiError`-derived/standard typed error per repository error conventions" names two different contracts and no class/message. An immutable spec test cannot pin the expected error, and adding a new public subclass would require export/JSDoc/example/skill-surface work absent from the plan.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Throw the existing `TuiError` directly before mutating cells, with a stable message that includes target and source dimensions; add expected type/message to ST-1 or a dedicated ST case plus unchanged-target assertion | Minimal; satisfies typed-error policy; no new public export | Callers cannot distinguish dimension mismatch from other TuiErrors except by message |
| B | Add an exported `DimensionMismatchError extends TuiError` with JSDoc/example and barrel export | More specific catch/instanceof contract | Expands public API beyond AR-06 names; requires generated docs/skill updates and additional tests |

**Recommendation:** Option A — throw `new TuiError(...)` with a stable dimension message before mutating; document the contract in `copyFrom` JSDoc and pin the type/message in tests.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Public method failure contract within the authorized `ScreenBuffer.copyFrom` addition; no new public API name
- **Objective:** Make mismatch behavior deterministic and testable while keeping the smallest public surface
- **Decision:** Option A — throw `TuiError` with stable dimensions message before mutating target; add ST-level assertion and JSDoc; specify target cells remain unchanged
- **Evidence:** `safety/errors.ts:31-42`, API design policy, existing bare-`TuiError` misuse precedent
- **Rejected alternatives:** B (new exported error class adds public surface, docs/skill updates, and naming decisions beyond AR-06)
- **Strongest counterargument:** A specific subclass is more discoverable for programmatic handling; bare `TuiError` is consistent with current misuse paths and no caller requested the subclass
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** A caller needs programmatic discrimination beyond `TuiError` or the API policy requires concrete subclasses for all thrown errors

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-009: `Host.effectiveCaps` after adaptation can be mutable and is shared with `RenderRoot` 🟡 MINOR

**Dimension:** 8 Security Blind Spots (data integrity)

**Location:** `03-01-core-frame-host.md:57`; `03-02-ui-render-root-run.md:47-50`; `00-ambiguity-register.md:13` (AR-02)

**Codebase Evidence:** `packages/core/src/engine/host/host.ts:86-90,194` assigns adapted profiles from `degradeCapsFully` / `degradeCapsForWidth`; `packages/core/src/engine/host/width-probe.ts:336-341,356-358` creates fresh unfrozen glyph/root objects when degrading; `packages/core/src/engine/capability/profile.ts:1-12` promises immutable, deep-frozen profiles. The plan exposes `effectiveCaps` via a public getter and passes the same reference to `RenderRoot.setCaps`.

**The Problem:** Unlike resolver profiles, adapted profiles can be mutable. A consumer mutating `host.effectiveCaps.glyphs` (or a nested flag) changes host serialization/resume behavior and the render root's draw/serialize behavior without `setCaps` baseline invalidation, breaking the immutability contract and causing silent output divergence.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Freeze the adapted profile when host stores/updates `effectiveCaps` (deep freeze) and test mutation attempts do not change behavior | Restores immutable-profile invariant; one shared frozen reference works for getter and setCaps | Freezing must cover nested `glyphs`/`unicode`/etc. objects |
| B | Return a fresh frozen snapshot from the getter and/or copy in `setCaps` | Defensive against mutation without freezing internals | Fresh snapshot changes object identity per getter call; copying in `setCaps` leaves host's profile mutable |

**Recommendation:** Option A — freeze `effectiveCaps` when assigned/updated so both the getter and `RenderRoot` share an immutable profile; add a mutation-attempt test.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Implementation hardening of the new effectiveCaps getter within authorized host API; no product behavior expansion
- **Objective:** Preserve the capability profile's documented immutability across host adaptation and RenderRoot sharing
- **Decision:** Option A — deep-freeze effective/profile objects at host assignment or degradation boundary; add mutation-attempt test
- **Evidence:** `host.ts:86-90,194`, `width-probe.ts:336-341,356-358`, `profile.ts:1-12`, shared reference to `setCaps`
- **Rejected alternatives:** B (getter snapshots change identity; copying in setCaps leaves host mutable)
- **Strongest counterargument:** Freezing might break external callers that expect to derive/mutate adapted objects; capability profiles already promise frozen immutability
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** CapabilityProfile contract changes to allow mutation or a new adaptation function returns non-frozen shared structures

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-010: R1.9 documentation/JSDoc deliverable is vague, partly stale, and not verified 🟡 MINOR

**Dimension:** 4 Completeness Gaps

**Location:** `01-requirements.md:15-16,41-42`; `99-execution-plan.md:96-97,101-106`; `07-testing-strategy.md:80-82`; `00-ambiguity-register.md:17` (AR-06); `03-01-core-frame-host.md:100-103`; `03-02-ui-render-root-run.md:83`

**Codebase Evidence:**
- `packages/docs-site/guide/testing-headlessly.md` (header/sections around `createRenderRoot`/flush) contains no no-op flush/serialize contract note; R1.9 says "testing/headless guide notes no-op flatten semantics where relevant" (`flatten` is ambiguous/typo for "flush").
- `packages/docs-site/reference/architecture/system-overview.md:107` says "App → render serialize(current, previous, opts) … Host holds the previous frame", which becomes stale for `Application.run()`.
- Existing `RenderRoot.flush()/serialize()` JSDoc at `packages/ui/src/view/render-root.ts:48-51` does not mention the new no-op reset behavior.
- `scripts/check-jsdoc.mjs:161-193` checks `@example` only on top-level exported classes/functions, not interface methods; `packages/docs-site/test/jsdoc-examples.spec.test.ts` compiles only existing examples; docs-site guide specs pin sections; `scripts/verify-local.mjs` runs no tests or docs build.
- Plan task 2.2.3 generates API/skill surfaces before task 2.3.1 turns specs green and completes implementation verification; later JSDoc/type fixes can leave generated surfaces stale.

**The Problem:** The documentation acceptance criterion is not actionable or verified: the required guide/reference/JSDoc updates are unnamed, some existing docs remain stale, method examples can be omitted without local checks failing, and generation ordering can leave generated surfaces stale after later fixes.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Name exact updates: `testing-headlessly.md` (no-op flush/serialize semantics), `system-overview.md:107` (RenderRoot owns UI baseline, Host writes pre-serialized frames), existing `RenderRoot.flush()/serialize()` JSDoc, new method JSDocs/examples in actual files (`render-root.ts`, `buffer.ts`, `host.ts`/`host/types.ts`); fix R1.9 wording ("flush"); move/duplicate `yarn docs:api`/`yarn skill:api` regeneration after final green edits and require `yarn skill:check`, docs checks, and targeted docs-site specs | Closes traceability and verification; catches stale generated surfaces and broken guide/example checks | Adds explicit docs work and commands to Phase 2 |
| B | Leave "update affected guides" broad and rely on generated API/skill pages plus `verify:local` | Less plan detail | Guide/reference stale statements and missing/non-compiling method examples remain undetected locally |

**Recommendation:** Option A — enumerate exact doc files/sections and verification commands, and regenerate/check API/skill surfaces after final green edits.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Documentation/verification task detail within authorized R1.9/AR-06 documentation scope
- **Objective:** Make R1.9 deliverables actionable, current, and locally verifiable
- **Decision:** Option A — name `testing-headlessly.md`, `system-overview.md`, existing/new RenderRoot and ScreenBuffer/Host JSDoc examples, fix R1.9 wording, regenerate API/skill after final green state, and include targeted docs-site/jsdoc-example and docs/skill checks in Phase 2
- **Evidence:** Docs files, `check-jsdoc.mjs:161-193`, docs-site specs, `verify-local.mjs`, task 2.2.3 ordering
- **Rejected alternatives:** B (broad wording plus generated API pages cannot catch stale hand-written reference text or missing interface-method examples)
- **Strongest counterargument:** Running docs-site tests/build is heavier than `verify:local`; targeted guide/jsdoc-example specs locally plus CI full verify keep it bounded
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Docs-site guides are retired/restructured or check-jsdoc is extended to interface members

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-011: Public API compatibility and trusted-output contract are incomplete 🟡 MINOR

**Dimension:** 13 Codebase Alignment (Migration & Compatibility; also 8 Security Blind Spots)

**Location:** `00-index.md:21-25`; `00-ambiguity-register.md:13` (AR-02); `03-01-core-frame-host.md:35-46,52-56`; `03-02-ui-render-root-run.md:39-44`; `99-execution-plan.md:95-97`

**Codebase Evidence:**
- `Host` is an exported interface (`packages/core/src/engine/host/types.ts:93-114`); `RenderRoot` is exported (`packages/ui/src/view/render-root.ts:36-95`, re-exported at `ui/src/index.ts:53`). Adding required `effectiveCaps`/`renderSerialized` and `setCaps`/`resetFrame` members is source-breaking for external implementers/mocks, although this repository has only the SDK factories.
- `Host.renderSerialized` writes `bytes` and `trailer` verbatim (`host.ts:331-332` pattern); plan documents "trusted serializer output" only for `bytes`. Resume repaint serializes `lastBuffer` (`signals.ts:121-126`), so `buffer` must represent the same frame as `bytes`.

**The Problem:** The plan describes these changes as additive/SemVer-safe without stating the interface-implementer break. The new trusted-output contract also leaves `trailer` and the required `buffer`/`bytes` alignment undocumented, so callers cannot tell the complete security boundary or resume invariant.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Keep required interface members and explicitly document: additive for consumers, source-breaking for interface implementers (CHANGELOG/migration note); `renderSerialized` JSDoc states `bytes` and `trailer` are trusted raw terminal output written without sanitization and `buffer` must match the frame `bytes` represents; add contract/resume tests | Honest compatibility statement; complete trusted boundary; minimal code | Requires documentation/CHANGELOG discipline; external implementers still must add methods |
| B | Add optional interface members/separate extended interfaces to avoid implementer break | Keeps older implementers compiling | Complicates app path with capability checks/fallbacks; weakens the new host contract |

**Recommendation:** Option A — document the implementer-source compatibility impact and the full trusted `bytes`+`trailer`+`buffer` contract, with tests.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Documentation and compatibility-note mechanism for the authorized additive APIs; no product behavior change
- **Objective:** State the real compatibility boundary and complete the trusted-output contract
- **Decision:** Option A — add CHANGELOG/migration note for interface implementers; document both `bytes` and `trailer` as trusted raw output and `buffer`/`bytes` alignment; add tests for raw trailer behavior/resume coupling
- **Evidence:** Exported interfaces, `renderSerialized` write path, resume path in `signals.ts:121-126`
- **Rejected alternatives:** B (optional/separate interfaces weaken the app contract and complicate callers)
- **Strongest counterargument:** Repository itself has no external implementer evidence; public interface semantics still make the "SemVer-safe additive" claim incomplete
- **Confidence:** Med — depends on the project's policy for exported interfaces implemented only by factories
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Project adopts optional interface members for extensibility or changes SemVer policy for interfaces

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-012: Performance evidence lacks a pre-change baseline task and `yarn bench` covers only part of the pipeline 🟡 MINOR

**Dimension:** 11 Ordering & Sequencing (also 7 Testability)

**Location:** `99-execution-plan.md:104-106`; `02-current-state.md:31-37`; `07-testing-strategy.md:81`; `01-requirements.md:41-42`

**Codebase Evidence:** `packages/core/bench/frame-bench.mjs:1-17,158-181` measures only core compose+diff (`serialize(current, null)`), single-cell diff, and full serialize; root `yarn bench` runs only that script (`package.json:44`). `02-current-state.md:33-37` lists review baseline numbers including clone and UI render-root figures that `yarn bench` cannot reproduce. `scripts/check-performance.mjs` runs existing budget suites that do not exercise the app single-owner/no-op/clone-reuse paths.

**The Problem:** Task 2.3.2 asks to record `yarn bench` "before/after" after all implementation phases; the "before" run cannot be recorded from the pre-change tree then. `yarn bench` also cannot substantiate the UI/snapshot improvements; relying on it alone leaves evidence scope unclear.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Add a baseline `yarn bench` capture task before Phase 1 implementation, or explicitly adopt the recorded 02-current-state numbers as the baseline with provenance; state `yarn bench` scope and rely on structural mechanism tests (PF-006) plus existing budgets for UI/snapshot claims without a new harness | Honest, reproducible evidence; preserves no-new-harness exclusion | Adds a tiny pre-implementation step or explicit baseline note |
| B | Keep the single after-implementation "before/after" task and imply full coverage | Less plan text | Before measurement is missing; evidence scope overstates `yarn bench` |

**Recommendation:** Option A — capture or explicitly adopt a pre-change baseline and document exact benchmark scope.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Verification sequencing/documentation inside authorized plan; no new harness
- **Objective:** Make the before/after performance evidence executable and accurately scoped
- **Decision:** Option A — move/add baseline `yarn bench` capture before serializer implementation (or cite 02-current-state baseline explicitly), and state `yarn bench` covers only core cases; use structural tests/existing budgets for UI/snapshot claims
- **Evidence:** `frame-bench.mjs:1-17,158-181`, `package.json:44`, `check-performance.mjs`, `02-current-state.md:31-37`, task 2.3.2
- **Rejected alternatives:** B (before evidence cannot be collected after implementation; scope overclaim)
- **Strongest counterargument:** Adds a setup step before implementation; the recorded 02-current-state baseline may be accepted as prior evidence if its provenance is stated
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** A new benchmark entry point is added or `02-current-state` baseline numbers are invalidated by environment changes

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-013: Test/gate wording is contradictory and phase `Verify` understates `verify:local` scope 🟡 MINOR

**Dimension:** 12 Consistency (also 7 Testability)

**Location:** `07-testing-strategy.md:17-20,40,80-82`; `99-execution-plan.md:18-20,69,111`; `99-execution-plan.md:61-64,82-106`

**Codebase Evidence:** `scripts/verify-local.mjs:39-58` runs only git diff `--check`, Prettier `--check`, and ESLint on changed files; it does not run tests, typecheck, build, or docs/skill checks. `07-testing-strategy.md:17` says "spec tests derive from RD-01/03 specs" (RD-03 is a separate keyboard-protocol requirements document); line 19 says "full verify only" then names `yarn verify:local` as the local phase gate; ST-8 line 40 phrase "repeated while scheduling still forces pending flush" is grammatically ambiguous.

**The Problem:** Phase `Verify` fields list only `yarn verify:local`, which can pass while package typecheck/tests/docs/skill checks fail; the RD-01/03 reference points at the wrong requirements doc; and ST-8 does not clearly state the no-op flush/serialize/scheduled-flush behavior or the `onFrame` callback requirement.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Rewrite the wording with concrete commands per phase (core build, core typecheck/test/check:docs, UI typecheck/test/check:docs, targeted docs/skill checks, `yarn verify:local`) and clarify `verify:local` checks only changed-file lint/format; reference "RD-01 and plan sections 03-01/03-02"; rewrite ST-8 explicitly (`serialize()` forces a pending scheduled flush; a no-op tick still fires `onFrame` once with the live buffer and writes only caret) | Removes contradictions; gives executable gates; aligns with spec-first verification | Adds command detail to the plan |
| B | Keep the broad wording and rely on executors/CI to infer missing checks | Less text | Contradictory and non-executable as written; local gates can miss failures |

**Recommendation:** Option A — make the verification wording and commands explicit and unambiguous.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Verification/documentation wording within authorized plan; no behavior change
- **Objective:** Provide unambiguous, executable phase verification and test expectations
- **Decision:** Option A — list actual focused commands per phase, clarify `verify:local` scope, fix RD-01/03 reference and ST-8 wording, and spell out no-op `onFrame`/caret expectations
- **Evidence:** `scripts/verify-local.mjs:39-58`, plan lines cited, `02-current-state`/task verification sections
- **Rejected alternatives:** B (leaves contradictory gates; risks false completion)
- **Strongest counterargument:** More commands add plan verbosity; `verify:local` is intentionally fast and tasks already mention focused checks, so the fix is mostly wording clarity
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** `verify:local` scope changes or test-map-based scoped verification is introduced

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-014: Plan file/symbol map contains stale targets and inaccurate `rows()` wording 🟡 MINOR

**Dimension:** 13 Codebase Alignment (Phantom References / Stale Assumptions)

**Location:** `02-current-state.md:41-51,54-60`; `03-01-core-frame-host.md:65-72,100-103`; `03-02-ui-render-root-run.md:40,83`; `99-execution-plan.md:75,92,95`; `00-ambiguity-register.md:13,17` (AR-02, AR-06)

**Codebase Evidence:**
- `RenderRoot` is declared in `packages/ui/src/view/render-root.ts:36-95`; `packages/ui/src/view/types.ts:76-100` only declares `RenderRootOptions` (and DrawContext/event types). `packages/ui/src/index.ts:53` only re-exports the type from `view/index.js`.
- `styleKey` already exists and is exported from `packages/core/src/engine/color/encode.ts:155-156` and `engine/index.ts:149`; `02-current-state.md:45` says encode should "support cache key use".
- `ScreenBuffer.rows()` (`packages/core/src/engine/render/buffer.ts:318-324`) slices row arrays but returns live mutable `Cell` references; describing it as "value-copy semantics" is inaccurate for cell values.
- `02-current-state.md:57-58` line counts mostly match, but `sanitize.ts` is 56 lines, not `~70`; `engine/index.ts`/`ui/src/index.ts` already export the existing classes/interfaces so new methods need no new barrel exports.

**The Problem:** Tasks direct interface/JSDoc edits to files that do not contain the interface, request work on an already-existing helper, and misstate `rows()` behavior. Executors risk missed declarations, unnecessary barrel edits, or wrong assumptions about public value semantics.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Retarget `RenderRoot` interface/JSDoc edits to `render-root.ts` (keep `view/types.ts` only if options types change); remove phantom `styleKey`/barrel-export work; correct `rows()` wording to "shallow row-array copy with live cell references" and refresh touched-file map/line counts | Accurate modification map; avoids wasted or missed edits | Requires plan text edits |
| B | Leave the map as-is | No edits | Risks missed declarations and confused implementation assumptions |

**Recommendation:** Option A — correct the file/symbol map and `rows()` description.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Plan correction/documentation inside the audited artifact; no product or scope change
- **Objective:** Keep plan modification targets and terminology aligned with repository code
- **Decision:** Option A — retarget edits to `render-root.ts`/actual JSDoc locations, remove phantom work, correct `rows()` wording and file-size figures
- **Evidence:** `render-root.ts:36-95`, `view/types.ts:76-100`, `ui/src/index.ts:53`, `encode.ts:155-156`, `buffer.ts:318-324`, line counts
- **Rejected alternatives:** B (leaves inaccurate implementation map)
- **Strongest counterargument:** Executors can inspect files and adjust; plan accuracy still matters for JSDoc checks and scope discipline
- **Confidence:** High
- **Hardening:** In-context review only (minor finding)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** `render-root.ts`/`view/types.ts` refactor moves the interface or `rows()` semantics change

**User Decision:** Resolved — delegated resolution applied to the plan in Iteration 2/3; verified in Iteration 3.

---

### PF-015: Browser host remains a separate serializer/snapshot owner; plan scope wording is incomplete 🔵 OBSERVATION

**Dimension:** 12 Consistency (also 4 Completeness Gaps — scope wording)

**Location:** `00-index.md:11-17`; `02-current-state.md:39-52,64-71`

**Codebase Evidence:** `packages/web/src/mount.ts:97-100,110` wires a browser app path with `loop.onFrame = (buffer) => host.render(buffer)` and `host.render(loop.renderRoot.buffer())`; `packages/web/src/host.ts:205-210` serializes and clones every frame. RD-01 R1.1 targets `Application.run()` specifically, so browser behavior need not change for this plan.

**The Problem:** Overview/current-state describe the "UI application path" as gaining a single serializer owner without mentioning the browser host path, which remains a second serializer and per-frame clone owner. Future readers could overestimate the scope of the change.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Add a brief explicit out-of-scope note for `@jsvision/web` (browser `mountApp`/`BrowserHost` keeps its own host serialization) in the plan overview/current-state, with no behavior change | Accurate impact statement; no scope expansion | One documentation sentence |
| B | Leave wording unchanged | No edit | Overbroad claim about all UI application paths |

**Recommendation:** Option A — record `@jsvision/web` as out of RD-01 scope; do not change it in this plan.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Documentation-only scope clarification within the plan; explicitly no behavior change or scope expansion
- **Objective:** Keep the plan's impact statement accurate without expanding scope
- **Decision:** Option A — add the out-of-scope note for browser host path
- **Evidence:** `packages/web/src/mount.ts:97-100,110`, `packages/web/src/host.ts:205-210`, RD-01 R1.1
- **Rejected alternatives:** B (leaves overbroad impact claim)
- **Strongest counterargument:** Browser host is clearly outside `Application.run()` and needs no mention; a one-sentence exclusion prevents confusion and is non-expansive
- **Confidence:** Med — clarity improvement only, not a blocker
- **Hardening:** In-context review only (observation)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** RD-01/RD scope is extended to non-terminal browser hosts

**User Decision:** Resolved — out-of-scope note applied to `00-index.md`, `02-current-state.md`, `03-01`, and `03-02`; verified in Iteration 3.

---

---

## Iteration 2/3 Verification (Applied Fixes)

### Applied changes

The user authorized fixing the findings. All eight plan documents were updated; the manifest hash
moved from `sha256:4a72e96b…` (Iteration 1) to `sha256:a33077866f28a0a1ff6c3e7e25eb133e5bfc8005a32da1d76d0404a47b0556c3`
(final Iteration 3). `event-loop.ts` remains untouched and out of the modification set.

**Implementation mechanism refinement (PF-001):** Iteration 1 recorded Option A (edit
`event-loop.ts` to accumulate paint-boundary bytes) with a challenger verdict. During fix planning,
the guard on `event-loop.ts` (1036 lines, > 700 threshold) and the need to preserve standalone
`RenderRoot`/`view-demo` per-flush diff compatibility motivated a cleaner same-owner mechanism:
RenderRoot keeps standalone default per-flush baseline commit and gains a package-internal
host-managed consumption mode (`enableHostFrameConsumption`, `peekPaintBytes`,
`consumePaintBytes`) enabled by `runApplication`. In host-managed mode, baseline invalidation occurs
on enable/mount/unmount/resize/start, flush stores latest unconsumed bytes without committing, and
commit occurs only after a non-empty frame is accepted by the host (peek → renderSerialized →
consume). `EventLoop.resize()`'s two-flush flow stays relative to the last consumed frame; no-op
second flush preserves pending bytes; empty peek/consume/serialize returns `''` without `copyFrom`/
commit; `run.ts` holds no frame for empty bytes. A late blind challenger independently recommended
this two-mode approach (Options A vs single-deferred B vs event-loop edit C) and supplied four
required conditions — baseline invalidation at enable/mount/unmount/start, gate consumption not
composition, consume only after accepted write, and serialize with post-probe effective caps — all
incorporated into the plan and tests.

### Iteration 2 — fresh-context verification

An independent fresh-context verifier re-checked PF-001..PF-015 against the updated plan and actual
code. Result: **PF-001..PF-015 all resolved**. The verifier found three follow-up issues created by
the initial fix shape; they were logged as PF-016..PF-018 below and fixed. A follow-up blind
challenger reviewed the baseline-mode split and converged on Option A (standalone default per-flush
commit + host-managed deferred consumption) with conditions that were incorporated.

### Iteration 3 — final verification

A fresh-context recheck of PA-601/PA-602/PA-603 against the final plan and code confirmed all three
resolved, with no new contradictions from the mode split against `render-root.ts`, `run.ts`,
`event-loop.ts`, `controls.caret.impl.test.ts`, or `view-demo/main.ts`. The bounded 13-dimension
re-scan found zero new findings. Final artifact manifest:
`sha256:a33077866f28a0a1ff6c3e7e25eb133e5bfc8005a32da1d76d0404a47b0556c3`.

### Prior findings verification summary

| Finding | Status after fix | Evidence summary |
|---|---|---|
| PF-001 | ✅ Resolved | Host-managed deferred commit + peek/consume after accepted write; resize baseline invalidation; EventLoop resize two-flush path covered; ST-10 resize/re-entrant tests (`00-index.md:20-25,77-87,93-107`, `03-02-ui-render-root-run.md:27-48,82-100,147-168`) |
| PF-002 | ✅ Resolved | Host-managed mode + consumption-only startup gating (composition allowed); non-scheduling controls; post-probe effective caps; caret init; caret test timing update (`03-02:70-97,121-143`, `07:42,72`, `99:91-94,121-132`) |
| PF-003 | ✅ Resolved | Structural profile equality; caps change marks full recompose + baseline invalid; resetFrame baseline flag only/non-scheduling/no allocation; ST-9 updated (`03-02:51-69,102-110`, `07:41`) |
| PF-004 | ✅ Resolved | Explicit core build at Phase 1 closure and Phase 2 prerequisite/commands (`99:75-89,137-146`, `07:20,80`) |
| PF-005 | ✅ Resolved | Exact pre-change byte fixtures required before serializer edits; ST-3 exact bytes (`07:20,30,70`, `99:45-54`) |
| PF-006 | ✅ Resolved | Mechanism spies/wrappers for serialize count/rows/copyFrom/clone and spec-level mismatch; no-op `onFrame`/caret assertions (`07:28,40,42,72`, `03-01:147-151`, `03-02:189-207`) |
| PF-007 | ✅ Resolved | Local collision-free cache key/malformed-color test; public `styleKey` unchanged (`03-01:81-91`, `07:30`, `AR-04`) |
| PF-008 | ✅ Resolved | Bare `TuiError` with stable target/source dimensions before mutation; JSDoc/test (`03-01:52-57,119`, `07:28`) |
| PF-009 | ✅ Resolved | Deep-frozen effective caps at host boundary; shared immutable reference; mutation test (`03-01:66-70,123`, `07:34`) |
| PF-010 | ✅ Resolved | Named docs/JSDoc files, post-green regeneration, targeted docs-site specs + docs/skill checks, CHANGELOG notes (`03-02:70-77`, `03-01:134-137`, `99:126-137`, `07:81`) |
| PF-011 | ✅ Resolved | Interface-implementer compatibility note + trusted bytes+trailer+buffer alignment documented/tested (`AR-02`, `03-01:58-65,122`, `07:32`, `99:66-68,129-130`) |
| PF-012 | ✅ Resolved | Pre-change `yarn bench` baseline task and core-only scope stated (`02:52-54`, `99:52-54,141-142`, `07:20,82`) |
| PF-013 | ✅ Resolved | RD reference fixed, verify:local scope explicit, ST-8 rewritten, full phase commands listed (`07:17-20,40,83`, `99:18-22,82,137-146`) |
| PF-014 | ✅ Resolved | File/symbol map retargeted to real files; `rows()` shallow-row/live-cell wording and line counts corrected (`02:60-89`, `03-01:77-80,134-137`, `03-02:70-77`) |
| PF-015 | ✅ Resolved | Browser host out-of-scope note added (`00-index.md:26-28`, `02:77-79`, `03-01:138`, `03-02:184`) |

---

### PF-016: Startup callback gating breaks existing synchronous caret implementation tests 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Test Impact)

**Location (Iteration 2):** `03-02-ui-render-root-run.md:54-61,127-129`; `07-testing-strategy.md:42`; `99-execution-plan.md:161`

**Codebase Evidence:** `packages/ui/test/controls.caret.impl.test.ts:114-143` calls `app.run()` and immediately triggers/asserts caret output synchronously (the host becomes `ready` synchronously when the width probe is skipped). Startup gating made `onFrame`/`onCaret` inert until after the `await host.start()` continuation, so those assertions would see no caret write; the plan promised existing UI suites stay green without naming this timing change.

**The Problem:** An existing implementation test relies on synchronous pre-start frame/caret behavior that the new startup gating intentionally suppresses.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Keep consumption/write gating intentional; update `controls.caret.impl.test.ts` to await startup settlement before synchronous caret assertions and document the changes in tasks/verification | Preserves startup caps/first-frame safety and exactly-one-write contract; spec oracles untouched | One implementation test file timing update |
| B | Preserve synchronous pre-start caret writes while gating frame writes | Existing test passes unchanged | Pre-start raw caret writes can land before host readiness/alt-screen on probe paths; complicates gating and first-paint ownership |

**Recommendation:** Option A — gate only host consumption/writes/caret, allow composition, update the existing implementation test timing, keep immutable spec oracles unchanged.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Test timing adjustment and startup gating mechanism inside authorized plan scope; no product behavior or spec-oracle change
- **Objective:** Keep startup gating safe while preserving green existing suites
- **Decision:** Option A — consumption-only startup gating; update `packages/ui/test/controls.caret.impl.test.ts` to await startup settlement; add to plan tasks/checklist
- **Evidence:** `controls.caret.impl.test.ts:112-143`, `run.ts:119-134,163-165`, `host.ts` sync-ready path
- **Rejected alternatives:** B (pre-start raw caret writes before host readiness/probe complete)
- **Strongest counterargument:** Changing existing implementation test timing can hide a real regression; the tests still assert the same caret/resume outputs after startup, and new ST-10 asserts gating semantics explicitly
- **Confidence:** High
- **Hardening:** Independent verifier identified; late blind challenger converged on Option A with the condition "gate only consumption, not composition" (incorporated)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** A spec oracle starts depending on synchronous post-`run()` caret writes, or startup becomes synchronously gated by public contract

**User Decision:** Resolved — applied in plan Iteration 2/3; re-verified in Iteration 3.

---

### PF-017: Empty consumption and `serialize()` would still commit/copyFrom, contradicting ST-8 🟠 MAJOR

**Dimension:** 3 Logical Contradictions

**Location (Iteration 2):** `03-02-ui-render-root-run.md:47-52,62-63,97-103,122,144`; `07-testing-strategy.md:40,72`; `00-ambiguity-register.md:15`

**Codebase Evidence:** `runApplication.onFrame` runs on every tick, including no-op ticks; specifying `consumePaintBytes`/`serialize()` to unconditionally commit `current` into `previousFrame` via `copyFrom` (full-buffer copy) would make no-op ticks perform full-buffer copies, contradicting ST-8's "no `copyFrom`/baseline commit" and R1.5's no-op skip goal. Empty consumption return value was also unspecified.

**The Problem:** No-op ticks would either violate no-op skip cost guarantees or ambiguous return/commit behavior; `onFrame` could hold an empty frame and call `host.renderSerialized` with empty bytes unnecessarily.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | `peekPaintBytes` reads without commit; `consumePaintBytes` returns `''` and skips `copyFrom`/commit/flag change when no non-empty bytes exist; `run.ts` holds no frame when peek returns `''`; public `serialize()` in host-managed mode commits only on non-empty return | Makes no-op skip observable and cheap; precise return contract; no empty frame held | Requires two internal helpers and explicit no-op tests |
| B | Keep unconditional commit/clear on every consume/serialize | Simpler helper | Violates ST-8 and causes pointless full-buffer copies on no-op ticks |

**Recommendation:** Option A — split peek and consume; empty peek/consume/serialize returns `''` without `copyFrom`/commit; hold no frame on empty bytes.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal RenderRoot/run consumption mechanism and test contracts within authorized scope; no public API change
- **Objective:** Preserve no-op skip cost and clear consumption semantics
- **Decision:** Option A — `peekPaintBytes` non-committing read; `consumePaintBytes` no-op on empty; `run.ts` holds no frame on `''`; host-managed `serialize()` commits only non-empty; tests assert no `copyFrom`/commit on no-op ticks and empty consumption
- **Evidence:** `run.ts` onFrame every tick, `render-root.ts` full-buffer copy cost, ST-8/ST-10
- **Rejected alternatives:** B (contradicts ST-8/no-op skip)
- **Strongest counterargument:** Two internal helpers add a small API surface; both are package-internal and directly test the commit boundary, avoiding subtle loss/duplication
- **Confidence:** High
- **Hardening:** Independent verifier identified; late blind challenger required "consume exactly once after accepted write; no-op consumption returns `''` without committing" (incorporated)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Consumption semantics become public API or no-op frames must still commit a baseline for compatibility

**User Decision:** Resolved — applied in plan Iteration 2/3; re-verified in Iteration 3.

---

### PF-018: Always-deferred baseline commit regresses standalone `view-demo`/headless diff behavior 🟡 MINOR

**Dimension:** 13 Codebase Alignment (Impact Blindness / Compatibility)

**Location (Iteration 2):** `07-testing-strategy.md:43`; `03-02-ui-render-root-run.md:101-103,122`; `packages/examples/view-demo/main.ts:80-94`; `tools/jsvision-skill/references/running-and-testing.md:44-48`

**Codebase Evidence:** `view-demo/main.ts` calls `renderRoot.mount(root)`, then `flush()` to settle bind work, changes a signal, calls `flush()` again, and reads `serialize()` expecting only the status-line diff. A single always-deferred baseline mode (never consuming between flushes) serialized against the initial null baseline and returned a full frame, making the demo's "only the status line was recomposed" output and skill guidance stale; the e2e regex masked the difference.

**The Problem:** Changing standalone RenderRoot flush/serialize baseline semantics breaks existing demos/headless patterns while host-managed multi-flush correctness only needs deferred commit for `Application.run()`.

**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Keep standalone default per-flush baseline commit; add package-internal host-managed consumption mode enabled by `runApplication`; ST-11 covers `view-demo`-like minimal diff | Preserves all existing standalone/demo behavior and docs; host path gets correct multi-flush/no-op behavior | Two internal baseline policies (mode switch) to document/test |
| B | Use one always-deferred baseline mode and update `view-demo` + skill manual docs/tests to new consumption semantics | Simpler single policy | Changes public standalone `serialize()` semantics for all consumers; broader docs/demo churn |

**Recommendation:** Option A — explicit host-managed mode for `runApplication`, standalone default per-flush compatibility preserved; include the mode rules in ST/impl tests and plan docs.

**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal architecture/mechanism preserving authorized public compatibility; no new product behavior
- **Objective:** Keep standalone/headless per-flush behavior intact while giving host path deferred consumption
- **Decision:** Option A — standalone default per-flush commit; package-internal host-managed mode for `runApplication`; ST-11 `view-demo`-like oracle; `view-demo` remains read-only compatibility evidence
- **Evidence:** `view-demo/main.ts:80-94`, `render-root.ts` current per-flush diff, skill guidance, late challenger
- **Rejected alternatives:** B (broader public semantics/docs churn); C (edit 1036-line event-loop.ts and trigger file-size split gate)
- **Strongest counterargument:** Two modes make `flush()`/`serialize()` semantics depend on an internal mode flag; mitigated by package-internal helper scope, explicit mode-transition tests, and keeping the public default unchanged
- **Confidence:** Med-High — depends on mode invalidation/test coverage; late blind challenger converged on Option A (~75% confidence) and supplied required boundary conditions
- **Hardening:** Late independent blind challenger — **Challenger: converged** (Option A; required baseline invalidation on enable/mount/unmount/start, consumption-only gating, consume after accepted write, post-probe effective caps)
- **Policy version:** 1
- **Root invocation ID:** `preflight-render-pipeline-20261217-01`
- **Reopen triggers:** Standalone `serialize()` compatibility is declared disposable, or host-managed mode requirements expand beyond `Application.run()`

**User Decision:** Resolved — applied in plan Iteration 2/3; re-verified in Iteration 3.

---

## Resolution Ledger

| Finding | Severity | Decision | Fix Status |
|---|---|---|---|
| PF-001 | 🔴 CRITICAL | Refined to host-managed deferred baseline mode with package-internal `enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes`, baseline invalidation boundaries, accepted-write commit; EventLoop untouched | ✅ Resolved — applied & Iteration 3 verified |
| PF-002 | 🟠 MAJOR | Non-scheduling `setCaps`/`resetFrame`; consumption-only startup gating (composition allowed); post-probe effective caps; explicit caret init | ✅ Resolved — applied & Iteration 3 verified |
| PF-003 | 🟠 MAJOR | Caps change invalidates baseline + full recompose; structural equality; `resetFrame` baseline flag only; non-scheduling | ✅ Resolved — applied & Iteration 3 verified |
| PF-004 | 🟠 MAJOR | Explicit core build at Phase 1 closure/Phase 2 start and commands | ✅ Resolved — applied & Iteration 3 verified |
| PF-005 | 🟠 MAJOR | Checked-in exact pre-change byte fixtures/oracles for ST-3 captured before edits | ✅ Resolved — applied & Iteration 3 verified |
| PF-006 | 🟡 MINOR | Mechanism spies/oracles (serialize count, rows, copyFrom, clone) + spec-level mismatch + no-op tick assertions | ✅ Resolved — applied & Iteration 3 verified |
| PF-007 | 🟡 MINOR | Collision-free local cache key/malformed-color handling + test; public `styleKey` unchanged | ✅ Resolved — applied & Iteration 3 verified |
| PF-008 | 🟡 MINOR | Bare `TuiError` with stable dimension message before mutation; JSDoc/test | ✅ Resolved — applied & Iteration 3 verified |
| PF-009 | 🟡 MINOR | Freeze effective caps at host boundary; mutation-attempt test | ✅ Resolved — applied & Iteration 3 verified |
| PF-010 | 🟡 MINOR | Named docs/JSDoc updates, post-green regeneration, docs-site/docs/skill checks | ✅ Resolved — applied & Iteration 3 verified |
| PF-011 | 🟡 MINOR | Document interface-implementer compatibility and trusted bytes+trailer+buffer contract | ✅ Resolved — applied & Iteration 3 verified |
| PF-012 | 🟡 MINOR | Pre-change `yarn bench` baseline capture/adoption; clarify core-only bench scope | ✅ Resolved — applied & Iteration 3 verified |
| PF-013 | 🟡 MINOR | Explicit verification commands/wording; fix RD reference and ST-8; full phase commands | ✅ Resolved — applied & Iteration 3 verified |
| PF-014 | 🟡 MINOR | Retarget file/symbol map; correct `rows()`/line-count wording | ✅ Resolved — applied & Iteration 3 verified |
| PF-015 | 🔵 OBSERVATION | Out-of-scope note for browser host path (no behavior change) | ✅ Resolved — applied & Iteration 3 verified |
| PF-016 | 🟠 MAJOR | Gate only consumption/writes/caret; update existing caret impl test timing to await startup settlement | ✅ Resolved — applied & Iteration 3 verified |
| PF-017 | 🟠 MAJOR | `peekPaintBytes`/`consumePaintBytes` empty no-op without `copyFrom`/commit; no held frame on empty bytes | ✅ Resolved — applied & Iteration 3 verified |
| PF-018 | 🟡 MINOR | Standalone default per-flush commit + package-internal host-managed mode; `view-demo` preserved read-only | ✅ Resolved — applied & Iteration 3 verified |

**Pass tier:** ✅ PREFLIGHT PASSED — all 18 findings resolved (1 critical, 6 major, 10 minor, 1 observation); zero new findings in Iteration 3. Roadmap synchronized: `render-pipeline` advanced to `Plan Preflighted` (🔬).
