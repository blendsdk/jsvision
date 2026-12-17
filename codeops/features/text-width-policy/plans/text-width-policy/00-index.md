# Text Width Policy Implementation Plan

> **Feature**: Consume `caps.unicode.emoji` through an explicit `TextWidthPolicy` and add bounded deterministic text-measurement caching
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: text-width-policy/RD-01, gh:212
> **CodeOps Artifact Schema**: 1

## Overview

`caps.unicode.emoji` is currently advisory: `graphemeWidth` and `stringWidth` always force
emoji-presentation clusters to 2 columns, and `stringWidth` segments every non-ASCII string on every
call. This plan adds the explicit `TextWidthPolicy` shape (`widthMode` + `emoji`), makes
`narrow` render emoji-presentation clusters as width 1 while `wide`/`unknown` stay wide-compatible,
threads the policy from `caps.unicode` through core buffers and UI measurement/drawing, and adds
two bounded deterministic LRU caches for segmentation and measurement. Existing `WidthMode` calls
and defaults remain compatible; specialist packages remain out of scope; docs/oracles that described
emoji as advisory are updated deliberately. *(AR-01–AR-10)*

## Minimum-Sufficient Baseline

**Original goal:** Implement GitHub issue #212: make `caps.unicode.emoji` influence
measurement/drawing through a defined policy and make repeated non-ASCII text measurement
measurably faster with bounded deterministic reuse, keeping default wcwidth/emoji behavior
compatible.
**Smallest viable design:** Extend the existing core `WidthMode` text/render helpers and UI
measurement/draw paths with an additive `TextWidthPolicy` input, normalize it from
`caps.unicode`, and add two small bounded LRU caches in the existing core text modules.
**Excluded machinery:** None — no new packages, runtime dependencies, probe/environment variable,
committed benchmark harness, timing gate, or specialist-package rewrite.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 10 candidates · 0 residual limits · Effort: high/xhigh→inherited (inline coverage review) · Independence: uniform-effort
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #212, RD-01, core text/render/capability source, UI measure/draw/layout source, docs-site guides/oracles

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---|---|---|---|---|---|---|
| C1 | Product and scope | Issue #212/RD-01 scope; core/UI boundary; specialist exclusion; docs/generated closure | None | 2 (AR-01, AR-10) | Scope explicitly core/UI; specialist packages unchanged | High |
| C2 | Behavior and edges | narrow/wide/unknown; CJK/ambiguous/zero-width/emoji modifiers/flags/keycaps; hostile inputs; UI measure/draw/reflow consistency | None | 3 (AR-03, AR-05, AR-07) | Default unchanged; narrow explicit; non-string TypeError; policy normalized | High |
| C3 | Technical and data | Policy shape; resolver; `ScreenBuffer` policy; cache keys/bounds/eviction/frozen results/reset internals; UI helper audit/caches | None | 4 (AR-02, AR-04, AR-06, AR-07) | Bounded deterministic caches with primitive normalized keys | High |
| C4 | Risk and stakeholders | Performance evidence protocol, validation/security, compatibility, docs oracle updates, generated surfaces, gates | Wall-clock numbers machine-dependent; informational with deterministic reuse test | 3 (AR-04, AR-08, AR-09) | No committed harness/timing gate; CI owns full verify | High |

**Source note:** merged inline review of issue #212/RD-01 and repository evidence into AR-01–AR-10.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Confirmed scope, delegated design decisions, and coverage map |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Delta view of RD-01 and issue #212 |
| 02 | [Current State](02-current-state.md) | Repository-grounded analysis of current width/cache behavior |
| 03-01 | [Core Text Width Policy & Cache](03-01-core-text-width-policy.md) | Policy types, emoji rules, validation, caches, `ScreenBuffer` contract |
| 03-02 | [UI Policy Propagation](03-02-ui-policy-propagation.md) | Layout/DrawContext/RenderRoot/Surface/control/geometry propagation |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases, test files, and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered specification-first task checklist |

## Quick Reference

