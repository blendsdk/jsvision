/**
 * Specification tests — enhanced keyboard decoder: Kitty CSI-u, xterm modifyOtherKeys,
 * strict field/modifier/event/scalar filtering, whole-drop parameterized SS3, query demux,
 * chunk carry, and legacy regressions.
 */
import { test, expect } from 'vitest';
import { createDecoderState, decode } from '../src/engine/input/decoder.js';
import { createKeymap } from '../src/engine/input/keymap.js';
import type { DecodeResult, KeyEvent } from '../src/engine/input/events.js';

const encoder = new TextEncoder();

function decodeOne(sequence: string): DecodeResult {
  const result = decode(encoder.encode(sequence), createDecoderState());
  expect(result.rest, sequence).toHaveLength(0);
  return result;
}

function oneKey(sequence: string): KeyEvent {
  const result = decodeOne(sequence);
  expect(result.events, sequence).toHaveLength(1);
  expect(result.queries, sequence).toHaveLength(0);
  const event = result.events[0];
  if (event?.type !== 'key') throw new Error(`expected one key event for ${JSON.stringify(sequence)}`);
  return event;
}

function expectNamed(
  sequence: string,
  key: string,
  mods: Partial<Pick<KeyEvent, 'ctrl' | 'alt' | 'shift'>> = {},
): void {
  const event = oneKey(sequence);
  expect(event).toEqual({
    type: 'key',
    key,
    ctrl: mods.ctrl ?? false,
    alt: mods.alt ?? false,
    shift: mods.shift ?? false,
  });
  expect('codepoint' in event).toBe(false);
}

function expectPrintable(
  sequence: string,
  key: string,
  codepoint: number,
  mods: Partial<Pick<KeyEvent, 'ctrl' | 'alt' | 'shift'>> = {},
): void {
  expect(oneKey(sequence)).toEqual({
    type: 'key',
    key,
    ctrl: mods.ctrl ?? false,
    alt: mods.alt ?? false,
    shift: mods.shift ?? false,
    codepoint,
  });
}

function expectDropped(sequence: string): void {
  const result = decodeOne(sequence);
  expect(result.events, sequence).toHaveLength(0);
  expect(result.queries, sequence).toHaveLength(0);
}

// ST-4 — CSI-u matrix and named/printable mapping
test('ST-4: Kitty CSI-u named keys and shift/alt/ctrl modifiers decode', () => {
  expectNamed('\x1b[13u', 'enter');
  expectNamed('\x1b[9u', 'tab');
  expectNamed('\x1b[127u', 'backspace');
  expectNamed('\x1b[32u', 'space');
  expectNamed('\x1b[27u', 'escape');
  expectNamed('\x1b[13;2u', 'enter', { shift: true });
  expectNamed('\x1b[13;3u', 'enter', { alt: true });
  expectNamed('\x1b[13;5u', 'enter', { ctrl: true });
  expectNamed('\x1b[13;6u', 'enter', { ctrl: true, shift: true });
  expectNamed('\x1b[13;7u', 'enter', { ctrl: true, alt: true });
  expectNamed('\x1b[13;8u', 'enter', { ctrl: true, alt: true, shift: true });
  expectNamed('\x1b[9;2u', 'tab', { shift: true });
  expectNamed('\x1b[127;2u', 'backspace', { shift: true });
  expectNamed('\x1b[32;2u', 'space', { shift: true });
  expectNamed('\x1b[27;2u', 'escape', { shift: true });
  expectNamed('\x1b[13;2:1u', 'enter', { shift: true }); // press event type 1
});

