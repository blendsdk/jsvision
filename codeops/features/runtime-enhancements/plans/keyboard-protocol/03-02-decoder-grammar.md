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
  - final `u`: parse key first field, optional colon subfields (shifted/base-layout alternates),
    optional modifier field with optional `:eventType`, optional text field; use first key code.
    Require every present decimal field/subfield to be a safe integer and reject empty, non-decimal,
    or overflowing fields. Alternate-key subfields must be printable Unicode scalars (non-control,
    non-surrogate, in range); the Kitty text field is colon-separated decimal printable Unicode
    scalars (validate each; reject control/empty/malformed/overflow). Only flag 1 is enabled, so
    validated alternate/text fields are parsed and ignored, not used to alter key/codepoint/shift.
    Accept absent or `1` press event type; drop repeat/release (2/3) and all other event types.
    Preserve existing rejected `CSI 57364:2u` (control alternate) and `CSI 57364;2;3u` (control
    text) behavior via this validation.
  - `CSI 99999u` (U+1869F, valid printable Tangut scalar outside PUA) now decodes as a printable
    key; this is the requirements-driven amendment to `input-function-keys.spec.test.ts` (the
    existing "unsupported functional-key forms" case previously expected no event).
  - final `~`: when exact params are `27 ; mod ; code`, decode xterm modifyOtherKeys form; existing
    tilde functional keys stay unchanged and require existing shapes (including F-key validation).
- Key mapping helper shared by forms:
  - C0/control codes: 13 enter, 9 tab, 27 escape, 127 backspace, 32 space → named `KEY_NAMES`
    event with no `codepoint`.
  - Kitty PUA functional codes for F1–F12 (57364–57375) → named f1–f12; existing modified CSI
    arrow/navigation forms remain the functional coverage for those keys.
  - Valid Unicode scalar (not control/unicode PUA functional range, no surrogates/out-of-range) →
    printable `key: String.fromCodePoint(cp)`, `codepoint: cp`; this includes valid astral scalars
    outside PUA (e.g. 99999/U+1869F, emoji scalar).
  - Anything else (unmapped PUA functional code, invalid scalar, control, overflow) → drop
    consuming sequence.
- SS3 handling: keep existing exact unparameterized `ESC O <final>` cursor/f1–f4 behavior unchanged.
  A parameterized/malformed SS3 (`ESC O` followed by parameter bytes before a final, e.g.
  `ESC O 1;2A`) is consumed through its final byte and dropped whole without emitting trailing
  printable keys; incomplete parameterized SS3 carries as today. Modified SS3 decoding stays out of
  scope (Kitty uses CSI forms; existing modified CSI arrows/nav remain coverage).
- Modifier decoding:
  - Kitty CSI-u modifiers: `1 + bitmask`, accept only bits shift(1), alt(2), ctrl(4); reject/drop if
    any of super(8), hyper(16), meta(32), caps(64), num(128) are set or value not integer in valid
    range; absent modifier defaults to none.
  - xterm `27~` modifier uses legacy `1 + bitmask` decoding (meta bit folds to alt) as existing
    legacy decoder; invalid modifier shape drops.
- Legacy `CSI 1;mod A/B/C/D/H/F`, `CSI n;mod ~`, `CSI Z`, unparameterized SS3, Ctrl/Alt/UTF-8 paths
  unchanged.
- Keep query-response demux priority ahead of keyboard decoding so `CSI ? flags u` (capability
  reply) never becomes a key event; route it to `queries` with the named response kind. Phase 1
  implements the named kind union and Kitty-flags reply matcher so decoder demux is testable;
  Phase 3 adds XTQMODKEYS matching, hints, and probe/table/docs completion. Incomplete
  sequences still carry; malformed input drops ESC and resyncs as today. *(Plan AR-04)*
- Avoid expanding `keys.ts` beyond reasonable size; if functional tables grow substantially, add a
  small internal module under `input/` without changing public surface. *(Plan AR-08)*

## Implementation Details

| Sequence | Result |
|---|---|
| `CSI 13;2u` | enter, shift |
| `CSI 13;5u` / `CSI 13;6u` | enter, ctrl / ctrl+shift |
| `CSI 9;2u` / `CSI 127;2u` / `CSI 32;2u` | tab/backspace/space with shift (or other accepted mods) |
| `CSI 97;5u` | printable `a`, ctrl, codepoint 97 |
| `CSI 97:65;2u` | printable `a`, shift (valid alternate 65 ignored) |
| `CSI 97;2;97u` | printable `a`, shift (valid text scalar ignored) |
| `CSI 99999u` | printable U+1869F, codepoint 99999 (amended spec oracle) |
| `CSI 57364u` / `CSI 57364;2u` | f1 / f1+shift |
| `CSI 27;2;13~` | enter, shift (xterm form) |
| `CSI 27;5;97~` | `a`, ctrl (xterm form) |
| `CSI ? 1 u` | query reply, never emitted as a key |
| `CSI 57364:2u`, `CSI 57364;2;3u` | no event (control alternate/text codepoint invalid) |
| `CSI 97;9u` (super bit), `CSI 97;5:3u` (release), `CSI 57376u` (unmapped F13), `CSI 97;0u` | no event; sequence consumed/dropped safely |
| `ESC O 1;2A` (parameterized SS3) | no event; whole sequence consumed/dropped (no `;2A` key leak) |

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
| Invalid colon alternate/text codepoint (control/surrogate/out-of-range/malformed) | Drop entire sequence without emitting | Plan AR-04 |
| Unsupported modifier bits | Drop event (never misreport super/meta as alt) | Plan AR-04 |
| Repeat/release event type (2/3) | Drop event; only press/absent accepted | Plan AR-04 |
| Unknown PUA functional code | Consume/drop safely | Plan AR-04 |
| Valid non-PUA printable scalar incl. astral (e.g. 99999) | Emit printable event with codepoint; update only superseded `99999u` oracle | Plan AR-04 |
| Parameterized/malformed SS3 (`ESC O ...`) | Consume whole sequence through final and drop without trailing printable keys | Plan AR-04 |
| Malformed/truncated CSI | Existing resync/carry behavior; no crash/leak | Plan AR-04 |
| Query reply in input stream | Routed to `queries` channel with named kind, never a key | Plan AR-04 |

## Testing Requirements

Core `keyboard-decoder.spec.test.ts` covers ST-3..ST-5: CSI-u matrix, named/printable mapping
(including valid astral scalar/99999), colon/text validation, functional keys, xterm `27~`,
modifier/event filtering, parameterized SS3 whole-drop, malformed/incomplete cases, query demux
with names/kinds, and legacy regression cases; it records the requirements-driven `99999u` oracle
amendment. `keyboard-decoder.impl.test.ts` extends hostile/oversized/colon/text/fuzz corpus and
verifies split-chunk carry, resync, and no-leak invariants (including parameterized SS3).
