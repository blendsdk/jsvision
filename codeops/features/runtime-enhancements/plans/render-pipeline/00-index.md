# Render Pipeline Performance Implementation Plan

> **Feature**: Single-owner frame serialization, reusable snapshots, no-op frame skipping, and serializer hot-path optimization for `@jsvision/core` + `@jsvision/ui`
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: runtime-enhancements/RD-01
> **CodeOps Artifact Schema**: 1

## Overview

The UI application currently serializes and snapshots the same frame twice: `RenderRoot.flush()`
clones the live buffer and serializes it, then `Host.render()` serializes the buffer again and
clones it again. Width adaptation also leaves `RenderRoot.serialize()` using non-adapted caps.
This plan gives `RenderRoot` single ownership of UI frame bytes and the committed baseline, adds
an additive `Host.renderSerialized` path for `Application.run()`, reuses snapshot buffers without
allocating cells, skips composition/serialization on no-op flushes, removes serializer/text
hot-path allocations while keeping changed-frame bytes identical, and synchronizes startup caps
and first-paint delivery. *(AR-01–AR-06)*

Standalone `RenderRoot` keeps its per-flush baseline commit compatibility (so existing demos and
headless flows still receive the minimal diff for the next change). `runApplication` enables a
package-internal **host-managed consumption mode** on its render root (which invalidates the
baseline on enable/mount/unmount/start): in that mode the committed baseline advances only after
non-empty paint bytes are consumed through package-internal `peekPaintBytes(root)` (non-committing
read) followed by `consumePaintBytes(root)` after the host accepts the write, never in the middle
of a multi-flush paint such as `EventLoop.resize()`. Composition continues during startup while
host consumption/writes are gated; dropped startup frames stay unconsumed and the explicit startup
`setCaps`/`resetFrame`/full flush supersedes them with effective caps. `event-loop.ts` is not
modified and its public API is unchanged. *(AR-03, AR-05)*

**Out of scope note:** the browser `@jsvision/web` `mountApp`/`BrowserHost` path keeps its own
host serialization and per-frame snapshot behavior. RD-01 targets the native `Application.run()`
path; the browser host is intentionally not changed by this plan.

## Minimum-Sufficient Baseline

**Original goal:** Remove duplicate per-frame work and hot-path allocations without changing
visual output or breaking standalone host/render-root consumers.
**Smallest viable design:** Reuse existing `RenderRoot`, `Host`, `ScreenBuffer`, and `serialize`
seams; add small additive methods and internal allocation-free access; keep existing tests and
perf budgets as the contract.
**Excluded machinery:** No new packages, dependencies, perf harness, renderer rewrite,
occluded-region damage tracking, or `event-loop.ts` change.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 4 candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: RD-01, current render pipeline source

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | RD-01 scope, no extra features | None | AR-01 | Excludes occluded-window damage tracking, docs-site redesign, and `@jsvision/web` host changes | High |
| C2 | Behavior and edges | No-op flush, caps adaptation, first paint, resume, mixed render APIs, multi-flush resize | None | AR-03, AR-05 | Baseline commit boundary and trusted-bytes contract explicit | High |
| C3 | Technical and data | Snapshot reuse, row access, collision-free style cache, sanitizer fast path | None | AR-02, AR-04 | Bytes-preserving optimizations only | High |
| C4 | Risk and stakeholders | Public API compatibility, perf regression, tests, docs | None | AR-06 | Existing `host.render`/`clone`/`rows` remain compatible; interface-implementer impact documented | High |

**Source note:** inline coverage review of RD-01 technical design, refreshed during preflight
iteration 2.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Zero-Ambiguity Gate decisions (audit trail) |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Delta view of the owning RD |
| 02 | [Current State](02-current-state.md) | Grounded analysis of the current pipeline |
| 03-01 | [Core Frame & Host Seam](03-01-core-frame-host.md) | Buffer snapshot, serializer hot path, host serialized output |
| 03-02 | [UI RenderRoot & Run Integration](03-02-ui-render-root-run.md) | RenderRoot lifecycle, deferred baseline commit, no-op skip, caps sync, app run wiring |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases, mechanism oracles, and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered task checklist |

## Quick Reference

