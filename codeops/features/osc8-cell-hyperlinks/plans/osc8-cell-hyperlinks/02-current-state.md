# Current State: OSC 8 Cell Hyperlinks

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `5f1862cac`
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- **Cell & style model:** `packages/core/src/engine/render/types.ts:43-70` defines `Style { fg, bg, attrs? }`
  and `Cell { char, fg, bg, attrs, width }`. Cells carry glyph/color/attribute/width metadata only;
  there is no link field.
- **Raw OSC helper:** `packages/core/src/engine/render/osc.ts:37-41` exposes `hyperlink(text, url, caps)`,
  which sanitizes text and URL with `sanitize()` and returns an OSC 8 frame when `caps.osc.hyperlink8`
  is true, otherwise sanitized text. It is a standalone string helper and is not connected to cells.
- **Screen buffer:** `packages/core/src/engine/render/buffer.ts` is a 2-D `Cell` grid with width-aware
  `set`, `text`, `fillRect`, `box`, `writeChrome`, `shadow`, `copyFrom`, and `clone`. Writes route
  strings through `sanitize()`; `blank`/`clearOrphan` repair wide-glyph halves by clearing glyph/width;
  there is no link clearing or copying logic.
- **Serializer:** `packages/core/src/engine/render/serialize.ts:45-51` compares cells for damage using
  `char/fg/bg/attrs/width` and merges runs with equal `fg/bg/attrs`; `serialize()` emits cursor moves,
  SGR runs, glyphs, and `SGR_RESET`, wrapped in sync markers when `caps.sync2026` is true. A special
  continuation branch (`serialize.ts:104-118`) re-emits an unchanged wide lead with a changed
  continuation's style. No OSC 8 transitions are emitted.
- **UI draw context:** `packages/ui/src/view/draw-context.ts` builds clipped view-local `DrawContext`
  writers over `ScreenBuffer`; masked dirty replay (`maskedWriteKnown`, `writeMaskedCell`,
  `clearOrphanMasked`) mirrors buffer writes with a write mask. `Style` fields are copied into cells
  here, so any new style field must be propagated in both masked and unmasked paths.
- **Surface:** `packages/ui/src/surface/surface.ts` wraps a `ScreenBuffer`; `at()` returns a frozen
  cell copy, `resize()` rebuilds a buffer by re-emitting visible cells, and `getDrawContext()` wraps
  text/fill/box/shadow writers to bump the reactive version.
- **Capabilities:** `caps.osc.hyperlink8` already exists in `packages/core/src/engine/capability/profile.ts:55`
  and terminal table entries; the serializer currently ignores it.
- **Sanitization:** `packages/core/src/engine/safety/sanitize.ts:35` strips ESC/BEL/C0/C1 controls but
  deliberately preserves tab and newline. It does not validate URL schemes or whitespace.
