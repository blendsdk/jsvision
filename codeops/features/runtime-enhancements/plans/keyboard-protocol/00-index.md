# Keyboard Protocol & Capability Truth Implementation Plan

> **Feature**: Opt-in Kitty/modifyOtherKeys keyboard protocol, enhanced decoder grammars, capability probe/table refresh, and truthful capability docs
> **Status**: Planning Complete
> **Created**: 2026-12-17
> **Implements**: runtime-enhancements/RD-03
> **CodeOps Artifact Schema**: 1

## Overview

`CapabilityProfile.keyboard` advertises Kitty/modifyOtherKeys support for some terminals, but the
host never enables either protocol and the decoder drops enhanced sequences such as
`CSI 13;2u` (Shift+Enter). The live probe derives only `sync2026`, and the known-terminal table
lacks several modern terminals. This plan adds an opt-in `keyboardProtocol: 'off' | 'auto'` option
(default `'off'`), emits/restores the selected protocol safely, decodes Kitty CSI-u and both xterm
modified-key forms for the existing `KeyEvent` shape, extends probe/table coverage with verified
support, and documents support-versus-activation truthfully. *(Plan AR-01–AR-08)*

## Minimum-Sufficient Baseline

**Original goal:** Make modern modified keys (e.g. Shift+Enter) available on capable terminals
when an app opts in, and make capability detection/docs truthful.
**Smallest viable design:** Reuse `enterMode`/`leaveMode`/`restore`, `HostOptions`/`ApplicationOptions`,
the existing `keys.ts`/`decoder.ts` parser, existing `matchResponse`/`resolveCapabilitiesAsync`,
and existing terminal table shape. Default remains byte-for-byte unchanged.
**Excluded machinery:** No new package/dependency, no async startup probe, no event-type/alternate-
key/all-keys/associated-text support, no keymap grammar change.
**Approved complexity:** None.

## Planning Coverage

> **Coverage**: 4/4 clusters · 12/12 categories · 3 candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: RD-03, current input/capability/host code

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Opt-in protocol + capability truth | None | AR-01, AR-07 | No release/repeat or flags 2/4/8/16 features | High |
| C2 | Behavior and edges | Sequence ordering, modifiers, named/printable keys, malformed input, restore | None | AR-03, AR-04 | Explicit drop rules protect event semantics | High |
| C3 | Technical and data | Option plumbing, queries/replies, terminal table sources | None | AR-02, AR-05 | Verified upstream sources only; live probe remains explicit | High |
| C4 | Risk and stakeholders | Compatibility with default off, security fuzzing, docs drift | None | AR-06, AR-08 | Existing no-sequence tests preserved | High |

**Source note:** inline coverage review of RD-03 technical design.

## Document Index

| # | Document | Description |
|---|---|---|
| AR | [Ambiguity Register](00-ambiguity-register.md) | Zero-Ambiguity Gate decisions (audit trail) |
| 00 | [Index](00-index.md) | This document — overview and navigation |
| 01 | [Requirements](01-requirements.md) | Delta view of the owning RD |
| 02 | [Current State](02-current-state.md) | Grounded analysis of input/modes/capability code |
| 03-01 | [Option, Modes & Restore](03-01-option-modes-restore.md) | Public option, protocol selection, sequences, restore paths |
| 03-02 | [Decoder Grammar & Security](03-02-decoder-grammar.md) | Kitty CSI-u + xterm forms, mappings, filtering, hardening |
| 03-03 | [Capability Probe & Truth](03-03-capability-truth.md) | Live probe replies/hints, terminal table entries, docs truthfulness |
| 07 | [Testing Strategy](07-testing-strategy.md) | Specification cases and verification |
| 99 | [Execution Plan](99-execution-plan.md) | Ordered task checklist |

## Quick Reference

```ts
// Opt-in on an application (default remains 'off'):
const app = createApplication({ keyboardProtocol: 'auto' });

// 'auto' resolution:
// kittyFlags true -> CSI > 1 u on enter / CSI < u on leave
// else modifyOtherKeys true -> CSI > 4 ; 2 m on enter / CSI > 4 ; 0 m on leave
// else no protocol bytes

// Decoded example:
// ESC[13;2u -> { type:'key', key:'enter', ctrl:false, alt:false, shift:true }
```

## Key Decisions

| Decision | Outcome |
|---|---|
| Activation | Explicit `keyboardProtocol?: 'off' \| 'auto'`, default `'off'`; auto selects Kitty then modifyOtherKeys |
| Enabled Kitty flags | Flag 1 (disambiguate) only via push/pop stack; no event/alternate-key/all/text flags |
| xterm protocol | modifyOtherKeys level 2; accept both `CSI 27;mod;code~` and `CSI u` forms |
| Decoder filtering | Shift/alt/ctrl only; press events only; strict colon/text field validation; valid printable scalars accepted (including astral); malformed/unsupported/PUA-unmapped and parameterized SS3 sequences consumed/dropped safely without leaked keys |
| Capability truth | Live probe parses bounded keyboard replies/hints with named query kinds; verified table additions carry cited evidence and version/config caveats; docs state support vs activation and RD-02 widthMode/emoji truth (Phase 3 depends on unicode-text plan) |
| Test oracles | Existing component/default-off oracles stay valid; the requirements-driven updates to `input-function-keys.spec.test.ts` (`CSI 99999u` printable scalar) and `capability-detect.spec.test.ts` ST-11 (`reasons.keyboard === 'table'` for iTerm.app) are explicit plan amendments |

## Specialist Agents

**None** — no specialist gap: terminal input decoding and capability tables are already covered
by core fuzz/hardening, capability, host, and UI keymap tests. Evidence:
`packages/core/src/engine/input/keys.ts`, `packages/core/src/engine/capability/`,
`packages/core/test/input-keyboard.*`, `capability-*.spec/impl`, `host-modes.spec`.

## Related Files

- `packages/core/src/engine/input/keys.ts`, `decoder.ts`, `events.ts`
- `packages/core/src/engine/host/types.ts`, `modes.ts`, `host.ts`, `restore.ts`, `signals.ts`
- `packages/core/src/engine/capability/table.ts`, `query.ts`, `responses.ts`, `profile.ts`, `index.ts`
- `packages/core/src/engine/index.ts`
- `packages/ui/src/app/application.ts`, `run.ts`, `index.ts`
- `packages/docs-site/guide/keyboard-and-clipboard.md`, `terminal-capabilities.md`, and guide
  tests/specs affected by the updated truthful copy (e.g.
  `packages/docs-site/test/keyboard-and-clipboard-guide.spec.test.ts`,
  `terminal-capabilities-guide.spec.test.ts`)
- Existing requirements-driven oracle amendments:
  `packages/core/test/input-function-keys.spec.test.ts`,
  `packages/core/test/capability-detect.spec.test.ts` (ST-11)
- New test files under `packages/core/test` and `packages/ui/test` (see 07)