```ts
import { resolveCapabilities, resolveTextWidthPolicy, stringWidth } from '@jsvision/core';
import { ScreenBuffer, type TextWidthPolicy } from '@jsvision/core';

const caps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { unicode: { emoji: 'narrow' } },
}).profile;

const policy: TextWidthPolicy = { widthMode: caps.unicode.widthMode, emoji: caps.unicode.emoji };
resolveTextWidthPolicy(policy);        // { widthMode: 'wcwidth', emoji: 'narrow' }
stringWidth('👨‍👩‍👧', policy);           // 1 under narrow emoji
stringWidth('👨‍👩‍👧');                  // 2 — unchanged default
stringWidth('界', policy);              // 2 — CJK stays wide

const buf = new ScreenBuffer(4, 1, { fg: 'default', bg: 'default' }, policy);
buf.text(0, 0, '😀A', { fg: 'default', bg: 'default' }); // advances 2 columns under narrow emoji
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Policy API | `EmojiWidthMode`, `TextWidthPolicy { widthMode?; emoji? }`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`; helpers accept legacy `WidthMode` or policy; `caps.unicode` structurally assignable (AR-02) |
| Emoji semantics | `narrow` = 1 for emoji-presentation clusters; `wide`/`unknown` = 2; CJK still 2; ambiguous still follows `widthMode`; zero-width stays 0 (AR-03) |
| Emoji resolution | Caller/override/table-driven; no new probe/env var; `unknown` is documented as wide-compatible fallback (AR-03) |
| Caching | Two bounded deterministic LRU caches (segmentation 256/1024; measurement 512/1024 per normalized policy); ASCII/overlong bypass; frozen cached segments; internal reset helpers (AR-04) |
| Validation | Non-string text throws `TypeError` before cache access; invalid policy fields normalize to defaults; caller mutation cannot poison keys (AR-05) |
| Buffer policy | Policy-aware constructor/`set`/`text`; additive `setTextWidthPolicy`; `setWidthMode` preserves active emoji policy; `clone` preserves policy, `copyFrom` leaves target policy; single-cell chrome unchanged (AR-06) |
| UI propagation | `LayoutMeasureContext.emoji?`; `RenderRoot` full caps policy to reflow/buffers/DrawContext; `setCaps` reflows on widthMode or emoji change; `Surface`/controls/geometry use full policy (AR-07) |
| Specialist packages | Out of scope; datagrid/code-editor keep their width-mode contract (AR-10) |
| Evidence | Spec-first core/UI spec+impl tests; updated superseded advisory docs/oracles; guide/changelog; generated skill/API surfaces; recorded before/after benchmark; serial `perf:check`; `verify:local` (AR-08, AR-09) |

## Specialist Agents

**None** — the capability-gap check ran against repository evidence and found no gap a standing
specialist would close. Evidence: the change extends existing core text/render/UI helpers with
standard Unicode/grapheme rules and bounded caches; the repository quality profile already routes
correctness and performance reviewers for this work, and no project specialist briefs exist.

## Related Files

- Core: `packages/core/src/engine/render/width.ts`, `packages/core/src/engine/render/buffer.ts`,
  `packages/core/src/engine/text/width.ts`, `packages/core/src/engine/text/segment.ts`,
  `packages/core/src/engine/text/index.ts`, `packages/core/src/engine/render/index.ts`,
  `packages/core/src/engine/index.ts`, `packages/core/src/engine/capability/{profile,defaults,table}.ts`
- UI: `packages/ui/src/controls/{measure,text,button,label,switch,input,input-render,input-selection,button-group}.ts`,
  `packages/ui/src/layout/{types,layout}.ts`, `packages/ui/src/view/{draw-context,render-root}.ts`,
  `packages/ui/src/surface/surface.ts`, `packages/ui/src/date/calendar*.ts`,
  `packages/ui/src/table/{data-grid,grid-rows,columns}.ts`, `packages/ui/src/tabs/tab-strip.ts`,
  `packages/ui/src/window/frame.ts`, `packages/ui/src/group-box/group-box.ts`,
  `packages/ui/src/status/status-item.ts`, `packages/ui/src/feedback/progress-bar.ts`,
  `packages/ui/src/dialog/message-box.ts`, `packages/ui/src/editor/{format,dialogs,editor-width,editor-draw,editor,editor-actions}.ts`,
  `packages/ui/src/editor/buffer/navigate.ts`, `packages/ui/src/index.ts`
- Tests: `packages/core/test/text-width-policy.spec.test.ts` (new),
  `packages/core/test/text-width-policy.impl.test.ts` (new),
  `packages/ui/test/text-width-policy.spec.test.ts` (new),
  `packages/ui/test/text-width-policy-render.spec.test.ts` (new),
  `packages/ui/test/text-width-policy.impl.test.ts` (new),
  `packages/core/test/keyboard-capability.spec.test.ts` (superseded assertions),
  `packages/docs-site/test/terminal-capabilities-guide-contract.spec.test.ts` (superseded assertions)
- Docs: `packages/docs-site/guide/terminal-capabilities.md`,
  `packages/docs-site/guide/text-unicode-and-cells.md`, `CHANGELOG.md`,
  `tools/jsvision-skill/references/api/` and `packages/docs-site/api/` (generated via scripts)
- Evidence/ledgers: `06-execution-evidence.md`, `05-findings.md`, `codeops/file-size-decisions.md`
