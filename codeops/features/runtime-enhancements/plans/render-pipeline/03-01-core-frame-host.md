# Core Frame & Host Seam: Render Pipeline Performance

> **Document**: 03-01-core-frame-host.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Provide allocation-free snapshot reuse and row access, keep serializer output byte-identical while
caching default style encoding with a collision-free key and fast-pathing sanitize, and add an
additive host path that writes pre-serialized trusted bytes without re-diffing or cloning.
*(AR-01–AR-04)*

## Architecture

### Current Architecture

`ScreenBuffer.clone()` allocates a fresh buffer plus replacement cells; `rows()` allocates row
slices each serialize (row-array shallow copies whose cells are live references); `Host.render`
owns a private `prev` clone and serializes every call; `serialize` invokes `encodeStyle` per
styled run. *(AR-01)*

### Proposed Changes

- Add `ScreenBuffer.copyFrom(other)` and package-internal cell row access; make `clone()` fill
  copied cells in one pass without interim replacement objects. Public `rows()` keeps its existing
  row-array shallow-copy/live-`Cell`-reference behavior.
- Keep `serialize()` output byte-identical; use internal non-copying row access, a per-call
  collision-free default-encoder SGR cache, and preserve custom `encodeStyle` invocation per run.
- Add a `sanitize` fast path returning input unchanged when no control bytes exist.
- Add `Host.effectiveCaps` (deeply frozen adapted profile) and `Host.renderSerialized(buffer,
  bytes, trailer?)`; make `Host.render` reuse a persistent `prev` buffer via `copyFrom` when
  dimensions match.

## Implementation Details

### New Types/Interfaces

```ts
// Host interface additions (packages/core/src/engine/host/types.ts)
interface Host {
  readonly effectiveCaps: CapabilityProfile;
  renderSerialized(buffer: ScreenBuffer, bytes: string, trailer?: string): void;
}

// ScreenBuffer addition (packages/core/src/engine/render/buffer.ts)
class ScreenBuffer {
  copyFrom(other: ScreenBuffer): void;
}
```

- `copyFrom` requires equal dimensions (`other.width === this.width && other.height === this.height`).
  On mismatch throw `new TuiError(...)` with a stable message including both target and source
  dimensions (e.g., `ScreenBuffer.copyFrom requires equal dimensions (target WxH, source WxH)`)
  **before** mutating any target cell; document `@throws TuiError`. Copy primitive fields (`char`,
  `fg`, `bg`, `attrs`, `width`) into each existing target cell object so target cell identities are
  preserved. *(Plan AR-02, AR-03)*
- `Host.renderSerialized`: if not ready/streams missing, no-op like `render` without changing state;
  otherwise write `bytes + (trailer ?? '')` in one output write only when non-empty (trailer alone
  is allowed), then set `lastBuffer = buffer`, clear `prev = null` (diff baseline invalid) so a later
  `render()` performs a full repaint rather than diffing against stale state. State updates occur
  whenever ready even if the payload is empty. Document that **both `bytes` and `trailer` are
  trusted raw terminal output written verbatim without sanitization**, and that `buffer` must be the
  same frame `bytes` represents because resume repaints `lastBuffer` (a mismatched buffer would make
  resume show a different screen). *(Plan AR-02, AR-05)*
- `Host.effectiveCaps` returns the effective profile (width-probe/`JSVISION_ASCII` adapted) as a
  deeply frozen `CapabilityProfile`. Freeze adapted profiles when the host stores/updates them (or
  clone-and-freeze an unfrozen input at the host boundary); the getter and `RenderRoot.setCaps` must
  share an immutable profile so consumer mutation cannot silently diverge host and render-root
  output. *(Plan AR-02)*
- `Host.render(buffer, trailer?)` remains: serialize against `prev` with `effectiveCaps`, write,
  then update `prev` via reusable buffer + `copyFrom` when dimensions match (or allocate once on
  first/dimension change). `prev` must remain independent of caller buffers. *(Plan AR-03)*

### Serializer and sanitizer hot path

- Package-internal accessor (exported from `buffer.ts` module but not from the public barrel)
  returns the readonly cell array/row without copying; `serialize` iterates cells directly. Public
  `rows()` keeps its current row-array shallow-copy behavior with live cell references unchanged.
  *(Plan AR-04)*
