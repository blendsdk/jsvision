# Current State: Keyboard Protocol & Capability Truth

> **Document**: 02-current-state.md
> **Parent**: [Index](00-index.md)
> **Baseline**: `develop` at `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` (post RD-01 render pipeline)
> **Reviewed**: 2026-12-17
> **CodeOps Artifact Schema**: 1

## Existing Implementation

### What Exists

- `CapabilityProfile.keyboard` has `kittyFlags`/`modifyOtherKeys`; the table marks `xterm-kitty`
  `kittyFlags: true` and `xterm` `modifyOtherKeys: true`, while `modes.ts` notes the protocol is
  intentionally not enabled and emits no keyboard bytes (`capability/table.ts:57-61,95-100`;
  `host/modes.ts:12-14`). `iTerm.app` has no keyboard field today, and
  `capability-detect.spec.test.ts:180-188` pins `reasons.keyboard === 'default'` for iTerm.app.
- `keys.ts` parses CSI-u `CSI <n>;<mod> u` only for `KITTY_FUNCTION_KEYS` (F1–F12,
  `57364..57375`); `CSI 13;2u` (Shift+Enter), `CSI 13;5u`, `CSI 32;2u` decode to no events
  (`input/keys.ts:91,239-251`). xterm `CSI 27 ; mod ; code ~` falls through `TILDE_KEYS` and is
  dropped. `input-function-keys.spec.test.ts:100-112` (immutable oracle) currently expects zero
  events for `\x1b[99999u`, `\x1b[57364:2u`, and `\x1b[57364;2;3u`; RD-03 supersedes the `99999u`
  expectation (valid printable U+1869F) while colon/text control cases stay dropped under strict
  field validation.
- `decodeSs3` handles only exact unparameterized 3-byte `ESC O <final>` (`input/keys.ts:170-186`);
  a parameterized SS3 such as `ESC O 1;2A` consumes only `ESC O 1` and then leaks `;`, `2`, `A` as
  printable key events. There are no modified SS3 forms today.
- `modes.ts` builds enter/leave private-mode sequences; `restore.ts` calls
  `leaveMode(caps, { focus })` itself; no keyboard protocol selection exists. `ModeOptions` is
  `{ focus?: boolean }` (`modes.ts:20-23`); there is no resolved selection field or helper.
- `HostOptions`/`ApplicationOptions`/`RunContext` have no keyboard protocol option;
  `Application.run()` creates the host with focus/width options only
  (`ui/src/app/application.ts:544-556`, `app/run.ts:89-115`). RD-01 added `Host.effectiveCaps`,
  `Host.renderSerialized`, `RenderRoot.setCaps`/`resetFrame`; original `caps` still drives input
  decoding/mode setup/restore (`host/host.ts:242-255`, `host/types.ts:118-149`), so keyboard
  resolution uses the original `caps` and is unaffected by render-only width adaptation.
- `capability/query.ts` requests DA1/DA2/XTVERSION/sync DECRPM; `responses.ts` `RuntimeHint` only
  carries `sync2026`; `parseResponses` only copies sync2026. `ResponseMatch.kind` and
  `QueryResponse.kind` (`input/events.ts:98`) only admit `'da1' | 'da2' | 'xtversion' | 'decrpm'`
  (plus `'unknown'` on `QueryResponse`). Default `createApplication` uses synchronous
  `resolveCapabilities()`.
- Existing tests assert default-off host mode output contains no keyboard sequences
  (`host.impl.test.ts:83-94`), and capability/decoder/keymap specs cover legacy behavior. Existing
  docs guides do not document activation vs support or the stale field claims.
