/**
 * Enhanced keyboard grammars: Kitty CSI-u and xterm modifyOtherKeys (`CSI 27;mod;code~`).
 *
 * These parsers are pure and allowlist-only. Decimal fields are bounded to safe integers;
 * Kitty colon alternates and text scalars are validated then ignored because only press
 * events with protocol flag 1 are enabled. Invalid or hostile shapes return `drop` without
 * throwing, so the caller can consume the whole sequence and emit nothing.
 */
import type { KeyEvent } from './events.js';

/** Outcome of parsing one enhanced keyboard sequence. */
export type EnhancedKeyParse = { readonly status: 'event'; readonly event: KeyEvent } | { readonly status: 'drop' };

/** Decoded modifier flags shared by the keyboard encodings. */
export interface Modifiers {
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
}

/** No modifier keys held. */
export const NO_MODS: Modifiers = { ctrl: false, alt: false, shift: false };

/** C0/control key codes that map to named keys in CSI-u and modifyOtherKeys forms. */
const NAMED_KEY_CODES: ReadonlyMap<number, string> = new Map([
  [13, 'enter'],
  [9, 'tab'],
  [27, 'escape'],
  [127, 'backspace'],
  [32, 'space'],
]);

/** Kitty functional key identifiers for F1–F12. */
const KITTY_FUNCTION_KEYS: ReadonlyMap<number, string> = new Map(
  Array.from({ length: 12 }, (_, index) => [57364 + index, `f${index + 1}`] as const),
);

const MAX_CODE_POINT = 0x10ffff;
/** A safe integer has at most 16 decimal digits. */
const MAX_DECIMAL_DIGITS = 16;

/**
 * Parse one Kitty CSI-u parameter range (`key[:alternates][;mod[:event]][;text]`).
 *
 * @param bytes The working buffer.
 * @param start Start of the parameter byte range (after `ESC [`).
 * @param end End of the parameter byte range (before the `u` final).
 * @returns The decoded key event, or `drop` for any malformed or unsupported sequence.
 */
export function decodeKittyCsi(bytes: Uint8Array, start: number, end: number): EnhancedKeyParse {
  const fields = splitFields(bytes, start, end, 0x3b, 3);
  if (fields === null) return DROP;

  const keyParts = splitFields(bytes, fields[0][0], fields[0][1], 0x3a, 3);
  if (keyParts === null) return DROP;
  const keyCode = parseDecimal(bytes, keyParts[0][0], keyParts[0][1]);
  if (keyCode === null) return DROP;
  for (let index = 1; index < keyParts.length; index += 1) {
    const alternate = parseDecimal(bytes, keyParts[index][0], keyParts[index][1]);
    if (alternate === null || !isPrintableScalar(alternate)) return DROP;
  }

  let mods = NO_MODS;
  if (fields.length >= 2) {
    const modParts = splitFields(bytes, fields[1][0], fields[1][1], 0x3a, 2);
    if (modParts === null) return DROP;
    const modifier = parseDecimal(bytes, modParts[0][0], modParts[0][1]);
    if (modifier === null || modifier < 1 || modifier > 8) return DROP; // bits beyond shift/alt/ctrl are unsupported
    if (modParts.length === 2) {
      const eventType = parseDecimal(bytes, modParts[1][0], modParts[1][1]);
      if (eventType !== 1) return DROP; // only press (or absent) is accepted
    }
    mods = decodeKittyModifiers(modifier);
  }

  if (fields.length === 3) {
    const textParts = splitFields(bytes, fields[2][0], fields[2][1], 0x3a, Infinity);
    if (textParts === null) return DROP;
    for (const [partStart, partEnd] of textParts) {
      const scalar = parseDecimal(bytes, partStart, partEnd);
      if (scalar === null || !isPrintableScalar(scalar)) return DROP;
    }
  }

  const event = eventForKeyCode(keyCode, mods);
  return event === null ? DROP : { status: 'event', event };
}

/**
 * Parse one xterm modifyOtherKeys form (`CSI 27 ; mod ; code ~`).
 *
 * The modifier uses the legacy `1 + bitmask` encoding with the Meta bit folded into Alt.
 *
 * @param modifier The `<mod>` field (valid range 1–16).
 * @param code The Unicode code point or named C0 key code.
 * @returns The decoded key event, or `drop` for an invalid modifier or key code.
 */
