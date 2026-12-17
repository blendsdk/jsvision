# Testing Strategy: Keyboard Protocol & Capability Truth

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

| Code type | Target |
|---|---|
| Core decoder/modes/host/capability logic | 90% |
| UI option wiring/docs | 70% |
| Docs/glue | 60% |

- Spec tests derive from RD-03/component specs and are written before implementation; implementation
  tests follow green. Existing default-off tests and decoder specs are regression oracles.
- Test slices: N/A — full verify only. Local gate `yarn verify:local`; focused core/ui/docs commands
  in tasks; CI owns authoritative `yarn verify`.

## Specification Test Cases

### Option, modes, restore, app wiring

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `Host`/`Application` with option omitted/`'off'` and caps keyboard true | Enter/leave bytes contain no Kitty (`CSI >..u`/`<`)/modifyOtherKeys (`CSI >4;..m`) sequences; existing default host/decoder behavior unchanged | RD-03 R3.1 / Plan AR-02 |
| ST-2 | `keyboardProtocol: 'auto'` with caps matrix: kitty true, only modifyOtherKeys true, neither; fake runtime start/stop/suspend/resume/exit | Exact selection per matrix; Kitty emits `CSI > 1 u` on enter and `CSI < u` on leave; modifyOtherKeys emits `CSI > 4 ; 2 m` / `CSI > 4 ; 0 m`; order after other enter modes/before leave modes; every restore path emits matching leave exactly once | RD-03 R3.1, R3.2 / Plan AR-02, AR-03 |
| ST-3 | `Application.run()`/`RunContext` forwards `keyboardProtocol`; UI `ApplicationOptions` default/explicit | Host receives option; default off; explicit `'auto'` applied; no EventLoop signature changes | RD-03 R3.1 / Plan AR-02 |

### Decoder grammar and security

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-4 | CSI-u matrix and xterm forms | `CSI 13;2u`→enter shift; `13;5u` ctrl; `13;6u` ctrl+shift; `9;2u` tab shift; `127;2u` backspace shift; `32;2u` space shift; `97;5u`→`a` ctrl codepoint 97; `57364u`→f1; `CSI 27;2;13~`→enter shift; `CSI 27;5;97~`→a ctrl; named omit codepoint, printable include it; keymap matches shift/ctrl+enter chords | RD-03 R3.3 / Plan AR-04 |
| ST-5 | Unsupported/hostile cases: super/hyper/meta/caps/num modifier bits, event types 2/3, unknown PUA, bad scalars, empty/overflow/colon-malformed params, split chunks, query reply in same stream | No events emitted for dropped sequences; following valid input still decodes; incomplete carries work; `CSI ? 1 u` query reply never appears as key event; legacy CSI/SS3/UTF-8/control/keymap behavior unchanged | RD-03 R3.3, R3.4 / Plan AR-04 |

### Capability probe, table, and docs

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-6 | Stub `TerminalQuery` replies containing DA1/DA2/XTVERSION/DECRPM sync + `CSI ? 1 u` + `CSI > 4 ; 2 m` mixed with real keys/malformed/oversized/timeout | Requests include `\x1b[?u` and `\x1b[?4m`; resolved profile gets sync2026 + keyboard kittyFlags/modifyOtherKeys hints; real bytes passthrough; timeout/cap fallback unchanged; malformed/partial not claimed | RD-03 R3.5 / Plan AR-05 |
| ST-7 | `lookupTable` env cases for WezTerm, Ghostty (`TERM_PROGRAM`/`TERM=xterm-ghostty`), Windows Terminal, VS Code, iTerm2, Alacritty plus existing/unknown cases | New entries return specified verified fields; precedence remains; multiplexer/unknown/conservative fallback intact; xterm-ghostty matches ghostty before xterm prefix | RD-03 R3.6 / Plan AR-05 |
| ST-8 | JSDoc/guides/generated API/skill checks | `KeyboardProtocolMode`/option docs include defaults/auto/restore/example; guides explain activation vs support, widthMode consumption, emoji advisory; API/skill generated outputs current | RD-03 R3.7, R3.8 / Plan AR-05, AR-06 |

## Test Categories

### Specification Tests

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/keyboard-decoder.spec.test.ts` | ST-4, ST-5 | Core decoder grammar/security |
| `packages/core/test/keyboard-protocol.spec.test.ts` | ST-1, ST-2 | Core modes/options/restore |
| `packages/ui/test/keyboard-protocol.spec.test.ts` | ST-3 | UI application option wiring |
| `packages/core/test/keyboard-capability.spec.test.ts` | ST-6, ST-7, ST-8 | Capability probe/table/docs contracts |

### Implementation Tests

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/keyboard-decoder.impl.test.ts` | Colon variants, bounds/overflow, fuzz corpus, chunk splits, resync, modifier matrices | High |
| `packages/core/test/keyboard-protocol.impl.test.ts` | Resolve edge cases, restore idempotency, non-TTY, suspend/resume signal spy, sequence order details | High |
| `packages/ui/test/keyboard-protocol.impl.test.ts` | Application run host option capture/teardown with fake runtime/streams, callback clearing | Medium |
| `packages/core/test/keyboard-capability.impl.test.ts` | Duplicate/mixed replies, matcher edge shapes, table precedence/prefix ordering | High |

### End-to-End Tests

Existing host PTY e2e/signal suites remain coverage; no new terminal harness (protocol correctness
is pure byte/fake-runtime tested; real terminal behavior depends on the terminal implementation).

## Test Data

- Byte literals for decoder sequences; fixed caps via `resolveCapabilities` overrides (kitty true,
  modifyOtherKeys true, both, neither).
- Stub `TerminalQuery` streams (like existing `capability-query.spec.test.ts`) for probe tests.
- Fake runtime/streams (`host-doubles.ts`, UI host doubles) for enter/leave/restore/suspend/stop.
- Env maps for table precedence cases; no real TTY required.

## Security Assertions

- All new sequence grammars reject malformed, oversized, non-decimal, out-of-range, surrogate,
  unsupported modifier/event/subparam inputs without throwing or emitting events.
- Query replies remain isolated on `queries`; no raw key/query bytes are logged.
- Only fixed constant protocol sequences are written, and only when opted in and caps support.
- Fuzz/hardening corpora include mixed escape sequences, repeated delimiters, and boundary numbers.

## Verification Checklist

- [ ] ST cases written/red before implementation and green after without changing expectations
- [ ] Existing default-off host tests and legacy keyboard specs stay green
- [ ] Implementation/fuzz tests added after green
- [ ] Guides/JSDoc/CHANGELOG updated; API/skill generated surfaces checked
- [ ] Focused core/ui/docs checks and `yarn verify:local` pass; CI runs authoritative `yarn verify`
