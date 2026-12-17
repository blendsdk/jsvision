# RD-03: Enhanced Keyboard Protocol & Capability Truth

> **Document**: RD-03-keyboard-protocol-capability-truth.md
> **Status**: Approved
> **Created**: 2026-12-17
> **Project**: JSVision Runtime Enhancements (`@jsvision/core` + `@jsvision/ui`)
> **Depends On**: — (soft relationship: capability truth references RD-02 width-mode consumption)
> **Complexity**: M
> **CodeOps Artifact Schema**: 1

## Feature overview

Add an opt-in enhanced keyboard protocol (Kitty flags=1 or xterm `modifyOtherKeys` level 2) with
deterministic mode enable/restore, decode Kitty CSI-u and both xterm modified-key forms into the
existing `KeyEvent` shape, extend the live capability probe and known-terminal table with verified
modern-terminal support, and make capability fields truthful about support versus activation.
Default behavior remains byte-for-byte unchanged when the option is off. *(AR-11–AR-14)*

## Functional requirements

### Must have

- **R3.1 — Opt-in option only.** Add `keyboardProtocol?: 'off' | 'auto'` (default `'off'`) to
  `ApplicationOptions`, `RunContext`, and `HostOptions`. `'auto'` selects Kitty when
  `caps.keyboard.kittyFlags` is true, otherwise modifyOtherKeys when
  `caps.keyboard.modifyOtherKeys` is true, otherwise no protocol. When off/unsupported, no
  keyboard-protocol bytes are emitted and decoding behaves as today. *(AR-11, AR-12)*
- **R3.2 — Protocol enable/leave and restore.** Kitty enters with `CSI > 1 u` (push flags=1) and
  leaves with `CSI < u` (pop). modifyOtherKeys enters with `CSI > 4 ; 2 m` and leaves with
  `CSI > 4 ; 0 m`. The selected sequence is emitted after other enter modes and before other leave
  modes; `createRestore`, signal exit paths, `stop()`, and suspend/resume re-assert/restore it
  consistently. *(AR-13)*
- **R3.3 — Enhanced decoder.** `decode` shall parse:
  - Kitty/xterm CSI-u: `CSI key[:alternates][; modifiers[:event-type]][; text] u` (using first key
    code; absent/modifier-only fields default per protocol), and
  - xterm modifyOtherKeys: `CSI 27 ; modifiers ; key ~`.
  Named C0 keys (13 enter, 9 tab, 27 escape, 127 backspace, 32 space), existing modified
  arrow/navigation CSI/SS3 forms, Kitty functional PUA F1–F12 codes, and valid printable Unicode
  scalar values map to current `KeyEvent` shapes with `key`, `ctrl`, `alt`, `shift`, and `codepoint`
  (printable only); modifiers map shift/alt/ctrl; legacy xterm modifier decoding (meta folded into
  alt) remains compatible. *(AR-13)*
- **R3.4 — Strict filtering and security.** Drop without emitting events: unsupported modifier bits
  (super/hyper/meta/caps/num), repeat/release event types (only press/absent accepted), malformed or
  overlong numeric/subparameter fields, invalid/non-scalar code points, unknown PUA functional
  codes, and malformed CSI sequences; resynchronize without dropping unrelated following input.
  Capability-query replies remain demuxed to `queries`, never plain key events. No raw input
  logging. *(AR-13)*
- **R3.5 — Live capability probe.** Extend probe requests with Kitty flags query `CSI ? u` and
  XTQMODKEYS query `CSI ? 4 m`; recognize replies `CSI ? flags u` and `CSI > 4 ; value m` in
  response matching/demux; parse them into `keyboard.kittyFlags` / `keyboard.modifyOtherKeys`
  runtime hints and merge with existing runtime hints (including sync2026) under existing timeout,
  buffer cap, and malformed/passthrough rules. *(AR-14)*
- **R3.6 — Known-terminal table refresh.** Add/update only documented, verified entries: WezTerm
  (`TERM_PROGRAM=WezTerm`: truecolor, full mouse, sync2026, Kitty+modifyOtherKeys, OSC hyperlink/
  clipboard/title, alt screen, bracketed paste), Ghostty (`TERM_PROGRAM=ghostty` and
  `TERM=xterm-ghostty`: truecolor, full mouse, sync2026, Kitty, OSC basics), Windows Terminal
  (`WT_SESSION`: add sync2026 and Kitty support per 1.25+), VS Code (`TERM_PROGRAM=vscode`: add
  sync2026), iTerm2 (Kitty), and Alacritty (Kitty). Existing entries stay conservative where
  support is not documented; unknown terminals fall back to env/defaults/live probe. *(AR-14)*