export function decodeXtermModifiedKey(modifier: number, code: number): EnhancedKeyParse {
  if (!isLegacyModifier(modifier)) return DROP;
  const event = eventForKeyCode(code, decodeLegacyModifiers(modifier));
  return event === null ? DROP : { status: 'event', event };
}

/** Result returned when a sequence is recognised but must not emit an event. */
const DROP: EnhancedKeyParse = { status: 'drop' };

/**
 * True when a legacy xterm modifier parameter is in the supported `1..16` range.
 *
 * @param value The parsed decimal modifier parameter.
 * @returns Whether the legacy bitmask form is valid (Shift, Alt, Ctrl, Meta).
 */
export function isLegacyModifier(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 16;
}

/**
 * Decode a legacy xterm modifier parameter (`1 + bitmask`), folding the Meta bit into Alt.
 *
 * @param modifier The modifier parameter; values `<= 1` mean no modifiers.
 * @returns The decoded modifier flags.
 */
export function decodeLegacyModifiers(modifier: number): Modifiers {
  if (modifier <= 1) return NO_MODS;
  return modifiersFromBits(modifier - 1, true);
}

/** Convert the Kitty modifier parameter (`1 + bitmask`, bits 1/2/4 only) to flags. */
function decodeKittyModifiers(modifier: number): Modifiers {
  return modifiersFromBits(modifier - 1, false);
}

/** Convert a `1 + bitmask` payload into modifier flags, optionally folding Meta into Alt. */
function modifiersFromBits(bits: number, foldMeta: boolean): Modifiers {
  return {
    shift: (bits & 1) !== 0,
    alt: (bits & 2) !== 0 || (foldMeta && (bits & 8) !== 0),
    ctrl: (bits & 4) !== 0,
  };
}

/** Map a validated key code to a named or printable event, or `null` when unsupported. */
function eventForKeyCode(code: number, mods: Modifiers): KeyEvent | null {
  const named = NAMED_KEY_CODES.get(code);
  if (named !== undefined) {
    return { type: 'key', key: named, ctrl: mods.ctrl, alt: mods.alt, shift: mods.shift };
  }
  const fn = KITTY_FUNCTION_KEYS.get(code);
  if (fn !== undefined) {
    return { type: 'key', key: fn, ctrl: mods.ctrl, alt: mods.alt, shift: mods.shift };
  }
  if (!isPrintableScalar(code)) return null;
  return {
    type: 'key',
    key: String.fromCodePoint(code),
    ctrl: mods.ctrl,
    alt: mods.alt,
    shift: mods.shift,
    codepoint: code,
  };
}

/**
 * Split a byte range on `separator` into at most `maxFields` non-empty-or-empty ranges.
 * Returns `null` when there are more fields than the grammar allows.
 */
function splitFields(
  bytes: Uint8Array,
  start: number,
  end: number,
  separator: number,
  maxFields: number,
): Array<[number, number]> | null {
  const fields: Array<[number, number]> = [];
  let fieldStart = start;
  for (let index = start; index <= end; index += 1) {
    if (index === end || bytes[index] === separator) {
      fields.push([fieldStart, index]);
      fieldStart = index + 1;
      if (fields.length > maxFields) return null;
    }
  }
  return fields;
}

/** Parse a non-empty decimal ASCII integer field as a safe integer, or `null` when invalid. */
function parseDecimal(bytes: Uint8Array, start: number, end: number): number | null {
  if (start >= end || end - start > MAX_DECIMAL_DIGITS) return null;
  let value = 0;
  for (let index = start; index < end; index += 1) {
    const byte = bytes[index];
    if (byte < 0x30 || byte > 0x39) return null;
    const digit = byte - 0x30;
    if (value > Math.floor((Number.MAX_SAFE_INTEGER - digit) / 10)) return null;
    value = value * 10 + digit;
  }
  return value;
}

/** True for a printable Unicode scalar: in range, non-surrogate, non-control, non-private-use. */
function isPrintableScalar(code: number): boolean {
  if (!Number.isSafeInteger(code) || code < 0 || code > MAX_CODE_POINT) return false;
  if (code >= 0xd800 && code <= 0xdfff) return false; // surrogates are not scalar values
  if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return false; // C0, DEL and C1 controls
  if (code >= 0xe000 && code <= 0xf8ff) return false; // BMP private use
  if (code >= 0xf0000 && code <= 0xffffd) return false; // supplementary private use A
  if (code >= 0x100000 && code <= 0x10fffd) return false; // supplementary private use B
  return true;
}
