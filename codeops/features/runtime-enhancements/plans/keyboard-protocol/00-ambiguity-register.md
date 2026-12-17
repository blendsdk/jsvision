# Keyboard Protocol Plan Ambiguity Register

> **Status**: ✅ GATE PASSED — all 8 items resolved
> **Last Updated**: 2026-12-17 03:35
> **Auto-design**: Inactive
> **CodeOps Artifact Schema**: 1

## Register

| # | Category | Ambiguity / Gap | Resolution | Authority | Status |
|---|---|---|---|---|---|
| AR-01 | Target | Requirement ownership and modification set | Implement `runtime-enhancements/RD-03`. Touch core input keys/decoder/events, host modes/host/restore/types/diagnostics as needed, capability table/query/responses/profile/index exports, UI application/run/public exports, focused tests, docs/guides, generated API/skill surfaces. No `event-loop.ts` changes. | Requirements AR-11 | ✅ Resolved |
| AR-02 | Public API | Option type, names, defaults, and resolution | Add exported `KeyboardProtocolMode = 'off' | 'auto'` and optional `keyboardProtocol?: KeyboardProtocolMode` (default `'off'`) to `ApplicationOptions`, `RunContext`, and `HostOptions`. Resolve `'auto'` to Kitty if `caps.keyboard.kittyFlags`, else modifyOtherKeys if `caps.keyboard.modifyOtherKeys`, else none. `Input/EventLoop` APIs are unchanged. | Requirements AR-12 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-03 | Protocol | Concrete enable/leave sequences and restore ordering | Kitty: push flags 1 with `CSI > 1 u` on enter, pop `CSI < u` on leave. modifyOtherKeys: `CSI > 4 ; 2 m` on enter, `CSI > 4 ; 0 m` on leave. Include the selected sequence after other enter modes and before other leave modes; thread the same resolved mode options through `enterMode`, `leaveMode`, `createRestore`, signals resume/suspend, and stop so every exit path restores it. Emit nothing when option is `'off'` or caps select none. | Requirements AR-13 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-04 | Decoder / security | Exact accepted keyboard grammars and drop rules | Accept Kitty/xterm CSI-u `CSI key[:...][; mod[:event]][; text] u` and xterm `CSI 27 ; mod ; code ~`. Use first key code; accept absent/`1` press event; drop repeat/release, unsupported modifier bits (super/hyper/meta/caps/num), malformed/overlong params, invalid UTF/Unicode scalars, unmapped functional PUA codes. Map C0 named codes (13/9/27/127/32), existing modified arrow/navigation CSI/SS3 forms, Kitty PUA F1–F12, and printable scalars; named events omit `codepoint`, printable events include it. Legacy modifier bits fold meta into alt as before; Kitty modifiers map shift/alt/ctrl only and reject others. Replies remain demuxed, never key events. | Requirements AR-13 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-05 | Capability truth | Live probe grammars/hints, terminal table, and docs | Add probe requests `CSI ? u` (Kitty flags) and `CSI ? 4 m` (XTQMODKEYS); recognize replies `CSI ? flags u` and `CSI > 4 ; value m` in `matchResponse` and merge `keyboard.kittyFlags`/`modifyOtherKeys` hints. Refresh known-terminal entries only for verified support: WezTerm (truecolor/mouse/sync/Kitty+modifyOtherKeys/OSC basics), Ghostty (truecolor/mouse/sync/Kitty/OSC basics), Windows Terminal (sync2026, kittyFlags per 1.25+), VS Code (sync2026), iTerm2 (kittyFlags), Alacritty (kittyFlags); keep conservative existing entries otherwise. Default app resolution stays synchronous; async probe remains explicit. Document support-vs-activation and advisory capability fields (`unicode.emoji`). | Requirements AR-14 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-06 | Tests / docs | Oracles, compatibility, and generated surfaces | Add specs for option default/off, auto selection order, exact enter/leave sequences, restore/crash/suspend paths, decoder matrix (Shift/Ctrl/Alt+Enter, Shift+Space, Enter/Tab/Backspace CSI-u, modified arrows, xterm 27~ form, CSI-u form), hostile/malformed/fuzz inputs, probe parsing, table entries, and UI option pass-through. Existing host tests (no bytes by default) remain green. Update keyboard/clipboard and terminal-capabilities guides, JSDoc examples, generated API/skill references, and CHANGELOG. Run focused tests, docs checks, `yarn verify:local`. | Requirements AR-16 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-07 | Scope exclusions | Keyboard features beyond this RD | Exclude key repeat/release event modeling, alternate-key/base-layout reporting (flag 4), all-keys reporting (flag 8), associated text (flag 16), super/hyper/meta event fields, automatic async probing in `Application.run()`, and changing keymap chord grammar. | Requirements AR-15 | ✅ Resolved — user accepted recommendation, 2026-12-17 |
| AR-08 | File size / architecture | Existing file size and module boundaries | Touched existing source files stay under 700 lines and tests under 300 lines; no split required. Decoder additions stay in `keys.ts` (or a small new internal module if key tables grow) without expanding public surface. | Requirements AR-02 | ✅ Resolved — user accepted recommendation, 2026-12-17 |

## Coverage Map

> **Coverage**: 4/4 clusters · 12/12 categories · 3 candidates · 0 residual limits · Fallback: inline
> **Freshness**: Coverage as of 2026-12-17; artifacts: RD-03, current input/capability/host code

| Cluster | Area | Examined | Not examined / limit | Candidates | Notes / limit | Confidence |
|---------|------|----------|----------------------|------------|---------------|------------|
| C1 | Product and scope | Opt-in protocol + capability truth | None | AR-01, AR-07 | No release/repeat or flags 2/4/8/16 features | High |
| C2 | Behavior and edges | Sequence ordering, modifiers, named/printable keys, malformed input, restore | None | AR-03, AR-04 | Explicit drop rules protect event semantics | High |
| C3 | Technical and data | Option plumbing, queries/replies, terminal table sources | None | AR-02, AR-05 | Verified upstream sources only; live probe remains explicit | High |
| C4 | Risk and stakeholders | Compatibility with default off, security fuzzing, docs drift | None | AR-06, AR-08 | Existing no-sequence tests preserved | High |

**Source note:** inline coverage review of RD-03 technical design.

## Resolution notes

### AR-03 — sequence capabilities

Kitty uses a push/pop stack, so `CSI > 1 u` / `CSI < u` restores prior state. xterm
modifyOtherKeys has no stack; `CSI > 4 ; 0 m` disables it on leave. This asymmetry is documented.

### Confirmed resolutions

The user reviewed the complete register and accepted all proposed resolutions on 2026-12-17. The
Zero-Ambiguity Gate is open for plan authoring.