- **R3.7 — Capability truth.** Document that `keyboard.*` flags mean protocol support, not active
  mode; activation is controlled by `keyboardProtocol`. Document that RD-02 consumes
  `unicode.widthMode`; document `unicode.emoji` as advisory capability metadata where not used by
  the renderer. Default synchronous capability resolution in `createApplication` remains unchanged;
  async probing is explicitly invoked by callers via `resolveCapabilitiesAsync`. *(AR-14)*
- **R3.8 — Docs and tests.** Update keyboard/clipboard and terminal-capabilities guides, public
  JSDoc with examples, CHANGELOG, and generated API/skill surfaces. Add spec/impl tests for the
  complete option/sequence/decoder/probe/table/restore matrix and hostile input. *(AR-06)*

### Should have

- **R3.9 — Reusable protocol table helpers.** Keep functional key-name/PUA and modifier mappings
  centralized in the input module, with comments explaining protocol encodings and drop rules
  (user-facing docs avoid internal plan references). *(AR-04)*

### Won't have

- Key repeat/release events, alternate-key/base-layout reporting, report-all-keys, associated text
  (flags 2/4/8/16); super/hyper/meta event fields; keymap grammar changes; asynchronous probing
  inside default app startup; terminal-specific workarounds beyond documented table entries.
  *(AR-07)*

## Technical requirements

### Option resolution

| `keyboardProtocol` | `caps.keyboard.kittyFlags` | `caps.keyboard.modifyOtherKeys` | Emitted protocol |
|---|---|---|---|
| `'off'` (default) | any | any | none |
| `'auto'` | `true` | any | Kitty: `CSI > 1 u` / `CSI < u` |
| `'auto'` | `false` | `true` | modifyOtherKeys: `CSI > 4 ; 2 m` / `CSI > 4 ; 0 m` |
| `'auto'` | `false` | `false` | none |

`ModeOptions`/`RestoreContext` carry the resolved selection so every enter/leave/restore/resume path
emits the same pair. `leaveMode` remains the strict inverse ordering of `enterMode`. *(AR-03,
AR-12)*

### Decoder mapping summary

| Input | Expected `KeyEvent` |
|---|---|
| `CSI 13;2u` | `{ type:'key', key:'enter', ctrl:false, alt:false, shift:true }` |
| `CSI 13;5u` | `enter` + `ctrl:true` |
| `CSI 13;6u` | `enter` + `ctrl:true, shift:true` |
| `CSI 9;2u` | `tab` + `shift:true` |
| `CSI 127;2u` | `backspace` + `shift:true` |
| `CSI 32;2u` | `space` + `shift:true` |
| `CSI 1;2A` / `CSI 1;5C` | existing modified arrow form (`up`+shift / `right`+ctrl) |
| `CSI 57364u` | `f1` (functional PUA table for all `KEY_NAMES`) |
| `CSI 27;2;13~` | `enter` + `shift:true` (xterm modifyOtherKeys) |
| `CSI 27;5;97~` | `a` + `ctrl:true` (xterm) |
| `CSI 97;5u` | `a` + `ctrl:true` (Kitty / xterm CSI-u form) |
| malformed, super/hyper/meta/caps/num modifier, event type 2/3, unknown PUA | no event, consume/drop safely |
| `CSI ? 1 u` query reply | `queries` channel, never a key event |

`KEY_NAMES` events omit `codepoint`; printable events include `codepoint`. (Exact legacy modifier
folding for xterm `27~` remains meta→alt as implemented today.) *(AR-04)*

### Capability probe

Existing `QUERY_REQUESTS` add `\x1b[?u` and `\x1b[?4m`; `matchResponse` recognizes
`CSI ? <digits> u` (Kitty flags reply) and `CSI > 4 ; <value> m` (XTQMODKEYS reply) as query
replies. `RuntimeHint` carries optional `keyboard: { kittyFlags?: boolean; modifyOtherKeys?:
boolean }`; `parseResponses` deep-merges all hint fields. Timeout, 1 KiB cap, passthrough
separation, and untrusted-input grammar rules are unchanged. `resolveCapabilitiesAsync` results
include reasons/overrides per existing merge precedence. *(AR-05, AR-14)*

## Integration points

