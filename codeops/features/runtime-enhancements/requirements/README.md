# JSVision Runtime Enhancements — Requirements Documents

> **Project**: JSVision — render pipeline, Unicode text, and keyboard capability enhancements
> **Status**: Approved
> **Created**: 2026-12-17
> **Architecture**: Node 22+, ESM TypeScript, Yarn workspaces, zero new runtime dependencies
> **CodeOps Artifact Schema**: 1

## Overview

A read-only review of `@jsvision/core` and `@jsvision/ui` found three high-value, independently
shippable improvements:

1. The UI application path serializes and clones the same frame twice per tick
   (`RenderRoot.flush()` and `Host.render()`), while no-op ticks and serializer allocations add
   avoidable cost and `RenderRoot.serialize()` can diverge from host output after width adaptation.
2. Unicode text handling is code-point based: emoji/ZWJ/variation-selector/Indic clusters are
   split, wrapped, or mis-measured, and `Input` edits UTF-16 code units (deleting an emoji can leave
   a lone surrogate). The detected `unicode.widthMode` is not used by rendering/layout.
3. Enhanced keyboard capabilities are advertised in the capability profile but never enabled, and
   enhanced CSI-u sequences such as Shift+Enter are dropped. Capability probing/table coverage for
   modern terminals is thin.

These documents specify the three capabilities as one feature set with three independently
plannable requirement documents. All changes remain additive or deprecation-based and preserve
existing default behavior outside the explicitly changed behaviors below. *(AR-01–AR-03, AR-15)*

## Minimum-Sufficient Baseline

**Original goal:** Improve JSVision rendering, performance, SDK, and DX by planning the three
highest-priority findings from the core/ui review.

**Smallest viable design:** Use existing modules, host/render seams, `Intl.Segmenter`, generated
Unicode tables, and the existing public APIs to remove duplicate frame work, make text
grapheme/width-correct, and add opt-in keyboard protocols with truthful capability detection.

**Excluded support machinery:** No new runtime or build dependency, no new package, no new test
harness or performance framework, no new async startup probing step, and no renderer rewrite.

**Approved complexity:** None — no complexity escalation was proposed.

## Selected domain lenses

| Lens | Evidence |
|---|---|
| Compiler and language | Keyboard escape-sequence grammar (`input/keys.ts`, `decoder.ts`, capability query replies), formal grapheme segmentation/width rules, and wrap/clip transformations. |
| Data and migration | Public API/serialized-byte compatibility, capability-profile field semantics, and mixed-version behavior with existing apps/tests/docs. |

Universal security, compatibility, accessibility, failure, traceability, and verification concerns
also apply.

## Stakeholders

| Role | Key need |
|---|---|
| TUI application developer | Faster frames, correct Unicode display/editing, modern modified keys without breaking defaults. |
| End user | Emoji/Indic/CJK text renders and edits correctly; Shift+Enter and modified keys work when enabled; terminal restores cleanly. |
| SDK / core maintainer | Single frame serializer owner, bounded/validated decoder additions, truthful capability fields, generated docs in sync. |
| Host/custom integration author | Additive Host/RenderRoot/ScreenBuffer seams that keep standalone `Host.render` and `RenderRoot.serialize` usable. |
| Docs/skill consumer | Updated JSDoc, API reference, guides, and examples matching the new contracts. |

## Comparable-system analysis

| System | Relevant behavior adopted | Behavior deliberately excluded |
|---|---|---|
| Ink / OpenTUI / Bubble Tea / Textual | Synchronized output, atomic single-write frames, damage-diff rendering, grapheme-aware measurement, Kitty keyboard opt-in. | React reconciler/JSX, native renderer, inline/scrollback and image protocols. |
| Kitty keyboard protocol | `CSI > 1 u` / `CSI < u` push/pop; CSI-u key encoding; named functional keys; modifier bits. | Flags 2/4/8/16 (event types, alternate keys, all-keys, associated text). |
| xterm modifyOtherKeys | `CSI > 4 ; 2 m` / `0m`; both `CSI 27 ; mod ; code ~` and `CSI u` output forms. | XTMODKEYS resource query rollback/stack (no stack exists in xterm). |
| Unicode UAX #29 / UAX #11 | `Intl.Segmenter` grapheme clusters; East-Asian width/category tables; emoji-presentation width. | Terminal-specific width probing or new dependencies. |

## Domain glossary

