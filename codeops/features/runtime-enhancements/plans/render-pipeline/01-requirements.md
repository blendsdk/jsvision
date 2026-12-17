# Requirements: Render Pipeline Performance

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [RD-01](../../requirements/RD-01-render-pipeline-performance.md) — the OWNING requirements doc
> **CodeOps Artifact Schema**: 1

## Scope of this plan (delta view)

### In this plan

- RD-01 R1.1–R1.8 — single serializer path with deferred baseline commit and internal paint-byte
  consumption, additive serialized host write, effective caps sync and startup gating, no-op flush
  skip, reusable snapshots, byte-preserving serializer/sanitize hot paths, and existing seam
  compatibility. *(Plan AR-01–AR-05)*
- RD-01 R1.9 — JSDoc/examples, named guide/reference updates, compatibility notes, and generated
  API/skill surfaces. *(Plan AR-01, AR-06)*

### Deferred / out of this plan

- No RD-01 requirements are deferred. RD-01 exclusions (occluded-window damage tracking, OSC 8
  cells, new perf harness, serializer format changes, `event-loop.ts` changes) remain out of scope.
- `@jsvision/web` browser `mountApp`/`BrowserHost` keeps its own host serialization and per-frame
  snapshot; RD-01 targets `Application.run()` on the native host. *(Plan AR-01)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| New public method/API names | `Host.renderSerialized`, `Host.effectiveCaps` (frozen profile), `RenderRoot.setCaps`, `RenderRoot.resetFrame`, `ScreenBuffer.copyFrom` (`TuiError` on dimension mismatch) | Plan AR-02 |
| Snapshot/no-op algorithm | Reusable committed `previousFrame`; `copyFrom` on baseline commit (allocate once on first/resize). Standalone default mode commits per dirty flush for legacy semantics; host-managed mode defers commit until non-empty bytes are consumed. `flush()` skips no-op work/commit and sets `lastFrame=''`; callbacks still fire; empty consumption returns `''` without `copyFrom` | Plan AR-03 |
| Baseline commit / multi-flush | Standalone mode commits per dirty flush; `runApplication` enables package-internal host-managed mode (invalidating baseline) where baseline advances only after non-empty bytes are accepted via `peekPaintBytes`/`consumePaintBytes` or non-empty `serialize()`; `EventLoop.resize()` two-flush flow stays relative to last consumed frame and final full frame reaches host | Plan AR-03, AR-05 |
| Lifecycle controls | `setCaps` structural equality, full recompose + baseline invalidation on change; `resetFrame` baseline invalid/full-frame only; both non-scheduling state marks | Plan AR-03 |
| Serializer hot-path policy | Package-internal row access, per-call collision-free default SGR cache, sanitize fast path; bytes identical including malformed colors | Plan AR-04 |
| Startup adaptation/frame delivery | Enable host-managed consumption (invalidate baseline); gate only host consumption/writes/caret while composition continues; set post-probe effective caps/reset baseline non-scheduling; explicit full first frame via `peekPaintBytes` + `host.renderSerialized` + `consumePaintBytes` after write; later `onFrame` peeks paint bytes (empty bytes hold no frame and send caret-only), never force-flushing `serialize()` | Plan AR-05 |
| Verification evidence | Existing specs/perf budgets stay green; exact pre-change byte fixtures; mechanism spies for serializer/rows/copyFrom/clone; explicit resize/no-op/startup tests; record before/after bench numbers with stated core-only bench scope | Plan AR-06 |
| Documentation & compatibility | Named docs/JSDoc updates, targeted docs-site tests, post-green API/skill regeneration; CHANGELOG notes trusted bytes+trailer/buffer contract and interface-implementer compatibility | Plan AR-01, AR-06 |

## Acceptance Criteria

1. Changed-frame output bytes match exact pre-change baseline fixtures (including malformed-color
   cases); standalone per-flush diff compatibility is preserved; no-op flush output is empty while
   callbacks fire, no `copyFrom`/baseline commit occurs, and unconsumed host paint bytes remain
   available to the package-internal consumer.
2. Application run frames use one serializer call per steady-state paint and zero steady-state
   `clone()`; startup first paint uses effective caps and a full frame; a resize emits the full
   new-dimension frame even when `EventLoop.resize()` performs two flushes or `onResize` runs; no-op
   ticks hold no frame and produce caret-only output.
3. `RenderRoot.setCaps()` with equal profile values is a no-op; a changed caps profile recomposes
   and emits full adapted output without requiring `resetFrame()`; `resetFrame()` forces a full
   repaint without reflow, recompose, or buffer reallocation; both are non-scheduling.
4. Existing standalone `Host.render`, `ScreenBuffer.rows()` behavior, `ScreenBuffer.clone`/`copyFrom`
   (`TuiError` mismatch), `RenderRoot.serialize`/`flush`, resize, and suspend/resume behavior remain
   compatible; `Host.effectiveCaps` is deeply frozen; `renderSerialized` trusted bytes+trailer and
   `lastBuffer` alignment are documented and tested.
5. New public APIs have complete JSDoc examples, named guides/reference/JSDoc are updated,
   generated docs/skill surfaces are regenerated after final green edits and checks pass, interface
   implementer compatibility and trusted-output contract are noted in CHANGELOG, focused package
   checks plus docs/skill checks and `yarn verify:local` pass, and pre/post bench evidence is recorded.
