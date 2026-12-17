/**
 * Implementation tests for render-pipeline internals and edge paths.
 */
import { test, expect, vi } from 'vitest';
import {
  ScreenBuffer,
  serialize,
  sanitize,
  createHost,
  encodeStyle,
  resolveCapabilities,
  TuiError,
} from '../src/engine/index.js';
import type { CapabilityProfile, DeepPartial, Style } from '../src/engine/index.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter } from './host-doubles.js';

const { encodeStyleSpy } = vi.hoisted(() => ({ encodeStyleSpy: vi.fn() }));
vi.mock('../src/engine/color/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/engine/color/index.js')>();
  return {
    ...actual,
    encodeStyle: (...args: Parameters<typeof actual.encodeStyle>): string => {
      encodeStyleSpy(...args);
      return actual.encodeStyle(...args);
    },
  };
});

const STYLE: Style = { fg: 'white', bg: 'blue' };

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      altScreen: true,
      bracketedPaste: true,
      colorDepth: 'truecolor',
      sync2026: false,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
      ...override,
    },
  }).profile;
}

test('copyFrom rejects every mismatched dimension shape before mutating cells', () => {
  for (const [w, h] of [
    [3, 2],
    [2, 3],
    [4, 1],
  ] as const) {
    const target = new ScreenBuffer(2, 2, STYLE);
    target.set(0, 0, 'Q', STYLE);
    const source = new ScreenBuffer(w, h, { fg: 'black', bg: 'white' });
    expect(() => target.copyFrom(source)).toThrow(TuiError);
    expect(target.get(0, 0)?.char).toBe('Q');
    expect(target.width).toBe(2);
    expect(target.height).toBe(2);
  }
});

test('rows keeps shallow row-array copies with live cell references', () => {
  const buffer = new ScreenBuffer(2, 1, STYLE);
  const first = buffer.rows();
  const second = buffer.rows();
  expect(first[0]).not.toBe(second[0]);
  expect(first[0]?.[0]).toBe(buffer.get(0, 0));
  if (first[0]?.[0]) first[0][0].char = 'Z';
  expect(buffer.get(0, 0)?.char).toBe('Z');
});

test('clone allocates independent cell objects and preserves continuation cells', () => {
  const buffer = new ScreenBuffer(4, 1, STYLE);
  buffer.text(0, 0, '世', STYLE);
  const copy = buffer.clone();
  for (let x = 0; x < 4; x += 1) {
    expect(copy.get(x, 0)).not.toBe(buffer.get(x, 0));
  }
  expect(copy.get(0, 0)?.width).toBe(2);
  expect(copy.get(1, 0)?.width).toBe(0);
  copy.get(0, 0)!.char = 'X';
  expect(buffer.get(0, 0)?.char).toBe('世');
});

test('serialize default cache output matches direct encodeStyle for malformed colliding styles', () => {
  const previous = new ScreenBuffer(2, 1, { fg: 'default', bg: 'default' });
  const current = new ScreenBuffer(2, 1, { fg: 'default', bg: 'default' });
  const a: Style = { fg: '#a|#b', bg: '#ccc' };
  const b: Style = { fg: '#a', bg: '#b|#ccc' };
  current.set(0, 0, 'A', a);
  current.set(1, 0, 'B', b);
  const rendered = serialize(current, previous, { caps: caps() });
  const expectedA = `\x1b[1;1H${encodeStyle(a.fg, a.bg, 0, caps())}A\x1b[0m`;
  const expectedB = `\x1b[1;2H${encodeStyle(b.fg, b.bg, 0, caps())}B\x1b[0m`;
  expect(rendered).toBe(expectedA + expectedB);
});

test('default encoder cache reuses repeated styles across runs', () => {
  encodeStyleSpy.mockClear();
  const previous = new ScreenBuffer(6, 1, { fg: 'default', bg: 'default' });
  const current = new ScreenBuffer(6, 1, { fg: 'default', bg: 'default' });
  const styleA: Style = { fg: 'red', bg: 'default' };
  const styleB: Style = { fg: 'green', bg: 'default' };
  for (let i = 0; i < 6; i += 1) current.set(i, 0, 'abcdef'[i]!, i % 2 === 0 ? styleA : styleB);
  serialize(current, previous, { caps: caps() });
  expect(encodeStyleSpy).toHaveBeenCalledTimes(2);
});

test('custom encoder is invoked per run including continuation-style runs', () => {
  const previous = new ScreenBuffer(3, 1, { fg: 'default', bg: 'default' });
  const current = new ScreenBuffer(3, 1, { fg: 'default', bg: 'default' });
  const encoder = vi.fn(() => '\x1b[99m');
  current.set(0, 0, 'a', { fg: 'red', bg: 'default' });
  current.set(1, 0, 'b', { fg: 'green', bg: 'default' });
  current.set(2, 0, 'c', { fg: 'blue', bg: 'default' });
  serialize(current, previous, { caps: caps(), encodeStyle: encoder });
  expect(encoder).toHaveBeenCalledTimes(3);
});