| Term | Definition |
|---|---|
| Grapheme cluster | User-perceived character (base + combining marks, emoji ZWJ sequence, flag, keycap), bound by `Intl.Segmenter('und',{granularity:'grapheme'})`. |
| Width mode | `'wcwidth'` or `'ambiguous-wide'` from `CapabilityProfile.unicode.widthMode`; controls ambiguous-width column counting. |
| Cell policy | `ScreenBuffer` storage rule: width-2 lead cell + width-0 continuation cell; cluster glyph stored in the lead cell. |
| Baseline reset | Dropping the previous-frame snapshot so the next serialization emits a full frame (used after entering a fresh alternate screen). |
| Pre-serialized frame | Bytes produced by `RenderRoot` for one frame; `Host.renderSerialized` writes them without re-diffing. |
| Effective caps | Capability profile after startup width-probe/ASCII adaptation; may differ from input caps used for mode setup/decoding. |
| Keyboard protocol | Opt-in terminal key encoding (`kitty` flags=1 or xterm `modifyOtherKeys` level 2). |
| Capability truth | Every `CapabilityProfile` field is either consumed by runtime behavior or documented honestly as advisory; flags describe support, not active mode. |
| UTF-16 boundary | Code-unit index in a JS string that lands on a grapheme-cluster boundary (never inside a surrogate pair or cluster). |

## Document index

| # | Document | Description | Depends On |
|---|---|---|---|
| **AR** | [Ambiguity Register](00-ambiguity-register.md) | Zero-Ambiguity Gate decisions and coverage map | — |
| **RD-01** | [Render pipeline performance](RD-01-render-pipeline-performance.md) | Single serializer owner, snapshot reuse, no-op skip, serializer hot path, startup caps sync | — |
| **RD-02** | [Unicode grapheme text and Input](RD-02-unicode-grapheme-text.md) | Grapheme segmentation/width, buffer/wrap/layout width mode, Input editing/caret/selection/mouse | — |
| **RD-03** | [Enhanced keyboard protocol and capability truth](RD-03-keyboard-protocol-capability-truth.md) | Opt-in Kitty/modifyOtherKeys, decoder grammar, probes/table refresh, truthful capability docs | — |

## Dependency graph

```text
RD-01 Render pipeline performance ── independent
RD-02 Unicode text correctness    ── independent (consumes caps.unicode.widthMode)
RD-03 Keyboard protocol & caps    ── independent (shares capability truth/docs)
```

No hard dependency exists between the three requirements. Recommended implementation order is
RD-01 → RD-02 → RD-03 because each plan is independently verifiable and the later plans build on
the tightened host/capability contracts.

## Suggested implementation order

| Phase | Documents | Description |
|---|---|---|
| **A: Frame path** | RD-01 | Remove duplicate serialization/snapshots, add safe host write seam, preserve bytes and compatibility. |
| **B: Unicode** | RD-02 | Shared grapheme/width engine, cell/wrap/layout width mode, grapheme-aware Input. |
| **C: Keyboard & caps** | RD-03 | Opt-in keyboard protocols, decoder grammars, probes/table refresh, docs truthfulness. |

## Key architecture decisions

| Decision | Choice | AR Ref |
|---|---|---|
| Render serializer owner | `RenderRoot` owns UI diff bytes; `Host` adds `renderSerialized` for the app path; `host.render` remains for core-only callers | AR-04, AR-06 |
| Frame snapshots / no-op | Reusable previous buffer via `copyFrom`; skip empty flush work; reset baseline on host start | AR-05, AR-06 |
| Unicode data | `Intl.Segmenter` + checked-in Unicode 15.1 tables from dev-only generator; no runtime deps | AR-08 |
| Unicode propagation | Optional `widthMode` on helpers + `LayoutMeasureContext` threaded from caps; `Input` keeps UTF-16 boundary indices | AR-09, AR-10 |
| Keyboard activation | Opt-in `keyboardProtocol: 'off' \| 'auto'`, default `'off'`; auto picks Kitty then modifyOtherKeys | AR-11, AR-12 |
| Keyboard decoder | Kitty CSI-u + both xterm forms; shift/alt/ctrl only; press only; malformed/unsupported drop | AR-13 |
| Capability truth | Probe keyboard hints; verified table entries; docs distinguish support vs activation | AR-14 |

## Explicit exclusions

- OSC 8 hyperlink cells, occluded-window damage tracking, inline/scrollback mode, terminal
  graphics/image protocols, and cursor shapes.
- New runtime/development dependencies or packages.
- Async terminal probing during default `Application.run()` startup.
- Keyboard repeat/release events, alternate keys, all-keys reporting, associated text, or
  super/hyper/meta fields on `KeyEvent`.
- Public code-editor API changes and terminal-emoji-width probing.

## How to use these documents

Each RD is the owning requirements document for one plan:

- [Render pipeline plan](../plans/render-pipeline/00-index.md) implements `runtime-enhancements/RD-01`.
- [Unicode text plan](../plans/unicode-text/00-index.md) implements `runtime-enhancements/RD-02`.
- [Keyboard protocol plan](../plans/keyboard-protocol/00-index.md) implements `runtime-enhancements/RD-03`.

Run the `exec-plan` skill on the chosen plan; start with RD-01 if no other priority applies.
