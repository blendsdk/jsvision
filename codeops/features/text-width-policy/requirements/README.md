# JSVision Text Width Policy & Measurement Cache — Requirements Documents

> **Project**: JSVision — emoji-width policy propagation and bounded text-measurement caching
> **Status**: Complete
> **Created**: 2026-12-17
> **Architecture**: Node 22+, ESM TypeScript, Yarn workspaces, zero new runtime dependencies
> **CodeOps Artifact Schema**: 1

## Overview

A review of GitHub issue #212 identifies two follow-ups after the grapheme text engine shipped:

1. `CapabilityProfile.unicode.emoji` (`'narrow' | 'wide' | 'unknown'`) is exposed as advisory
   metadata but cannot influence measurement or drawing; every emoji-presentation cluster is always
   measured as width 2 even when a terminal or explicit override reports narrow emoji.
2. `stringWidth` segments every non-ASCII string on every call. UI controls and geometry helpers
   repeatedly measure the same labels during measure/draw, paying repeated segmentation and
   grapheme-width work.

The feature adds an explicit `TextWidthPolicy` (width mode plus emoji policy), makes
`caps.unicode.emoji` drive core/UI measurement and drawing with compatibility-preserving defaults,
and adds bounded deterministic segmentation/measurement caches. It does not add terminal probing,
dependencies, or packages. *(AR-01–AR-08)*

## Minimum-Sufficient Baseline

**Original goal:** Deliver issue #212: make `caps.unicode.emoji` affect measurement/drawing through
an explicit policy with documented resolution/fallback, and make repeated non-ASCII measurement
measurably faster through bounded, deterministic reuse without changing width results.

**Smallest viable design:** Extend existing core text helpers and `ScreenBuffer`/UI measurement
paths with an additive optional `TextWidthPolicy` input, normalize it from `caps.unicode`, and add
two small bounded LRU caches (segmentation and per-policy string width) in the existing text
modules.

**Excluded support machinery:** No new package, runtime dependency, live emoji-width probe,
background cache, timer, generated benchmark harness, or committed timing gate. Specialist package
geometry keeps its existing width-mode contract in this change. *(AR-03, AR-07)*

**Approved complexity:** None — no complexity escalation was proposed.

## Selected domain lenses

| Lens | Evidence |
|---|---|
| Compiler and language | Grapheme segmentation, Unicode emoji-presentation width rules, policy normalization, and bounded text caching. |
| Data and migration | Additive public API shape, backward-compatible default width behavior, capability resolution semantics, and persisted cache correctness. |

Universal security, compatibility, accessibility, failure, traceability, and verification concerns
also apply.

## Stakeholders

| Role | Key need |
|---|---|
| TUI application developer | Caller/override control over narrow emoji width and faster repeated label measurement without rewriting call sites. |
| End user | Narrow-emoji terminals show aligned layouts; default terminals keep existing widths. |
| SDK / core maintainer | One explicit policy vocabulary, bounded memory, deterministic results, and documented compatibility. |
| Host/capability resolver | `caps.unicode.emoji` participates in rendering decisions through transparent resource/layer resolution. |
| Docs/skill consumer | Updated JSDoc, guides, API/skill references, and executable examples. |

## Comparable-system analysis

| System | Relevant behavior adopted | Behavior deliberately excluded |
|---|---|---|
| Unicode UAX #29 / UTS #51 | Grapheme-cluster segmentation and emoji-presentation classification; emoji width policy chooses 1 vs 2 columns. | New Unicode tables or segmentation algorithms; conflation of CJK wide width with emoji policy. |
| Terminal UI libraries (Ink, Textual, ncurses) | Explicit width policy/options and reusable measurement for labels; caller override for terminal-specific narrow emoji. | Terminal-specific emoji probing, global mutable width state, or unbounded per-process string caches. |
| JSVision grapheme engine (#214 follow-up) | Existing `Intl.Segmenter`, Unicode 15.1 tables, `WidthMode`, `LayoutMeasureContext`, and `DrawContext.caps`. | New packages, dependencies, or rendering architecture. |

## Domain glossary

| Term | Definition |
|---|---|
| Text width policy | The pair `{ widthMode, emoji }` (or a legacy `WidthMode` string) that determines display-cell widths. |
| Width mode | `'wcwidth'` or `'ambiguous-wide'`; controls East-Asian Ambiguous widening. |
| Emoji policy | `'narrow'`, `'wide'`, or `'unknown'`; `narrow` measures emoji-presentation clusters as 1 cell, while `wide` and `unknown` measure them as 2 cells. |
| Emoji-presentation cluster | A grapheme cluster with an Emoji_Presentation base, ZWJ, VS16, keycap mark, emoji modifier sequence, or regional-indicator flag pair. |
| Measurement cache | A bounded deterministic map from normalized text + policy to a computed width or cached segmenter output. |
| Compatibility default | `widthMode: 'wcwidth'`, `emoji: 'unknown'` (wide-compatible) for calls without a policy. |

## Document index

| # | Document | Description | Depends On |
|---|---|---|---|
| **AR** | [Ambiguity Register](00-ambiguity-register.md) | Zero-Ambiguity Gate decisions and coverage map | — |
| **RD-01** | [Emoji width policy and measurement cache](RD-01-emoji-width-policy-and-measurement-cache.md) | Policy shape, emoji semantics, UI propagation, bounded caches, docs/tests/benchmark | — |

## Dependency graph

```text
RD-01 Emoji width policy & measurement cache ── standalone (consumes existing grapheme/width engine)
```

## Suggested implementation order

| Phase | Documents | Description |
|---|---|---|
| **A: Core policy & cache** | RD-01 | `TextWidthPolicy`/resolver, emoji width rules, bounded caches, `ScreenBuffer` policy wiring, core spec/impl tests. |
| **B: UI propagation** | RD-01 | Layout/context/caps propagation through `RenderRoot`, `DrawContext`, `Surface`, controls, and geometry helpers; UI spec/impl tests. |
| **C: Compatibility & evidence** | RD-01 | Update superseded advisory docs/oracles, guide/changelog, generated API/skill surfaces, before/after benchmark, focused/full local checks. |

## Key architecture decisions

| Decision | Choice | AR Ref |
|---|---|---|
| Policy shape | `TextWidthPolicy { widthMode?, emoji? }`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy()`, exports from core; helpers accept legacy `WidthMode` or policy object | AR-02 |
| Emoji width semantics | `narrow` → emoji-presentation clusters width 1; `wide`/`unknown` → width 2; CJK/ambiguous/zero-width rules unchanged | AR-03 |
| Capability resolution | No new probe; caller/override/table-driven; `unknown` fallback is wide-compatible and documented | AR-03 |
| Cache | Two bounded deterministic LRU caches (non-ASCII segmentation + measurement per normalized policy), bounded text length/entry count, ASCII fast path bypass | AR-04 |
| UI propagation | `LayoutMeasureContext` gains optional `emoji`; `RenderRoot` passes full caps policy to reflow/buffer/DrawContext; emoji changes trigger reflow; controls/geometry measure with the same policy | AR-05 |
| Compatibility | Additive API; existing width-mode calls/defaults keep current results; no new packages/dependencies; specialist packages out of scope | AR-06, AR-07 |
| Evidence | Spec-first core/UI tests, updated superseded docs oracles, guide/changelog, generated surfaces, recorded before/after benchmark, focused + local gates and serial perf check | AR-08 |

## How to use these documents

RD-01 is the owning requirements document. Create the implementation plan with `make-plan` using
this RD, then execute it with `exec-plan`.
