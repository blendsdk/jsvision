# Requirements: OSC 8 Cell Hyperlinks (Issue #214)

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [GitHub issue #214](https://github.com/blendsdk/jsvision/issues/214) — the owning issue
> **CodeOps Artifact Schema**: 1

## Issue sources

| Ref | External | Provenance |
|---|---|---|
| gh:214 | no | Owner-filed enhancement; paraphrased (no verbatim body stored) |

## Feature Overview

`@jsvision/core` exposes `hyperlink(text, url, caps)` as a raw string helper, but cells carry no
link metadata and text writes pass through the sanitizing `ScreenBuffer`. Views that want clickable
in-view links therefore have to bypass the cell pipeline. This feature extends the cell/rendering
surface with optional sanitized link metadata and serializes capability-gated OSC 8 hyperlinks
while preserving existing bytes, layout, and damage-diff behavior.

## Functional Requirements

### Must Have

- **R1.1 — Additive link metadata.** Cells and styles carry an optional sanitized link URL; existing
  `ScreenBuffer`, `DrawContext`, and `Surface` style-bearing writes can attach it to written spans
  without new widget APIs.
- **R1.2 — URL validation/sanitization.** URLs are sanitized and validated at the write boundary and
  defensively at serialization; invalid, empty, control-bearing, or non-string values degrade to
  plain text with no injection path.
- **R1.3 — Capability-gated serialization.** `serialize()` emits OSC 8 open/close sequences only
  when `caps.osc.hyperlink8` is true, coalescing same-style/same-link runs and closing links on
  style/link changes, resets, wide-cell transitions, and frame end; unsupported terminals receive
  plain text with identical layout.
- **R1.4 — Diff/damage correctness.** Link-only changes and removals count as visual changes;
  existing serialized bytes for cells without links remain unchanged; sync output remains correctly
  wrapped.
- **R1.5 — Lifecycle consistency.** Plain writes, blanks, and orphan repairs clear links; wide
  lead/continuation cells share links; clone/copyFrom/Surface resize/DrawContext masked replay
  preserve/clear link metadata consistently.
- **R1.6 — Showcase and documentation.** A kitchen-sink story demonstrates linked spans and
  capability degradation; public JSDoc/examples, docs-site guidance, changelog, and generated
  API/skill surfaces are updated.
- **R1.7 — Verification.** New spec/impl tests cover capability gating, sanitization, transitions,
  wide/emoji text, sync, diffs, UI masked replay, Surface, and showcase behavior; existing OSC and
  serializer specs remain green; focused checks and `yarn verify:local` pass.

### Won't Have (Out of Scope)

Widget-specific link props, terminal pointer/click handling, configurable URL allowlists, multiple
or nested links per cell, specialist package changes, new packages or runtime dependencies, and
renderer redesign. *(AR-09)*

## Technical Requirements

### Compatibility

- Link fields are optional/additive; existing `Style`/`Cell` objects and legacy calls remain valid.
- Output bytes for link-free cells are unchanged, including sync wrapping and style run merging.
- Existing public `hyperlink()` signature is preserved; unsupported or invalid URLs degrade to safe
  text. Existing OSC/serializer/security specs remain green.

### Security

- `sanitizeHyperlinkUrl` strips terminal controls with `sanitize()`, rejects remaining whitespace or
  control characters, accepts only absolute `http:`, `https:`, or `mailto:` URLs validated with
  `new URL`, and returns the cleaned original URL or `undefined`.
- Invalid/non-string links never throw during rendering; they degrade to plain text.
- The serializer re-validates cell links before emitting OSC 8 (defense in depth against direct cell
  mutation), and unsupported capabilities emit no OSC frames.
- No raw escape-sequence injection path is introduced through text, URL, cell, DrawContext, Surface,
  or serializer.

### Non-Functional

- The feature adds no runtime dependencies and no unbounded caches/state.
- Serialization stays linear in frame cells and only pays URL validation for cells carrying links.

## Scope Decisions

| Decision | Options Considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Feature layout | new nested feature / reuse runtime-enhancements / mini-plan | Nested `osc8-cell-hyperlinks` plan | Issue spans core/UI/docs/showcase; bounded full plan | AR-01 |
| Link API shape | `Style.link`+`Cell.link` / DrawContext helper only / side-table | `Style.link` + `Cell.link` | Single additive contract across all style-bearing writers; no duplicate APIs | AR-02 |
| URL policy | sanitize only / strict allowlist / any string | Strict `http:`/`https:`/`mailto:` allowlist via `sanitizeHyperlinkUrl` | Prevent injection and unsafe schemes; degrade invalid input safely | AR-03 |
| Serializer transitions | frame-wide open/close / per-run open/close | Per-run coalesced open/close, link-aware diff | Handles link changes/overlaps/wide/sync safely and keeps unlinked bytes unchanged | AR-04 |
| Link lifecycle | writes only / consistent clear+preserve across all paths | Consistent clear on plain/orphan writes, share on wide, preserve through clone/copy/resize/masked replay | Prevents stale clickable cells and preserves links across dirty repaint | AR-05 |
| Showcase | no showcase / kitchen-sink story | `foundations/hyperlinks` story + focused spec | User-facing capability covered by mandatory showcase gate | AR-06 |
| Verification | full suites per task / focused commands + phase gates + local verify | Focused task commands, full package suites at phase gates, `yarn verify:local` | Matches project gate ladder and CI ownership | AR-07 |
| Docs/generated | JSDoc only / guides+changelog+generated refresh | Guides, CHANGELOG, generated skill/docs API surfaces | Public API changes require truthful docs and generated closure | AR-08 |
| Scope exclusions | extend widgets/specialists / bounded cell pipeline | Bounded core/UI cell pipeline only | Avoids scope expansion and compatibility breaks | AR-09 |

> **Traceability:** Every scope decision references its Ambiguity Register entry. See `00-ambiguity-register.md`.

## Acceptance Criteria

1. Views can render linked text spans through public `ScreenBuffer`/`DrawContext`/`Surface` APIs;
   terminals without OSC 8 support receive plain text with identical layout and no OSC 8 frames.
2. URLs and text are sanitized/validated at write and emit boundaries; invalid or hostile inputs
   cannot inject escape sequences or break rendering.
3. Link changes, removal, overlapping/out-of-order runs, wide/emoji text, sync output, and damage
   diffs serialize correctly, with links closed before style resets and frame end.
4. Existing OSC/serialize/security specs and link-free serialized bytes remain green/unchanged; new
   spec/impl tests cover capability gating, sanitization, transitions, buffer/DrawContext/Surface
   lifecycle, and showcase rendering.
5. Kitchen-sink story, docs-site guidance, public JSDoc/examples, changelog, and generated surfaces
   are updated; focused checks, full package suites at phase gates, and `yarn verify:local` pass.
