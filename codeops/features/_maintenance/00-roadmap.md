# Roadmap: Maintenance

> **Feature-Set**: Maintenance
> **Status**: In Progress
> **Created**: 2026-07-23
> **Last Updated**: 2026-12-18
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
| T-06 | Pin all CI workflows to single Node 24 LTS | — | [single-node-lts](plans/single-node-lts/99-execution-plan.md) | Done | ✅ | 2026-12-18 | 3 OSes × Node 24; toolchain spec 5/5; verify:local green |
| T-07 | Migrate the monorepo toolchain from Yarn 1 to pnpm 12 | — | [pnpm-migration](plans/pnpm-migration/99-execution-plan.md) | Done | ✅ | 2026-12-18 | Full `pnpm verify` green (turbo 19/19 + perf); docs:check 21/21; audit clean |
| T-08 | Fix pnpm release blockers | — | [pnpm-release-hardening](plans/pnpm-release-hardening/99-execution-plan.md) | Done | ✅ | 2026-12-18 | Lockstep 1.4.1 workspace preservation; Code Editor release check green |
| T-09 | Adopt npm trusted publishing (OIDC) for releases | — | [npm-trusted-publishing](plans/npm-trusted-publishing/99-execution-plan.md) | Executing | 🔄 | 2026-12-18 | All 7 trusted publishers configured; Release uses push-to-master (npm rejects pull_request_target OIDC) |
