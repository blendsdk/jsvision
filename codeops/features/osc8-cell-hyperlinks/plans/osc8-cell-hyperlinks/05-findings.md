# Findings Ledger: OSC 8 Cell Hyperlinks

> **Document**: 05-findings.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MINOR | `packages/core/src/engine/render/buffer.ts` | fixed — constructor fill style now sanitizes and applies `fill.link` to initial cells; impl test covers valid/invalid fill links |
| RV-002 | 1 | MINOR | `packages/core/test/osc8-hyperlinks.spec.test.ts` | fixed/recorded — spec helper now pins `unicode.utf8: true` so wide glyph expectations are internally consistent; fixture correction documented in commit history |
| RV-003 | 1 | MINOR | `packages/core/src/engine/render/buffer.ts` | fixed — class JSDoc lists only real link-clearing paths (plain writes and blank/orphan repairs) |

## Review evidence

- Phase 1 independent correctness/security review (general reviewer on commit `af2fae893` vs baseline `c7472a6729552dccd592e4cc856315bfc4c6dc8a`): no critical/major findings; three minor findings fixed/recorded above. Security/serialization checks clean (URL allowlist/control rejection, capability-gated coalesced transitions, closes before resets/frame end, link-free byte parity, check:docs clean).