- Current capability truth evidence: WezTerm `enable_kitty_keyboard` defaults `false` (Kitty
  sequences ignored until configured; modifyOtherKeys supported since 20221119); Windows Terminal
  Kitty support is 1.25+ but `WT_SESSION` carries no version; VS Code `sync2026` needs a VS Code
  build with xterm.js 6.0+ (PR #5453) while `TERM_PROGRAM=vscode` carries no version; iTerm2 Kitty
  support is ~3.5+, Alacritty 0.13+, Ghostty/OSC behavior documented upstream. These require plan/
  doc caveats rather than silent over-claims.

### Relevant Files

| File | Purpose | Changes Needed |
|---|---|---|
| `packages/core/src/engine/input/keys.ts` | Keyboard token decoder | Add CSI-u/xterm grammars with strict colon/text validation and printable scalars incl. astral; whole-drop parameterized SS3; mapping tables; keep legacy paths |
| `packages/core/src/engine/input/decoder.ts` | Byte scan/demux | Route new sequences; keep query reply isolation/incomplete carry |
| `packages/core/src/engine/input/events.ts` | Query response type | Extend `QueryResponse.kind` with `'kitty-flags' \| 'xtqmodkeys'` |
| `packages/core/src/engine/host/types.ts` | Host public types | Add `KeyboardProtocolMode`, `keyboardProtocol` option, JSDoc examples |
| `packages/core/src/engine/host/modes.ts` | Enter/leave sequences | Resolved protocol type/helper, `ModeOptions` field, keyboard entries in order; strict inverse |
| `packages/core/src/engine/host/host.ts`, `restore.ts`, `signals.ts` | Host lifecycle/restore | Resolve once from original caps; thread through restore/resume/suspend/stop paths |
| `packages/core/src/engine/capability/table.ts`, `query.ts`, `responses.ts`, `profile.ts`, `index.ts` | Capability detection | Add queries/reply grammars with value bounds/new kinds, evidence-backed table entries/caveats, truthful field docs |
| `packages/core/src/engine/index.ts` | Core barrel | Export `KeyboardProtocolMode` (and docs) |
| `packages/ui/src/app/application.ts`, `run.ts`, `index.ts` | Application options/run | Add/thread `keyboardProtocol`, re-export type, JSDoc example |
| `packages/docs-site/guide/keyboard-and-clipboard.md`, `terminal-capabilities.md` (and affected guide specs) | Consumer docs | Document option, protocol behavior, support vs activation/caveats, RD-02 widthMode/emoji truth |
| Tests (`packages/core/test`, `packages/ui/test`) | Oracles/regression | Add new spec/impl/fuzz tests; keep existing default-off tests green; amend `input-function-keys.spec.test.ts` `99999u` and `capability-detect.spec.test.ts` ST-11 explicitly |

## File-size verdicts

None — no touched existing source file exceeds the 700-line threshold or test file the 300-line
threshold at baseline. Key touched files: `keys.ts` 495, `decoder.ts` 325, `events.ts` 190,
`host.ts` 387, `host/types.ts` 197, `application.ts` 561, `run.ts` 215, `table.ts` 175, `query.ts`
148, `responses.ts` 150, `modes.ts` 89, `restore.ts` 91, `signals.ts` 135, `profile.ts` 158,
`capability/index.ts` 247; existing tests `host-modes.spec` 82, `capability-query.spec` 154,
`capability-table.impl` 85, `input-function-keys.spec` 134, `input-keyboard.impl` 180,
`capability-detect.spec` ~220. No splits required.

## Gaps Identified

### Gap 1: No way to activate enhanced keyboard protocol

**Current Behavior:** Caps advertise support but host emits no protocol mode sequences.
**Required Behavior:** Opt-in `keyboardProtocol` option selects/resolves protocol; enter/leave/restore
sequences emitted and restored safely; default off unchanged.
**Fix Required:** Option plumbing + modes/restore/signals/host integration.

### Gap 2: Enhanced key sequences are dropped or leak risky tails

**Current Behavior:** CSI-u only decodes F1–F12; xterm `27~` form dropped; no Shift+Enter etc;
parameterized SS3 can leak trailing printable keys.
**Required Behavior:** Decode Kitty CSI-u (validated colon/text fields) and both xterm forms for
named/functional/printable valid scalars with strict filtering/legacy compatibility; consume/drop
parameterized SS3 wholly; amend only the `99999u` oracle.
**Fix Required:** Extend `keys.ts`/`decoder.ts` parser and mapping with hardening tests.

### Gap 3: Live probe/capability table limited

**Current Behavior:** Probe extracts only sync2026; table lacks WezTerm/Ghostty and modern flags;
unknown reply kinds/value bounds absent; terminal claims lack version/config caveats.
**Required Behavior:** Probe keyboard queries/bounded replies/hints with named kinds; verified
table additions with cited evidence/caveats; truthful docs (RD-02 dependency for widthMode/emoji).
**Fix Required:** Query/response/hint merge + response kind type + table updates + dependency-gated
documentation.

## Dependencies

### Internal Dependencies

- Core input decoder/query demux, host lifecycle/restore/signals, capability profile/table.
- UI application option/run host creation and keymap/event routing (unchanged interfaces).
- Docs-site guides and generated API/skill surfaces.
- Phase 3 truth documentation depends on the `unicode-text` plan (RD-02) being complete and
  verified for `unicode.widthMode` consumption and `unicode.emoji` advisory wording.

### External Dependencies

None — protocol sequences/grammars are implemented locally; Node ≥22 only.

## Risks and Concerns

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Default behavior changes accidentally | Low | High | Default `'off'`; existing no-sequence/decoder tests must stay green |
| Malicious/malformed CSA-u input crashes or leaks | Med | High | Strict exact parsing, numeric/scalar/field bounds, whole-drop parameterized SS3, drop/resync, fuzz/hardening tests |
| KeyEvent mismatch vs legacy (codepoint/modifiers) | Med | Med | Explicit mapping table/tests; keymap/Input compatibility; named vs printable rules; amended `99999u` oracle |
| Restore ordering misses crash/suspend/stop path | Med | High | Resolve once and thread through `ModeOptions`/`RestoreContext`/host strings/signals; tests per path |
| Capability over-claim on terminals | Med | High | Cited evidence table + config/version caveats (WezTerm default off, WT 1.25+, VS Code xterm.js 6.0+); bounded live probe values; docs explain support vs activation |
| Spec-oracle drift from RD-03 behavior | Med | High | Only the two requirements-driven amendments (`99999u` printable scalar; ST-11 reason `'table'`) recorded explicitly; other component specs unchanged |
| RD-02 truth docs written before RD-02 exists | Med | Med | Declare unicode-text plan prerequisite/gate for Phase 3 docs; verify actual behavior before documenting widthMode/emoji; remove nonexistent width-model claim |
| Generated docs/skill drift | Med | Med | Update guides/JSDoc/CHANGELOG (+ guide tests) and regenerate/verify API/skill in final phase |
