# OSC 8 Cell Hyperlinks Implementation Plan

> **Feature**: Add optional OSC 8 link metadata to cells/styles and serialize safe, capability-gated hyperlink runs through the cell pipeline
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: gh:214
> **CodeOps Artifact Schema**: 1

## Overview

`@jsvision/core` already exposes the raw `hyperlink()` helper, but cells cannot carry link metadata and every text write is sanitized into `ScreenBuffer`, so widgets cannot render clickable spans without bypassing the cell pipeline. This plan adds an additive optional `link` to `Cell` and `Style`, validates/sanitizes URLs at write and emit boundaries, and teaches `serialize()` to emit coalesced OSC 8 open/close transitions only when `caps.osc.hyperlink8` is enabled while keeping link-free bytes unchanged and link changes damage-correct. UI `DrawContext` and `Surface` propagate the style field through normal and masked writes, and a kitchen-sink story plus docs-site guidance demonstrate and document the capability. Decisions and coverage are owned by `00-ambiguity-register.md` (`AR-01`–`AR-09`); test expectations by `07-testing-strategy.md`; design details by `03-01`/`03-02`.

## Minimum-Sufficient Baseline

**Original goal:** Deliver GitHub issue #214: let views render linked text spans through public cell/render APIs with validated URLs, capability-gated OSC 8 serialization, safe degradation, and preserved damage/layout correctness for existing output.
**Smallest viable design:** Extend the existing `Cell`/`Style` structures with an optional sanitized `link`, add one shared URL sanitizer/validator around the existing `sanitize()` boundary, and extend existing buffer/DrawContext/Surface/serializer paths rather than adding new rendering layers or widget APIs.
**Excluded machinery:** None — no new package, dependency, widget API, click routing, configurable URL policy, cache, or harness.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 9 candidates · 0 residual limits · Effort: high/xhigh→inherited (inline coverage review) · Independence: uniform-effort · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: issue #214, core render/cell/osc/serialize/buffer source, UI DrawContext/Surface/RenderRoot source, kitchen-sink story contract, docs-site guides/tests

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---|---|---|---|---|---|---|
| C1 | Product and scope | Issue #214 scope; cell/style API; showcase requirement; docs/generated closure | None | AR-01, AR-06, AR-08 | Scope is core/UI cell pipeline plus showcase and guide guidance | High |
| C2 | Behavior and edges | URL validation; link changes/removal; run boundaries; wide/emoji; sync; unsupported caps; masked replay; Surface resize | None | AR-03, AR-04, AR-05 | Per-run open/close and link-aware diff pinned before implementation | High |
| C3 | Technical and data | Cell/Style shape; URL helper signature; write/clear/orphan semantics; serializer transitions; clone/copy | None | AR-02, AR-03, AR-04, AR-05 | Additive optional field and public helper; no new architecture | High |
| C4 | Risk and stakeholders | Injection safety, compatibility of link-free bytes, existing OSC/serialize specs, verification gates | None | AR-03, AR-07 | Sanitizer + allowlist at write and emit boundaries; existing specs remain green | High |

**Source note:** merged inline review of issue #214 and repository evidence into AR-01–AR-09.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Confirmed scope, delegated design decisions, and coverage map |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Issue #214 scope, decisions, and acceptance criteria |
| 02 | [Current State](02-current-state.md) | Repository-grounded analysis of the current cell/OSC/serializer pipeline |
| 03-01 | [Core Hyperlinks](03-01-core-hyperlinks.md) | URL validation, Cell/Style/Glyph buffer writes, and OSC 8 serializer contract |
| 03-02 | [UI & Showcase Hyperlinks](03-02-ui-hyperlinks.md) | DrawContext masked writes, Surface preservation, and kitchen-sink story |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases ST-1–ST-13, test files, and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered specification-first task checklist |

## Quick Reference

```ts
import { ScreenBuffer, serialize, resolveCapabilities } from '@jsvision/core';

const caps = resolveCapabilities().profile;
const buf = new ScreenBuffer(34, 1, { fg: 'default', bg: 'default' });
buf.text(0, 0, 'JSVision docs', { fg: 'brightBlue', bg: 'default', link: 'https://example.com/jsvision' });
process.stdout.write(serialize(buf, null, { caps })); // OSC 8 only when caps.osc.hyperlink8 is true
```

```ts
// In a custom view's draw(ctx):
const style = ctx.color('staticText');
ctx.text(0, 0, 'Open dashboard', { ...style, link: 'https://example.com/dashboard' });
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Cell/style API | Additive optional `Cell.link?: string` and `Style.link?: string`; existing style-bearing writers and DrawContext carry it (AR-02) |
| URL boundary | Public `sanitizeHyperlinkUrl()` allowlists absolute `http:`/`https:`/`mailto:` URLs, strips controls, rejects whitespace/invalid/non-string input; invalid drops link to plain text; `hyperlink()` and serializer reuse it (AR-03) |
| Serializer | Link-aware cell equality/run merging; per-run OSC 8 open before SGR and close before `SGR_RESET`; `caps.osc.hyperlink8` gates emission; unsupported caps degrade to plain text; link-free bytes unchanged (AR-04) |
| Link lifecycle | Plain writes/blanks/orphan repairs clear links; wide lead+continuation share link; clone/copyFrom/Surface resize preserve; shadow colors-only; masked replay mirrors unmasked semantics (AR-05) |
| Showcase | `foundations/hyperlinks` kitchen-sink story with linked spans, capability status, hint, and focused spec (AR-06) |
| Docs/generated | Text/capability/untrusted guides, CHANGELOG, and generated API/skill surfaces refreshed; existing guide catalog/labs unchanged (AR-08) |
| Exclusions | No widget-specific link props, terminal click routing, multiple/nested links per cell, policy config API, specialist-package changes, new packages/dependencies, or renderer redesign (AR-09) |

## Specialist Agents

**None** — the capability-gap check ran against repository evidence and found no gap a standing specialist would close. Evidence: the change is a bounded additive cell/style field plus URL validation and serializer/buffer/DrawContext/Surface propagation covered by the standard correctness and security lenses; no project specialist briefs exist.

## Related Files

- Core: `packages/core/src/engine/render/{types,osc,buffer,serialize,index}.ts`, `packages/core/src/engine/index.ts`
- UI: `packages/ui/src/view/{draw-context,types}.ts`, `packages/ui/src/surface/surface.ts`
- Showcase: `packages/examples/kitchen-sink/stories/{hyperlinks.story.ts,index.ts}`
- Tests: `packages/core/test/osc8-hyperlinks.spec.test.ts` (new), `osc8-hyperlinks.impl.test.ts` (new), `packages/ui/test/osc8-hyperlinks.spec.test.ts` (new), `osc8-hyperlinks.impl.test.ts` (new), `packages/examples/test/hyperlinks-story.spec.test.ts` (new)
- Docs: `packages/docs-site/guide/{text-unicode-and-cells,terminal-capabilities,untrusted-text}.md`, `CHANGELOG.md`, generated `tools/jsvision-skill/references/api/` and `packages/docs-site/api/`
- Evidence/ledgers: `06-execution-evidence.md`, `05-findings.md`, `codeops/file-size-decisions.md`
