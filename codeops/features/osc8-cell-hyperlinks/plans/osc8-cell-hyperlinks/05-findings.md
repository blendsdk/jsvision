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
| RV-101 | 2 | MAJOR | `packages/ui/src/surface/surface-view.ts` | fixed — SurfaceView.draw forwards sanitized cell links; impl test covers linked SurfaceView + OSC 8 output |
| RV-102 | 2 | MAJOR | `packages/examples/kitchen-sink/stories/hyperlinks.story.ts`, story spec | fixed — short unclipped story lines for realistic/narrow sizes with dynamic capability status; spec now pins width-layout/shared-row parity and unclipped status/hints |
| RV-103 | 2 | MAJOR | `packages/examples/test/hyperlinks-story.spec.test.ts` | fixed — oracle now compares cell `{char,width}` for non-status rows, cell widths globally, unmounts render root, and checks status/hints at 54×12/48×12 |
| RV-104 | 2 | MINOR | `packages/ui/src/surface/surface.ts` | fixed — resize clears link when a linked wide glyph's continuation cannot survive |
| RV-105 | 2 | MINOR | `packages/ui/src/view/draw-context.ts` | fixed — removed unused sanitized-link defaults; unmasked core set boundary documented |
| RV-106 | 2 | MINOR | `packages/ui/src/view/types.ts` | fixed — accurate DrawContext text/fillRect docs with params and copy-pasteable examples |

## Review evidence

- Phase 1 independent correctness/security review (general reviewer on commit `af2fae893` vs baseline `c7472a6729552dccd592e4cc856315bfc4c6dc8a`): no critical/major findings; three minor findings fixed/recorded above. Security/serialization checks clean (URL allowlist/control rejection, capability-gated coalesced transitions, closes before resets/frame end, link-free byte parity, check:docs clean).
- Phase 2 independent correctness/security review (general reviewer on commits `019fccde1`/`1ffcb25c1` vs baseline `43da80730b2cc032165507c2c7bb56f8193a08ef`): three major findings (SurfaceView link propagation, story clipping, spec parity oracle) and three minor findings fixed above; runtime decision recorded as AR-10.
- Final verification: core 135 files/930 tests, UI 366 files/2185 tests, examples focused 77 + API reference 13, docs focused 51, typechecks/check:docs/skill:check/verify:local pass; full CI owns `yarn verify`.

## Issue closes

| Issue | PR | Commits | Branch | State |
|-------|----|---------|--------|-------|
| gh:214 | — (direct push to integration branch; no PR) | 15b9e4f8b, af2fae893, e5d9c7820, 505b9ff4a, 019fccde1, 0a7fdac4d, 1ffcb25c1, 2a33e502d | develop | closed #214 |