```ts
// Application.run() path (internal wiring; enableHostFrameConsumption/peekPaintBytes/consumePaintBytes are package-internal):
await host.start();                     // pre-start paints stay gated in standalone diff mode
enableHostFrameConsumption(renderRoot); // host-managed mode; invalidates committed baseline
renderRoot.setCaps(host.effectiveCaps); // state mark only; no scheduling
renderRoot.resetFrame();                // baseline invalid + full-frame flag; no scheduling
renderRoot.flush();
const bytes = peekPaintBytes(renderRoot); // no flush/commit
host.renderSerialized(renderRoot.buffer(), bytes);
consumePaintBytes(renderRoot);           // commit/clear only after host accepted the write

// Later paints: onFrame peeks bytes (empty => hold no frame); onCaret writes via renderSerialized,
// then consumes/commits. No-op consumption returns '' without copyFrom/commit.

// Standalone core host path remains diff-based:
host.render(buffer, trailer);

// Reusable committed baseline:
previous.copyFrom(current);
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Serializer/baseline owner | `RenderRoot` owns UI diff bytes; standalone mode commits the baseline per dirty flush, while `runApplication` enables host-managed mode where baseline commits only after non-empty bytes are accepted (`peekPaintBytes` then `consumePaintBytes`, or non-empty public `serialize()`); `Host.renderSerialized` writes them; `Host.render` stays diff-based |
| Snapshot strategy | Reusable committed `previousFrame` buffers + `copyFrom`; allocate on first commit/resize; `clone()` allocates each cell once; in host-managed mode the baseline does not advance between flushes of one paint |
| No-op flush | Skips compose/snapshot/serialize and `copyFrom`/baseline commit, sets `lastFrame=''`; host-managed unconsumed paint bytes stay available to `peekPaintBytes`/`consumePaintBytes`; callbacks still fire; empty consumption returns `''` without commit |
| Lifecycle controls | `setCaps` uses structural profile equality, updates caps, invalidates baseline and marks full recompose; `resetFrame` only invalidates baseline/full-frame flag; both are non-scheduling state marks |
| Startup caps | `runApplication` enables host-managed consumption and gates callbacks until startup sync, resets baseline, sends one full first frame through `renderSerialized`, consumes internal paint bytes, and initializes the caret |
| Serializer compatibility | Changed-frame bytes unchanged (exact pre-change fixtures); per-call collision-free default style cache; custom encoder bypasses cache; public `rows()` behavior unchanged |
| Multi-flush paints | `EventLoop.resize()` keeps its two-flush flow untouched; in host-managed mode both flushes serialize against the last consumed frame and the final full frame is what `onFrame`/`onCaret` peeks and commits only after the host accepts it; no-op second flush preserves pending bytes |
| Compatibility note | New methods are additive for API consumers; adding required members to exported `Host`/`RenderRoot` interfaces is source-breaking for external interface implementers and is documented in CHANGELOG |

## Specialist Agents

**None** — the capability-gap check found no recurring specialist gap: this is an internal render
pipeline optimization with existing core/UI test suites and reviewers. Detection evidence:
`packages/core/src/engine/render/` and `packages/ui/src/view/render-root.ts` are covered by
existing unit/perf/host tests; no new external protocol or framework is involved.

## Related Files

- `packages/core/src/engine/render/buffer.ts`
- `packages/core/src/engine/render/serialize.ts`
- `packages/core/src/engine/color/encode.ts`
- `packages/core/src/engine/safety/sanitize.ts`
- `packages/core/src/engine/host/host.ts`, `host/types.ts`, `host/restore.ts`, `host/signals.ts`
- `packages/ui/src/view/render-root.ts`, `app/run.ts`
- `packages/ui/src/event/event-loop.ts` (read-only dependency; not modified)
- `packages/core/test/render-pipeline.spec.test.ts`, `.impl.test.ts` (new; exact byte fixtures included)
- `packages/ui/test/render-pipeline.spec.test.ts`, `.impl.test.ts` (new)
- `packages/ui/test/controls.caret.impl.test.ts` (startup-settlement timing update only)
- `packages/docs-site/guide/testing-headlessly.md`, `packages/docs-site/reference/architecture/system-overview.md`
- `CHANGELOG.md`, `tools/jsvision-skill/references/api/` (generated by `yarn skill:api`)
- `packages/docs-site/api/` and generated sidebar (by `yarn docs:api`)
