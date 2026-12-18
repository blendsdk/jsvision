# Ambiguity Register: Maintenance (project specialist check)

> **Status**: Resolved
> **Last Updated**: 2026-12-17
> **Feature-Set**: Maintenance (`codeops/features/_maintenance/`)
> **CodeOps Artifact Schema**: 1

| # | Category | Ambiguity / Gap | Options Presented | User Decision | Status |
|---|---|---|---|---|---|
| 1 | Technical (complexity escalation) | Should a standing `i18n-reviewer` specialist be created for cross-package localization, accelerator, and translated-layout review? | Create standing reviewer / keep packet-supplied references / add concise guidance checklist | **Simplify**: add a concise i18n review trigger and checklist to `AGENTS.md`; create no specialist | ✅ Resolved |
| 2 | Technical (complexity escalation) | Should a standing `terminal-cell-reviewer` specialist be created for terminal-cell, Unicode-width, geometry, and fidelity review? | Create standing reviewer / keep packet-supplied references / add concise checklist to existing gate | **Simplify**: add the terminal-cell review checklist to `codeops/tv-fidelity-gate.md`; create no specialist | ✅ Resolved |

## Resolution Notes

### AR-1 — `i18n-reviewer` specialist gate

```text
Original goal: Reliable project-specific i18n review during CodeOps phases without unnecessary standing machinery.
Extra system or support code: Project-local reviewer agent, specialist brief, routing role, and AGENTS.md specialist index entry.
Why it may be needed: Repeated accelerator, translation-completeness, and translated-geometry findings across several i18n-related plans.
Evidence: packages/i18n/README.md:130-158; package.json:24-27,41; codeops/features/i18n/plans/i18n/08-phase-4-quality-review.md:12-20,49; codeops/features/i18n/plans/translated-layout-qa/08-phase-2-quality-review.md:11-25; codeops/features/code-editor/plans/code-editor-i18n/99-execution-plan.md:98.
Smallest solution that still works: Add a short i18n review trigger/checklist to AGENTS.md linking to packages/i18n/README.md, packages/docs-site/guide/i18n.md, and locale tests, with no agent files.
Extra cost: One brief, one generated agent file, one routing role, one AGENTS.md index entry, and ongoing synchronization with i18n tooling and documentation.
Independent verdict: Simplify — generic correctness/API reviewers already caught the cited findings; most checklist content already exists in canonical i18n docs and gates; the gap is packet discoverability, not missing expertise.
Direct user decision: Chose the smaller checklist alternative (no specialist created).
```

### AR-2 — `terminal-cell-reviewer` specialist gate

```text
Original goal: Reliable terminal-cell, Unicode-width, geometry, and Turbo Vision fidelity review during CodeOps phases without unnecessary standing machinery.
Extra system or support code: Project-local reviewer agent, specialist brief, routing role, and AGENTS.md specialist index entry.
Why it may be needed: Recurring clipping, display-cell width, grapheme/caret, and shadow/geometry findings across UI, editor, and translated-layout work.
Evidence: AGENTS.md:116-155; codeops/tv-fidelity-gate.md:16-55; codeops/features/group-box/plans/group-box/01-phase-reviews.md:17; codeops/features/i18n/plans/translated-layout-qa/08-phase-2-quality-review.md:16; 09-phase-3-quality-review.md:24; codeops/features/code-editor/plans/code-editor/08-phase-5-review-findings.md:17; 08-phase-2-review-findings.md:16.
Smallest solution that still works: Add a concise terminal-cell review checklist to the existing codeops/tv-fidelity-gate.md and require phase packets to point at it, with no agent files.
Extra cost: One brief, one generated agent file, one routing role, one AGENTS.md index entry, and ongoing overlap with the correctness-reviewer role and existing gate guidance.
Independent verdict: Simplify — existing general reviewers found the cited defects; AGENTS.md and the fidelity gate already carry the core rules; a shared checklist fixes discoverability with far less standing machinery.
Direct user decision: Chose the smaller checklist alternative (no specialist created).
```
