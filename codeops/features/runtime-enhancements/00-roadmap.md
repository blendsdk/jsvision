# Roadmap: Runtime Enhancements

> **Feature-Set**: Runtime Enhancements
> **Status**: Done
> **Created**: 2026-12-17
> **Last Updated**: 2026-12-17 14:40
> **Progress**: 3 / 3 RDs implemented (all plans complete)
> **CodeOps Artifact Schema**: 1

Improvements selected from the `@jsvision/core` + `@jsvision/ui` review: single-owner frame
serialization/snapshot reuse, grapheme/width-correct Unicode text and Input, and opt-in enhanced
keyboard protocol with truthful capability detection.

## Legend

⬜ Backlog · ✏️ RD Drafted · 🔎 RD Preflighted · 📋 Plan Created · 🔬 Plan Preflighted · 🔄 Executing · ✅ Done · ⛔ Blocked · ⏸️ Deferred

## Tracker

| ID | Title | RD | Plan | Stage | Status | Last Updated | Notes |
|----|-------|----|------|-------|--------|--------------|-------|
| RD-01 | Render pipeline performance & single-owner frame output | [RD-01](requirements/RD-01-render-pipeline-performance.md) | [render-pipeline](plans/render-pipeline/00-index.md) | Done | ✅ | 2026-12-17 | Preflight passed; 13/13 tasks complete; core snapshot/serializer/host seam + UI RenderRoot/run integration; reviews resolved, perf checks green |
| RD-02 | Unicode grapheme text, width mode & Input correctness | [RD-02](requirements/RD-02-unicode-grapheme-text.md) | [unicode-text](plans/unicode-text/00-index.md) | Done | ✅ | 2026-12-17 | Preflight passed; 15/15 tasks complete; core grapheme/width tables, UI layout width mode, grapheme-aware Input; reviews resolved, docs/API/skill surfaces synchronized |
| RD-03 | Enhanced keyboard protocol & capability truth | [RD-03](requirements/RD-03-keyboard-protocol-capability-truth.md) | [keyboard-protocol](plans/keyboard-protocol/00-index.md) | Done | ✅ | 2026-12-17 | Preflight passed; 14/14 tasks complete; decoder grammar/hardening, opt-in protocol activation/restore, verified probes/table/docs/API; reviews resolved; spec-test split candidates deferred |

## Requirements documents

See [requirements/README.md](requirements/README.md) for overview, domain lenses, glossary, and
cross-RD decisions. Zero-Ambiguity Gates passed on 2026-12-17 (requirements 16/16, plans 6/6, 9/9,
8/8).

## Suggested implementation order

| Order | Plan | Outcome |
|---|---|---|
| 1 | `render-pipeline` | Single serialization per frame, reusable snapshots, no-op skip, byte-preserving serializer hot path, adapted caps sync |
| 2 | `unicode-text` | Grapheme-aware cells/wrap/layout/width mode and grapheme-aware Input editing/rendering |
| 3 | `keyboard-protocol` | Opt-in Kitty/modifyOtherKeys activation/decoding/restore, verified capability probe/table/docs |
