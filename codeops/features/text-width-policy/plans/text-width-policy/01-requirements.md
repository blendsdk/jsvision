# Requirements: Text Width Policy & Measurement Cache

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [RD-01](../../requirements/RD-01-emoji-width-policy-and-measurement-cache.md) — the OWNING requirements doc
> **CodeOps Artifact Schema**: 1

## Issue sources

| Ref | External | Provenance |
|---|---|---|
| gh:212 | no | Owner-filed enhancement/performance follow-up; paraphrased (no verbatim body stored) |

## Scope of this plan (delta view)

### In this plan

- RD-01 R1.1–R1.3 — explicit `TextWidthPolicy`/resolver, narrow/wide/unknown emoji width rules,
  caller/override-driven capability resolution (no new probe), and rendering usage. *(Plan AR-02,
  AR-03, AR-05)*
- RD-01 R1.4–R1.5 — UI layout/draw/buffer propagation, reflow on widthMode/emoji changes, bounded
  deterministic segmentation/measurement caches, and runtime validation. *(Plan AR-04, AR-05,
  AR-06, AR-07)*
- RD-01 R1.6–R1.7 — additive compatibility, specialist-package boundary, spec-first core/UI tests,
  deliberate updates to superseded advisory docs/oracles, guides/changelog, generated surfaces, and
  recorded before/after benchmark. *(Plan AR-08, AR-09, AR-10)*

### Deferred / out of this plan

- No RD-01 requirements are deferred. Specialist package geometry (`@jsvision/datagrid`,
  `@jsvision/code-editor`), live emoji-width probing, new env vars, and committed benchmark
  harnesses remain out of scope. *(Plan AR-10)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| Core policy API names | `EmojiWidthMode`, `TextWidthPolicy`, `ResolvedTextWidthPolicy`, `resolveTextWidthPolicy`; helpers accept `WidthMode \| TextWidthPolicy` | Plan AR-02 |
| Emoji width rules | Emoji-presentation clusters 1 under `narrow`, 2 under `wide`/`unknown`; CJK/ambiguous/zero-width rules unchanged | Plan AR-03 |
| Cache bounds/keys | Segmentation LRU 256 entries/1024 code units; measurement LRU 512 entries/1024 code units keyed by text + normalized policy; non-ASCII only retained | Plan AR-04 |
| Validation | Non-string text throws `TypeError`; invalid policy fields normalize to defaults; mutation-safe normalized keys | Plan AR-05 |
| Buffer contract | `ScreenBuffer` constructor/`set`/`text` accept policy; add `setTextWidthPolicy`; `setWidthMode` preserves emoji policy; `clone`/`copyFrom` policy semantics | Plan AR-06 |
| UI propagation | `LayoutMeasureContext.emoji?`; full `caps.unicode` policy through `RenderRoot`/`DrawContext`/`Surface`/controls/geometry; `setCaps` reflow on widthMode or emoji change | Plan AR-07 |
| Tests/docs | New core/UI spec+impl tests; update superseded advisory capability JSDoc/guide/oracle assertions; regenerate skill/API surfaces; temporary benchmark evidence | Plan AR-08, AR-09 |

## Acceptance Criteria

1. `TextWidthPolicy`/resolver and policy-capable helpers/buffer are additive, documented with
   `@example`s, and keep legacy `wcwidth`/emoji defaults unchanged.
2. `narrow`/`wide`/`unknown` behavior matches RD-01 R1.2 for representative emoji clusters and is
   pinned by core/UI spec tests; `caps.unicode.emoji` influences UI measurement/drawing and
   `RenderRoot.setCaps` reflows on change.
3. Repeated non-ASCII `stringWidth`/UI measurement reuses segmentation/measurement deterministically,
   caches stay bounded under unique/hostile/overlong inputs, and results match uncached computation.
4. Hostile/lone-surrogate/control inputs remain safe/bounded; non-string/policy validation tests
   pass; superseded advisory docs/oracles are updated consistently; focused core/UI/docs checks,
   serial `yarn perf:check`, and `yarn verify:local` pass.
