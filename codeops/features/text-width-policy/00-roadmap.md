# Roadmap: Text Width Policy & Measurement Cache

> **Feature-Set**: Text Width Policy & Measurement Cache
> **Status**: Done
> **Created**: 2026-12-17
> **Last Updated**: 2026-12-17 18:45
> **Progress**: 1 / 1 RDs implemented
> **CodeOps Artifact Schema**: 1

Consume `caps.unicode.emoji` through an explicit `TextWidthPolicy` (width mode + emoji policy) in
core/UI measurement and drawing, and add bounded deterministic caching for repeated non-ASCII text
measurement (GitHub issue #212).

## Legend

⬜ Backlog · ✏️ RD Drafted · 🔎 RD Preflighted · 📋 Plan Created · 🔬 Plan Preflighted · 🔄 Executing · ✅ Done · ⛔ Blocked · ⏸️ Deferred

## Tracker

| ID | Title | RD | Plan | Stage | Status | Last Updated | Notes |
|----|-------|----|------|-------|--------|--------------|-------|
| RD-01 | Emoji width policy & bounded text measurement cache | [RD-01](requirements/RD-01-emoji-width-policy-and-measurement-cache.md) | [text-width-policy](plans/text-width-policy/00-index.md) | Done | ✅ | 2026-12-17 18:45 | GitHub issue #212; 19/19 tasks; core/UI policy propagation + bounded caches; reviews fixed; benchmark recorded |
