# Option, Modes & Restore: Keyboard Protocol & Capability Truth

> **Document**: 03-01-option-modes-restore.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Overview

Add the opt-in `keyboardProtocol` option, resolve it from capabilities, emit the selected protocol
sequence in the ordered enter/leave table, and restore it on every exit, signal, stop, and
suspend/resume path. *(Plan AR-01–AR-03)*

## Architecture

### Current Architecture

`modes.ts` builds a table of private-mode toggles (`altScreen`, cursor, wrap, mouse, paste, focus)
and `leaveMode` replays it in reverse. `Host.start()` builds `enterStr`/`leaveStr`; `restore.ts`
recomputes `leaveMode(caps,{focus})`; signals reuse host strings; UI builds host without keyboard
options. *(Plan AR-01)*

### Proposed Changes

- Define/export `KeyboardProtocolMode = 'off' | 'auto'` from core host public types (re-export from
  UI entry as a type); add `keyboardProtocol?: KeyboardProtocolMode` (default `'off'`) to
  `ApplicationOptions`, `RunContext`, and `HostOptions`.
- Internal concrete selection `'kitty' | 'modifyOtherKeys' | null` resolved in host creation/start:
  - `'off'` → `null`;
  - `'auto'` → `'kitty'` if `caps.keyboard.kittyFlags`, else `'modifyOtherKeys'` if
    `caps.keyboard.modifyOtherKeys`, else `null`;
  - unknown runtime values fail safe to `null` (`'off'` behavior). *(Plan AR-02, AR-03)*
- Extend mode options/table with a keyboard entry:
  - Kitty enter `ESC[>1u` (CSI > 1 u push flags=1), leave `ESC[<u` (CSI < u pop);
  - modifyOtherKeys enter `ESC[>4;2m`, leave `ESC[>4;0m`;
  - entry ordered after existing enter modes; reverse ordering emits it before other leave modes
    (before leaving alt screen). `leaveMode` remains the strict inverse ordering. *(Plan AR-03)*
- Thread resolved selection through `ModeOptions`, `Host.start()` strings, `RestoreContext`/
  `createRestore`, signal/suspend/resume re-entry/leave, and stop teardown so all paths restore.
- UI: `ApplicationOptions` forwards to `runApplication` → `createHost({ keyboardProtocol })`; default
  omitted/off; no `EventLoop` API change.

## Implementation Details

```ts
// @jsvision/core host types
export type KeyboardProtocolMode = 'off' | 'auto';

export interface HostOptions {
  /** Opt-in enhanced keyboard protocol. Default 'off'. */
  readonly keyboardProtocol?: KeyboardProtocolMode;
}
```

Exact constants and table helper stay in `host/modes.ts`:
- `resolveKeyboardProtocol(caps, requested)` returns concrete selection;
- `ModeOptions` accepts the resolved selection (or host computes it once);
- `enterMode`/`leaveMode` append/prepend the selected protocol sequence while preserving existing
  ordering/inverse properties;
- `RestoreContext` receives the same resolved selection so crash/exit backstop writes matching leave
  bytes.

JSDoc on the option includes purpose, default, auto resolution order, restore guarantee, and an
`@example` showing `createApplication({ keyboardProtocol: 'auto' })` and `createHost` usage.
(Plan AR-06)

## Error Handling

| Error Case | Handling Strategy | AR Ref |
|---|---|---|
| Option omitted | Treated as `'off'`; no protocol bytes | Plan AR-02 |
| Invalid runtime option value | Fail safe to no protocol; no throw | Plan AR-02 |
| `'auto'` with no supported caps | Emit no keyboard sequences; decoding unchanged | Plan AR-02 |
| Non-TTY host | Existing restore no-op semantics; no sequence writes when not entered | Plan AR-03 |
| Suspend/resume | Resume re-enters with same protocol; leave/restore writes matching inverse | Plan AR-03 |
| Stop/crash/signal | Restore uses same resolved leave sequence exactly once | Plan AR-03 |

## Testing Requirements

Core modes/host specs cover default-off no-bytes, auto resolution matrix, exact sequence bytes/order,
strict inverse, restore/stop/signal/suspend paths with fake runtime. UI spec covers
`ApplicationOptions.keyboardProtocol` threading and default off. Implementation tests cover unknown
values, custom caps combinations, and restore idempotency.
