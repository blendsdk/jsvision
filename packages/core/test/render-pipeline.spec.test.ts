/**
 * Specification tests for the render-pipeline public contracts.
 *
 * Exact serialized-byte fixtures were captured from the pre-change baseline before any production
 * optimization; they are the byte-identity oracle for the serializer hot path.
 */
import { test, expect, vi } from 'vitest';
import { ScreenBuffer, serialize, sanitize, createHost, resolveCapabilities, TuiError } from '../src/engine/index.js';
import type { CapabilityProfile, DeepPartial, Style } from '../src/engine/index.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter } from './host-doubles.js';

const BASE = { env: {}, platform: 'linux' as const };
const STYLE: Style = { fg: 'white', bg: 'blue' };

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    ...BASE,
    override: { colorDepth: 'truecolor', sync2026: false, ...override },
  }).profile;
}

function richCaps(): CapabilityProfile {
  return resolveCapabilities({
    ...BASE,
    override: {
      altScreen: true,
      bracketedPaste: true,
      colorDepth: 'truecolor',
      sync2026: false,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
    },
  }).profile;
}

function twoCprs(arrowsCol: number, boxesCol: number): Uint8Array {
  const one = (col: number): number[] => [...Buffer.from(`\x1b[1;${col}R`, 'latin1')];
  return new Uint8Array([...one(arrowsCol), ...one(boxesCol)]);
}

const FULL_FIXTURE =
  '\x1b[1;1H\x1b[38;2;229;229;229;48;2;0;0;238m \x1b[0m' +
  '\x1b[1;2H\x1b[38;2;205;0;0;48;2;0;0;238mX\x1b[0m' +
  '\x1b[1;3H\x1b[38;2;229;229;229;48;2;0;0;238m \x1b[0m' +
  '\x1b[2;1H\x1b[38;2;229;229;229;48;2;0;0;238m   \x1b[0m';
const PARTIAL_FIXTURE = '\x1b[1;2H\x1b[38;2;205;0;0;48;2;0;0;238mX\x1b[0m';
const REPEATED_FIXTURE = '\x1b[1;1H\x1b[38;2;205;0;0;48;2;0;0;238mabc\x1b[0m';
const WIDE_FIXTURE = '\x1b[1;1H\x1b[38;2;229;229;229;48;2;0;0;238m世  \x1b[0m';
const FALLBACK_FIXTURE = '\x1b[1;1H+  \x1b[0m';
const SYNC_FIXTURE = '\x1b[?2026h\x1b[1;1H\x1b[38;2;229;229;229;48;2;0;0;238mA \x1b[0m\x1b[?2026l';
const MALFORMED_FIXTURE = '\x1b[1;1H\x1b[48;2;204;204;204mA\x1b[0m\x1b[1;2HB\x1b[0m';

test('copyFrom copies all fields by value while preserving target cell identities', () => {
  const target = new ScreenBuffer(3, 2, { fg: 'default', bg: 'default' });
  const source = new ScreenBuffer(3, 2, STYLE);
  source.set(1, 0, 'X', { fg: 'red', bg: 'blue', attrs: 1 });
  source.set(2, 1, 'Y', { fg: 'green', bg: 'yellow' });
  const identities = [
    target.get(0, 0),
    target.get(1, 0),
    target.get(2, 0),
    target.get(0, 1),
    target.get(1, 1),
    target.get(2, 1),
  ];

  target.copyFrom(source);

  for (let y = 0; y < 2; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      expect(target.get(x, y)).toBe(identities[y * 3 + x]);
      expect(target.get(x, y)).toMatchObject({
        char: source.get(x, y)?.char,
        fg: source.get(x, y)?.fg,
        bg: source.get(x, y)?.bg,
        attrs: source.get(x, y)?.attrs,
        width: source.get(x, y)?.width,
      });
    }
  }
  source.set(0, 0, 'Q', { fg: 'default', bg: 'default' });
  expect(target.get(0, 0)?.char).toBe(' ');
});

