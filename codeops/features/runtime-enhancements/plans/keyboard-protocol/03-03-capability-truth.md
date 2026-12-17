# Capability Probe & Truth: Keyboard Protocol & Capability Truth

> **Document**: 03-03-capability-truth.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Extend the live capability probe and known-terminal table with verified keyboard/sync support, and
document capability fields truthfully (support vs activation, widthMode consumption after RD-02,
emoji advisory status, per-terminal config/version caveats). *(Plan AR-05, AR-06)*

Phase 3 truth documentation depends on the `unicode-text` plan (RD-02) being complete and verified;
it must describe shipped behavior, not future RD-02 behavior. *(Plan AR-05, AR-06)*

## Architecture

### Current Architecture

`query.ts` writes DA1/DA2/XTVERSION/`CSI ? 2026 $ p`; `responses.ts` matches CSI/DCS replies with
`RuntimeHint` only `sync2026`, and `ResponseMatch.kind`/`QueryResponse.kind` admit only
`da1/da2/xtversion/decrpm` (plus `unknown`). `parseResponses` only copies sync2026. `table.ts` has
entries for iTerm2/Apple/vscode, Kitty/Alacritty/foot/screen/tmux/xterm, VTE/Konsole. `profile.ts`
docs fields but not their consumers; `UnicodeCaps.widthMode` is currently not consumed by
rendering/measurement and `emoji` is not consumed at all. `createApplication` resolves sync caps;
`resolveCapabilitiesAsync` is opt-in. *(Plan AR-01; refreshed after RD-01)*

### Proposed Changes

- Add probe requests `ESC[?u` (Kitty flags query) and `ESC[?4m` (XTQMODKEYS query) to
  `QUERY_REQUESTS`; keep single timeout/cap/passthrough flow.
- Recognize response grammars with strict bounds:
  - Kitty flags reply `CSI ? <flags> u`: `<flags>` decimal safe integer in `0..65535`; any valid
    reply (including `0`, meaning protocol supported/current flags off) sets
    `RuntimeHint.keyboard = { kittyFlags: true }`; out-of-range/overflow/malformed does not match;
  - XTQMODKEYS reply `CSI > 4 ; <value> m`: `<value>` decimal integer `0..3`; `0` means supported/
    currently off and sets `{ modifyOtherKeys: true }`, `1`/`2`/`3` also set it; `65535`
    (unavailable), other values, or malformed do not match;
  - existing DA1/DA2/XTVERSION/DECRPM sync behavior unchanged.
- Extend `ResponseMatch.kind` and `QueryResponse.kind` (`input/events.ts`) with named
  `'kitty-flags'` and `'xtqmodkeys'`; decoder's query channel routes these replies out of key events
  with those kinds.
- Generalize `parseResponses` to deep-merge all `RuntimeHint` fields into `parsed` (nested keyboard
  partial + sync2026), preserving security caps/passthrough. Update `matchResponse` to recognize the
  new exact grammars (no generic `u`/`m` acceptance that could consume app input). *(Plan AR-05)*