test('ST-4: CSI-u printable scalars include codepoint; valid alternates/text are ignored', () => {
  expectPrintable('\x1b[97u', 'a', 97);
  expectPrintable('\x1b[97;5u', 'a', 97, { ctrl: true });
  expectPrintable('\x1b[97:65;2u', 'a', 97, { shift: true });
  expectPrintable('\x1b[97:65:97;2u', 'a', 97, { shift: true });
  expectPrintable('\x1b[97;2;97u', 'a', 97, { shift: true });
  expectPrintable('\x1b[97;2;97:98u', 'a', 97, { shift: true });
  expectPrintable('\x1b[99999u', String.fromCodePoint(99999), 99999);
  expectPrintable('\x1b[128512u', '😀', 128512);
  expectPrintable('\x1b[27;1;97~', 'a', 97);
  expectPrintable('\x1b[27;5;97~', 'a', 97, { ctrl: true });
  expectPrintable('\x1b[27;3;97~', 'a', 97, { alt: true });
  expectPrintable('\x1b[27;9;97~', 'a', 97, { alt: true }); // legacy meta folds to alt
});

test('ST-4: Kitty PUA F1-F12 and xterm 27~ named forms decode', () => {
  for (let index = 0; index < 12; index += 1) {
    expectNamed(`\x1b[${57364 + index}u`, `f${index + 1}`);
  }
  expectNamed('\x1b[57364;2u', 'f1', { shift: true });
  expectNamed('\x1b[57373;5u', 'f10', { ctrl: true });
  expectNamed('\x1b[27;1;13~', 'enter');
  expectNamed('\x1b[27;2;13~', 'enter', { shift: true });
  expectNamed('\x1b[27;5;9~', 'tab', { ctrl: true });
  expectNamed('\x1b[27;2;127~', 'backspace', { shift: true });
  expectNamed('\x1b[27;2;32~', 'space', { shift: true });
  expectNamed('\x1b[27;16;13~', 'enter', { ctrl: true, alt: true, shift: true });
});

test('ST-4: decoded enhanced chords match keymap bindings', () => {
  const keymap = createKeymap({
    'shift+enter': 'submit',
    'ctrl+enter': 'open',
    'shift+tab': 'backtab',
    'ctrl+a': 'selectAll',
  });
  expect(keymap.lookup(oneKey('\x1b[13;2u'))).toBe('submit');
  expect(keymap.lookup(oneKey('\x1b[13;5u'))).toBe('open');
  expect(keymap.lookup(oneKey('\x1b[9;2u'))).toBe('backtab');
  expect(keymap.lookup(oneKey('\x1b[27;2;13~'))).toBe('submit');
  expect(keymap.lookup(oneKey('\x1b[97;5u'))).toBe('selectAll');
});

// ST-5 — unsupported/hostile cases and legacy regressions
test('ST-5: unsupported modifier bits and event types are dropped whole', () => {
  for (const sequence of [
    '\x1b[97;0u',
    '\x1b[97;9u',
    '\x1b[97;17u',
    '\x1b[97;33u',
    '\x1b[97;65u',
    '\x1b[97;129u',
    '\x1b[97;5:0u',
    '\x1b[97;5:2u',
    '\x1b[97;5:3u',
    '\x1b[97;2:4u',
    '\x1b[27;;13~',
    '\x1b[27;0;13~',
    '\x1b[27;17;13~',
    '\x1b[27;99;13~',
    '\x1b[27;2~',
    '\x1b[27;2;13;1~',
  ]) {
    expectDropped(sequence);
  }
});

test('ST-5: invalid scalars, controls, colon/text fields, and unmapped PUA codes are dropped', () => {
  for (const sequence of [
    '\x1b[0u',
    '\x1b[1u',
    '\x1b[8u',
    '\x1b[31u',
    '\x1b[128u',
    '\x1b[159u',
    '\x1b[55296u',
    '\x1b[57343u',
    '\x1b[1114112u',
    '\x1b[9007199254740992u',
    '\x1b[99999999999999999999999u',
    '\x1b[57344u',
    '\x1b[57376u',
    '\x1b[983040u',
    '\x1b[1048576u',
    '\x1b[57364:2u',
    '\x1b[57364;2;3u',
    '\x1b[97:0;2u',
    '\x1b[97:55296;2u',
    '\x1b[97:1114112;2u',
    '\x1b[97:57344;2u',
    '\x1b[97:;2u',
    '\x1b[97;;2u',
    '\x1b[97;2:u',
    '\x1b[97;2;u',
    '\x1b[97;2;0u',
    '\x1b[97;2;3u',
    '\x1b[97;2;55296u',
    '\x1b[97;2;1114112u',
    '\x1b[97;2;57344u',
    '\x1b[97;2;97:u',
    '\x1b[97;2;99999999999999999999999u',
    '\x1b[27;1;3~',
    '\x1b[27;1;1114112~',
  ]) {
    expectDropped(sequence);
  }
});

