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

### Preconditions / dependencies

- Phase 3 truth documentation for RD-02 behavior (`unicode.widthMode` consumption and
  `unicode.emoji` advisory status) requires the `unicode-text` plan to be complete and verified;
  do not document RD-02 consumption as shipped behavior before then. *(Plan AR-05, AR-06)*
- The two existing spec expectations superseded by RD-03 are amended explicitly as
  requirements-driven oracle updates: `input-function-keys.spec.test.ts` (`CSI 99999u` is a valid
  printable scalar) and `capability-detect.spec.test.ts` ST-11 (`reasons.keyboard` for iTerm.app is
  `'table'` once iTerm2 advertises Kitty support). Other existing component specs stay valid.

### Deferred / out of this plan

- No RD-03 requirements are deferred. Repeat/release, alternate-key/all-keys/associated-text flags,
  super/hyper/meta event fields, parameterized/modified SS3 decoding (whole-sequence safe drop
  only), automatic async probing, and keymap grammar changes remain out of scope. *(Plan AR-07)*

## Plan-local decisions

| Decision | Chosen | AR Ref |
|---|---|---|
| Public option/type | Exported `KeyboardProtocolMode = 'off' \| 'auto'`; option on `ApplicationOptions`/`RunContext`/`HostOptions`, default `'off'`; unknown runtime fails safe; internal `ResolvedKeyboardProtocol` + `ModeOptions`/`RestoreContext` resolved field | Plan AR-02, AR-03 |
| Protocol sequences/order | Kitty `CSI > 1 u`/`CSI < u`; xterm `CSI > 4 ; 2 m`/`CSI > 4 ; 0 m`; after enter modes/before leave modes (strict inverse); resolved once from original caps and threaded through host strings/restore/signals; direct mode calls default null | Plan AR-03 |
| Decoder rules | Accept Kitty CSI-u (validated colon alternates/text ignored) and xterm `27;mod;code~`/CSI-u; map C0/arrow-nav/Kitty F1-F12/printable valid scalars including astral; drop unsupported modifiers, non-press event types, malformed/overflow/control/PUA-unmapped/parameterized SS3 sequences whole; legacy 27~ meta fold | Plan AR-04 |
| Capability probe/table | Add `CSI ? u`/`CSI ? 4 m` queries and bounded reply grammars (Kitty flags 0–65535; XTQMODKEYS value 0–3); named query kinds; merge keyboard hints; verified table additions with cited evidence/config/version caveats; docs support vs activation | Plan AR-05 |
| Verification/docs | New core/ui specs + impl/fuzz; existing default-off host tests green; two explicit requirements-driven spec oracle amendments; guides/API/skill/CHANGELOG updated after RD-02 truth check; focused + `yarn verify:local` | Plan AR-06, AR-08 |

## Acceptance Criteria

1. With `keyboardProtocol` absent or `'off'`, no Kitty/modifyOtherKeys bytes are emitted and current
   decoding/legacy behavior is unchanged.
2. `'auto'` selects and restores the expected protocol via exact sequences on all paths; option
   threads from application/host; non-TTY emits none.
3. Enhanced decoder produces exact `KeyEvent`s for the documented matrix, including valid printable
   scalars (astral/99999), drops unsupported/malformed/colon-control/parameterized-SS3 inputs safely
   without leaking events, keeps query replies demuxed with named kinds, and preserves legacy
   parsing; `99999u` oracle amendment recorded.
4. Probe/table updates are covered by tests with bounded reply values and named kinds; table entries
   cite evidence/version/config caveats and only claim documented support; docs state support vs
   activation, widthMode consumption (after RD-02), and emoji-field advisory status without
   nonexistent width-model overrides.
5. Focused suites (with the two documented requirements-driven oracle amendments), docs/generated
   checks, and `yarn verify:local` pass; CI runs authoritative `yarn verify`.
