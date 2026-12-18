# Render Pipeline Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 7 items resolved
> **Last Updated**: 2026-12-17
> **Auto-design**: Inactive for plan authoring; preflight delegated resolutions are recorded in
> [00-preflight-report.md](00-preflight-report.md)
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Resolution | Authority | Status |
|---|---|---|---|---|---|
| AR-01 | Target | Requirement ownership and modification set | Implement `runtime-enhancements/RD-01`. Touch core render/buffer/serialize/encode/sanitize/host/public JSDoc, UI render-root (including package-internal paint-byte helper), app run, focused tests, hand-written docs, CHANGELOG, and generated API/skill surfaces. Do not modify `event-loop.ts`, `view/types.ts`, or the public UI/core barrels (new interface members are already exposed through existing exports). `@jsvision/web` browser host is out of scope. | Requirements AR-04, AR-05 | ✅ Resolved |
| AR-02 | Public API | Additive Host/RenderRoot/ScreenBuffer names and contracts | Add `Host.renderSerialized(buffer, bytes, trailer?)` (writes trusted raw bytes+trailer verbatim without sanitization, updates `lastBuffer`, clears the diff baseline; `buffer` must be the same frame `bytes` represents for resume), `Host.effectiveCaps` getter (deeply frozen adapted profile), `RenderRoot.setCaps(caps)` (structural profile equality; recomposes and invalidates baseline on change), `RenderRoot.resetFrame()` (invalidates baseline/full-frame flag only), and `ScreenBuffer.copyFrom(other)` (same-size field copy; mismatch throws `TuiError` with stable dimensions message before mutating). Keep `Host.render(buffer, trailer?)`, `ScreenBuffer.clone()`, and `rows()`'s current row-array shallow copy/live-cell-reference behavior. Adding required interface members is additive for consumers but source-breaking for external interface implementers; document in CHANGELOG. | Requirements AR-06 | ✅ Resolved — user accepted recommendation, 2026-12-17; contracts refined by preflight iteration 2 |
| AR-03 | Algorithm / state | Snapshot ownership, lifecycle, and no-op frames | `RenderRoot` keeps a reusable committed `previousFrame` snapshot. Standalone (default) mode commits the baseline after each dirty flush (preserving legacy per-flush diff semantics for demos/headless consumers and the `rows`/buffer behavior). `runApplication` calls package-internal `enableHostFrameConsumption(root)` to enable host-managed mode, which invalidates the committed baseline on enable (as do mount/unmount/resize/start boundaries); `flush()` serializes against the last consumed baseline (or `previous` null when baseline invalid), stores `lastFrame` and latest unconsumed paint bytes without advancing baseline; baseline advances only after non-empty bytes are accepted, using `peekPaintBytes(root)` (non-committing read) then `consumePaintBytes(root)` (commit/clear), or a non-empty public `serialize()`. `consumePaintBytes` commits via `copyFrom` (allocating once when absent/on dimension change). No-op flush skips compose/snapshot/serialize/`copyFrom`/commit, sets `lastFrame=''`, preserves unconsumed host paint bytes; empty peek/consume/`serialize()` return `''` without `copyFrom`/commit/flag change; callbacks still fire once per tick. `Host.render()` reuses its own previous buffer via `copyFrom`; `clone()` copies once without interim cell replacement. `setCaps()` structural equality no-op; change updates caps, marks full recompose, invalidates baseline. `resetFrame()` invalidates baseline/full-frame only without reflow/recompose/reallocation. `setCaps()`/`resetFrame()` are non-scheduling state marks; `flush()`/`serialize()` apply pending state. `serialize()` forces pending work and returns `lastFrame` (committing only when returning non-empty bytes in host-managed mode). | Requirements AR-04, AR-05 | ✅ Resolved — user accepted recommendation, 2026-12-17; contracts refined by preflight iterations 2–3 |
| AR-04 | Performance / correctness | Serializer hot-path changes while preserving bytes | Add package-internal non-allocating cell-row access for serializer (public `rows()` unchanged), a per-call default-encoder SGR cache using a collision-free key (not raw `styleKey` concatenation; safe for malformed colors containing `|`), a `sanitize` fast path returning control-free strings unchanged, and avoid per-run temporary arrays where output stays identical. Existing changed-frame output bytes remain byte-identical, pinned by checked-in exact pre-change fixtures including malformed-color cases. Custom `encodeStyle` bypasses the cache and receives each run. | Requirements AR-05 | ✅ Resolved — user accepted recommendation, 2026-12-17; refined by preflight iteration 2 |
| AR-05 | Integration | Startup width adaptation and frame delivery | `runApplication` installs `onFrame`/`onCaret` synchronously gated inert from host consumption/writes/caret until startup completes; pre-start composition continues in standalone diff mode and dropped frames stay unconsumed. After `await host.start()`, it enables host-managed consumption (invalidating baseline) then calls `renderRoot.setCaps(host.effectiveCaps)` (effective post-probe caps; non-scheduling) and `resetFrame()`, `flush()` (full frame with effective caps), peeks bytes with `peekPaintBytes`, writes via `host.renderSerialized(buffer, bytes)`, commits with `consumePaintBytes` after host acceptance, sets callbacks active, and calls `refreshCaret()` to initialize/move caret. On later paints, `onFrame` peeks bytes via `peekPaintBytes(renderRoot)` (never force-flushing `serialize()`); empty bytes hold no frame, so no-op ticks produce caret-only output with no `copyFrom`/commit; `onCaret` writes held bytes+caret via `host.renderSerialized` then commits consumption; caret-only updates keep writing caret sequence. `EventLoop.resize()` stays unchanged; `RenderRoot.resize()`/enable/mount/unmount/start invalidate baseline; unmount clears pending bytes; host-managed deferred commit makes resize's two flushes serialize against last consumed frame so final full frame reaches host. Existing caret run-wiring implementation tests await startup settlement; standalone default RenderRoot/`view-demo` per-flush compatibility preserved. Standalone `Host.render` diff-based; browser host out of scope. | Requirements AR-04 | ✅ Resolved — user accepted recommendation, 2026-12-17; refined by preflight iterations 2–3 and runtime AR-07 |
| AR-06 | Verification | Oracles, benchmarks, and compatibility evidence | Keep existing serialize/buffer/host/render-root specs passing; update `packages/ui/test/controls.caret.impl.test.ts` synchronous run-wiring assertions to await startup settlement (implementation test timing only). Capture exact pre-change serializer byte fixtures before implementation (default/custom encoder, full/partial, wide glyph/fallback, sync on/off, repeated styles, malformed colors). Add spec cases for copyFrom identity/mismatch, clone independence, standalone per-flush compatibility, host-managed baseline invalidation on enable/mount/unmount/resize/start, peek/consume exactly after accepted write, no-op flush skip + callbacks + peek/consume/serialize empty without copyFrom, setCaps structural equality/baseline invalidation, resetFrame full frame, effectiveCaps frozen, single serialization per steady-state frame via deterministic serializer spy, zero steady-state clone/copyFrom reuse, renderSerialized trusted write/trailer/resume/baseline behavior, standalone render compatibility, startup gating (composition allowed, consumption gated; effective caps), resize multi-flush full frame, and no-op tick behavior. Record pre-change `yarn bench` baseline before implementation and after medians (state `yarn bench` core-only scope). Update named docs/JSDoc/examples (`testing-headlessly.md`, `system-overview.md`, RenderRoot/ScreenBuffer/Host docs), regenerate API/skill surfaces after final green edits, run targeted docs-site specs plus docs/skill checks, document interface-implementer compatibility and trusted bytes+trailer+buffer contract in CHANGELOG. | Requirements AR-05, AR-16 | ✅ Resolved — user accepted recommendation, 2026-12-17; expanded by preflight iterations 2–3 |
| AR-07 | Technical (runtime) | Startup probe-window baseline mode and dirty-flush pending replacement | Enable host-managed consumption only after `host.start()` resolves and before the startup paint; pre-start probe-window paints remain gated in standalone diff mode. Dirty host-managed flushes replace pending paint output with the serialized string (including `''`); no-op flushes preserve pending bytes; unmount clears pending bytes. | AI — delegated by `--auto-design` (eligible lifecycle/performance mechanism; client-confirmed goal; no public scope change) | ✅ Resolved — runtime, 2026-12-17 |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 4 candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: RD-01, current render pipeline source

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | RD-01 scope, no extra features | None | AR-01 | Excludes occluded-window damage tracking, docs-site redesign, and browser-host rewrite | High |
| C2 | Behavior and edges | No-op flush, caps adaptation, first paint, resize multi-flush, startup gating, resume, mixed render APIs | None | AR-03, AR-05 | Baseline commit boundary and trusted-bytes contract explicit | High |
| C3 | Technical and data | Snapshot reuse, row access, collision-free style cache, sanitizer fast path | None | AR-02, AR-04 | Bytes-preserving optimizations only | High |
| C4 | Risk and stakeholders | Public API compatibility, perf regression, tests, docs | None | AR-06 | Existing `host.render`/`clone`/`rows` remain compatible; interface implementer impact documented | High |

