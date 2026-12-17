# Core Cell Hyperlinks & OSC 8 Serializer: OSC 8 Cell Hyperlinks

> **Document**: 03-01-core-hyperlinks.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Add additive link metadata to core cell/style types, one shared URL sanitizer/validator, link-aware
`ScreenBuffer` writes and lifecycle operations, and capability-gated OSC 8 run emission in
`serialize()`. Existing link-free serialized bytes and behavior remain unchanged. *(AR-02–AR-05)*

## Architecture

### Current Architecture

- `Style`/`Cell` live in `packages/core/src/engine/render/types.ts`.
- `ScreenBuffer` in `render/buffer.ts` owns writes, blanks/orphan repair, `shadow`, `rows`,
  `copyFrom`, and `clone`.
- `serialize()` in `render/serialize.ts` compares cells and merges style runs; `SGR_RESET` follows
  each run; sync markers wrap non-empty output.
- `osc.ts` contains the raw `hyperlink()` helper; `sanitize()` strips control bytes but preserves
  tab/newline and does not validate URLs.

### Proposed Changes

1. Extend `Cell` and `Style` with optional `link?: string`.
2. Add `sanitizeHyperlinkUrl(url: unknown): string | undefined` in `render/osc.ts`; export it from
   `render/index.ts` and `engine/index.ts`; route `hyperlink()` through it.
3. Update `ScreenBuffer` writes and lifecycle paths to apply/clear/sanitize links and share them
   across wide lead/continuation cells.
4. Update `serialize()` to include link in damage equality and run grouping, emit OSC 8 open/close
   around linked runs only when `caps.osc.hyperlink8` is true, and preserve link-free output bytes.

## Implementation Details

### New Types/Interfaces

```ts
export interface Style {
  readonly fg: Color;
  readonly bg: Color;
  readonly attrs?: AttrMask;
  /** Optional OSC 8 target URL; sanitized/validated at writes; invalid or empty means no link. */
  readonly link?: string;
}

export interface Cell {
  char: string;
  fg: Color;
  bg: Color;
  attrs: AttrMask;
  width: 0 | 1 | 2;
  /** Optional sanitized OSC 8 target URL; absent/undefined means no link. */
  link?: string;
}
```

`link` is optional and additive; existing style literals and cell-construction sites remain valid.
A cell's stored `link` is always present only as a sanitized string or `undefined`. *(AR-02, AR-05)*

### URL validation/sanitization

`sanitizeHyperlinkUrl(url: unknown): string | undefined`:

- Returns `undefined` for non-string or empty input.
- Applies `sanitize(url)` (strips ESC/BEL/C0/C1), trims outer whitespace, rejects if the result is
  empty or still contains any whitespace/control code point (`\s`, C0/C1/DEL).
- Requires an absolute URL with an allowlisted scheme (`http:`, `https:`, `mailto:`, case-insensitive)
  and validates it with the built-in WHATWG `URL` parser.
- Returns the cleaned original string (not a normalized `URL.href`) so valid existing `hyperlink()`
  output stays byte-compatible; returns `undefined` otherwise.
- `hyperlink(text, url, caps)` sanitizes text; if `!caps.osc.hyperlink8` or the URL is invalid,
  returns the sanitized text as plain text; otherwise wraps it in
  `\x1b]8;;<url>\x1b\\<text>\x1b]8;;\x1b\\`. *(AR-03)*
- Public JSDoc plus `@example` on `sanitizeHyperlinkUrl`; existing `hyperlink` JSDoc updated to note
  allowlist/invalid fallback.

### Buffer link lifecycle

- `write(cell, char, style, width, link)` stores the sanitized link (or `undefined`) on every write,
  so plain writes clear stale links.
- `blank(cell)` and both halves of orphan repair clear `link` (the blanked partner is no longer
  clickable); `clearOrphan` still preserves its existing glyph/width behavior.
- `set` applies sanitized link for its style; `text` applies it across written base cells and
  wide continuation cells; `appendCombining` composes marks without changing link.
- `fillRect`, `box`, and `writeChrome` pass through `set`/`write` so a style with `link` applies to
  written cells; box titles use the same style. Width-2 lead and continuation cells receive the same
  sanitized link.
