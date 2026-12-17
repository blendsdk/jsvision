# UI RenderRoot & Run Integration: Render Pipeline Performance

> **Document**: 03-02-ui-render-root-run.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Make `RenderRoot` the single serializer and committed-baseline owner for the UI path, skip work on
no-op flushes, support non-scheduling caps updates and baseline resets, and wire `runApplication`
to paint pre-serialized frames using host effective caps. Preserve `EventLoop` frame/caret callback
semantics and leave `event-loop.ts` unchanged. *(Plan AR-01–AR-05)*

## Architecture

### Current Architecture

`RenderRoot.flush()` always clones `current` and serializes; `run.ts` calls `host.render(buffer,
caret)` on caret, causing a second serialize+clone; `RenderRoot` caps never follow host width
adaptation. `EventLoop.resize()` flushes before and after `onResize` (two flushes) before one
`onFrame`. *(Plan AR-01)*

### Proposed Changes

- Keep a reusable `previousFrame` buffer and a `baselineInvalid` flag. Serialize against `null`
  when baseline is invalid or previous committed dimensions differ; otherwise against committed
  `previousFrame`.
- **Standalone default mode** (existing direct `RenderRoot` consumers): after a dirty `flush()`,
  serialize against the committed baseline and immediately commit the current buffer into
  `previousFrame` via `copyFrom` (allocating once when absent/on dimension change). This preserves
  existing per-flush diff semantics (minimal next-change diff, `view-demo`, headless examples).
  No-op flush skips compose/snapshot/serialize/commit and sets `lastFrame=''`.
- **Host-managed mode** (enabled by `runApplication` via package-internal
  `enableHostFrameConsumption(root)`, which invalidates the committed baseline): `flush()` serializes
  against the last **consumed** baseline, stores `lastFrame` and latest unconsumed paint bytes, and
  does **not** commit the baseline. Baseline advances only after a non-empty frame is accepted by
  the host: `peekPaintBytes(root)` reads the latest unconsumed dirty-flush output without flushing
  or committing (a dirty flush replaces it with its serialized string, which may be `''`; only a
  no-op flush preserves it), and `consumePaintBytes(root)` commits only after the host write
  succeeds (or a non-empty public `serialize()` consumes it); commit copies `current` into
  `previousFrame` via `copyFrom` (allocating once when absent or on dimension change) and clears
  `baselineInvalid`.
  Because host-managed baseline stays at the last emitted frame across multiple flushes, the
  `EventLoop.resize()` two-flush path (and a second no-op flush) yields full/final bytes accepted
  once by `onCaret`. `mount`/`unmount`/`resize`/host start boundaries also invalidate the committed
  baseline so a fresh screen cannot diff against a pre-start frame. No `event-loop.ts` change is
  needed.
- **No-op flush:** clear scheduled flag; if no root or no pending work (`needsReflow`, dirty views,
  caps/theme/reveal changes, resetFrame full-frame flag), skip compose/snapshot/serialize/`copyFrom`/
  baseline commit, set `lastFrame=''`, preserve any previously unconsumed host-managed paint bytes,
  and return. Callbacks still fire once per tick.
- **Consumption semantics:**
  - `peekPaintBytes(root)` (package-internal): returns the latest unconsumed dirty-flush paint
    output without forcing a flush, committing the baseline, or clearing pending state; a dirty
    flush replaces it even when its serialized result is `''`, while a no-op flush preserves it;
    returns `''` when none exists.
  - `consumePaintBytes(root)` (package-internal, exported from `render-root.ts`, not from
    `view/index.ts`/public UI barrel): if no unconsumed non-empty paint bytes exist, return `''`
    **without** `copyFrom`/baseline commit/flag change. Otherwise (called after the host accepts
    the frame write, or by a caller that explicitly consumes) commit `current` into `previousFrame`,
    clear the pending bytes and `baselineInvalid`, and return bytes without forcing a flush.
  - Public `serialize()`: if a flush is scheduled or pending work exists, `flush()`; return
    `lastFrame` (may be `''` after no-op flush). In host-managed mode, commit/clear pending only
    when returning non-empty bytes; an empty return does not commit or clear preserved pending
    bytes. In standalone mode the baseline was already committed by dirty `flush()`.