| Integration | Contract |
|---|---|
| UI `Application.run()` ↔ `RunContext`/`HostOptions` | Thread `keyboardProtocol`; default off; no changes to `EventLoop` API. |
| `Host` ↔ `modes`/`restore`/`signals` | Resolved protocol included in enter/leave strings and all restore/resume/suspend paths. |
| Decoder ↔ keymap/UI widgets | Emitted `KeyEvent` shape remains compatible; Shift/Ctrl+Enter reach keymaps/views intact. |
| Capability query/responses ↔ resolver | Keyboard hints merge with sync2026; unknown/invalid replies keep existing fallback. |
| Docs/skill ↔ capability fields | Support vs activation documented; `widthMode`/`emoji` docs cross-reference RD-02/truth table. |

## Scope decisions

| Decision | Options considered | Chosen | Rationale | AR Ref |
|---|---|---|---|---|
| Activation default | Always off / auto on when caps / opt-in off | Opt-in `keyboardProtocol` default `'off'`, `'auto'` selects protocol | Preserves existing byte stream and input behavior; apps opt into changed key encoding | AR-11, AR-12 |
| Protocol flags | Kitty flag 1 / flags 1+4 / modifyOtherKeys 1 vs 2 | Kitty flag 1 only; modifyOtherKeys level 2 | Disambiguates Shift+Enter/Ctrl+Enter etc. without event/release/alternate-key complexity; level 2 reports full modified set | AR-13 |
| Decoder scope | Parse only Kitty / support both forms | Accept Kitty CSI-u and both xterm forms; drop unsupported modifiers/event types | Terminals differ in emitted modified-key syntax; strict drops prevent misreporting | AR-13 |
| Table policy | Broad speculative matrix / verified additions only | Verified documented entries + explicit live probe | Keeps capability claims truthful across terminal versions | AR-14 |
| Default app probing | Add async startup probe / keep sync default | Keep default sync; expose probe through existing async resolver | Avoids startup latency/complexity; preserves API behavior | AR-14 |

## Security considerations

- **Data sensitivity:** Raw input bytes and key events are untrusted; never log raw bytes or
  sequences. Diagnostics remain limited to existing allowlisted metadata.
- **Input validation:** All new grammar parsing enforces exact decimal bounds, validates Unicode
  scalars, rejects malformed/overlong/subparameter forms, and consumes without emitting events;
  decoder stays total on hostile input and fuzz-tested.
- **Injection:** Only fixed, constant mode sequences are written when opted in; user input cannot
  inject escape bytes into output. Query replies are isolated on `queries` and never become keys.
- **Auth/authorization/encryption/rate limiting:** Not applicable to terminal input decoding.
- **Infrastructure/secrets:** No secrets or external infrastructure added.

## Acceptance criteria

1. [ ] Default (`keyboardProtocol` omitted/`'off'`) `enterMode`/`leaveMode`/`Host` output contains
   no Kitty or modifyOtherKeys sequences even when keyboard caps are true; existing host tests pass.
2. [ ] `keyboardProtocol: 'auto'` selects Kitty when `kittyFlags` is true, modifyOtherKeys when only
   `modifyOtherKeys` is true, and none when neither; exact sequences appear in the documented order
   and are restored on stop, crash/restore, signal exit, and suspend/resume.
3. [ ] Decoder tests produce exact expected `KeyEvent`s for Shift/Ctrl/Alt+Enter, Shift+Tab,
   Shift/Ctrl+Backspace, Shift+Space, modified arrows, Kitty functional keys, xterm `27;mod;code~`,
   xterm/Kitty CSI-u printable keys, and drop unsupported modifiers/event types/malformed/unknown
   functional sequences without affecting following valid input.
4. [ ] Query responses for Kitty flags/XTQMODKEYS are parsed into runtime hints and merged with
   sync2026 under timeout/cap/passthrough constraints; decoder never emits a query reply as a key.
5. [ ] Known-terminal table entries for WezTerm, Ghostty, Windows Terminal, VS Code, iTerm2, and
   Alacritty reflect the verified capabilities listed in R3.6; existing entries and unknown-terminal
   conservative fallback remain intact.
6. [ ] `caps.keyboard.*` docs state support vs activation; `unicode.widthMode` consumption and
   `emoji` advisory status are documented; `keyboardProtocol` JSDoc includes an example.
7. [ ] New spec/impl tests, existing suites, fuzz/hardening cases, docs guides, generated API/skill
   surfaces, and `yarn verify:local` pass.
