# Roadmap: Maintenance

> **Feature-Set**: Maintenance
> **Status**: In Progress
> **Created**: 2026-07-23
> **Last Updated**: 2026-12-17 15:30
> **Progress**: n/a
> **CodeOps Artifact Schema**: 1

## Legend

⬜ Backlog · ✏️ RD Drafted · 🔎 RD Preflighted · 📋 Plan Created · 🔬 Plan Preflighted · 🔄 Executing · ✅ Done · ⛔ Blocked · ⏸️ Deferred

## Tracker

| ID | Title | RD | Plan | Stage | Status | Last Updated | Depends-on / Blocker |
|----|-------|----|------|-------|--------|--------------|----------------------|
| T-01 | Prevent post-merge release drift | — | [release-preflight](plans/release-preflight/99-execution-plan.md) | Done | ✅ | 2026-07-23 | — |
| T-02 | Isolate performance budgets from parallel verification | — | [serial-performance-gate](plans/serial-performance-gate/99-execution-plan.md) | Done | ✅ | 2026-07-23 | — |
| T-03 | Unify clipboard behavior across widgets and hosts | — | [clipboard-consistency](plans/clipboard-consistency/99-execution-plan.md) | Done | ✅ | 2026-07-27 | — |
| T-04 | Split the oversized guide spec test files | — | [split-guide-spec-tests](plans/split-guide-spec-tests/99-execution-plan.md) | Done | ✅ | 2026-12-17 | 6 focused spec files, 54/54 tests |
| T-05 | Deduplicate cross-package re-exports in the skill API reference | — | [dedupe-skill-api-reexports](plans/dedupe-skill-api-reexports/99-execution-plan.md) | Done | ✅ | 2026-12-17 | API specs 13/13; skill:check green |
