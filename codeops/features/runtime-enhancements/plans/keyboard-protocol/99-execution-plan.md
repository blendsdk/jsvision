# Execution Plan: Keyboard Protocol & Capability Truth

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 14:39
> **Progress**: 14/14 tasks (100%)
> **Preflight**: Refined 2026-12-17 — see [00-preflight-report.md](00-preflight-report.md)
> **CodeOps Artifact Schema**: 1

## Overview

Implement RD-03 in three specification-first phases: enhanced decoder grammar/hardening, opt-in
option/modes/restore/app wiring, then capability probe/table truth and docs/generated closure.

## Execution rule

Mark the active task `[~]`/`[x]` only after its stated verification using the CodeOps plan marker
tool; resume first `[~]` then `[ ]`. Every phase follows spec tests → red → implement → green →
implementation tests → verify. Never alter immutable spec expectations to match code; the only
exceptions are the two requirements-driven oracle amendments recorded in 07
(`input-function-keys.spec.test.ts` `99999u` printable scalar; `capability-detect.spec.test.ts`
ST-11 iTerm keyboard reason `'table'`), with all other component spec expectations intact.

## Phase summary

| Phase | Outcome | Tasks |
|---|---|---:|
| 1 | Enhanced keyboard decoder grammar and hostile-input hardening | 4 |
| 2 | Opt-in option, mode sequences, restore paths, application/host wiring | 5 |
| 3 | Capability probe/table refresh, truthful docs, generated surfaces, verification | 5 |
|  | **Total** | **14** |

## Phase 1: Enhanced keyboard decoder and security

> **Phase baseline tree**: 8c9061329f9174a102596c2a94be99cc51611f92
> **Reasoning**: xhigh — untrusted escape-sequence parser and modifier/key mapping
> **Expected modification set**: `packages/core/src/engine/input/keys.ts`, `decoder.ts` (and small
> internal input module if needed), `packages/core/src/engine/input/events.ts` and
> `packages/core/src/engine/capability/responses.ts` (named query kind + Kitty reply demux),
> explicit requirements-driven amendments to `packages/core/test/input-function-keys.spec.test.ts`
> (`99999u` printable scalar) and its impl rejection list, new core decoder specs/impl tests,
> roadmap transition rows

**Reference**: 03-02 · ST-4, ST-5 · Plan AR-04, AR-08

### Step 1.1: Specification tests

- [x] 1.1.1 `[spec-author]` Amend the recorded `input-function-keys.spec.test.ts` `99999u` case to ✅ (completed: 2026-12-17 13:51; keyboard decoder spec added; 99999u oracle amended)
  expect printable U+1869F (keep `57364:2u`/`57364;2;3u` drops), then add
  `packages/core/test/keyboard-decoder.spec.test.ts` covering ST-4/ST-5: Kitty CSI-u matrix,
  printable/named mapping incl. astral scalar, valid colon alternate/text validation/ignore,
  functional F1–F12, xterm `27;mod;code~` and CSI-u forms, keymap chord lookup, strict drop rules
  (invalid/control colon/text, modifier/event bits, unmapped PUA), parameterized SS3 whole-drop,
  chunk carry, query-reply demux with kinds, and legacy regression cases.
- [x] 1.1.2 Run focused core decoder specs and record expected red failures before production ✅ (completed: 2026-12-17 13:51; keyboard decoder specs red: 8 failed, 9 passed)
  changes.

### Step 1.2: Implementation

- [x] 1.2.1 Implement exact CSI-u/xterm modified-key parsing with colon alternate/text validation, ✅ (completed: 2026-12-17 13:52; enhanced decoder grammar implemented; focused decoder tests 22/22)
  printable scalar mapping incl. astral, mapping helpers, modifier/event/subparam filtering,
  parameterized SS3 whole-drop, and drop/resync behavior in
  `packages/core/src/engine/input/keys.ts`/`decoder.ts` while preserving legacy decoder paths and
  query reply priority; keep files under size thresholds (extract a small internal module if
  needed).

### Step 1.3: Green, implementation tests, and verification

- [x] 1.3.1 Turn Phase 1 specs green; add `packages/core/test/keyboard-decoder.impl.test.ts` for ✅ (completed: 2026-12-17 13:54; core tests 862/862, typecheck, check:docs, verify:local)
  hostile/fuzz/overflow/colon/text/SS3-leak/chunk-split/resync cases; run core
  typecheck/test/check:docs and `yarn verify:local`.

