# Capability Probe & Truth: Keyboard Protocol & Capability Truth

> **Document**: 03-03-capability-truth.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Extend the live capability probe and known-terminal table with verified keyboard/sync support, and
document capability fields truthfully (support vs activation, widthMode consumption, emoji
advisory status). *(Plan AR-05, AR-06)*

## Architecture

### Current Architecture

`query.ts` writes DA1/DA2/XTVERSION/`CSI ? 2026 $ p`; `responses.ts` matches CSI/DCS replies with
`RuntimeHint` only `sync2026`; `parseResponses` only copies sync2026. `table.ts` has entries for
iTerm2/Apple/vscode, Kitty/Alacritty/foot/screen/tmux/xterm, VTE/Konsole. `createApplication`
resolves sync caps; `resolveCapabilitiesAsync` is opt-in. `profile.ts` docs fields but not their
consumers. *(Plan AR-01)*

### Proposed Changes

- Add probe requests `ESC[?u` (Kitty flags query) and `ESC[?4m` (XTQMODKEYS query) to
  `QUERY_REQUESTS`; keep single timeout/cap/passthrough flow.
- Recognize response grammars:
  - Kitty flags reply `CSI ? <flags> u` → `RuntimeHint.keyboard = { kittyFlags: true }`;
  - XTQMODKEYS reply `CSI > 4 ; <value> m` → `RuntimeHint.keyboard = { modifyOtherKeys: true }`;
  - existing DA1/DA2/XTVERSION/DECRPM sync behavior unchanged.
- Generalize `parseResponses` to deep-merge all `RuntimeHint` fields into `parsed` (keyboard nested
  partial + sync2026), preserving security caps/passthrough. Update `matchResponse` to recognize the
  new exact grammars (no generic `u`/`m` acceptance that could consume app input); decoder's query
  channel routes these replies out of key events. *(Plan AR-05)*
- Known-terminal table additions only for documented support:
  - `TERM_PROGRAM=WezTerm`: truecolor, full mouse, keyboard kittyFlags+modifyOtherKeys, osc
    hyperlink8/clipboard52/title, sync2026, altScreen, bracketedPaste;
  - `TERM_PROGRAM=ghostty` and `TERM=xterm-ghostty`: truecolor, full mouse, keyboard kittyFlags,
    osc hyperlink8/clipboard52/title/notify9/notify777, sync2026, altScreen, bracketedPaste;
  - `WT_SESSION`: keep existing and add sync2026 + keyboard kittyFlags (Windows Terminal 1.25+);
  - `TERM_PROGRAM=vscode`: add sync2026;
  - `TERM_PROGRAM=iTerm.app`: add keyboard kittyFlags;
  - `TERM=alacritty`: add keyboard kittyFlags.
  Keep existing entries/multiplexer conservatism and precedence order. *(Plan AR-05)*
- Capability/docs truth:
  - `KeyboardCaps` JSDoc: booleans describe protocol support detected from env/table/probe, not
    whether the host has enabled it; activation is `keyboardProtocol`;
  - `UnicodeCaps.widthMode` documented as consumed by RD-02 rendering/measurement; `emoji`
    documented as advisory metadata (renderer currently treats emoji clusters as width 2; caller may
    override via width models where applicable);
  - `resolveCapabilitiesAsync` docs list the keyboard/sync replies it recognizes and keep explicit
    caller/passthrough guidance; default app remains synchronous.
  - Update `keyboard-and-clipboard.md` and `terminal-capabilities.md` with opt-in examples,
    support-vs-activation, restore behavior, probe caveats, and capability field meanings.
  - Update CHANGELOG and generated API/skill surfaces. *(Plan AR-05, AR-06)*

## Implementation Details

```ts
interface RuntimeHint {
  sync2026?: boolean;
  keyboard?: { kittyFlags?: boolean; modifyOtherKeys?: boolean };
}
```

- Response matching stays allowlisted and exact: Kitty reply requires `?` marker, decimal flags,
  final `u`; XTQMODKEYS requires `>` marker, resource `4`, `;`, decimal value, final `m`. Failing
  matches return `null`/`incomplete` as today.
- `parseResponses` merges nested keyboard hints without mutating prior values unexpectedly; tests
  cover sync+keyboard in one capture, multiple replies, duplicates, malformed/partial, cap exceeded,
  timeout, passthrough of real keys.
- `lookupTable` order unchanged; new `TERM_PROGRAM` entries placed before `TERM`/markers as the
  existing precedence requires; `TERM` prefix matching supports ghostty/alacritty entries without
  shadowing xterm family order (xterm-ghostty must match ghostty before generic `xterm` prefix; add
  specific prefix before `xterm` entry).
- Existing `host.impl` default-off tests stay valid; docs mention option default and restore.

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Query reply malformed/partial | Treated as passthrough or carried per existing matcher rules; no false keyboard hint | Plan AR-05 |
| Silent/oversized probe | Existing timeout/cap fallback; no capability claim | Plan AR-05 |
| Unknown terminal/env | Existing conservative default; live probe can set keyboard hints | Plan AR-05 |
| Table env precedence collision | Keep documented lookup order; specific ghostty entry before xterm prefix | Plan AR-05 |
| Docs/API drift | Regenerate API/skill surfaces and run checks before completion | Plan AR-06 |

## Testing Requirements

Core `keyboard-capability.spec.test.ts` covers ST-6/ST-7 probe request/reply/hint merge and table
entries; `keyboard-capability.impl.test.ts` covers malformed/duplicate/ordering/precedence/passthrough
edges. Focused docs/skill checks cover updated guides/JSDoc/API generation.