test('ST-5: parameterized SS3 is consumed whole without trailing key leakage', () => {
  for (const sequence of ['\x1bO1;2A', '\x1bO1A', '\x1bO12;3B', '\x1bO1;2;3C']) {
    expectDropped(sequence);
    const withTrail = decodeOne(`${sequence}z`);
    expect(withTrail.events).toHaveLength(1);
    expect(withTrail.events[0]).toMatchObject({ type: 'key', key: 'z' });
  }
});

test('ST-5: query replies route to queries with named kinds and never leak as keys', () => {
  const da1 = '\x1b[?64;1;2c';
  const kitty = '\x1b[?1u';
  const result = decodeOne(`${da1}${kitty}\x1b[97u`);
  expect(result.events).toHaveLength(1);
  expect(result.events[0]).toMatchObject({ type: 'key', key: 'a', codepoint: 97 });
  expect(result.queries).toHaveLength(2);
  expect(result.queries[0]?.kind).toBe('da1');
  expect(result.queries[1]?.kind).toBe('kitty-flags');
  expect([...result.queries[1]!.raw]).toEqual([...encoder.encode(kitty)]);
});

test('ST-5: new and query sequences survive every split chunk boundary', () => {
  const sequences: ReadonlyArray<{ bytes: string; check: (result: DecodeResult) => void }> = [
    {
      bytes: '\x1b[13;2u',
      check: (result) => {
        expect(result.events).toHaveLength(1);
        expect(result.events[0]).toMatchObject({ type: 'key', key: 'enter', shift: true });
      },
    },
    {
      bytes: '\x1b[97;5u',
      check: (result) => {
        expect(result.events).toHaveLength(1);
        expect(result.events[0]).toMatchObject({ type: 'key', key: 'a', ctrl: true, codepoint: 97 });
      },
    },
    {
      bytes: '\x1b[27;5;97~',
      check: (result) => {
        expect(result.events).toHaveLength(1);
        expect(result.events[0]).toMatchObject({ type: 'key', key: 'a', ctrl: true, codepoint: 97 });
      },
    },
    {
      bytes: '\x1b[?1u',
      check: (result) => {
        expect(result.events).toHaveLength(0);
        expect(result.queries).toHaveLength(1);
        expect(result.queries[0]?.kind).toBe('kitty-flags');
      },
    },
    {
      bytes: '\x1bO1;2A',
      check: (result) => {
        expect(result.events).toHaveLength(0);
        expect(result.queries).toHaveLength(0);
      },
    },
  ];
  for (const { bytes, check } of sequences) {
    const encoded = encoder.encode(bytes);
    for (let split = 1; split < encoded.length; split += 1) {
      const first = decode(encoded.subarray(0, split), createDecoderState());
      expect(first.events, `${bytes} split ${split}`).toHaveLength(0);
      expect(first.queries, `${bytes} split ${split}`).toHaveLength(0);
      const second = decode(encoded.subarray(split), first.state);
      expect(second.rest, `${bytes} split ${split}`).toHaveLength(0);
      check(second);
    }
  }
});

test('ST-5: legacy CSI, unparameterized SS3, UTF-8, controls, and F-key forms stay intact', () => {
  expectNamed('\x1bOA', 'up');
  expectNamed('\x1bOP', 'f1');
  expectNamed('\x1b[1;5C', 'right', { ctrl: true });
  expectNamed('\x1b[1;2A', 'up', { shift: true });
  expectNamed('\x1b[5~', 'pageup');
  expectNamed('\x1b[24~', 'f12');
  expectPrintable('é', 'é', 233);
  const ctrlC = oneKey('\x03');
  expect(ctrlC).toEqual({ type: 'key', key: 'c', ctrl: true, alt: false, shift: false });
});
