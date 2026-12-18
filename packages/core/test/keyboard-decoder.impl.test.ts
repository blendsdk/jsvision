/**
 * Implementation tests — enhanced keyboard decoder grammar edges: colon/text validation,
 * modifier matrices, scalar boundaries, SS3 whole-drop/resync, chunk carry, overflow, and
 * bounded hostile input.
 */
import { test, expect } from 'vitest';
import { createDecoderState, decode, flush } from '../src/engine/input/decoder.js';
import type { DecodeResult, InputEvent, KeyEvent } from '../src/engine/input/events.js';

const enc = new TextEncoder();

function decodeOne(sequence: string): DecodeResult {
  const result = decode(enc.encode(sequence), createDecoderState());
  expect(result.rest, sequence).toHaveLength(0);
  return result;
}

function oneKey(sequence: string): KeyEvent {
  const result = decodeOne(sequence);
  expect(result.events, sequence).toHaveLength(1);
  const event = result.events[0];
  if (event?.type !== 'key') throw new Error(`expected one key event for ${JSON.stringify(sequence)}`);
  return event;
}

function keysOf(events: readonly InputEvent[]): KeyEvent[] {
  return events.filter((event): event is KeyEvent => event.type === 'key');
}

function expectDropped(sequence: string): void {
  const result = decodeOne(sequence);
  expect(result.events, sequence).toHaveLength(0);
  expect(result.queries, sequence).toHaveLength(0);
}

test('colon alternates and text scalars validate printable scalars and stay ignored', () => {
  expect(oneKey('\x1b[97:65:97;8:1;97:98:99u')).toEqual({
    type: 'key',
    key: 'a',
    ctrl: true,
    alt: true,
    shift: true,
    codepoint: 97,
  });
  expect(oneKey('\x1b[57364:97;2u')).toEqual({ type: 'key', key: 'f1', ctrl: false, alt: false, shift: true });
  expect(oneKey('\x1b[32:32;2;32u')).toEqual({ type: 'key', key: 'space', ctrl: false, alt: false, shift: true });
  const manyText = Array.from({ length: 16 }, () => '97').join(':');
  expect(oneKey(`\x1b[97;2;${manyText}u`)).toMatchObject({ key: 'a', shift: true, codepoint: 97 });
});

test('malformed, control, private-use, and overflowing colon/text fields drop whole', () => {
  const invalid = [
    '\x1b[97:65:97:98u', // more than two alternates
    '\x1b[97;2:1:1u', // more than modifier:event
    '\x1b[;2u',
    '\x1b[97:;2u',
    '\x1b[:97;2u',
    '\x1b[97;2;97::98u',
    '\x1b[97;2;97:u',
    '\x1b[97:9;2u',
    '\x1b[97:127;2u',
    '\x1b[97:159;2u',
    '\x1b[97;2;9u',
    '\x1b[97;2;127u',
    '\x1b[97;2;159u',
    '\x1b[97:57344;2u',
    '\x1b[97;2;983040u',
    '\x1b[97:999999999999999999999;2u',
    '\x1b[97;2:99999999999999999999u',
    '\x1b[97;2;99999999999999999999u',
  ];
  for (const sequence of invalid) {
    expectDropped(sequence);
    const withTrail = decodeOne(`${sequence}z`);
    expect(keysOf(withTrail.events).map((event) => event.key)).toEqual(['z']);
  }
});

test('Kitty modifier values 1–8 map exactly; unsupported bits and events drop', () => {
  const expected: ReadonlyArray<readonly [number, boolean, boolean, boolean]> = [
    [1, false, false, false],
    [2, false, false, true],
    [3, false, true, false],
    [4, false, true, true],
    [5, true, false, false],
    [6, true, false, true],
    [7, true, true, false],
    [8, true, true, true],
  ];
  for (const [modifier, ctrl, alt, shift] of expected) {
    expect(oneKey(`\x1b[97;${modifier}u`)).toEqual({ type: 'key', key: 'a', ctrl, alt, shift, codepoint: 97 });
  }
  for (const modifier of [9, 17, 33, 65, 129, 4096, 9007199254740991]) {
    expectDropped(`\x1b[97;${modifier}u`);
  }
  for (const eventType of [0, 2, 3, 4, 99, 9007199254740991]) {
    expectDropped(`\x1b[97;5:${eventType}u`);
  }
  expect(oneKey('\x1b[97;5:1u')).toMatchObject({ key: 'a', ctrl: true, codepoint: 97 });
});

