# Findings Ledger: Text Width Policy & Measurement Cache

> **Document**: 05-findings.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MAJOR | `src/engine/render/width.ts`, tests | fixed — emoji-presentation code points (including regional indicators and modifiers) now measure 2 under wide/unknown and 1 under narrow; ST-3 covers all policies |
| RV-002 | 1 | MINOR | `src/engine/render/buffer.ts`, `width.ts` | fixed — ScreenBuffer/fill/box/clone/copyFrom JSDoc updated for full policy; wide-compatible typo fixed |
| RV-003 | 1 | MINOR | `src/engine/render/buffer.ts`, `text/width.ts` | fixed — buffer writes/clips use graphemeWidthResolved; canonical interned policies remove per-call allocations |
| PE-001 | 1 | MAJOR | `src/engine/render/width.ts`, `text/width.ts` | fixed — six canonical frozen policies intern resolution; ASCII fast path precedes resolution |
| PE-002 | 1 | MAJOR | `src/engine/render/buffer.ts` | fixed — buffer uses graphemeWidthResolved with stored canonical policy; no per-cell policy allocations |
| PE-003 | 1 | MINOR | `src/engine/text/segment.ts` | fixed — graphemeSegments streams lazily and caches only fully consumed strings; boundary helpers stream unless a cache hit exists |
| PE-004 | 1 | MINOR | `src/engine/text/width.ts` | fixed — measurement cache keys on canonical policy identity; no per-call policy-key string allocation |

## Review evidence

- Phase 1 independent correctness review: RV-001 (major regional-indicator wide/unknown charWidth contract), RV-002/RV-003 (minor JSDoc/allocations).
- Phase 1 independent performance audit: PE-001/PE-002 (major per-call policy allocation and per-cell buffer re-resolution), PE-003/PE-004 (minor lazy segmentation and cache-key allocation).
- Scoped re-review: FIXED — all Phase 1 findings RV-001–RV-003 and PE-001–PE-004 verified resolved; no new critical/major findings (non-blocking note: uncached boundary/partial scans re-segment by design).
