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

## Phase 2 review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 2 | MINOR | docs/roadmap | fixed |
| RV-002 | 2 | MINOR | host/JSDoc | fixed |
| RV-003 | 2 | MINOR | ui/docs | fixed |

### Phase 2 review evidence

- Reviewer: `phase-reviewer` on the phase diff against baseline tree
  `55bb3e583615ee632ccbecb2974867e7414706d5`; 3 findings (0 CRITICAL, 0 MAJOR, 3 MINOR).
- RV-001 fix: feature roadmap RD-03 notes now record phases 1–2 complete and Phase 3 in progress.
- RV-002 fix: `ModeOptions`, `enterMode`/`leaveMode`, and `createRestore` JSDoc now describe the
  keyboard protocol option/field and strict-inverse ordering.
- RV-003 fix: `ApplicationOptions.keyboardProtocol` now refers to the effective `caps` profile
  (explicit or detected), and the UI entry comment lists `KeyboardProtocolMode`.
- File-size check: all changed source/test files under thresholds (host 389/46/125/94/232/195,
  UI app 576/228/index 323, new specs/impl 157/166/100/103); no verdict rows needed.
- No CRITICAL/MAJOR findings; no re-review required for MINOR-only fixes.

## Phase 3 review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 3 | MINOR | capability/JSDoc | fixed |
| RV-002 | 3 | MINOR | docs/lifecycle | fixed |
| RV-003 | 3 | MINOR | docs/table-caveat | fixed |
| RV-004 | 3 | MINOR | capability/spec | fixed |
| RV-005 | 3 | MINOR | capability/tests | fixed |
| RV-006 | 3 | MINOR | skill/generator | report-only follow-up |

### Phase 3 review evidence

- Reviewer: `phase-reviewer` on the phase diff against baseline tree
  `d9d471a192a7d28d750c5b122ca106646993e1f6`; 6 findings (0 CRITICAL, 0 MAJOR, 6 MINOR).
- RV-001 fix: `resolveCapabilitiesAsync` JSDoc now separates accepted Kitty flags `0–65535` from
  rejected XTQMODKEYS `65535`/out-of-range/overflow replies; `RuntimeHint` names the accepted
  `CSI > 4 ; <value> m` reply form.
- RV-002 fix: capability docs now state only capability resolution stays synchronous by default and
  `createApplication()` never calls `resolveCapabilitiesAsync()` automatically; they no longer claim
  `Application.run()` is synchronous or that no startup probe occurs. Guide test pins the accurate
  wording.
- RV-003 fix: WezTerm caveat now states static hints advertise Kitty + modifyOtherKeys, `'auto'`
  prefers Kitty, default-config Kitty pushes are ignored, overriding `keyboard: { kittyFlags: false }`
  selects modifyOtherKeys, and the live probe only adds positive hints.
- RV-004 fix: ST-8 spec now asserts the updated `UnicodeCaps`/`KeyboardCaps` JSDoc truth, core/UI
  option `@example`s, and generated skill-API entries for both interfaces and option
  defaults/restore.
- RV-005 fix: truncated reply tokens are verified through `runQueries` (no hint, bytes preserved);
  the guide test pins value-0 semantics with an exact non-vacuous phrase.
- RV-006 report-only: duplicated `KeyboardProtocolMode` section/count in the generated skill API is
  a pre-existing generator cross-package re-export dedupe limitation (also affects other re-exports);
  fixing it would require a bounded skill-generator change outside this plan's scope. Follow-up
  candidate.
- Requirements-driven docs oracle update: `keyboard-and-clipboard-guide.spec.test.ts` and
  `terminal-capabilities-guide.spec.test.ts` gained assertions for the new opt-in protocol, probe
  bounds/caveats, and Unicode field truth; existing assertions remain intact.
- File-size check: all changed source/test code files under thresholds (capability files 255/176/
  158/178/223; new spec/impl tests 236/190). Dispatched judges returned `split` for
  `packages/docs-site/test/keyboard-and-clipboard-guide.spec.test.ts` (660 lines) and
  `packages/docs-site/test/terminal-capabilities-guide.spec.test.ts` (judged 586 lines, 590 after
  review-fix assertions); both are `*.spec.test.ts`, so the spec-test immutability rule applies — no
  split, no registry write, listed as follow-up mini-plan candidates.
- No CRITICAL/MAJOR findings; no re-review required for MINOR-only fixes.