test('xterm modifier values 1–16 use legacy bitmask decoding; invalid shapes drop', () => {
  const expected: ReadonlyArray<readonly [number, boolean, boolean, boolean]> = [
    [1, false, false, false],
    [2, false, false, true],
    [3, false, true, false],
    [5, true, false, false],
    [9, false, true, false], // meta folds into alt
    [16, true, true, true],
  ];
  for (const [modifier, ctrl, alt, shift] of expected) {
    expect(oneKey(`\x1b[27;${modifier};97~`)).toEqual({ type: 'key', key: 'a', ctrl, alt, shift, codepoint: 97 });
  }
  for (const modifier of [0, 17, 99, 9007199254740991]) {
    expectDropped(`\x1b[27;${modifier};97~`);
  }
  for (const sequence of ['\x1b[27~', '\x1b[27;2~', '\x1b[27;2;13;1~', '\x1b[27:2;13~', '\x1b[?27;2;13~']) {
    expectDropped(sequence);
  }
  const embedded = decodeOne('a\x1b[27;2;13~b');
  expect(keysOf(embedded.events)).toEqual([
    { type: 'key', key: 'a', ctrl: false, alt: false, shift: false, codepoint: 97 },
    { type: 'key', key: 'enter', ctrl: false, alt: false, shift: true },
    { type: 'key', key: 'b', ctrl: false, alt: false, shift: false, codepoint: 98 },
  ]);
});

test('scalar boundaries map named keys and printables; controls and PUA drop', () => {
  for (const [code, key] of [
    [13, 'enter'],
    [9, 'tab'],
    [27, 'escape'],
    [127, 'backspace'],
    [32, 'space'],
  ] as const) {
    expect(oneKey(`\x1b[${code}u`)).toEqual({ type: 'key', key, ctrl: false, alt: false, shift: false });
    expect(oneKey(`\x1b[27;1;${code}~`)).toEqual({ type: 'key', key, ctrl: false, alt: false, shift: false });
  }
  expect(oneKey('\x1b[33u')).toMatchObject({ key: '!', codepoint: 33 });
  expect(oneKey('\x1b[161u')).toMatchObject({ key: '¡', codepoint: 161 });
  expect(oneKey('\x1b[128512u')).toMatchObject({ key: '😀', codepoint: 128512 });
  for (const code of [0, 1, 8, 10, 31, 128, 159, 55296, 57343, 57344, 983040, 1048576, 1114112]) {
    expectDropped(`\x1b[${code}u`);
    expectDropped(`\x1b[27;1;${code}~`);
  }
});

test('parameterized SS3 consumes the whole sequence, resyncs, and carries incomplete parts', () => {
  for (const sequence of ['\x1bO1;2A', '\x1bO12;3B', '\x1bO1;2;3C', `\x1bO${'1;'.repeat(200)}A`]) {
    expectDropped(sequence);
    const trailingKey = keysOf(decodeOne(`${sequence}z`).events);
    expect(trailingKey).toEqual([{ type: 'key', key: 'z', ctrl: false, alt: false, shift: false, codepoint: 122 }]);
    const embedded = keysOf(decodeOne(`a${sequence}b`).events);
    expect(embedded.map((event) => event.key)).toEqual(['a', 'b']);
  }
  expectDropped('\x1bOZ');
  const resynced = oneKey('\x1bO1;\x1bz');
  expect(resynced).toMatchObject({ key: 'z', alt: true });

  const first = decode(enc.encode('\x1bO1;2'), createDecoderState());
  expect(first.events).toHaveLength(0);
  expect(first.rest).toHaveLength(5);
  const second = decode(enc.encode('A'), first.state);
  expect(second.events).toHaveLength(0);
  expect(second.rest).toHaveLength(0);
});