- Known-terminal table additions with cited **verified support evidence** (include this table or an
  equivalent source list in the plan/docs updates):
  | Terminal / env trigger | Verified fields | Evidence and caveats |
  |---|---|---|
  | `TERM_PROGRAM=WezTerm` | truecolor, full mouse, keyboard `kittyFlags` + `modifyOtherKeys`, osc hyperlink8/clipboard52/title, sync2026, altScreen, bracketedPaste | WezTerm docs: `enable_kitty_keyboard` defaults `false` (must be configured to honor Kitty sequences; default WezTerm ignores Kitty push/query and decodes legacy keys); modifyOtherKeys supported since 20221119. Static `kittyFlags: true` is the RD-required support field; docs/tests state the config/default caveat and legacy fallback; live probe detects actual reply. |
  | `TERM_PROGRAM=ghostty`, `TERM=xterm-ghostty` | truecolor, full mouse, keyboard kittyFlags, osc hyperlink8/clipboard52/title/notify9/notify777, sync2026, altScreen, bracketedPaste | Ghostty terminfo docs (`TERM=xterm-ghostty`, `TERM_PROGRAM=ghostty`), VT reference/latest release notes (Kitty protocol, OSC 8/52/9/777, mode 2026). |
  | `WT_SESSION` | existing fields + sync2026 + keyboard kittyFlags | Windows Terminal Kitty support landed in 1.25+ (microsoft/terminal PR #19817); `WT_SESSION` carries no version — older builds ignore push/query/sync markers safely and decode legacy keys; live probe refines; docs state minimum version caveat. |
  | `TERM_PROGRAM=vscode` | existing fields + sync2026 | xterm.js 6.0+ added DEC 2026 (PR #5453, release 6.0.0); VS Code builds with older xterm.js ignore markers safely; `TERM_PROGRAM=vscode` carries no version; docs state dependency caveat. No Kitty claim for xterm.js. |
  | `TERM_PROGRAM=iTerm.app` | existing + keyboard kittyFlags | iTerm2 Kitty keyboard protocol support since ~3.5; older builds ignore sequences; live probe refines. |
  | `TERM=alacritty` | existing + keyboard kittyFlags | Alacritty Kitty keyboard protocol since 0.13; older builds ignore. |
  Keep existing entries/multiplexer conservatism and precedence order. *(Plan AR-05)*
- Capability/docs truth (Phase 3 requires RD-02/unicode-text complete):
  - `KeyboardCaps` JSDoc: booleans describe protocol support detected from env/table/probe, not
    whether the host has enabled it; activation is `keyboardProtocol`; note per-terminal config/
    version caveats above;
  - `UnicodeCaps.widthMode` documented as consumed by RD-02 rendering/measurement only after
    unicode-text lands; `emoji` documented as advisory capability metadata not consumed by the
    renderer (remove nonexistent "caller may override via width models" wording);
  - `resolveCapabilitiesAsync` docs list the keyboard/sync replies it recognizes (with value bounds)
    and keep explicit caller/passthrough guidance; default app remains synchronous;
  - Update `keyboard-and-clipboard.md` and `terminal-capabilities.md` with opt-in examples,
    support-vs-activation, restore behavior, probe bounds/caveats, terminal config/version caveats,
    and capability field meanings; update affected docs guide tests.
  - Update CHANGELOG and generated API/skill surfaces. *(Plan AR-05, AR-06)*

## Implementation Details

```ts
// packages/core/src/engine/capability/responses.ts
interface RuntimeHint {
  sync2026?: boolean;
  keyboard?: { kittyFlags?: boolean; modifyOtherKeys?: boolean };
}
interface ResponseMatch {
  // ...existing...
  readonly kind: 'da1' | 'da2' | 'xtversion' | 'decrpm' | 'kitty-flags' | 'xtqmodkeys';
}
// input/events.ts QueryResponse.kind adds the same two values.
```

- Response matching stays allowlisted and exact: Kitty reply requires `?` marker, 1–5 decimal digits
  representing `0..65535`, final `u`; XTQMODKEYS requires `>` marker, resource `4`, `;`, decimal
  value `0..3`, final `m`. Failing matches return `null`/`incomplete` as today; no false hints.
- `parseResponses` merges nested keyboard hints without mutating prior values unexpectedly; tests
  cover sync+keyboard in one capture, multiple replies/duplicates, value bounds (`0` supported,
  `65535`/out-of-range/overflow dropped), malformed/partial, cap exceeded, timeout, passthrough of
  real keys, and query kinds.
- `lookupTable` order unchanged; new `TERM_PROGRAM` entries placed before `TERM`/markers as the
  existing precedence requires; `TERM` prefix matching supports ghostty/alacritty entries without
  shadowing xterm family order: add both `xterm-ghostty` (and/or specific ghostty prefix) before
  generic `xterm`, and `alacritty` remains before `xterm`.
- Existing `host.impl` default-off tests stay valid; docs mention option default, restore, and the
  support-vs-activation/caveat boundaries.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Query reply malformed/partial | Treated as passthrough or carried per existing matcher rules; no false keyboard hint | Plan AR-05 |
| Kitty flags out-of-range/overflow or XTQMODKEYS value `65535`/`>3`/malformed | Not matched (`null`/passthrough); no keyboard hint; value `0` still means supported/off | Plan AR-05 |
| Silent/oversized probe | Existing timeout/cap fallback; no capability claim | Plan AR-05 |
| Unknown terminal/env | Existing conservative default; live probe can set keyboard hints | Plan AR-05 |
| WezTerm default config ignores Kitty push/query | Docs explain `enable_kitty_keyboard=true` requirement; static support field per RD; legacy decode fallback remains; live probe detects if enabled | Plan AR-05 |
| Older Windows Terminal/VS Code/iTerm2/Alacritty builds | Unsupported push/query/sync sequences are ignored safely with legacy behavior; docs cite minimum versions/caveats; live probe refines | Plan AR-05 |
| Table env precedence collision | Keep documented lookup order; `xterm-ghostty`/ghostty entry before generic xterm prefix | Plan AR-05 |
| Docs before RD-02 or API drift | Gate Phase 3 truth docs on unicode-text completion/verification; remove nonexistent width-model claim; regenerate API/skill surfaces and run checks before completion | Plan AR-05, AR-06 |

## Testing Requirements

Core `keyboard-capability.spec.test.ts` covers ST-6/ST-7 probe request/reply/hint merge/kinds/value
bounds and table entries/caveats; `keyboard-capability.impl.test.ts` covers malformed/duplicate/
ordering/precedence/passthrough/out-of-range edges. Requirement-driven amendment:
`capability-detect.spec.test.ts` ST-11 expects `reasons.keyboard === 'table'` for iTerm.app.
Focused docs/skill checks cover updated guides/JSDoc/API generation and RD-02 truth preconditions.
