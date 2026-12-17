/**
 * Builders for the escape sequences that switch the terminal into and out of
 * full-screen TUI mode.
 *
 * Both are pure string builders driven by the capability profile (no I/O): they
 * emit the private-mode enable/disable pairs (alternate screen, cursor hide,
 * line-wrap off, mouse tracking, bracketed paste, focus reporting), each gated on
 * the matching capability, plus an explicitly resolved enhanced keyboard protocol
 * when selected. `leaveMode` is the **strict inverse** of `enterMode` — the same
 * toggles, the opposite value, in reverse order, with the keyboard protocol
 * restored before the other leave modes — so the terminal unwinds to exactly the
 * state it was in before.
 */
import { CSI } from '../render/ansi.js';
import type { CapabilityProfile } from '../capability/profile.js';
import type { KeyboardProtocolMode } from './types.js';

/** Internal resolved keyboard protocol selection threaded through host wiring. */
export type ResolvedKeyboardProtocol = 'kitty' | 'modifyOtherKeys' | null;

/** Host-policy toggles plus the capability-resolved keyboard protocol for the mode table. */
export interface ModeOptions {
  /** Enable terminal focus reporting. Host policy, default on. */
  readonly focus?: boolean;
  /** Resolved enhanced keyboard protocol; direct calls default to none (`null`). */
  readonly keyboardProtocol?: ResolvedKeyboardProtocol;
}

/**
 * Resolve the enhanced keyboard protocol for the original capability profile.
 *
 * @param caps The detected capabilities.
 * @param requested The public option; omitted, `'off'`, or unknown values emit no protocol.
 * @returns `'kitty'` when auto-selected from Kitty caps, else `'modifyOtherKeys'` when auto-selected
 *   from xterm caps, else `null`.
 */
export function resolveKeyboardProtocol(
  caps: CapabilityProfile,
  requested: KeyboardProtocolMode | undefined,
): ResolvedKeyboardProtocol {
  if (requested !== 'auto') return null;
  if (caps.keyboard.kittyFlags) return 'kitty';
  if (caps.keyboard.modifyOtherKeys) return 'modifyOtherKeys';
  return null;
}

/** Enter sequence for the selected keyboard protocol, or empty when none is selected. */
function keyboardProtocolEnter(protocol: ResolvedKeyboardProtocol | undefined): string {
  if (protocol === 'kitty') return `${CSI}>1u`;
  if (protocol === 'modifyOtherKeys') return `${CSI}>4;2m`;
  return '';
}

/** Leave sequence restoring the selected keyboard protocol, or empty when none is selected. */
function keyboardProtocolLeave(protocol: ResolvedKeyboardProtocol | undefined): string {
  if (protocol === 'kitty') return `${CSI}<u`;
  if (protocol === 'modifyOtherKeys') return `${CSI}>4;0m`;
  return '';
}

/**
 * One private-mode toggle. `enter` is the value written on enter (`h` or `l`);
 * leave writes the opposite. `on` decides whether this toggle is emitted at all.
 */
interface ModeToggle {
  readonly code: number;
  readonly on: boolean;
  readonly enter: 'h' | 'l';
}

/**
 * The ordered mode table. Cursor (25) and line-wrap (7) are toggled **off** on
 * enter (`enter: 'l'`); every other mode is toggled **on** (`'h'`). Order matters:
 * leave replays this list in reverse so it is the strict inverse of enter.
 */
function modeTable(caps: CapabilityProfile, options: ModeOptions): readonly ModeToggle[] {
  return [
    { code: 1049, on: caps.altScreen, enter: 'h' }, // alternate screen
    { code: 25, on: true, enter: 'l' }, // hide cursor
    { code: 7, on: true, enter: 'l' }, // line wrap off
    { code: 1006, on: caps.mouse.sgr, enter: 'h' }, // SGR mouse encoding
    { code: 1000, on: caps.mouse.sgr, enter: 'h' }, // basic button tracking
    { code: 1002, on: caps.mouse.sgr && caps.mouse.drag, enter: 'h' }, // button-event (drag)
    { code: 2004, on: caps.bracketedPaste, enter: 'h' }, // bracketed paste
    { code: 1004, on: options.focus !== false, enter: 'h' }, // focus reporting (host policy)
  ];
}

/** The opposite private-mode value (`h`↔`l`). */
function invert(value: 'h' | 'l'): 'h' | 'l' {
  return value === 'h' ? 'l' : 'h';
}

/**
 * Build the enter-TUI-mode byte string, gating each mode on `caps`.
 *
 * @param caps - the detected capability profile (gates each fixed mode).
 * @param options - host-policy `focus` (default on) and resolved `keyboardProtocol` (default none).
 * @returns the concatenated private-mode enable sequence, followed by the selected keyboard
 *   protocol sequence when present.
 */
export function enterMode(caps: CapabilityProfile, options: ModeOptions = {}): string {
  let out = '';
  for (const { code, on, enter } of modeTable(caps, options)) {
    if (on) out += `${CSI}?${code}${enter}`;
  }
  return out + keyboardProtocolEnter(options.keyboardProtocol);
}

/**
 * Build the exact inverse leave-TUI-mode string: every enabled mode toggled the
 * opposite way, in reverse order, so the terminal returns to its prior state.
 *
 * @param caps - the same capability profile passed to {@link enterMode}.
 * @param options - the same `focus` and resolved `keyboardProtocol` options passed to {@link enterMode}.
 * @returns the keyboard protocol restore sequence first, then the concatenated private-mode disable
 *   sequence in reverse order (the strict inverse of enter).
 */
export function leaveMode(caps: CapabilityProfile, options: ModeOptions = {}): string {
  let out = keyboardProtocolLeave(options.keyboardProtocol);
  const table = modeTable(caps, options);
  for (let i = table.length - 1; i >= 0; i -= 1) {
    const { code, on, enter } = table[i];
    if (on) out += `${CSI}?${code}${invert(enter)}`;
  }
  return out;
}