test('enhanced sequences survive every split chunk boundary', () => {
  const cases = [
    { sequence: '\x1b[97:65:97;5:1;97:98u', key: 'a' as const, ctrl: true, alt: false, shift: false, codepoint: 97 },
    { sequence: '\x1b[27;16;13~', key: 'enter' as const, ctrl: true, alt: true, shift: true },
  ];
  for (const { sequence, ...expected } of cases) {
    const bytes = enc.encode(sequence);
    for (let split = 1; split < bytes.length; split += 1) {
      const first = decode(bytes.subarray(0, split), createDecoderState());
      expect(first.events, `${sequence} split ${split}`).toHaveLength(0);
      const second = decode(bytes.subarray(split), first.state);
      expect(second.rest, `${sequence} split ${split}`).toHaveLength(0);
      expect(keysOf(second.events), `${sequence} split ${split}`).toEqual([{ type: 'key', ...expected }]);
    }
  }
});

test('query demux treats only bounded Kitty flags replies as queries', () => {
  for (const reply of ['\x1b[?0u', '\x1b[?1u', '\x1b[?65535u']) {
    const result = decodeOne(reply);
    expect(result.events, reply).toHaveLength(0);
    expect(result.queries, reply).toHaveLength(1);
    expect(result.queries[0]?.kind, reply).toBe('kitty-flags');
    expect([...(result.queries[0]?.raw ?? [])], reply).toEqual([...enc.encode(reply)]);
  }
  for (const reply of ['\x1b[?65536u', '\x1b[?99999u', '\x1b[?000000u', '\x1b[?u', '\x1b[?1:2u', '\x1b[?1;2u']) {
    expectDropped(reply);
    expect(keysOf(decodeOne(`${reply}z`).events).map((event) => event.key)).toEqual(['z']);
  }
});

test('overflow, repeated delimiters, and random hostile bytes stay total and bounded', () => {
  const hugeDigits = '9'.repeat(800);
  const hugeZeros = '0'.repeat(800);
  const hostile = [
    `\x1b[${hugeDigits}u`,
    `\x1b[${hugeZeros}97u`,
    `\x1b[97:${hugeZeros}65;2u`,
    `\x1b[97;${hugeDigits}u`,
    `\x1b[97;2:${hugeDigits}u`,
    `\x1b[97;2;${hugeDigits}u`,
    `\x1b[97:${'65:'.repeat(200)}65u`,
    `\x1b[${';'.repeat(300)}u`,
    `\x1b[97;2;${':'.repeat(300)}u`,
    `\x1b[27;${hugeDigits};13~`,
    `\x1bO${'1;'.repeat(300)}A`,
  ];
  for (const sequence of hostile) {
    expectDropped(sequence);
    expect(keysOf(decodeOne(`${sequence}z`).events).map((event) => event.key)).toEqual(['z']);
  }

  let seed = 0x9e3779b9;
  const next = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
  const alphabet = [0x1b, 0x5b, 0x4f, 0x3b, 0x3a, 0x3f, 0x75, 0x7e, 0x30, 0x31, 0x39, 0x41, 0x7a];
  for (let iteration = 0; iteration < 200; iteration += 1) {
    const length = 1 + (next() % 64);
    const bytes = new Uint8Array(length);
    for (let index = 0; index < length; index += 1) {
      bytes[index] = next() % 2 === 0 ? alphabet[next() % alphabet.length] : next() % 256;
    }
    let state = createDecoderState();
    for (let offset = 0; offset < bytes.length; offset += 4) {
      const result = decode(bytes.subarray(offset, offset + 4), state);
      expect(result.rest.length).toBeLessThanOrEqual(1024);
      state = result.state;
    }
    const flushed = flush(state);
    expect(flushed.rest.length).toBeLessThanOrEqual(1024);
  }
});
