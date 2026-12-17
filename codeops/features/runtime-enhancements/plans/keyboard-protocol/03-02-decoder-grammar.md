# Decoder Grammar & Security: Keyboard Protocol & Capability Truth

> **Document**: 03-02-decoder-grammar.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Extend the pure input decoder to understand Kitty CSI-u and xterm modified-key encodings while
preserving legacy behavior, existing `KeyEvent` shape, and total hostile-input safety. *(Plan
AR-04)*

## Architecture

### Current Architecture

`decodeKey` handles ESC/control/CSI/SS3/UTF-8; `classifyCsi` parses numeric semicolon params and a
small Kitty F1–F12 `u` branch; `CSI 27 ; mod ; code ~` is dropped; colon subparameters/private
markers are not accepted for keyboard CSI-u; query replies are matched before keys in
`decoder.ts`/`responses.ts`. *(Plan AR-01)*

### Proposed Changes

- Replace/extend CSI-u handling with a dedicated exact parser for keyboard sequences:
  - final `u`: parse key first field, optional colon subfields (alternate/shifted/base keys), optional
    modifier field with optional `:eventType`, optional text field; use first key code; require
    decimal fields within safe integer bounds; accept absent/`1` event type, drop other event types;
    drop unsupported colon/extra shapes per rules below.
  - final `~`: when exact params are `27 ; mod ; code`, decode xterm modifyOtherKeys form; existing
    tilde functional keys stay unchanged and require existing shapes (including F-key validation).
- Key mapping helper shared by forms:
  - C0/control codes: 13 enter, 9 tab, 27 escape, 127 backspace, 32 space → named `KEY_NAMES`
    event with no `codepoint`.
  - Kitty PUA functional codes for F1–F12 (57364–57375) → named f1–f12; existing modified
    arrows/navigation CSI/SS3 forms remain the functional coverage for those keys.
  - Valid Unicode scalar (not control/unicode PUA functional range, no surrogates/out-of-range) →
    printable `key: String.fromCodePoint(cp)`, `codepoint: cp`.
  - Anything else (unknown PUA, invalid scalar, overflow) → drop consuming sequence.
- Modifier decoding:
  - Kitty CSI-u modifiers: `1 + bitmask`, accept only bits shift(1), alt(2), ctrl(4); reject/drop if
    any of super(8), hyper(16), meta(32), caps(64), num(128) are set or value not integer in valid
    range; absent modifier defaults to none.
  - xterm `27~` modifier uses legacy `1 + bitmask` decoding (meta bit folds to alt) as existing
    legacy decoder; invalid modifier shape drops.
- Legacy `CSI 1;mod A/B/C/D/H/F`, `CSI n;mod ~`, `CSI Z`, SS3, Ctrl/Alt/UTF-8 paths unchanged.
- Keep query-response demux priority ahead of keyboard decoding so `CSI ? flags u` (capability
  reply) never becomes a key event. Incomplete sequences still carry; malformed input drops ESC and
  resyncs as today. *(Plan AR-04)*
- Avoid expanding `keys.ts` beyond reasonable size; if functional tables grow substantially, add a
  small internal module under `input/` without changing public surface. *(Plan AR-08)*

## Implementation Details

| Sequence | Result |
|---|---|
| `CSI 13;2u` | enter, shift |
| `CSI 13;5u` / `CSI 13;6u` | enter, ctrl / ctrl+shift |
| `CSI 9;2u` / `CSI 127;2u` / `CSI 32;2u` | tab/backspace/space with shift (or other accepted mods) |
| `CSI 97;5u` | printable `a`, ctrl, codepoint 97 |
| `CSI 57364u` / `CSI 57364;2u` | f1 / f1+shift |
| `CSI 27;2;13~` | enter, shift (xterm form) |
| `CSI 27;5;97~` | `a`, ctrl (xterm form) |
| `CSI ? 1 u` | query reply, never emitted as a key |
| `CSI 97;9u` (super bit), `CSI 97;5:3u` (release), `CSI 57376u` (unmapped F13), `CSI 97;0u` | no event; sequence consumed/dropped safely |

The exact KeyEvent shapes:
- named keys: `{ type:'key', key:<KEY_NAME>, ctrl, alt, shift }` (no `codepoint`);
- printable keys: `{ type:'key', key:<char>, ctrl, alt, shift, codepoint:<scalar> }`.

Keymap canonicalization uses `event.key.toLowerCase()`, so Shift+Enter/Ctrl+Enter match
`'shift+enter'`/`'ctrl+enter'`; UI `Input` ignores ctrl/alt insert paths and handles named keys
(Enter passes through), preserving behavior. *(Plan AR-04)*

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Non-decimal/empty/overflow params or subparams | Drop sequence without emitting; resync at next byte | Plan AR-04 |
| Unsupported modifier bits | Drop event (never misreport super/meta as alt) | Plan AR-04 |
| Repeat/release event type (2/3) | Drop event; only press/absent accepted | Plan AR-04 |
| Unknown PUA functional code | Consume/drop safely | Plan AR-04 |
| Malformed/truncated CSI | Existing resync/carry behavior; no crash/leak | Plan AR-04 |
| Query reply in input stream | Routed to `queries` channel, never a key | Plan AR-04 |

## Testing Requirements

Core `keyboard-decoder.spec.test.ts` covers ST-3..ST-5: CSI-u matrix, named/printable mapping,
functional keys, xterm `27~`, modifier/event filtering, malformed/incomplete cases, query demux,
and legacy regression cases. `keyboard-decoder.impl.test.ts` extends hostile/oversized/colon/fuzz
corpus and verifies split-chunk carry and resync invariants.