**Deliverable**: Pure input decoder supporting Kitty/xterm enhanced sequences with strict
filtering and unchanged legacy behavior.

**Verify**: `yarn verify:local`

## Phase 2: Option, protocol modes, restore, and app wiring

> **Phase baseline tree**: 55bb3e583615ee632ccbecb2974867e7414706d5
> **Reasoning**: high — host lifecycle mode ordering and guaranteed restore across all exit paths
> **Expected modification set**: core `host/types.ts`, `host/index.ts`, `modes.ts`, `host.ts`,
> `restore.ts`, `signals.ts`, `engine/index.ts`; UI `app/application.ts`, `app/run.ts`, `index.ts`;
> core/ui specs and impl tests; roadmap transition rows

**Reference**: 03-01 · ST-1..ST-3 · Plan AR-02, AR-03

### Step 2.1: Specification tests

- [x] 2.1.1 `[spec-author]` Add `packages/core/test/keyboard-protocol.spec.test.ts` and ✅ (completed: 2026-12-17 14:01; core/ui keyboard protocol specs added)
  `packages/ui/test/keyboard-protocol.spec.test.ts` covering ST-1–ST-3: default-off no bytes, auto
  selection matrix, exact enter/leave sequences/order, restore/stop/signal/suspend paths, and
  application/host option forwarding with JSDoc/type availability.
- [x] 2.1.2 Run focused core/ui protocol specs and record expected red failures before production ✅ (completed: 2026-12-17 14:01; core red 5/9, UI red 2/5 before implementation)
  changes.

### Step 2.2: Implementation

- [x] 2.2.1 Export `KeyboardProtocolMode`, add `keyboardProtocol` to `HostOptions`; pin internal ✅ (completed: 2026-12-17 14:02; core protocol option/modes/restore wired; focused 35/35, typecheck, check:docs)
  `ResolvedKeyboardProtocol`/`ModeOptions.keyboardProtocol`/`RestoreContext.keyboardProtocol` and
  `resolveKeyboardProtocol(caps, requested)` in `host/modes.ts`; add Kitty/modifyOtherKeys sequences
  in ordered enter/leave position (direct calls default null); resolve once from original caps and
  thread the same selection through `Host.start` enter/leave strings, `createRestore`, and signal
  resume/suspend/stop paths; add core-only JSDoc example.
- [x] 2.2.2 Add `keyboardProtocol` to `ApplicationOptions`/`RunContext`, forward through ✅ (completed: 2026-12-17 14:03; UI option/RunContext forwarding and type re-export; UI focused 5/5, typecheck, check:docs)
  `runApplication` to `createHost`, re-export type and add UI JSDoc example from UI entry; preserve
  default off and existing API signatures.

### Step 2.3: Green, implementation tests, and verification

- [x] 2.3.1 Turn Phase 2 specs green; add `packages/core/test/keyboard-protocol.impl.test.ts` and ✅ (completed: 2026-12-17 14:09; core 877/877, UI 2129/2129, typechecks, check:docs, verify:local)
  `packages/ui/test/keyboard-protocol.impl.test.ts` for resolution edges, non-TTY, restore
  idempotency, signal/suspend order, host option capture/teardown; run core/ui typecheck/test/
  check:docs and `yarn verify:local`.

**Deliverable**: Opt-in enhanced keyboard protocol with deterministic sequences and guaranteed
restore across host/application paths.

**Verify**: `yarn verify:local`

## Phase 3: Capability probe/table, docs truth, and closure

> **Phase baseline tree**: d9d471a192a7d28d750c5b122ca106646993e1f6
> **Reasoning**: high — protocol reply parsing, terminal support claims, and public docs accuracy
> **Precondition**: complete and verify the `unicode-text` plan (RD-02) before documenting
> `unicode.widthMode` consumption / `unicode.emoji` advisory truth; describe shipped behavior only.
> **Expected modification set**: core `capability/table.ts`, `query.ts`, `responses.ts`, `profile.ts`,
> `index.ts`; `input/events.ts` (`QueryResponse.kind`); explicit requirements-driven amendment to
> `packages/core/test/capability-detect.spec.test.ts` ST-11; docs-site guides + affected guide
> tests (`keyboard-and-clipboard-guide.*`, `terminal-capabilities-guide.*`); CHANGELOG; generated
> API/skill surfaces (`packages/docs-site/api/**`, `tools/jsvision-skill/references/api/**`);
> capability specs/impl tests; `codeops/file-size-decisions.md`; roadmap rows

