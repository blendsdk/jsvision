# RD-01: Render Pipeline Performance & Single-Owner Frame Output

> **Document**: RD-01-render-pipeline-performance.md
> **Status**: Approved
> **Created**: 2026-12-17
> **Project**: JSVision Runtime Enhancements (`@jsvision/core` + `@jsvision/ui`)
> **Depends On**: —
> **Complexity**: M
> **CodeOps Artifact Schema**: 1

## Feature overview

Eliminate duplicate per-frame serialization and full-frame cell cloning in the application render
path, avoid work on ticks that change nothing, remove hot-path allocations in serializer/text
paths, and make `RenderRoot.serialize()` agree with what the host actually writes after startup
width adaptation. Preserve output bytes for changed frames, existing standalone APIs, and
event-loop frame notification behavior. *(AR-04–AR-06)*

## Functional requirements

### Must have

- **R1.1 — Single serializer in the application path.** A frame rendered through
  `Application.run()` shall be serialized once by `RenderRoot`, written once by the host, and shall
  not call `ScreenBuffer.clone()` per steady-state frame in either layer. *(AR-04, AR-05)*
- **R1.2 — Additive host write seam.** `Host` shall expose `renderSerialized(buffer, bytes,
  trailer?)` to write trusted pre-serialized bytes plus optional trailer in one write when ready,
  record `lastBuffer` for resume repaint, and invalidate its internal diff baseline. Existing
  `Host.render(buffer, trailer?)` shall keep its diff-and-snapshot behavior for core-only callers.
  *(AR-06)*
- **R1.3 — RenderRoot lifecycle controls.** `RenderRoot` shall expose `setCaps(caps)` (recompose
  when caps change) and `resetFrame()` (drop the previous-frame baseline and force a full serialized
  frame on the next flush). `runApplication` shall, after `host.start()`, sync
  `host.effectiveCaps` into the render root, reset the baseline, and send the first full frame
  through `renderSerialized` so width-adapted/ASCII caps apply. *(AR-04, AR-06)*
- **R1.4 — Effective caps visibility.** `Host` shall expose `effectiveCaps`, returning the
  post-startup-adaptation profile actually used for serialization; `RenderRoot.serialize()` in the
  application path shall match the bytes the host writes. *(AR-04)*
- **R1.5 — No-op frame skip.** `RenderRoot.flush()` shall skip composition, snapshot copy, and
  serialization when no reflow, dirty view, caps/theme/accelerator change is pending; `lastFrame`
  shall be `''` after such a flush. `serialize()` shall still force a pending scheduled flush, and
  `EventLoop`/application `onFrame` callbacks shall still fire once per tick with the buffer.
  *(AR-05)*
- **R1.6 — Reusable snapshots.** Add `ScreenBuffer.copyFrom(other)` to copy cell fields into an
  existing same-size buffer without allocating cells; use reusable snapshots in `RenderRoot` and
  `Host.render`. `clone()` shall remain a deep independent copy and allocate each cell once.
  *(AR-05, AR-06)*
- **R1.7 — Serializer/text hot path.** Remove per-serialize row-array copying via a
  package-internal row accessor, cache default-encoder SGR strings per style within a serialize
  call (custom `encodeStyle` bypasses the cache), avoid per-run temporary arrays where output is
  unchanged, and add a `sanitize` fast path that returns control-free strings unchanged. Changed-
  frame serialized bytes shall remain byte-identical to the baseline for all existing inputs.
  *(AR-05)*
- **R1.8 — Compatibility of existing seams.** `RenderRoot.serialize()`/`buffer()`/`flush()`,
  `Host.render(buffer, trailer?)`, `ScreenBuffer.clone()`/`rows()`, event-loop onFrame/onCaret
  semantics, and serializer output for changed frames remain backward compatible. *(AR-02,
  AR-05, AR-06)*

### Should have

- **R1.9 — Focused documentation.** Public JSDoc on the new methods includes purpose, constraints,
  `@param`/`@returns`, and copy-pasteable `@example`s; the testing/headless guide notes no-op flatten
  semantics where relevant. *(AR-16)*

### Won't have

- Occluded-window region damage tracking; OSC 8 cells; changes to serializer byte format; new
  performance harness/framework; new runtime dependencies; `event-loop.ts` API changes.
  *(AR-15)*

## Technical requirements

### Public additive API sketches

```ts
// @jsvision/core
interface Host {
  readonly effectiveCaps: CapabilityProfile;
  renderSerialized(buffer: ScreenBuffer, bytes: string, trailer?: string): void;
}
class ScreenBuffer {
  copyFrom(other: ScreenBuffer): void;
}
// @jsvision/ui
interface RenderRoot {
  setCaps(caps: CapabilityProfile): void;
  resetFrame(): void;
}
```

Exact signatures and JSDoc follow the repository style; `renderSerialized` treats `bytes` as
trusted output of the serializer (like `render` owns terminal output) and documents that contract.
*(AR-06, AR-16)*

### Frame lifecycle

1. `RenderRoot` keeps `current` and a reusable `previous` snapshot of the same dimensions.
2. On flush with pending work, compose into `current`, serialize against `previous` using the
   current caps, set `lastFrame`, then `previous.copyFrom(current)`.