test('serialize skips rows() across partial, wide, sync, and unchanged frames', () => {
  const spy = vi.spyOn(ScreenBuffer.prototype, 'rows');
  try {
    const previous = new ScreenBuffer(4, 1, STYLE);
    const current = new ScreenBuffer(4, 1, STYLE);
    current.text(0, 0, '世', STYLE);
    serialize(current, previous, { caps: caps() });
    serialize(current, current, { caps: caps() });
    serialize(current, null, { caps: caps({ sync2026: true }) });
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});

test('sanitize handles controls, tabs/newlines, emoji, and lone surrogates', () => {
  expect(sanitize('emoji 🎉 ok')).toBe('emoji 🎉 ok');
  expect(sanitize('a\tb\nc')).toBe('a\tb\nc');
  expect(sanitize('\x1b]0;title\x07')).toBe(']0;title');
  expect(sanitize('\x00\x01\x7f\x9c')).toBe('\x7f');
  expect(sanitize('x\ud800y')).toBe('x\ud800y');
});

test('renderSerialized empty write still records lastBuffer and clears baseline', async () => {
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: caps(),
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
  });
  await host.start();
  const other = new ScreenBuffer(3, 1, STYLE);
  other.set(2, 0, 'O', STYLE);
  const frame = new ScreenBuffer(3, 1, STYLE);
  frame.set(0, 0, 'A', STYLE);
  output.data = '';
  host.render(other);
  expect(output.data).toContain('O');

  output.data = '';
  host.renderSerialized(frame, '');
  expect(output.data).toBe('');
  output.data = '';
  adapter.emit('continue');
  expect(output.data).toContain('A');
  expect(output.data).not.toContain('O');
  output.data = '';
  host.render(other);
  expect(output.data).toContain('O');
  await host.stop();
});

test('mixed renderSerialized and render keeps resume and dimension changes coherent', async () => {
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: caps(),
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
  });
  await host.start();
  output.data = '';
  const a = new ScreenBuffer(2, 1, STYLE);
  a.set(0, 0, 'A', STYLE);
  host.render(a);
  expect(output.data).toContain('A');

  output.data = '';
  const b = new ScreenBuffer(4, 2, STYLE);
  b.set(3, 1, 'B', STYLE);
  host.render(b);
  expect(output.data).toContain('B');
  output.data = '';
  host.render(b);
  expect(output.data).toBe('');

  output.data = '';
  host.renderSerialized(b, '\x1b[31mPRE\x1b[0m');
  expect(output.data).toBe('\x1b[31mPRE\x1b[0m');
  output.data = '';
  host.render(b);
  expect(output.data).toContain('B');

  output.data = '';
  adapter.emit('continue');
  expect(output.data).toContain('B');
  await host.stop();
});

test('effectiveCaps stays frozen after width-probe adaptation and fresh hosts share no mutable state', async () => {
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput(true);
  const host = createHost({
    caps: caps(),
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    adaptAmbiguousWidth: true,
    warnAmbiguousWidth: true,
    onWidthWarning: () => {},
  });
  const startP = host.start();
  await Promise.resolve();
  input.feed(new Uint8Array([...Buffer.from('\x1b[1;17R\x1b[1;9R', 'latin1')]));
  await startP;
  expect(Object.isFrozen(host.effectiveCaps)).toBe(true);
  expect(Object.isFrozen(host.effectiveCaps.glyphs)).toBe(true);
  expect(Reflect.set(host.effectiveCaps.glyphs, 'ambiguousWide', false)).toBe(false);
  expect(host.effectiveCaps.glyphs.ambiguousWide).toBe(true);
  await host.stop();
});

test('effectiveCaps deep-freezes a shallow-frozen caller profile without mutating caller state', () => {
  const base = caps();
  const callerGlyphs = { ...base.glyphs };
  const shallow = Object.freeze({ ...base, glyphs: callerGlyphs });
  const host = createHost({
    caps: shallow,
    runtime: new FakeRuntimeAdapter(),
    input: new FakeInput(true).asInput(),
    output: new CaptureStream().asOutput(),
  });
  expect(host.effectiveCaps).not.toBe(shallow);
  expect(Object.isFrozen(host.effectiveCaps.glyphs)).toBe(true);
  expect(Reflect.set(host.effectiveCaps.glyphs, 'boxDrawing', false)).toBe(false);
  expect(Object.isFrozen(callerGlyphs)).toBe(false);
});
