# File-size decisions

> Written only by the `assess-file-size` skill. One row per file; the newest verdict wins.
> **CodeOps Artifact Schema**: 1

| Path | Verdict | Reason | Lines | Date |
|------|---------|--------|-------|------|
| packages/code-editor/src/controller.ts | keep-whole | Single controller facade; issue moves new rebase logic to a focused module and splitting shared lifecycle state is out of scope | 1296 | 2026-12-17 |
| packages/code-editor/src/ui/code-editor.ts | keep-whole | Single terminal view choreography class; change swaps one projection source and splitting shared viewport and routing state is out of scope | 785 | 2026-12-17 |
| packages/code-editor/src/ui/syntax-continuity.spec.test.ts | keep-whole | One immutable specification oracle for syntax continuity; shared fixtures and one render/edit/analyze flow across seven describes would be fragmented or duplicated by a split | 355 | 2026-12-17 |
| packages/docs-site/test/text-unicode-and-cells-guide.impl.test.ts | keep-whole | Single implementation-hardening suite for one guide course; shared private helpers span all describes and a split would duplicate or export test internals | 347 | 2026-12-17 |
| packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts | keep-whole | Single immutable course contract oracle for one guide and its two laboratories; shared fixtures span sections and splitting would duplicate them | 438 | 2026-12-17 |
| packages/ui/test/input-unicode.spec.test.ts | keep-whole | Single immutable oracle for one component (Input) Unicode/cluster behavior; shared fixtures and helpers span every section and splitting would duplicate setup or export test internals | 306 | 2026-12-17 |
