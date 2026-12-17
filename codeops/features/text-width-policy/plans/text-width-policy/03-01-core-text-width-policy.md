# Core Text Width Policy & Bounded Cache: Text Width Policy

> **Document**: 03-01-core-text-width-policy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Core text and render helpers are the single source of width truth. This component adds the explicit
`TextWidthPolicy` vocabulary (`widthMode` + emoji policy), applies it in `charWidth` /
`graphemeWidth` / `stringWidth` / `ScreenBuffer`, validates runtime inputs, and adds two bounded
deterministic caches (segmentation and per-policy measurement). Existing `WidthMode` arguments and
default results remain compatible. *(AR-02–AR-06)*

## Architecture

### Current Architecture

- `packages/core/src/engine/render/width.ts` owns `WidthMode`, range search, and `charWidth`.
- `packages/core/src/engine/text/width.ts` owns `graphemeWidth`/`stringWidth`; it currently always
  forces emoji-presentation clusters to width 2 and segments every non-ASCII `stringWidth` call.
- `packages/core/src/engine/text/segment.ts` owns the shared `Intl.Segmenter` and boundary helpers;
  every call segments fresh.
- `packages/core/src/engine/render/buffer.ts` owns `ScreenBuffer` with one `activeWidthMode`
  field; all geometry/text writes use that mode or a per-call width-mode override.

### Proposed Changes

1. Define policy types and a total normalizer in `render/width.ts` (single source of width truth).
2. Make `charWidth`/`graphemeWidth`/`stringWidth` accept a legacy `WidthMode` or `TextWidthPolicy`
   and implement emoji-presentation width 1 vs 2 without changing CJK/ambiguous/zero-width rules.
3. Add bounded LRU caches in `segment.ts` and `width.ts` with primitive-string validation and
   internal test reset helpers.
4. Store a normalized policy on `ScreenBuffer`, add `setTextWidthPolicy`, accept policy overrides
   in `set`/`text`, and keep single-cell chrome and clone/copy semantics explicit.
5. Export the new types/resolver from the core barrel with complete JSDoc and `@example`s.

## Implementation Details

### New Types/Interfaces

```ts
export type EmojiWidthMode = 'narrow' | 'wide' | 'unknown';

export interface TextWidthPolicy {
  /** Width-resolution mode for East-Asian Ambiguous code points; defaults to `'wcwidth'`. */
  readonly widthMode?: WidthMode;
  /** Emoji-presentation width policy; defaults to `'unknown'` (wide-compatible, 2 cells). */
  readonly emoji?: EmojiWidthMode;
}

export interface ResolvedTextWidthPolicy {
  readonly widthMode: WidthMode;
  readonly emoji: EmojiWidthMode;
}
```

`UnicodeCaps` (`widthMode` + `emoji`) is structurally assignable to `TextWidthPolicy`, so
`caps.unicode` can be passed directly to helpers.

### Normalization and validation

`resolveTextWidthPolicy(policy?: WidthMode | TextWidthPolicy): ResolvedTextWidthPolicy`:

- `undefined`/`null`/non-string/non-object → `{ widthMode: 'wcwidth', emoji: 'unknown' }`.
- String: `'ambiguous-wide'` → `{ widthMode: 'ambiguous-wide', emoji: 'unknown' }`; any other string
  (including `'wcwidth'` and invalid runtime strings) → `{ widthMode: 'wcwidth', emoji: 'unknown' }`.
- Object: read `widthMode` (only `'ambiguous-wide'` widens; other values → `'wcwidth'`) and `emoji`
  (only `'narrow'`/`'wide'` are kept; other values → `'unknown'`). Returns a fresh/resolved object;
  never stores caller references in caches.
- Policy normalization never throws; it is total over arbitrary runtime inputs. *(AR-04, AR-05)*
- Public text helpers validate that `text` is a primitive string and throw
  `TypeError('<name> expects a primitive string')` before cache access/segmentation. `charWidth`
  keeps its numeric codepoint contract (`NaN`/out-of-range values follow existing range behavior).

### Width helpers

- `charWidth(codepoint, policy?: WidthMode | TextWidthPolicy): 0 | 1 | 2`
  - Normalize policy.
  - C0/C1 controls and `ZERO_WIDTH_RANGES` → 0.
  - Under `emoji: 'narrow'`, code points in `EMOJI_PRESENTATION_RANGES` and the emoji modifier
    range `U+1F3FB..U+1F3FF` → 1.
  - `WIDE_RANGES` → 2; `'ambiguous-wide'` + `AMBIGUOUS_RANGES` → 2; otherwise 1.
- `graphemeWidth(cluster, policy?: WidthMode | TextWidthPolicy): 0 | 1 | 2`
  - Empty string → 0; validate primitive string.
  - Fast path single BMP code unit: printable ASCII → 1; emoji presentation range → 1 under
    narrow, 2 otherwise; else `charWidth(cp, policy)`.
  - General cluster: iterate code points, track visible width via `charWidth(cp, policy)`, emoji
    presentation flag (`ZWJ`, `VS16`, keycap, `EMOJI_PRESENTATION_RANGES`), and regional-indicator
    count. No visible code points → 0. If emoji presentation or regional pair: under narrow return
    `maxWidth === 2 ? 2 : 1` (so CJK + VS16 stays 2, pure emoji cluster becomes 1); otherwise return
    2. Otherwise return `maxWidth === 2 ? 2 : 1`. *(AR-03)*