- **Lifecycle controls (non-scheduling state marks):**
  - `setCaps(caps)`: compare structurally (reference fast path then every `CapabilityProfile` field
    including nested fields). Equal profile is a no-op; changed profile updates caps, marks full
    recompose pending, and sets `baselineInvalid` so next flush serializes a full adapted frame.
  - `resetFrame()`: sets `baselineInvalid` and a full-frame pending flag only; no reflow/recompose,
    no allocation/clearing of reusable `previousFrame`, no scheduling. Next flush serializes full
    against `null`; consumption commits and clears the flag.
  - Neither method calls the scheduler; `flush()` or `serialize()` applies pending state.
- **`enableHostFrameConsumption(root)`**: switch to host-managed mode and set `baselineInvalid`
  (no commit); `mount`, `unmount`, `resize`, and host start/restart boundaries also invalidate the
  committed baseline; `unmount` clears pending paint bytes so stale frames cannot be consumed.
  Do not clear/reallocate reusable `previousFrame` until the next commit.
- **`resize(size)`**: replace `current` with new-size buffer, mark reflow pending, set
  `baselineInvalid` (full frame even for same-size resize). Do not clear/reallocate `previousFrame`
  here; consumption commit allocates/sizes it once.
- **`runApplication` startup and per-tick wiring:**
  - Callbacks are installed synchronously but gate only **host consumption/writes/caret
    emission** until startup completes (`started` flag). Pre-start composition may continue in
    standalone default diff mode; dropped startup frames stay unconsumed so the explicit startup
    paint supersedes them without repeated full-frame serialization during the probe window.
  - After `await host.start()`, call package-internal
    `enableHostFrameConsumption(renderRoot)` (invalidating baseline), then
    `renderRoot.setCaps(host.effectiveCaps)` (post-probe effective caps) and
    `renderRoot.resetFrame()` (both non-scheduling), then `renderRoot.flush()` (full frame encoded
    with effective caps), read bytes with `peekPaintBytes(renderRoot)`, write them with
    `host.renderSerialized(renderRoot.buffer(), bytes)`, call `consumePaintBytes(renderRoot)` only
    after the host accepted the write, set `started = true`, and call `ctx.loop.refreshCaret()` to
    position the initial cursor and initialize `lastCaret`.
  - Each subsequent tick's `onFrame(buffer)` (when started) reads `bytes = peekPaintBytes(renderRoot)`
    (non-flushing, non-committing). If `bytes === ''` (no-op frame), hold no frame
    (`pendingFrame = null`, `pendingBytes = ''`) and do not call `copyFrom`/commit; otherwise store
    `pendingFrame = buffer`, `pendingBytes = bytes`. Never call force-flushing `serialize()` inside
    `onFrame`.
  - `onCaret(cell)` when started updates `lastCaret`; with a held frame it writes held
    `bytes + caretSequence(cell)` through `host.renderSerialized(buffer, bytes, caretSequence(cell))`
    in one write, then calls `consumePaintBytes(renderRoot)` to commit/clear only after the host
    accepted the write; with no held frame (caret-only/no-op report) it writes the caret sequence
    as today. Pre-start calls are ignored.
  - Teardown clears pending frame/bytes and callbacks as today.
- Update existing `RenderRoot.flush()`/`serialize()` JSDoc in `render-root.ts` to describe no-op
  reset, standalone vs host-managed consumption, and commit semantics; add JSDoc/examples for
  `setCaps`/`resetFrame` in `render-root.ts`. Do not edit `view/types.ts` or public barrels.

## Implementation Details

### New Types/Interfaces

```ts
// @jsvision/ui RenderRoot additions (view/render-root.ts)
interface RenderRoot {
  setCaps(caps: CapabilityProfile): void;
  resetFrame(): void;
}

// Package-internal (exported from view/render-root.ts, not from view/index.ts or @jsvision/ui):
declare function enableHostFrameConsumption(root: RenderRoot): void;
declare function peekPaintBytes(root: RenderRoot): string;
declare function consumePaintBytes(root: RenderRoot): string;
```

