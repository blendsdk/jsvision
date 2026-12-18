# Current State: Render Pipeline Performance

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `72fe7c55a50c98429e5d29eb60f637dca1e2e97f`
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `RenderRoot.flush()` clones `current` for the damage baseline, composes partial/full frames, and
  calls `serialize(current, previous, { caps: this.caps })`, storing `lastFrame`
  (`packages/ui/src/view/render-root.ts:357,405`).
- `EventLoop.paint()` calls `renderRoot.flush()`, `onFrame(buffer)`, then `emitCaret()`
  (`packages/ui/src/event/event-loop.ts:588-590`). `EventLoop.resize()` calls `renderRoot.flush()`
  before and after `onResize` when `onResize` is set
  (`packages/ui/src/event/event-loop.ts:406-419`); `createApplication` always installs `onResize`
  (`packages/ui/src/app/application.ts:529-533`).
- `run.ts` holds the frame from `onFrame` and calls `host.render(frame, caretSequence(cell))` on
  `onCaret` (`packages/ui/src/app/run.ts:118-132,164`).
- `Host.render()` calls `serialize(next, prev, { caps: effectiveCaps })`, writes the payload, and
  sets `prev = next.clone()` (`packages/core/src/engine/host/host.ts:320-337`).
- `Host.start()` runs the width probe/`JSVISION_ASCII` adaptation into private `effectiveCaps`
  (`packages/core/src/engine/host/host.ts:86-90,203-290`) with no getter.
- `ScreenBuffer.rows()` slices every row on each serialize (row-array shallow copy with live
  `Cell` references); `clone()` fills a new buffer with N cells then replaces each with another
  new cell object (`packages/core/src/engine/render/buffer.ts:318,349-353`).
- `serialize()` calls `encodeStyle` per run with fresh arrays and `toRgb`/downsample work
  (`packages/core/src/engine/render/serialize.ts:136-139`; `packages/core/src/engine/color/encode.ts:128`);
  `sanitize()` allocates `Array.from(text)` for every text write
  (`packages/core/src/engine/safety/sanitize.ts:37`).
- `createApplication()` mounts the root and attaches menu/status bars whose `onMount` binds can
  schedule deferred paints (`packages/ui/src/app/application.ts:470,484-505`,
  `packages/ui/src/status/statusline.ts:101`, `packages/ui/src/menu/menubar.ts:69`). `host.start()`
  becomes ready synchronously when the width probe is skipped (`host.ts:203-281`).
- `createHost` uses the provided caps or a degraded profile; adapted profiles from
  `degradeCapsFully`/`degradeCapsForWidth` are not frozen (`width-probe.ts:336-341,356-358`).
- `styleKey` already exists as a public helper (`packages/core/src/engine/color/encode.ts:155-156`)
  and concatenates `${fg}|${bg}|${attrs}`; malformed color strings containing `|` can collide.
- `packages/ui` imports `@jsvision/core` through package exports pointing at `packages/core/dist`
  (`packages/core/package.json:33-38`); direct workspace UI commands do not rebuild core.

### Measured evidence (review baseline)

- `frame-bench` 200×50: compose+diff median 5.63 ms, p95 13.62 ms; single-cell diff 0.16 ms;
  serialize-only 0.76 ms.
- `ScreenBuffer.clone()` 200×50 ×200: 140.85 ms (~0.70 ms/clone, 20k cell allocations).
- UI render root with 200 labels (200×50): no-change flush ~0.89 ms/frame; one dirty leaf
  ~1.06 ms/frame; full relayout ~7.35 ms/frame — before the host's extra serialize + clone.
- Recorded review baseline figures are context only; task 1.1.2 captures a pre-change `yarn bench`
  baseline before serializer implementation. `yarn bench` measures only core compose+diff,
  single-cell diff, and serialize-only paths (`packages/core/bench/frame-bench.mjs`).

## Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/render/buffer.ts` | ScreenBuffer cells, clone/rows | Add `copyFrom` (same-size field copy; `TuiError` on dimension mismatch before mutation), single-allocation `clone`, package-internal row access; keep public `rows()` row-array shallow copy/live-cell-reference behavior unchanged |
| `packages/core/src/engine/render/serialize.ts` | Damage diff/serialize | Use internal rows + per-call collision-free default SGR cache; preserve exact bytes |
| `packages/core/src/engine/color/encode.ts` | SGR encoding | Avoid temporary allocation where bytes stay identical; existing `styleKey` stays public/unchanged; serializer uses its own collision-free cache key |
| `packages/core/src/engine/safety/sanitize.ts` | Terminal sanitizer | Add control-free fast path returning input unchanged |
| `packages/core/src/engine/host/host.ts`, `types.ts` | Host lifecycle/diff render | Add deeply frozen `effectiveCaps`, `renderSerialized` (trusted `bytes`+`trailer` raw contract; `buffer`/`bytes` alignment documented), reuse snapshot in `render`; JSDoc in host files |
| `packages/core/src/engine/index.ts` | Core public barrel | No new export needed for new members (Host/ScreenBuffer/TuiError already exported); verify JSDoc/generated surfaces only |
| `packages/ui/src/view/render-root.ts` | Compose/diff/root API | Add reusable committed `previousFrame`; keep standalone per-flush commit compatibility; add package-internal host-managed consumption mode (`enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes`) with deferred baseline commit, baseline invalidation on enable/mount/unmount/resize/start, no-op skip preserving unconsumed paint bytes, `setCaps`/`resetFrame` non-scheduling semantics; update existing flush/serialize and new method JSDoc in this file |
| `packages/ui/src/view/types.ts` | View option/draw types | No change expected — `RenderRoot` interface is declared in `render-root.ts`, not here |
| `packages/ui/src/app/run.ts` | Application host wiring | Enable host-managed consumption (invalidating baseline); gate only host consumption/writes/caret while composition may run; sync post-probe effective caps + reset baseline non-scheduling; explicit first paint via `peekPaintBytes` + `host.renderSerialized` + `consumePaintBytes` after accepted write; `onFrame` peeks paint bytes without `serialize()` and holds no frame for empty bytes; `onCaret` writes held bytes+caret then consumes/caret-only; initialize caret |
| `packages/ui/src/index.ts` | UI public barrel | No change expected — `RenderRoot` type already re-exported through `view/index.ts` |
| `packages/ui/src/event/event-loop.ts` | Loop paint/resize order | Read-only dependency; **not modified** (deferred baseline commit makes its two-flush resize and single `onFrame` correct) |
| `packages/docs-site/guide/testing-headlessly.md` | Headless testing course | Document no-op flush/serialize and baseline-consumption semantics; keep guide specs green |
| `packages/docs-site/reference/architecture/system-overview.md` | Architecture reference | Update App→render ownership statement (RenderRoot owns UI baseline; Host writes pre-serialized frames) |
| `CHANGELOG.md` | Public change record | Note trusted `bytes`+`trailer` contract, `effectiveCaps`/interface-implementer compatibility, new lifecycle controls |
| `tools/jsvision-skill/references/api/`, `packages/docs-site/api/` | Generated API/skill surfaces | Regenerate after final green edits (`yarn skill:api`, `yarn docs:api`) |
| Tests (`packages/core/test`, `packages/ui/test`) | Oracles/regressions | Add focused spec/impl tests with exact pre-change byte fixtures and mechanism spies; keep existing suites green; update `packages/ui/test/controls.caret.impl.test.ts` synchronous run-wiring assertions to await startup settlement after callback gating |
| `packages/examples/view-demo/main.ts` | Standalone render-root demo | Read-only compatibility oracle: standalone default per-flush baseline commit keeps its minimal status-line diff; no example change expected |

**Out-of-scope note:** `packages/web/src/mount.ts` and `packages/web/src/host.ts` keep a separate
browser host path (`loop.onFrame = host.render`, per-frame `serialize` + `buffer.clone()`). This
plan targets `Application.run()` on the native host and does not modify the browser host.

## File-size verdicts

None of the existing touched files exceeds the 700-line source threshold or the 300-line test
threshold. Notable touched files: `render-root.ts` 496, `host.ts` 349, `buffer.ts` 357,
`serialize.ts` 147, `run.ts` 184, `sanitize.ts` 56, `encode.ts` 157. `event-loop.ts` (1036 lines)
is deliberately **not touched**; its existing paint order is sufficient with deferred baseline
commit. `view/types.ts` (228) and barrels need no changes. New `render-pipeline` spec/impl test
files are split by core/UI; if any new test file exceeds ~300 lines, assess/split by concern
before completion.

## Gaps Identified

### Gap 1: Double serialization and double cloning per app frame

**Current Behavior:** `RenderRoot.flush()` clones+serializes; `Host.render()` serializes+clones the
same buffer again.
**Required Behavior:** One serialization and zero steady-state clones per app frame; host writes
pre-serialized bytes; host-managed baseline commits when non-empty bytes are consumed so
multi-flush paints do not lose the resized/full frame, while standalone default mode preserves
per-flush diff compatibility.
**Fix Required:** Additive host serialized write path + RenderRoot single-owner bytes with
host-managed deferred committed baseline + internal `peekPaintBytes`/`consumePaintBytes` handoff +
reusable previous buffers.

### Gap 2: No-op ticks do full pipeline work

**Current Behavior:** Every flush clones the screen and serializes even with no pending dirty work.
**Required Behavior:** Skip compose/snapshot/serialize and `copyFrom`/baseline commit when no work
is pending; preserve `onFrame` per tick; no-op `serialize()`/`consumePaintBytes()` return `''` with
no commit; unconsumed non-empty paint bytes from an earlier flush in the same host-managed paint
remain available to internal consumption; no-op ticks hold no frame.
**Fix Required:** Early-return in `RenderRoot.flush()` and explicit pending-work tracking.

### Gap 3: `RenderRoot.serialize()` diverges after width adaptation

