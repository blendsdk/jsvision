# Findings Ledger: unicode-text

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MAJOR | core/render/buffer | fixed |
| RV-002 | 1 | MINOR | core/render/glyphs | fixed |

### Phase 1 review evidence

- Reviewer: `phase-reviewer` on phase diff against baseline tree `ac428d676196d38054477b07ae4840b2ccdfdff4`; 2 findings (1 MAJOR, 1 MINOR), no CRITICAL.
- RV-001 fix: `ScreenBuffer.box` writes border chrome as one cell per column (`writeChrome`) and `fillRect`
  tiles wide clusters inside the rectangle, clipping an odd trailing column to a space; covered by
  ambiguous-wide border/fill tests.
- RV-002 fix: `fallbackGlyph` scans every code point in a cell cluster before deciding non-UTF-8
  fallback; covered by the ASCII-base keycap fallback test.
- Re-review (scoped to the fix diff): both RV-001 and RV-002 resolved; no findings remain.
- File-size check: `packages/core/test/unicode-text.spec.test.ts` measured 364 test lines (signal 300);
  dispatched judge returned `split` with a width/screen-buffer seam. Per the spec-test rule it is not
  split during this plan and remains a follow-up mini-plan candidate.