- **`flush()`**:
  - clear scheduled flag;
  - if no root or no pending work, set `lastFrame=''` and return without compose/snapshot/
    serialize/`copyFrom`/commit (preserving unconsumed host-managed bytes);
  - compose full/partial as today; serialize using current caps against `null` when
    `baselineInvalid` or committed dimensions differ, otherwise committed `previousFrame`;
  - set `lastFrame = serialized`;
  - standalone default mode: commit `current` to `previousFrame` immediately and clear
    `baselineInvalid`;
  - host-managed mode: replace the pending paint output with the dirty flush's serialized string
    (including `''`; a no-op flush is the only case that preserves earlier pending bytes); leave
    committed baseline untouched;
  - keep existing re-entrancy behavior for onMount work (flags cleared before work; follow-up work
    schedules the next frame and is not force-flushed by `onFrame`).
- **`enableHostFrameConsumption(root)`** (package-internal): switch into host-managed baseline
  mode and set `baselineInvalid`; called by `runApplication` after `host.start()` resolves and
  before the startup paint. `mount`, `unmount`, `resize`, and host start/restart boundaries also
  set `baselineInvalid` without clearing/reallocating `previousFrame`; `unmount` clears pending
  paint bytes.
- **`peekPaintBytes(root)`** (package-internal): returns latest unconsumed dirty-flush paint output
  without forcing a flush, `copyFrom`, commit, or clearing pending/invalid state; dirty flush
  replaces it (even with `''`); no-op flush preserves it; `''` if none.
- **`consumePaintBytes(root)`** (package-internal, called by `run.ts` after successful host write):
  if no unconsumed non-empty paint bytes exist, return `''` without `copyFrom`/commit/flag change.
  Otherwise commit current into reusable `previousFrame` (allocate once when absent/dimension
  change, otherwise `copyFrom`), clear pending bytes and `baselineInvalid`, and return bytes.
- **`serialize()`**: if a flush is scheduled (or pending work exists), `flush()`; return
  `lastFrame` (may be `''` after no-op flush). Host-managed mode commits/clears pending only when
  returning non-empty bytes. Standalone mode already committed in dirty `flush()`.
- **`resize(size)`**: replace `current` with new-size buffer, mark reflow pending and set
  `baselineInvalid`; do not clear/reallocate `previousFrame` (commit allocates once on consumption
  or immediate standalone commit).
- **`setCaps(caps)`**: structural equality over all profile fields (reference fast path);
  unchanged is a no-op; changed updates caps, marks full recompose pending and sets
  `baselineInvalid`; non-scheduling.
- **`resetFrame()`**: set `baselineInvalid` and full-frame pending only; no reflow/recompose/
  allocation/scheduling. `flush()`/`serialize()` apply it.
- **`runApplication`**: host-managed consumption enabled (baseline invalidated); startup gating of
  consumption/writes/caret while composition may run, non-scheduling sync/reset, explicit first
  frame via `peekPaintBytes` + `renderSerialized` + `consumePaintBytes` after accepted write; active
  `onFrame` peeks bytes and holds no frame on `''`; `onCaret` writes frame+caret then consumes or
  writes caret-only; teardown cleanup; caret re-position after resume unchanged. No modifications
  to `event-loop.ts`; its existing order (including two resize flushes) supplies correct bytes with
  host-managed deferred baseline commit.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| No-op flush with previously non-empty `lastFrame` | Early return sets `lastFrame=''`; no compose/snapshot/serialize/`copyFrom`/commit; host-managed unconsumed non-empty paint bytes from an earlier flush stay available to `peekPaintBytes`/`consumePaintBytes`; `serialize()` returns `''` | Plan AR-03 |