- **Showcase/docs:** Kitchen-sink stories live under `packages/examples/kitchen-sink/stories/` and are
  registered in `index.ts`; the smoke test mounts every story. Docs-site guides include
  `text-unicode-and-cells.md` (course with required sections/snippets and two live labs),
  `terminal-capabilities.md`, and `untrusted-text.md`; generated API references live under
  `tools/jsvision-skill/references/api/` and `packages/docs-site/api/`.

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/render/types.ts` | `Style`/`Cell` interfaces | Add optional `link?: string` with JSDoc |
| `packages/core/src/engine/render/osc.ts` | OSC helpers | Add `sanitizeHyperlinkUrl`; use it in `hyperlink()` |
| `packages/core/src/engine/render/buffer.ts` | Cell writes/diff source | Set/clear/sanitize links; wide share; clone/copy; shadow colors-only |
| `packages/core/src/engine/render/serialize.ts` | Damage-diff serializer | Link-aware equality/runs; gated OSC 8 open/close; wide branch |
| `packages/core/src/engine/render/index.ts`, `engine/index.ts` | Public barrels | Export `sanitizeHyperlinkUrl` |
| `packages/ui/src/view/draw-context.ts` | Clipped/masked paint facade | Propagate link in masked writes; clear on orphan repair; docs |
| `packages/ui/src/view/types.ts` | `DrawContext` contract docs | Document `Style.link` usage on `text`/draw facade |
| `packages/ui/src/surface/surface.ts` | Offscreen buffer facade | Preserve link in `at`, `resize`, writes |
| `packages/examples/kitchen-sink/stories/hyperlinks.story.ts` (new), `index.ts` | Showcase | Add and register linked-spans story |
| `packages/docs-site/guide/{text-unicode-and-cells,terminal-capabilities,untrusted-text}.md`, `CHANGELOG.md` | User docs | Document cell links, gating, sanitization, changelog entry |
| `tools/jsvision-skill/references/api/`, `packages/docs-site/api/` (generated) | Public API surfaces | Regenerate after exports/JSDoc changes |

### Code Analysis

`serialize()` currently groups changed cells purely by style equality and emits each glyph run with
`cursorTo`, SGR, glyphs, and `SGR_RESET`. `caps.osc.hyperlink8` exists but only `hyperlink()` reads it;
there is no transition model for OSC 8 open/close, so adding link metadata requires:
- link-aware damage equality and run boundaries;
- explicit OSC 8 open before a linked run and close before `SGR_RESET`/next run/end of output;
- honoring the capability flag without changing layout or link-free output;
- a shared URL validator because `sanitize()` preserves tab/newline and accepts any scheme.
`DrawContext`'s masked writes bypass `ScreenBuffer.set`, and `Surface.resize()` re-emits cells through
`next.set(x, y, c.char, { fg, bg, attrs })`; both would silently drop links unless updated together.

## File-size verdicts

None — all touched existing files are under the project size thresholds (`source` 700 lines; test 300
lines) per planning-time measurement: `types.ts` 70, `osc.ts` 118, `buffer.ts` 538, `serialize.ts` 171,
`render/index.ts` 31, `engine/index.ts` 199, `draw-context.ts` 605, `view/types.ts` 228,
`surface.ts` 240, kitchen-sink `stories/index.ts` 119. Docs files are excluded; new test/source files
are designed under the thresholds.

## Gaps Identified

### Gap 1: Cells cannot carry hyperlink metadata
**Current Behavior:** `Cell`/`Style` have no link field; `ScreenBuffer` text writes discard link intent.
**Required Behavior:** Additive optional `link` on `Cell` and `Style`, sanitized at write time and
propagated through buffer, DrawContext/masked replay, and Surface lifecycle paths. *(AR-02, AR-05)*
**Fix Required:** Core type/buffer changes, UI DrawContext/Surface propagation, tests.

### Gap 2: Serializer cannot emit safe OSC 8 runs
**Current Behavior:** `serialize()` ignores links and `caps.osc.hyperlink8`; no link changes are
damage; no OSC 8 sequences or close transitions.
**Required Behavior:** Link-aware diff/runs, gated OSC 8 open/close transitions, wide-cell and sync
correctness, unchanged output for link-free cells, and plain-text degradation. *(AR-04)*
**Fix Required:** Serializer update and core/UI spec+impl tests.

### Gap 3: URL validation gap for cell links
**Current Behavior:** `sanitize()` strips terminal controls but keeps tab/newline and accepts any
scheme; `hyperlink()` emits raw sanitized URL payloads.
**Required Behavior:** Reusable allowlisted URL validation/sanitization used by `hyperlink()` and
cell writes/emission; invalid/non-string values drop the link safely. *(AR-03)*
**Fix Required:** Add `sanitizeHyperlinkUrl`, wire it into `hyperlink()` and buffer/serializer.

### Gap 4: No showcase or docs guidance
**Current Behavior:** No kitchen-sink story or docs-site guide section demonstrates cell links.
**Required Behavior:** Registered `foundations/hyperlinks` story with focused spec, guide updates,
changelog, and regenerated API/skill surfaces. *(AR-06, AR-08)*
**Fix Required:** Story/index/spec, docs guides/tests, generated surfaces.

## Dependencies

### Internal Dependencies

- Existing `sanitize()` safety boundary (`packages/core/src/engine/safety/sanitize.ts`).
- Existing `caps.osc.hyperlink8` capability model.
- Existing `ScreenBuffer`/`serialize`/`DrawContext`/`Surface` paths and kitchen-sink story registry.

### External Dependencies

- None new; Node ≥22 ESM, TypeScript strict NodeNext, zero runtime dependencies. URL validation uses
  the built-in WHATWG `URL` class.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Link state leaks across runs/frames | Medium | High | Per-run OSC open/close before SGR reset; specs for changes, removal, wide/sync/frame end |
| Existing link-free output changes | Medium | High | Guard serializer branches; assert exact link-free bytes/run behavior in specs |
| Masked dirty replay drops links | Medium | Medium | Update `writeMaskedCell`/orphan repair; add UI masked replay and real RenderRoot tests |
| Hostile URL injects OSC/control bytes | Low | High | Shared sanitizer+allowlist at write/emit boundaries; hostile URL tests through buffer/UI/serializer |
| Surface resize/at loses link metadata | Medium | Medium | Preserve link in `at`/`resize`; add Surface spec/impl coverage |
| Docs guide contract breakage | Low | Medium | Keep existing required sections/labs; add concise section and run focused guide tests |
