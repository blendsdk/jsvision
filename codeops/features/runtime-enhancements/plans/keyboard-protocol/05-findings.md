# Findings Ledger: keyboard-protocol

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MINOR | capability/docs | fixed |
| RV-002 | 1 | MINOR | input/modifiers | fixed |
| RV-003 | 1 | MINOR | input/security | fixed |

### Phase 1 review evidence

- Reviewer: `phase-reviewer` on the phase diff against baseline tree
  `8c9061329f9174a102596c2a94be99cc51611f92`; 3 findings (0 CRITICAL, 0 MAJOR, 3 MINOR).
- RV-001 fix: `matchCsi` JSDoc now lists the bounded Kitty flags reply alongside DA/DECRPM.
- RV-002 fix: shared `Modifiers`/`NO_MODS`, legacy modifier validation/decoding, and a single
  bit-to-flags helper live in `input/enhanced-keys.ts`; `keys.ts` reuses them so legacy, Kitty,
  and xterm paths cannot drift.
- RV-003 fix: decimal fields are capped at 16 digits (safe-integer width) in the enhanced parser;
  hostile tests cover 800-leading-zero key, alternate, and modifier fields.
- File-size check: all changed source/test files were under thresholds (`keys.ts` 486, new
  `enhanced-keys.ts` 209, new spec/impl tests 277/241); no file-size verdict rows needed.
- No CRITICAL/MAJOR findings; no re-review required for MINOR-only fixes.