| Resize (dimensions changed, two flushes, or no-op second flush) | Resize sets `baselineInvalid`; in host-managed mode committed baseline stays at last emitted frame until accepted consumption, so each dirty flush serializes full/final bytes and replaces pending output (a no-op second flush preserves earlier full bytes); `onFrame` peeks final full frame and `onCaret` commits it only after host write; standalone mode commits per flush | Plan AR-03, AR-05 |
| `setCaps` during run | Structural equality no-op for equal values; changed caps marks full recompose + `baselineInvalid` so next flush emits full adapted frame | Plan AR-03 |
| `resetFrame` before first host paint | `baselineInvalid` forces full frame bytes on next flush without reflow/recompose/buffer reallocation; consumed/emitted full frame | Plan AR-03 |
| Re-entrant composition schedules follow-up work | `onFrame` peeks non-flushing bytes, `onCaret` writes then consumes; current frame bytes delivered and follow-up work stays scheduled for next deferred paint | Plan AR-05 |
| Startup deferred paint before caps sync | Composition may run but host consumption/writes/caret are gated until startup sync/reset/first explicit paint finish; dropped frames remain unconsumed; one first full frame with effective caps | Plan AR-05 |
| No-op tick (`bytes === ''`) | `peekPaintBytes` returns `''`; no `copyFrom`/commit/flag change; `run.ts` holds no frame; `onCaret` writes caret-only sequence; `onFrame` still fired once with live buffer | Plan AR-03, AR-05 |
| Dirty flush after earlier unconsumed dirty flush | Latest dirty flush replaces pending output (including `''` if final screen matches committed baseline), so stale intermediate bytes cannot reach the host after a dirty final frame | Plan AR-03 |
| Pre-start probe-window paints | Callbacks gated; pre-start composition stays in standalone diff mode (not host-managed full resets); host-managed consumption is enabled only after `host.start()` resolves before the startup full paint | Plan AR-05, AR-07 |
| Host not ready/first frame skipped | Host gate remains; gated run callbacks write nothing; run paints full frame after `start()` resolves | Plan AR-05 |
| Caret-only report | Updates `lastCaret`; when active with no held frame, writes caret sequence only, matching current behavior; pre-start calls ignored | Plan AR-05 |

## Integration Points

- Core public APIs from 03-01 (`Host.renderSerialized`, frozen `effectiveCaps`,
  `ScreenBuffer.copyFrom`/`TuiError`).
- `EventLoop` public frame/caret seam unchanged; `event-loop.ts` untouched. Package-internal
  `enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes` are imported directly by
  `run.ts` from `../view/render-root.js`.
- `Application.run()` lifecycle, resize, suspend/resume, and host stop remain compatible; existing
  `controls.caret.impl.test.ts` synchronous run-wiring assertions are updated to await startup
  settlement because callback gating is intentional.
- Standalone `RenderRoot`/`view-demo`/headless consumers keep per-flush baseline/serialization
  behavior via default mode.
- Public exports/JSDoc updated in `render-root.ts` and `run.ts` wiring comments; no `view/types.ts`
  or barrel edits needed.
- Browser `@jsvision/web` mount path stays separate and out of scope.

## Testing Requirements

UI `render-pipeline.spec.test.ts` covers no-op flush skip (no draw/serialize/`copyFrom`/commit,
empty `serialize()`/`peekPaintBytes`/`consumePaintBytes`, scheduled flush, unconsumed bytes
preserved in host-managed mode), reusable committed snapshot, baseline invalidation on
enable/mount/unmount/resize/start, peek/consume committing only after accepted host write,
`setCaps` structural equality/no-op and baseline-invalidating full adapted output, `resetFrame`
full frame without reflow/recompose/reallocation, startup consumption gating (composition allowed)
with post-probe effective caps/full first frame/exactly one first write, single steady-state
serialization/write with caret, zero per-frame `clone()`, resize full new-dimension frame across
two flushes and no-op second flush, re-entrant schedule without nested flush, no-op tick `onFrame`
once with live buffer, caret-only output, and no `copyFrom`/commit, standalone per-flush
compatibility (including `view-demo`-like flow), and resume behavior.
`render-pipeline.impl.test.ts` covers resize/theme/reveal/partial repaint interactions, scheduler
pending flush, re-entrant composition scheduling without nested flush, host not-ready, `setCaps`
edge cases, host-managed/default mode transitions, baseline invalidation boundaries, peek/consume
sequencing, empty consumption, and mixed standalone host paths. Update
`packages/ui/test/controls.caret.impl.test.ts` run() caret/resume tests to await startup settlement
before synchronous assertions; spec oracles stay immutable.