**Source note:** inline coverage review of RD-01 technical design, refreshed after preflight
finding resolution.

## Resolution notes

### AR-01 — modification boundary

No new package or external dependency is introduced. The implementation stays in existing core
render/buffer/serialize/encode/sanitize/host modules and UI render-root/run wiring, with public
JSDoc examples for new methods. `event-loop.ts` is intentionally not part of the modification set:
`runApplication` enables a package-internal host-managed baseline mode on its render root, where
committed-baseline advancement is deferred until non-empty paint bytes are consumed, so the
existing `flush()`/`onFrame()`/`emitCaret()` order (including `EventLoop.resize()`'s two flushes)
supplies correct frame bytes without an EventLoop API change. Standalone default mode commits per
dirty flush to preserve existing demos/headless behavior (`view-demo` stays read-only). Existing
run-wiring implementation tests that asserted caret output synchronously after `app.run()` are
updated to await startup settlement after intentional startup gating. `view/types.ts` and the
package barrels do not need edits for new interface members. The browser `@jsvision/web` host
remains a separate serialization owner and is explicitly out of scope.

### Confirmed resolutions

The user reviewed the complete register and accepted all proposed resolutions on 2026-12-17. The
Zero-Ambiguity Gate is open for plan authoring. Preflight iteration 2 on 2026-12-17 refined the
baseline-commit, lifecycle-control, serializer-cache, startup-gating, and verification contracts;
the delegated decisions and evidence are recorded in `00-preflight-report.md`.

### AR-07 — runtime startup probe and pending-flush refinement

- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal lifecycle/performance mechanism within RD-01; no product or public API change
- **Objective:** Avoid repeated full-frame serialization during the startup probe window while keeping one full adapted first paint and consistent pending output semantics
- **Decision:** Enable host-managed consumption after `host.start()` resolves, before startup sync/paint; pre-start paints stay standalone diffs and gated. Dirty flush replaces pending paint output (including empty); no-op flush preserves it; consume/serialize commit only non-empty; unmount clears pending bytes
- **Evidence:** Phase 2 performance/correctness review; `run.ts` startup path, `render-root.ts` baseline/pending state
- **Rejected alternatives:** Enabling host-managed mode before startup (probe-window full serializations); accumulating stale pending output across dirty flushes
- **Strongest counterargument:** Two mode transitions at startup add a boundary to reason about; explicit invalidation at enable and gated callbacks keep the first host-visible frame authoritative
- **Confidence:** High
- **Hardening:** In-context review plus phase 2 findings; no reserved authority affected
- **Policy version:** 1
- **Root invocation ID:** `exec-plan-render-pipeline-20261217-01`
- **Reopen triggers:** Startup begins painting before `host.start()` resolves or host-managed mode becomes public