**Reference**: 03-03 · ST-6..ST-8 · Plan AR-05, AR-06

### Step 3.1: Specification tests

- [x] 3.1.1 `[spec-author]` Update the recorded `capability-detect.spec.test.ts` ST-11 iTerm ✅ (completed: 2026-12-17 14:12; capability specs added; ST-11 oracle amended)
  `reasons.keyboard` expectation to `'table'`, then add
  `packages/core/test/keyboard-capability.spec.test.ts` covering ST-6–ST-8: query requests
  `CSI ? u`/`CSI ? 4 m`, bounded reply parsing/kinds (`kitty-flags`/`xtqmodkeys`)/hint merge with
  sync2026 (including value 0 supported, 65535/out-of-range/malformed rejected),
  timeout/cap/passthrough/security, verified table entries/caveats/precedence, and narrow contract
  assertions for docs/API availability updated in Step 3.2.
- [x] 3.1.2 Run focused capability specs and record expected red failures before production ✅ (completed: 2026-12-17 14:13; capability red: 7 failed, 15 passed)
  changes.

### Step 3.2: Implementation and documentation

- [x] 3.2.1 Add keyboard query sequences and exact bounded reply grammars/kinds/hints merge in ✅ (completed: 2026-12-17 14:14; queries/hints/table/profile docs implemented; focused 54/55 pending docs step)
  `capability/query.ts`/`responses.ts`/`input/events.ts`; add evidence-backed
  WezTerm/Ghostty/Windows Terminal/VS Code/iTerm2/Alacritty table updates/caveats and precedence;
  update `KeyboardCaps`/`UnicodeCaps` JSDoc truth per the verified RD-02 state (no width-model
  override claim).
- [x] 3.2.2 Update `keyboard-and-clipboard.md`/`terminal-capabilities.md` (+ affected guide tests), ✅ (completed: 2026-12-17 14:27; guides/tests/CHANGELOG/API+skill surfaces updated; docs guide tests 74/74, skill:check pass)
  public JSDoc/examples, CHANGELOG, and regenerate API/skill surfaces (`yarn docs:api`,
  `yarn skill:api`).

### Step 3.3: Green, implementation tests, and verification

- [x] 3.3.1 Turn Phase 3 specs green; add `packages/core/test/keyboard-capability.impl.test.ts` for ✅ (completed: 2026-12-17 14:39; core 891/891, capability 29/29, docs guides 74/74, skill/checkdocs/verify:local; review clean)
  malformed/duplicate/mixed reply, value-bound/query-kind, and table-precedence edges; run focused
  core/ui/docs/skill checks and `yarn verify:local`; revise and complete quality review.

**Deliverable**: Verified keyboard capability probing/table entries, truthful capability docs, and
synchronized generated surfaces.

**Verify**: `yarn verify:local`

## Dependencies

```text
Phase 1 decoder grammar
    ↓
Phase 2 option/modes/restore/app
    ↓
Phase 3 capability/docs closure (requires unicode-text/RD-02 complete for widthMode/emoji truth)
```

## Success Criteria

1. All 14 tasks completed in specification-first order with evidence.
2. RD-03 acceptance criteria pass; existing default-off/legacy tests remain green except the two
   explicitly recorded requirements-driven spec oracle amendments (`99999u` printable scalar;
   iTerm `reasons.keyboard === 'table'`).
3. Enhanced sequences decode correctly (validated colon/text, printable scalars incl. astral);
   unsupported/malformed/control/parameterized-SS3 sequences drop whole without leaking keys;
   restore works on all exit/suspend paths.
4. Probe/table entries have bounded reply validation, named kinds, cited evidence/config/version
   caveats, and tests; capability docs state support vs activation, RD-02 field truth (after
   unicode-text), and generated API/skill synchronization.
5. Focused checks and `yarn verify:local` pass; CI owns authoritative `yarn verify`.