- `shadow` changes colors only and leaves `link` (and glyph/width) unchanged.
- `copyFrom` copies `link` into target cells; `clone` copies `link`; `rows()` reflects stored links.
- Existing link-free writes set `link = undefined`, preserving all link-free bytes. *(AR-05)*

### Serializer contract

- `cellsEqual(a, b)` additionally requires `a.link === b.link` so link-only changes/removals are
  damage.
- Effective link helper:
  - if `!caps.osc.hyperlink8`, effective link is always `undefined`;
  - otherwise `sanitizeHyperlinkUrl(cell.link)` (defense in depth against direct cell mutation/invalid
    stored data).
- Run grouping requires equal `fg`/`bg`/`attrs` **and** equal effective link. Adjacent changed cells
  without links or with the same sanitized link coalesce into one run.
- For each linked run, emit in order: `cursorTo`, OSC 8 open (`\x1b]8;;<link>\x1b\\`), style SGR,
  glyphs, OSC 8 close (`\x1b]8;;\x1b\\`), `SGR_RESET`. For runs without an effective link, emit the
  existing sequence (`cursorTo`, SGR, glyphs, `SGR_RESET`) unchanged.
- Wide glyph continuation re-emission branch uses the changed continuation cell's style **and**
  effective link around the re-emitted lead glyph, followed by close (when linked) and `SGR_RESET`.
  When no link is effective, the branch matches existing output.
- Link changes/removals/out-of-order runs naturally end the prior run and close its link; unchanged
  cells still split runs; row boundaries close/reopen as needed; `SGR_RESET` follows close.
- `SYNC_BEGIN`/`SYNC_END` continue to wrap non-empty output outermost when `caps.sync2026` is true;
  all links are closed before `SYNC_END` and before function return when body is non-empty. Empty
  damage remains `''`.
- `caps.osc.hyperlink8=false` emits no OSC 8 sequences; cells render as plain text with identical
  cursor/glyph layout and existing link-free bytes. *(AR-04)*

## Code Examples

```ts
import { ScreenBuffer, serialize, resolveCapabilities } from '@jsvision/core';

const caps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { osc: { hyperlink8: true } },
}).profile;
const buf = new ScreenBuffer(12, 1, { fg: 'default', bg: 'default' });
buf.text(0, 0, 'Docs', { fg: 'brightBlue', bg: 'default', link: 'https://example.com' });
const linked = serialize(buf, null, { caps }); // OSC 8 open/close around "Docs"

const plainCaps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { osc: { hyperlink8: false } },
}).profile;
const plain = serialize(buf, null, { caps: plainCaps }); // "Docs" with no OSC 8
```

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Non-string/empty URL | `sanitizeHyperlinkUrl` returns `undefined`; cell stays/clears to plain text | AR-03 |
| Invalid scheme, whitespace, or malformed URL | Returns `undefined`; `hyperlink()` returns sanitized text; serializer emits no OSC 8 | AR-03, AR-04 |
| Hostile URL with ESC/BEL/C0/C1 | `sanitize` strips controls; any remaining whitespace/control or invalid URL drops link; double-sanitized at emit | AR-03 |
| Direct cell mutation with invalid link | Serializer re-sanitizes at emit and treats invalid as unlinked; never throws | AR-03, AR-04 |
| Plain write or orphan/blank repair over linked cell | Stored `link` cleared to `undefined` | AR-05 |
| Unsupported `caps.osc.hyperlink8` | No OSC 8 sequences; plain text layout unchanged | AR-04 |
| Changed continuation on wide glyph | Re-emit lead with continuation style/link and close link before reset | AR-04 |

> **Traceability:** Every error-handling strategy and design choice references its Ambiguity Register entry. See `00-ambiguity-register.md`.

## Testing Requirements

- Core spec tests for `sanitizeHyperlinkUrl`, `hyperlink()` invalid/valid behavior, `Cell`/`Style`
  link writes, link clearing/wide sharing/clone/copyFrom, serializer capability gating, run
  coalescing, transitions, sync wrapping, damage diffs, link removal/out-of-order runs, wide/emoji
  links, and link-free byte parity (ST-1–ST-8).
- Core implementation tests for direct cell mutation defense, mixed/newline/hostile links, no-link
  exact output parity, continuation-only link changes, link state reset on blank/orphan, empty link
  clearing, and serializer edge transitions (ST-8 details).