test('copyFrom throws TuiError with dimensions before mutating a mismatched target', () => {
  const target = new ScreenBuffer(2, 2, STYLE);
  target.set(0, 0, 'A', STYLE);
  const source = new ScreenBuffer(3, 2, { fg: 'black', bg: 'white' });
  source.set(0, 0, 'B', { fg: 'black', bg: 'white' });

  let error: unknown;
  try {
    target.copyFrom(source);
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(TuiError);
  expect((error as Error).message).toContain('2x2');
  expect((error as Error).message).toContain('3x2');
  expect(target.get(0, 0)?.char).toBe('A');
  expect(target.get(0, 0)?.fg).toBe('white');
});

test('clone returns an independent deep copy with all five cell fields', () => {
  const original = new ScreenBuffer(4, 1, STYLE);
  original.text(0, 0, '世', STYLE);
  original.set(3, 0, 'Z', { fg: 'red', bg: 'black' });
  const copy = original.clone();

  expect(copy.width).toBe(4);
  expect(copy.height).toBe(1);
  for (let x = 0; x < 4; x += 1) {
    expect(copy.get(x, 0)).not.toBe(original.get(x, 0));
    expect(copy.get(x, 0)).toMatchObject({
      char: original.get(x, 0)?.char,
      fg: original.get(x, 0)?.fg,
      bg: original.get(x, 0)?.bg,
      attrs: original.get(x, 0)?.attrs,
      width: original.get(x, 0)?.width,
    });
  }
  copy.set(0, 0, 'A', { fg: 'blue', bg: 'default' });
  expect(original.get(0, 0)?.char).toBe('世');
  original.set(3, 0, 'B', { fg: 'green', bg: 'default' });
  expect(copy.get(3, 0)?.char).toBe('Z');
});

test('serialize default-encoder output matches exact pre-change byte fixtures', () => {
  const full = new ScreenBuffer(3, 2, STYLE);
  full.set(1, 0, 'X', { fg: 'red', bg: 'blue' });
  expect(serialize(full, null, { caps: caps() })).toBe(FULL_FIXTURE);

  const previous = new ScreenBuffer(3, 2, STYLE);
  const current = new ScreenBuffer(3, 2, STYLE);
  current.set(1, 0, 'X', { fg: 'red', bg: 'blue' });
  expect(serialize(current, previous, { caps: caps() })).toBe(PARTIAL_FIXTURE);

  const repeated = new ScreenBuffer(4, 1, STYLE);
  for (let i = 0; i < 3; i += 1) repeated.set(i, 0, 'abc'[i], { fg: 'red', bg: 'blue' });
  expect(serialize(repeated, new ScreenBuffer(4, 1, STYLE), { caps: caps() })).toBe(REPEATED_FIXTURE);

  const wide = new ScreenBuffer(4, 1, STYLE);
  wide.text(0, 0, '世', STYLE);
  expect(serialize(wide, null, { caps: caps({ unicode: { utf8: true } }) })).toBe(WIDE_FIXTURE);

  const fallback = new ScreenBuffer(3, 1, STYLE);
  fallback.set(0, 0, '┌', STYLE);
  expect(
    serialize(fallback, null, {
      caps: caps({
        colorDepth: 'mono',
        unicode: { utf8: true },
        glyphs: { boxDrawing: false, halfBlocks: false, ambiguousWide: true },
      }),
    }),
  ).toBe(FALLBACK_FIXTURE);

  const synced = new ScreenBuffer(2, 1, STYLE);
  synced.set(0, 0, 'A', STYLE);
  expect(serialize(synced, null, { caps: caps({ sync2026: true }) })).toBe(SYNC_FIXTURE);
});

test('serialize preserves baseline bytes for malformed colors that collide in styleKey', () => {
  const previous = new ScreenBuffer(2, 1, { fg: 'default', bg: 'default' });
  const current = new ScreenBuffer(2, 1, { fg: 'default', bg: 'default' });
  current.set(0, 0, 'A', { fg: '#a|#b', bg: '#ccc' });
  current.set(1, 0, 'B', { fg: '#a', bg: '#b|#ccc' });
  expect(serialize(current, previous, { caps: caps() })).toBe(MALFORMED_FIXTURE);
});

test('custom encodeStyle is called for every run and bypasses the default cache', () => {
  const previous = new ScreenBuffer(3, 1, { fg: 'default', bg: 'default' });
  const current = new ScreenBuffer(3, 1, { fg: 'default', bg: 'default' });
  const styleA: Style = { fg: 'red', bg: 'default' };
  const styleB: Style = { fg: 'green', bg: 'default' };
  current.set(0, 0, 'a', styleA);
  current.set(1, 0, 'b', styleB);
  current.set(2, 0, 'c', styleA);
  const encoder = vi.fn(() => '\x1b[99m');

  const output = serialize(current, previous, { caps: caps(), encodeStyle: encoder });

  expect(encoder).toHaveBeenCalledTimes(3);
  expect(output).toContain('a\x1b[0m');
  expect(output).toContain('b\x1b[0m');
  expect(output).toContain('c\x1b[0m');
});

test('serialize does not call the public rows() accessor', () => {
  const spy = vi.spyOn(ScreenBuffer.prototype, 'rows');
  try {
    const frame = new ScreenBuffer(2, 1, STYLE);
    frame.set(0, 0, 'A', STYLE);
    expect(serialize(frame, null, { caps: caps() }).length).toBeGreaterThan(0);
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});

test('sanitize preserves safe text, tab/newline, and strips hostile control bytes', () => {
  expect(sanitize('plain text 🎉')).toBe('plain text 🎉');
  expect(sanitize('col1\tcol2\nline2')).toBe('col1\tcol2\nline2');
  expect(sanitize('hi\x1b[31mred\x07')).toBe('hi[31mred');
  expect(sanitize('a\x1b\\b')).toBe('ab');
  expect(sanitize('\x00a\x9fb')).toBe('ab');
  expect(sanitize('a\ud800b')).toBe('a\ud800b');
});

test('renderSerialized writes trusted bytes and trailer in one write and clears the diff baseline', async () => {
  const capsRich = richCaps();
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: capsRich,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
  });

  host.renderSerialized(new ScreenBuffer(2, 1, STYLE), 'ZZ');
  expect(output.data).toBe('');

  await host.start();
  output.data = '';
  const frame = new ScreenBuffer(4, 2, STYLE);
  frame.set(1, 0, 'X', STYLE);
  const other = new ScreenBuffer(4, 2, STYLE);
  other.set(2, 1, 'O', STYLE);
  const trustedBytes = '\x1b[31mABC\x1b[0m';
  const trustedTrailer = '\x1b[?25h\x1b[1;1H';
  const writeSpy = vi.spyOn(output, 'write');
  host.renderSerialized(frame, trustedBytes, trustedTrailer);
  expect(writeSpy).toHaveBeenCalledTimes(1);
  expect(output.data).toBe(trustedBytes + trustedTrailer);
  writeSpy.mockRestore();

  output.data = '';
  host.render(other);
  expect(output.data).toContain('O');

  output.data = '';
  host.renderSerialized(frame, '', '');
  expect(output.data).toBe('');

  output.data = '';
  adapter.emit('continue');
  expect(output.data).toContain('X');
  expect(output.data).not.toContain('O');

  output.data = '';
  host.render(other);
  expect(output.data).toContain('O');

  output.data = '';
  host.render(frame);
  expect(output.data).toContain('X');

  await host.stop();
  output.data = '';
  host.renderSerialized(frame, 'NOPE');
  expect(output.data).toBe('');
});

