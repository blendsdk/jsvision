# File-size decisions

> Written only by the `assess-file-size` skill. One row per file; the newest verdict wins.
> **CodeOps Artifact Schema**: 1

| Path | Verdict | Reason | Lines | Date |
|------|---------|--------|-------|------|
| packages/docs-site/test/text-unicode-and-cells-guide.impl.test.ts | keep-whole | Single implementation-hardening suite for one guide course; shared private helpers span all describes and a split would duplicate or export test internals | 347 | 2026-12-17 |
| packages/docs-site/test/text-unicode-and-cells-guide.spec.test.ts | keep-whole | Single immutable course contract oracle for one guide and its two laboratories; shared fixtures span sections and splitting would duplicate them | 438 | 2026-12-17 |
| packages/ui/test/input-unicode.spec.test.ts | keep-whole | Single immutable oracle for one component (Input) Unicode/cluster behavior; shared fixtures and helpers span every section and splitting would duplicate setup or export test internals | 306 | 2026-12-17 |
