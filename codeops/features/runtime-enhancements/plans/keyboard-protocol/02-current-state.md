# Current State: Keyboard Protocol & Capability Truth

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `72fe7c55a50c98429e5d29eb60f637dca1e2e97f`
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `CapabilityProfile.keyboard` has `kittyFlags`/`modifyOtherKeys`; the table marks `xterm-kitty`
  `kittyFlags: true` and `xterm` `modifyOtherKeys: true`, while `modes.ts` notes the protocol is
  intentionally not enabled and emits no keyboard bytes (`capability/table.ts:57-61,95-100`;
  `host/modes.ts:12-14`).
- `keys.ts` parses CSI-u `CSI <n>;<mod> u` only for `KITTY_FUNCTION_KEYS` (F1–F12,
  `57364..57375`); `CSI 13;2u` (Shift+Enter), `CSI 13;5u`, `CSI 32;2u` decode to no events
  (`input/keys.ts:91,239-251`). xterm `CSI 27 ; mod ; code ~` falls through `TILDE_KEYS` and is
  dropped.
- `modes.ts` builds enter/leave private-mode sequences; `restore.ts` calls
  `leaveMode(caps, { focus })` itself; no keyboard protocol selection exists.
- `HostOptions`/`ApplicationOptions`/`RunContext` have no keyboard protocol option;
  `Application.run()` creates the host with focus/width options only
  (`ui/src/app/application.ts`, `app/run.ts`).
- `capability/query.ts` requests DA1/DA2/XTVERSION/sync DECRPM; `responses.ts` `RuntimeHint` only
  carries `sync2026`; `parseResponses` only copies sync2026. Default `createApplication` uses
  synchronous `resolveCapabilities()`.
- Existing tests assert default-off host mode output contains no keyboard sequences
  (`host.impl.test.ts:83-94`), and capability/decoder/keymap specs cover legacy behavior.
- Guides `keyboard-and-clipboard.md` / `terminal-capabilities.md` mention capabilities but not
  activation-vs-support or the dead/limited fields.

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/input/keys.ts` | Keyboard token decoder | Add CSI-u/xterm grammars, mapping tables, strict filtering; keep legacy paths |
| `packages/core/src/engine/input/decoder.ts` | Byte scan/demux | Route new sequences, keep query reply isolation/incomplete carry |
| `packages/core/src/engine/host/types.ts` | Host public types | Add `KeyboardProtocolMode`, `keyboardProtocol` option, JSDoc examples |
| `packages/core/src/engine/host/modes.ts` | Enter/leave sequences | Add keyboard protocol entries in order; strict inverse |
| `packages/core/src/engine/host/host.ts`, `restore.ts`, `signals.ts` | Host lifecycle/restore | Resolve/apply protocol; thread through restore/resume/suspend paths |
| `packages/core/src/engine/capability/table.ts`, `query.ts`, `responses.ts`, `profile.ts`, `index.ts` | Capability detection | Add queries/replies/hints, verified table entries, truthful field docs |
| `packages/core/src/engine/index.ts` | Core barrel | Export `KeyboardProtocolMode` (and docs) |
| `packages/ui/src/app/application.ts`, `run.ts`, `index.ts` | Application options/run | Add/thread `keyboardProtocol`, export type, JSDoc example |
| `packages/docs-site/guide/keyboard-and-clipboard.md`, `terminal-capabilities.md` | Consumer docs | Document option, protocol behavior, support vs activation, widthMode/emoji truth |
| Tests (`packages/core/test`, `packages/ui/test`) | Oracles/regression | Add new spec/impl/fuzz tests; keep existing default-off tests green |

## File-size verdicts

None — no touched existing source file exceeds the 700-line threshold or test file the 300-line
threshold. Key touched files: `keys.ts` 495, `host.ts` 349, `decoder.ts` 325, `application.ts` 561
(under 700), `run.ts` 184, `table.ts` 175, `query.ts` 148, `responses.ts` 150, `modes.ts` 89,
`restore.ts` ~110, `signals.ts` 135; existing tests `host-modes.spec` 82,
`capability-query.spec` 154, `capability-table.impl` 85, `input-keyboard.impl` 180,
`host.impl` ~150. No splits required.

## Gaps Identified

### Gap 1: No way to activate enhanced keyboard protocol

**Current Behavior:** Caps advertise support but host emits no protocol mode sequences.
**Required Behavior:** Opt-in `keyboardProtocol` option selects/resolves protocol; enter/leave/restore
sequences emitted and restored safely; default off unchanged.
**Fix Required:** Option plumbing + modes/restore/signals/host integration.

### Gap 2: Enhanced key sequences are dropped

**Current Behavior:** CSI-u only decodes F1–F12; xterm `27~` form dropped; no Shift+Enter etc.
**Required Behavior:** Decode Kitty CSI-u and both xterm forms for named/functional/printable keys
with strict filtering and legacy compatibility.
**Fix Required:** Extend `keys.ts`/`decoder.ts` parser and mapping with hardening tests.

### Gap 3: Live probe/capability table limited

**Current Behavior:** Probe extracts only sync2026; table lacks WezTerm/Ghostty and modern flags.
**Required Behavior:** Probe keyboard queries/replies/hints; verified table additions; truthful docs.
**Fix Required:** Query/response/hint merge + table updates + documentation.

## Dependencies

### Internal Dependencies

- Core input decoder/query demux, host lifecycle/restore/signals, capability profile/table.
- UI application option/run host creation and keymap/event routing (unchanged interfaces).
- Docs-site guides and generated API/skill surfaces.

### External Dependencies

None — protocol sequences/grammars are implemented locally; Node ≥22 only.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Default behavior changes accidentally | Low | High | Default `'off'`; existing no-sequence/decoder tests must stay green |
| Malicious/malformed CSA-u input crashes or leaks | Med | High | Strict exact parsing, bounds/scalar validation, drop/resync, fuzz/hardening tests |
| KeyEvent mismatch vs legacy (codepoint/modifiers) | Med | Med | Explicit mapping table/tests; keymap/Input compatibility; named vs printable rules |
| Restore ordering misses crash/suspend/stop path | Med | High | Thread resolved option through `enterMode`/`leaveMode`/`RestoreContext`/`signals`; tests per path |
| Capability over-claim on terminals | Med | Med | Only documented verified entries; live probe refines; docs explain support vs activation |
| Generated docs/skill drift | Med | Med | Update guides/JSDoc/CHANGELOG and regenerate/verify API/skill in final phase |