test('render reuses its snapshot and keeps rendered output independent of caller buffers', async () => {
  const capsRich = richCaps();
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: capsRich,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
  });
  await host.start();
  output.data = '';
  const frame = new ScreenBuffer(3, 1, STYLE);
  frame.set(0, 0, 'A', STYLE);
  const cloneSpy = vi.spyOn(ScreenBuffer.prototype, 'clone');
  host.render(frame);
  expect(output.data).toContain('A');
  const clonesAfterFirst = cloneSpy.mock.calls.length;

  output.data = '';
  frame.set(0, 0, 'B', STYLE);
  host.render(frame);
  expect(output.data).toContain('B');
  expect(output.data.length).toBeLessThan(80);
  expect(cloneSpy.mock.calls.length).toBe(clonesAfterFirst);
  cloneSpy.mockRestore();

  output.data = '';
  host.render(frame);
  expect(output.data).toBe('');
  await host.stop();
});

test('effectiveCaps is the adapted, deeply frozen profile and resists mutation', async () => {
  const original = richCaps();
  const forced = createHost({
    caps: original,
    env: { JSVISION_ASCII: '1' },
    runtime: new FakeRuntimeAdapter(),
    input: new FakeInput(true).asInput(),
    output: new CaptureStream().asOutput(),
  });
  expect(forced.effectiveCaps).not.toBe(original);
  expect(forced.effectiveCaps.glyphs.boxDrawing).toBe(false);
  expect(forced.effectiveCaps.glyphs.halfBlocks).toBe(false);
  expect(Object.isFrozen(forced.effectiveCaps)).toBe(true);
  expect(Object.isFrozen(forced.effectiveCaps.glyphs)).toBe(true);
  expect(Reflect.set(forced.effectiveCaps.glyphs, 'boxDrawing', true)).toBe(false);
  expect(forced.effectiveCaps.glyphs.boxDrawing).toBe(false);

  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: richCaps(),
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    adaptAmbiguousWidth: true,
  });
  const startP = host.start();
  await Promise.resolve();
  input.feed(twoCprs(17, 17));
  await startP;
  expect(host.effectiveCaps.glyphs).toMatchObject({
    boxDrawing: false,
    halfBlocks: false,
    ambiguousWide: true,
  });
  expect(Object.isFrozen(host.effectiveCaps)).toBe(true);
  expect(Object.isFrozen(host.effectiveCaps.glyphs)).toBe(true);
  await host.stop();
});
