# UI & Showcase Hyperlinks: OSC 8 Cell Hyperlinks

> **Document**: 03-02-ui-hyperlinks.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Expose cell links to views through the existing `DrawContext` style-bearing writers, keep link
metadata consistent through masked dirty replay and `Surface` operations, and add a polished
kitchen-sink showcase that demonstrates linked spans and capability degradation. *(AR-02, AR-05, AR-06)*

## Architecture

### Current Architecture

- `DrawContext.text`/`fillRect`/`fill`/`box`/`shadow` accept `Style`; `buildDrawContext` converts
  styles into cells directly through `ScreenBuffer.set` or masked custom writers.
- `writeMaskedCell` overwrites `char/fg/bg/attrs/width`; `clearOrphanMasked` blanks partner cells
  by mutating `char`/`width` only. Neither currently knows about `link`.
- `Surface.resize` re-emits visible cells through `next.set(x, y, c.char, { fg, bg, attrs })`;
  `Surface.at` returns a frozen cell copy without link; `getDrawContext` wraps writers for version
  bumps.
- Kitchen-sink stories draw custom views (`View.draw(ctx)`) and are aggregated in `stories/index.ts`;
  the smoke test mounts every story headlessly at 72×16 under deterministic caps.

### Proposed Changes

1. Update `DrawContext` masked/unmasked write paths to sanitize/apply `Style.link`, clear links on
   blank/orphan repairs, and propagate links through all style-bearing writers. Update JSDoc on
   `DrawContext`/`Style` usage.
2. Update `Surface.at` and `Surface.resize` to expose/preserve link metadata; ensure `Surface.set`
   and `Surface.getDrawContext` writers pass `Style.link` through.
3. Add `packages/examples/kitchen-sink/stories/hyperlinks.story.ts` and register it as
   `foundations/hyperlinks` in `stories/index.ts`; provide focused spec coverage.

## Implementation Details

### DrawContext and masked writes

- `writeMaskedCell(cell, char, style, width)` sets `cell.link = sanitizeHyperlinkUrl(style.link)`.
- `clearOrphanMasked` clears `link` on the blanked partner cell alongside `char`/`width`.
- `maskedWriteKnown`/`maskedSet` pass style through to `writeMaskedCell` in every branch (normal,
  wide lead/continuation, last-column clip-to-space, control-to-space).
- `putGlyph`/unmasked writes route through `ScreenBuffer.set` which sanitizes and stores links.
- `text` and `fillRect`/`fill`/`box` continue accepting `Style`; adding `link` to a style object
  attaches it to the written span without changing geometry or clipping. `shadow` stays colors-only
  and preserves existing cell links. `box` title/border style links apply consistently with buffer
  `box` behavior.
- `DrawContext` contract docs (`packages/ui/src/view/types.ts`) document using
  `{ ...ctx.color('staticText'), link: 'https://example.com' }` with existing `text`/draw writers;
  add mention on `text` and `Style` JSDoc. *(AR-02, AR-05)*

### Surface preservation

- `Surface.at(x, y)` returns a frozen copy including `link` when present (or `link: c.link`).
- `Surface.resize` re-emits visible cells with `{ fg, bg, attrs, link: c.link }`; wide lead
  re-emission recreates continuation with the same link; dropped rows/columns discard links.
- `Surface.clear`/full fills use `ScreenBuffer.fillRect`, which clears links when style has none.
- `Surface.getDrawContext` wrapped writers already forward the style object; verify link flows
  through `text`/`fillRect`/`fill`/`box` and bumps version. *(AR-05)*

### Kitchen-sink story

Create `packages/examples/kitchen-sink/stories/hyperlinks.story.ts`:

- `id: 'foundations/hyperlinks'`, `category: 'Foundations'`, `title: 'Hyperlinks'`, concise blurb
  describing OSC 8 cell links and capability-gated plain-text fallback.
- `build(ctx)` returns a `Group` sized to `ctx.width × ctx.height` with a custom `View` that draws:
  - a heading and two linked spans with different URLs via `ctx.text(..., { ...ctx.color(...), link })`;
  - an unlinked span showing normal layout next to linked spans;
  - a visible capability/status line that reflects `ctx.caps.osc.hyperlink8` (`OSC 8 links:
    supported` vs `plain-text fallback (no OSC 8)`) and a short instruction hint
    (`Click linked labels in terminals that support OSC 8.`).
- Keep all text within `ctx.width`, no clipped text, no external/network access; story builds and
  paints headlessly under both supported and unsupported caps.
- Register in `stories/index.ts` near other Foundations entries. Focused spec verifies registration,
  metadata, painted text, linked cell metadata, OSC 8 gating, and identical layout under unsupported
  caps. *(AR-06)*

## Code Examples

```ts
// Custom view draw:
class DocsLink extends View {
  override draw(ctx: DrawContext): void {
    const base = ctx.color('staticText');
    ctx.text(0, 0, 'JSVision docs', { ...base, link: 'https://example.com/docs' });
  }
}
```

```ts
import { Surface } from '@jsvision/ui';

const surface = new Surface({ size: { x: 20, y: 2 } });
const ctx = surface.getDrawContext();
ctx.text(0, 0, 'Linked', { fg: 'brightBlue', bg: 'default', link: 'https://example.com' });
surface.at(0, 0)?.link; // 'https://example.com'
surface.resize({ x: 30, y: 3 });
surface.at(0, 0)?.link; // preserved across resize
```

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Invalid/hostile `link` in DrawContext/Surface style | Sanitized at write; invalid drops link; cell text still paints | AR-03, AR-05 |
| Masked dirty replay overwrites linked cell with plain style | `writeMaskedCell` sets `link: undefined`, clearing stale link | AR-05 |
| Wide/orphan repair in masked/unmasked path | Clears link on blanked partner; wide lead/continuation share link | AR-05 |
| Surface resize/at | Preserves link for retained cells and exposes it in frozen copy; dropped cells lose it | AR-05 |
| Unsupported terminal caps | Story still paints with identical layout; serialized output contains no OSC 8 frames | AR-04, AR-06 |

> **Traceability:** Every error-handling strategy and design choice references its Ambiguity Register entry. See `00-ambiguity-register.md`.

## Testing Requirements

- UI spec tests for DrawContext linked text/fill/box/clip/wide, masked dirty replay link writes and
  clears, RenderRoot OSC 8 gating and damage on link changes, Surface at/resize/clear link behavior,
  and hostile link sanitization (ST-9–ST-12).
- Example story spec tests for registration, metadata, linked cells, serialization gating, and
  layout parity (ST-13).
- Existing UI DrawContext/RenderRoot/Surface suites remain green.