**Current Behavior:** Host adapts caps after startup probe, but RenderRoot keeps original caps; its
`lastFrame` differs from host output.
**Required Behavior:** Sync `effectiveCaps` (frozen) into render root before first paint, reset
baseline for full first frame, and gate startup callbacks until sync/first paint completes.
**Fix Required:** `Host.effectiveCaps`, `RenderRoot.setCaps` (baseline invalidating), `RenderRoot.resetFrame`, startup-gated run wiring.

### Gap 4: Resize/animation multi-flush paints

**Current Behavior:** `EventLoop.resize()` flushes before and after `onResize`; currently
`Host.render(buffer)` re-diffs final buffer against host baseline, masking RenderRoot's per-flush
baseline advancement.
**Required Behavior:** With RenderRoot owning UI bytes, `setCaps`/resize/multi-flush must still
deliver the final full frame exactly once to host; re-entrant scheduled work must not trigger
nested flushes from `onFrame`; standalone `view-demo`/headless flush flows keep minimal per-flush
diff behavior.
**Fix Required:** Host-managed consumption mode enabling deferred baseline commit on accepted
non-empty consumption + package-internal
`enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes` helpers + baseline invalidation
on enable/mount/unmount/resize/start; default standalone mode keeps per-flush commit; no
`event-loop.ts` change.

### Gap 5: Hot-path allocations and repeated style encoding

**Current Behavior:** `rows()` copies rows, `clone()` creates 2N cells, `serialize` re-encodes
colors per run, `sanitize` allocates an array per text call.
**Required Behavior:** Allocation-free row access/copyFrom, collision-free per-call style cache
(byte-identical for malformed colors too), sanitize fast path; output unchanged.
**Fix Required:** Targeted core optimizations with exact byte-fixture equivalence tests.

## Dependencies

### Internal Dependencies

- Core `ScreenBuffer`/`serialize`/`Host` public APIs and tests.
- UI `RenderRoot`/`EventLoop` frame callback/`runApplication` lifecycle.
- Existing host width-adaptation and resume paths.
- `@jsvision/core` build output (`dist`) must be rebuilt before Phase 2 UI specs/typecheck/tests.
- Hand-written docs and generated API/skill surfaces.

### External Dependencies

None — no new packages or runtime dependencies.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Serializer byte change breaks existing spec oracles | Med | High | Preserve formatting exactly; checked-in exact pre-change byte fixtures; custom encoder bypasses cache; malformed-color cache test |
| Multi-flush resize loses frame or advances baseline early | Med | High | Host-managed deferred commit until non-empty `serialize()`/`consumePaintBytes()`; resize invalidates baseline; ST-10 resize full-frame oracle |
| `onFrame` forcing nested flush when composition schedules work | Med | High | `onFrame` peeks via package-internal `peekPaintBytes` (non-flushing) and `onCaret` consumes after accepted write; re-entrant schedule spec test |
| No-op tick performs full-buffer `copyFrom` | Med | Med | Empty consumption returns `''` without `copyFrom`/commit; `run.ts` holds no frame for empty bytes; ST-8/ST-10 assert no `copyFrom`/commit |
| Standalone `view-demo`/headless diff regresses | Med | Med | Default standalone mode commits baseline per dirty flush; ST-11 compatibility case mirrors view-demo flow |
| Startup gating breaks existing synchronous caret implementation tests | Med | Med | Gate only consumption/writes/caret while composition runs; update `controls.caret.impl.test.ts` to await startup settlement; ST-10 asserts startup gating/first frame; spec oracles unchanged |
| Startup deferred paint emits unadapted/extra frame | Med | High | Gate handlers inert until first explicit paint; non-scheduling `setCaps`/`resetFrame`; startup spec with `JSVISION_ASCII`/queued mount paint |
| `setCaps` performs recompose but diff is empty for serializer-level caps | Med | High | Structural equality + baseline invalidation on caps change; ST-9 caps-only full-output test |
| Mixing `renderSerialized` and `render` confuses baseline | Low | Med | Document and clear host diff baseline on serialized write; next `render` full-paints |
| No-op skip hides a real repaint | Low | High | Cover dirty/reflow/caps/theme/reveal/full-frame paths; only skip when all pending sets/flags are empty |
| Malformed color cache collision changes bytes | Low | Med | Collision-free local cache key/nested map; pipe-containing malformed color byte test |
| `effectiveCaps` mutable after adaptation | Low | Med | Deep-freeze adapted profile at host boundary; mutation-attempt test |
| UI phase consumes stale core `dist` | Med | High | Explicit core build at Phase 1 closure/Phase 2 start before UI specs/typecheck/tests |
| Docs/generated surfaces stale after late green edits | Med | Med | Move docs/API/skill task after final green; targeted docs-site tests + docs/skill checks; CHANGELOG migration note |
| Perf regression or flaky timing gates | Med | Med | Keep existing budgets; record pre/post bench medians with stated core-only scope; structural allocation tests |
