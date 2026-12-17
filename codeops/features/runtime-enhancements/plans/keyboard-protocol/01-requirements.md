# Requirements: Keyboard Protocol & Capability Truth

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [RD-03](../../requirements/RD-03-keyboard-protocol-capability-truth.md) — the OWNING requirements doc
> **CodeOps Artifact Schema**: 1

## Scope of this plan (delta view)

### In this plan

- RD-03 R3.1–R3.2 — `keyboardProtocol` option/type, auto selection, Kitty/modifyOtherKeys
  enable/leave sequences, restore on all exit/suspend paths. *(Plan AR-02, AR-03)*
- RD-03 R3.3–R3.4, R3.9 — enhanced decoder grammars, functional/printable mapping, strict
  modifier/event/subparameter filtering, security/hardening. *(Plan AR-04)*
- RD-03 R3.5–R3.7 — live probe requests/replies/hints, verified terminal table entries, truthful
  capability docs/cross-references. *(Plan AR-05)*
- RD-03 R3.8 — JSDoc/guide/CHANGELOG/API/skill updates and full tests. *(Plan AR-06)*

### Deferred / out of this plan

- No RD-03 requirements are deferred. Repeat/release, alternate-key/all-keys/associated-text flags,
  super/hyper/meta event fields, automatic async probing, and keymap grammar changes remain out of
  scope. *(Plan AR-07)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| Public option/type | Exported `KeyboardProtocolMode = 'off' \| 'auto'`; option on `ApplicationOptions`/`RunContext`/`HostOptions`, default `'off'` | Plan AR-02 |
| Protocol sequences/order | Kitty `CSI > 1 u`/`CSI < u`; xterm `CSI > 4 ; 2 m`/`CSI > 4 ; 0 m`; after enter modes/before leave modes; threaded through restore/signals | Plan AR-03 |
| Decoder rules | Accept Kitty CSI-u and xterm `27;mod;code~`/CSI-u; map C0/arrow-nav/Kitty F1-F12/printable; drop unsupported modifiers, non-press event types, malformed/unknown sequences | Plan AR-04 |
| Capability probe/table | Add `CSI ? u`/`CSI ? 4 m` queries and reply grammars; merge keyboard hints; verified table additions; docs support vs activation | Plan AR-05 |
| Verification/docs | New core/ui specs + impl/fuzz; existing default-off host tests green; guides/API/skill/CHANGELOG updated; focused + `yarn verify:local` | Plan AR-06, AR-08 |

## Acceptance Criteria

1. With `keyboardProtocol` absent or `'off'`, no Kitty/modifyOtherKeys bytes are emitted and current
   decoding/legacy behavior is unchanged.
2. `'auto'` selects and restores the expected protocol via exact sequences on all paths; option
   threads from application/host.
3. Enhanced decoder produces exact `KeyEvent`s for the documented matrix, drops unsupported/
   malformed inputs safely, keeps query replies demuxed, and preserves legacy parsing.
4. Probe/table updates are covered by tests and only claim verified terminal support; docs state
   support vs activation, widthMode consumption, and emoji-field advisory status.
5. Focused suites, docs/generated checks, and `yarn verify:local` pass; CI runs authoritative
   `yarn verify`.