- `stringWidth(text, policy?: WidthMode | TextWidthPolicy): number`
  - Validate primitive string.
  - Empty → 0; printable-ASCII scan fast path returns `text.length` without caching/policy work.
  - Non-ASCII: normalize policy, look up bounded measurement cache by `(text, normalized policy key)`;
    compute by iterating cached segments and summing internal policy-aware cluster width; store when
    `text.length <= 1024`, else compute uncached. Results must equal uncached computation exactly.
    *(AR-04)*

### Bounded caches

- **Segmentation cache** (`text/segment.ts`), package-private:
  - Key: non-ASCII primitive string; max entries 256; max cached text length 1024 UTF-16 code units.
  - Value: frozen array of frozen `{ index, segment }` entries from the shared `Intl.Segmenter`.
  - Deterministic LRU via `Map` delete/reinsert on hit and oldest-key deletion on overflow; overlong
    strings segment directly without retention; printable ASCII keeps its lazy fast path.
  - `graphemeSegments` yields cached segments; `nextGraphemeBoundary`/`prevGraphemeBoundary` iterate
    the same cached/segment path rather than calling the segmenter directly twice.
- **Measurement cache** (`text/width.ts`), package-private:
  - Key: outer `text` (only non-ASCII, length ≤1024), inner policy key
    `${widthMode}:${emoji}` → width number; max 512 text entries; deterministic LRU on text access.
  - ASCII and overlong text skip retention; different policies never collide; mutation of a caller
    policy object cannot affect stored keys/results because keys contain normalized primitive values.
- **Invalidation**: no external state exists—strings are immutable and policies normalize to
  primitives—so cached results remain valid for the lifetime of the module. Internal reset helpers
  (`resetGraphemeSegmentCacheInternal`, `resetTextMeasurementCacheInternal`) and internal bound
  constants are exported from the module files (not the package barrel) for tests. *(AR-04)*

### `ScreenBuffer` contract

- Store one normalized `ResolvedTextWidthPolicy` (`activeTextWidthPolicy`).
- Constructor last argument `widthModeOrPolicy: WidthMode | TextWidthPolicy = 'wcwidth'`; legacy
  `'wcwidth'`/`'ambiguous-wide'` strings resolve with `emoji: 'unknown'`; policy object uses both
  fields. JSDoc updated with narrow-emoji example.
- Add `setTextWidthPolicy(policy: WidthMode | TextWidthPolicy): void` that normalizes and replaces
  active policy; existing cells unchanged.
- `setWidthMode(widthMode: WidthMode)` changes only the width mode and preserves the current active
  emoji policy. *(AR-06)*
- `set(x, y, char, style, policy?)` and `text(x, y, str, style, policy?)` accept a policy or legacy
  width-mode string as the per-call override; default is this buffer's active policy. All internal
  calls (`fillRect`, box title clip/measure/text, `box` chrome) pass the active policy for text and
  explicit single-cell `'wcwidth'` policy for chrome where needed; `writeChrome` stays one cell.
- `fillRect` uses the active policy to classify the fill glyph and tile width-2 clusters; width-0
  fills are no-ops; controls become spaces as before. `box` title clipping/centering/text uses active
  policy; border glyphs remain single-cell chrome.
- `clone()` constructs the copy with the active policy; `copyFrom()` copies cells only and leaves
  the target buffer's active policy unchanged. Existing public JSDoc/examples updated.
- `text()` continues to sanitize input and compose trailing zero-width clusters onto the previous
  base; controls surviving sanitize store as one space cell.

### Public exports and documentation

- Export `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`
  from core (render/text barrels and `engine/index.ts`); keep `WidthMode` exported.
- Update JSDoc on `charWidth`, `graphemeWidth`, `stringWidth`, `ScreenBuffer` methods and new types
  with purpose, parameters, compatibility notes, and copy-pasteable `@example`s (no internal plan
  references).

## Code Examples

```ts
import { resolveTextWidthPolicy, stringWidth } from '@jsvision/core';

resolveTextWidthPolicy('ambiguous-wide'); // { widthMode: 'ambiguous-wide', emoji: 'unknown' }
resolveTextWidthPolicy({ widthMode: 'wcwidth', emoji: 'narrow' }); // resolved policy
stringWidth('👨‍👩‍👧'); // 2 — default unknown/wide-compatible
stringWidth('👨‍👩‍👧', { emoji: 'narrow' }); // 1 — narrow emoji
stringWidth('界', { emoji: 'narrow' }); // 2 — CJK remains wide
```

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Non-string passed to text helper | Throw `TypeError` before cache/segmentation | AR-05 |
| Invalid/custom policy shape or field values | Normalize field-by-field to `wcwidth`/`unknown`; never throw | AR-02, AR-05 |
| Lone surrogate / control / combining / overlong text | Existing safe handling preserved; cache bypassed over max length; results bounded and deterministic | AR-04, AR-05 |
| Caller mutates policy object after call | Primitive normalized key/value already stored; next call re-normalizes and cannot collide | AR-04, AR-05 |
| Buffer active policy changed between writes | Old cells unchanged; subsequent writes/clone use new active policy; `copyFrom` leaves target policy unchanged | AR-06 |

## Testing Requirements

- Core spec tests for policy normalization, narrow/wide/unknown width table, `charWidth`/
  `graphemeWidth`/`stringWidth` legacy compatibility, `ScreenBuffer` policy/override/clone/copy/box/
  fill/fillRect/chrome, hostile inputs and validation (ST-1–ST-5).
- Core implementation tests for cache reuse/segmenter call counts, policy keys, LRU eviction/bounds,
  overlong/ASCII bypass, policy mutation safety, reset helpers, and cache/uncached parity (ST-6–ST-7).