3. On a no-op flush, return early and set `lastFrame = ''`; `previous` still matches `current`.
4. `Host.effectiveCaps` reflects width-probe/ASCII adaptation after `host.start()`.
5. `runApplication` calls `setCaps(host.effectiveCaps)` and `resetFrame()`, flushes, and paints
   the first frame with `host.renderSerialized(buffer, bytes)`; later `onFrame` reads
   `renderRoot.serialize()` and `onCaret` passes the held bytes + caret sequence in one
   `renderSerialized` call.
6. Resume repaint uses `lastBuffer` with `effectiveCaps`; standalone `Host.render` reuses its
   previous buffer via `copyFrom` instead of allocating a new clone each frame.

### Invariants

- Changed-frame serializer bytes are identical to baseline; no-op frames emit `''`.
- No `ScreenBuffer.clone()` call per steady-state app frame; no new cell object allocation from
  `copyFrom`.
- `RenderRoot.resetFrame()` forces the next serialized frame to repaint every cell (`previous =
  null` semantics).
- Standalone `Host.render` still writes diff bytes and updates resume buffer; mixing
  `renderSerialized` then `render` causes a full repaint on the next `render` (safe baseline).
- Existing frame budget tests (`perf-budget`, editor perf, perf:check) continue to pass; bench
  numbers are recorded before/after as evidence, not hard-coded machine guarantees.

## Integration points

| Integration | Contract |
|---|---|
| `RenderRoot` ↔ `EventLoop` | Existing `onFrame(buffer)`/`onCaret(cell)` order unchanged; `run.ts` reads `serialize()` after the flush in the same tick. |
| `Run` ↔ `Host` | New serialized write path used by `Application.run`; width-adapted caps synced before first paint; standalone `host.render` unchanged. |
| `ScreenBuffer` ↔ `serialize` | Package-internal row access avoids allocation; public `rows()` keeps value semantics. |
| `sanitize`/`encodeStyle` | Output-preserving fast paths; custom style encoder still invoked per run. |
| Docs/skill | New public APIs require JSDoc examples and regenerated API/skill surfaces. |

## Scope decisions

| Decision | Options considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Serializer owner | RenderRoot owner / Host owner / keep both optimized | RenderRoot owns UI bytes; Host accepts pre-serialized frames; `host.render` preserved | Single diff owner eliminates duplicate work without breaking core-only host API | AR-04 |
| No-op flush behavior | Keep cloning / skip work and set `lastFrame=''` / skip callback | Skip compose/copy/serialize; preserve callbacks; set `lastFrame=''` | Matches existing empty-diff semantics and preserves event tick frame notifications | AR-05 |
| Snapshot strategy | Per-frame clone / reusable buffer copyFrom / double buffer swap | Reusable previous buffer with `copyFrom`; `clone` single-pass | Removes per-cell allocations while keeping diff semantics simple | AR-05, AR-06 |
| Serializer changes | Style state machine bytes / cache only / no change | Per-call SGR cache + non-allocating rows/sanitize fast path with identical bytes | Lowest risk; existing immutable serialization oracles stay valid | AR-05 |

## Security considerations

- **Data sensitivity:** Screen content may include untrusted app text; no new logging or
  persistence is added. `sanitize` remains the cell-text boundary; the fast path returns input
  unchanged only when it contains no control bytes.
- **Input validation:** `renderSerialized` documents that `bytes` must come from a trusted
  serializer path; it does not accept untrusted text as cells. Callers passing raw escape bytes own
  that trust, equivalent to existing low-level `Host.render` output ownership.
- **Injection:** No new shell/HTML/network/path operations. Serializer output stays unchanged for
  changed frames; no new escape sequences.
- **Auth/authorization/rate limiting/encryption:** Not applicable to in-process rendering.
- **Infrastructure/secrets:** No secrets, configuration, or external infrastructure added.

## Acceptance criteria

1. [ ] A steady-state `Application.run()` frame invokes serialization once and makes zero
   `ScreenBuffer.clone()` calls; `Host.renderSerialized` writes exactly `bytes + trailer` in one
   write and `Host.render` remains diff-based for standalone callers.
2. [ ] After a startup width adaptation/`JSVISION_ASCII` path, `RenderRoot.serialize()` emits the
   same adapted output the host writes, and the first frame after `resetFrame()` paints every cell.
3. [ ] A repeated `flush()` with no pending reflow/dirty/caps/theme/reveal work performs no
   `draw()`, no snapshot copy, no serialization, and exposes `serialize() === ''`, while `onFrame`
   still fires once per dispatch tick.
4. [ ] `ScreenBuffer.copyFrom(other)` reuses existing cell objects, preserves all five cell
   fields, and handles mismatched dimensions as documented; `clone()` still returns an independent
   deep copy.
5. [ ] Changed-frame serialized bytes are identical to baseline across existing serialize specs;
   custom `encodeStyle` is called per run; `sanitize` output is unchanged for safe and hostile
   strings.
6. [ ] Existing `host.render`, resize, suspend/resume, and standalone render-root tests pass;
   existing frame/perf budgets and `yarn perf:check` remain green with recorded before/after bench
   medians.
7. [ ] New public APIs have complete JSDoc and examples; API/skill generated surfaces are updated;
   focused package checks and `yarn verify:local` pass.