- Default encoder cache: within one `serialize` call, key by a **collision-free** local key such as
  a nested `Map` keyed by `fg` → `bg` → `attrs`, or a length-prefixed tuple encoding. Do not use the
  public `styleKey` `${fg}|${bg}|${attrs}` string for caching because malformed `Color` strings may
  contain `|` and collide (e.g. `fg:'#a|#b', bg:'#ccc'` vs `fg:'#a', bg:'#b|#ccc'`), which would
  return a wrong SGR string and violate byte identity. Cache the default encoder only for the fixed
  caps captured by the call; when `options.encodeStyle` is supplied, call it for every run as today.
  *(Plan AR-04)*
- `encodeStyle`/`toRgb` behavior unchanged; avoid unnecessary intermediate arrays only where output
  is byte-identical (e.g., build the SGR parameter string without extra temporary arrays while
  preserving exact parameter order/bytes). `styleKey` remains an exported public helper with its
  existing format; do not modify it for this plan. *(Plan AR-04)*
- `sanitize(text)`: scan code units; if no ESC/C0 (other than tab/newline)/C1 code unit exists,
  return `text` unchanged; otherwise retain existing code-point-array removal semantics. Must
  preserve tab/newline handling and lone-surrogate behavior. *(Plan AR-04)*
- `clone()` keeps deep independence and all fields; allocate N cells once by filling constructed
  cells directly or an equivalent single-pass copy without interim replacement objects. *(Plan
  AR-03)*

## Code Examples

```ts
const previous = new ScreenBuffer(80, 24, { fg: 'default', bg: 'default' });
const current = previous.clone();
current.set(2, 1, 'X', { fg: 'red', bg: 'default' });
previous.copyFrom(current); // reuse existing cell objects, no per-frame cell allocation
```

```ts
// Trusted serialized frame write (bytes must be serializer output; buffer must represent the same frame)
await host.start();
const bytes = renderRoot.serialize();
host.renderSerialized(renderRoot.buffer(), bytes); // bytes + optional trailer written raw
```

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| `copyFrom` dimension mismatch | Throw `TuiError` with stable target/source dimensions in the message before mutating cells; target cell identities/content untouched | Plan AR-02 |
| `renderSerialized` before `start()`/after `stop()` | No-op like `render`; no write and no `lastBuffer`/baseline change | Plan AR-05 |
| `renderSerialized` empty bytes and no trailer | No output write; when ready still record `lastBuffer = buffer` and clear `prev` | Plan AR-05 |
| Caller passes untrusted `bytes`/`trailer` or mismatched `buffer` | Contract violation documented as trusted raw output and same-frame requirement; no sanitization/validation added | Plan AR-01, AR-05 |
| Mutating `host.effectiveCaps` | Frozen profile; mutation throws (strict) or has no effect (sloppy), never diverges host/render root | Plan AR-02 |
| Invalid color in cells | Existing `encodeStyle` crash-safe degradation unchanged; collision-free cache preserves byte output for malformed values | Plan AR-04 |
| Serializer equivalence regression | Exact pre-change byte fixtures fail; implementation corrected, never oracle | Plan AR-06 |

## Integration Points

- `Host.renderSerialized` is consumed by UI `runApplication`; standalone core callers can keep using
  `Host.render`.
- `RenderRoot` uses `copyFrom` for its committed previous baseline; standalone default mode commits
  per dirty flush, while `runApplication` enables package-internal host-managed consumption
  (`enableHostFrameConsumption`/`peekPaintBytes`/`consumePaintBytes`, see 03-02) where non-empty
  consumption after accepted host write commits the baseline.
- `ScreenBuffer` public docs/examples updated; no new barrel exports are required because
  `ScreenBuffer`, `Host`, `TuiError`, `CapabilityProfile` are already exported by
  `packages/core/src/engine/index.ts`. Public JSDoc lives in `buffer.ts`, `host.ts`, and
  `host/types.ts` (not a barrel edit).
- `@jsvision/web` browser host keeps its own serialization path and is out of this plan.

## Testing Requirements

Core `render-pipeline.spec.test.ts` covers exact pre-change byte fixtures (default/custom encoder,
full/partial, wide glyph/fallback, sync on/off, repeated styles, malformed `|` colors),
`copyFrom` identity/values and `TuiError` mismatch with unchanged target, `clone` independence,
sanitize fast-path equivalence, host `renderSerialized` trusted write/trailer/readiness/baseline
behavior, frozen `effectiveCaps` after width probe/`JSVISION_ASCII`, and `render` compatibility.
`render-pipeline.impl.test.ts` covers dimension mismatch details, single-cell changed output,
custom encoder call counts, default cache call counts/collision behavior, `rows()` not called by
serialize, hostile sanitize strings, mixed render/renderSerialized sequences, Host snapshot reuse
(`copyFrom`/zero steady-state `clone()`), and `rows()` retaining row-array shallow-copy/live-cell
behavior.
