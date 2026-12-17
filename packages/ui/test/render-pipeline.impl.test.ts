/**
 * Implementation tests for UI render-pipeline edge cases and host-managed sequencing.
 */
import { test, expect, vi } from 'vitest';
import { ScreenBuffer, cursor, nordTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { View, Group, createRenderRoot, createEventLoop, createApplication } from '../src/index.js';
import type { DrawContext, DispatchEvent, RenderRoot } from '../src/index.js';
import { signal } from '../src/reactive/index.js';
import { enableHostFrameConsumption, peekPaintBytes, consumePaintBytes } from '../src/view/render-root.js';
import { FakeRuntimeAdapter, CaptureStream, FakeInput } from './app-shell.fixtures.js';

const { serializeSpy, serializeResults } = vi.hoisted(() => ({
  serializeSpy: vi.fn(),
  serializeResults: [] as string[],
}));
vi.mock('@jsvision/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@jsvision/core')>();
  return {
    ...actual,
    serialize: (...args: Parameters<typeof actual.serialize>): string => {
      serializeSpy(...args);
      const out = actual.serialize(...args);
      serializeResults.push(out);
      return out;
    },
  };
});

function twoCprs(arrowsCol: number, boxesCol: number): Uint8Array {
  const one = (col: number): number[] => [...Buffer.from(`\x1b[1;${col}R`, 'latin1')];
  return new Uint8Array([...one(arrowsCol), ...one(boxesCol)]);
}

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      colorDepth: 'truecolor',
      sync2026: false,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
      ...override,
    },
  }).profile;
}

class Leaf extends View {
  draws = 0;
  constructor(public ch = 'X') {
    super();
  }
  draw(ctx: DrawContext): void {
    this.draws += 1;
    ctx.fill(this.ch);
  }
}

test('host-managed peek/consume sequencing commits once and ignores empty consumption', () => {
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.add(leaf);
  enableHostFrameConsumption(rr);
  const copySpy = vi.spyOn(ScreenBuffer.prototype, 'copyFrom');
  try {
    rr.mount(root);
    const bytes = peekPaintBytes(rr);
    expect(bytes.length).toBeGreaterThan(0);
    expect(peekPaintBytes(rr)).toBe(bytes);
    expect(copySpy).not.toHaveBeenCalled();
    expect(consumePaintBytes(rr)).toBe(bytes);
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(consumePaintBytes(rr)).toBe('');
    expect(peekPaintBytes(rr)).toBe('');
    expect(copySpy).toHaveBeenCalledTimes(1);
  } finally {
    copySpy.mockRestore();
  }
  rr.resize({ width: 6, height: 3 });
  rr.flush();
  const resized = peekPaintBytes(rr);
  expect(resized.length).toBeGreaterThan(0);
  expect(consumePaintBytes(rr)).toBe(resized);
  expect(rr.buffer().width).toBe(6);
  expect(rr.buffer().height).toBe(3);
});

test('host-managed serialize commits only non-empty bytes and leaves pending bytes on empty result', () => {
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.add(leaf);
  enableHostFrameConsumption(rr);
  rr.mount(root);
  const pending = peekPaintBytes(rr);
  rr.flush(); // no-op clears lastFrame while preserving pending bytes
  expect(rr.serialize()).toBe('');
  expect(peekPaintBytes(rr)).toBe(pending);
  leaf.ch = 'Y';
  leaf.invalidate();
  expect(rr.serialize()).toContain('Y');
  expect(peekPaintBytes(rr)).toBe('');
});

test('setCaps repeated changes coalesce and equal profiles remain non-scheduling no-ops', () => {
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.background = 'window';
  root.add(leaf);
  const rr = createRenderRoot({ width: 3, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  rr.serialize();
  const draws = leaf.draws;
  rr.setCaps(caps());
  rr.flush();
  expect(rr.serialize()).toBe('');
  expect(leaf.draws).toBe(draws);
  rr.setCaps(caps({ colorDepth: 'mono' }));
  rr.setCaps(caps({ colorDepth: '256' }));
  rr.flush();
  expect(leaf.draws).toBe(draws + 1);
  expect(rr.serialize().length).toBeGreaterThan(0);
});

test('theme, reveal, and partial repaint interact with reusable baseline safely', () => {
  const leaf = new Leaf('P');
  leaf.setLayout({ size: { kind: 'fixed', cells: 2 } });
  const root = new Group();
  root.background = 'desktop';
  root.add(leaf);
  const rr = createRenderRoot({ width: 6, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  rr.serialize();
  rr.setTheme(nordTheme);
  rr.flush();
  expect(rr.serialize().length).toBeGreaterThan(0);
  expect(rr.buffer().get(5, 1)?.bg).toBe(nordTheme.desktop.bg);
  rr.setRevealAccelerators(true);
  rr.flush();
  expect(rr.serialize()).toBe('');
  leaf.ch = 'Q';
  leaf.invalidate();
  rr.flush();
  expect(rr.serialize()).toContain('Q');
});

test('mode switch from standalone to host-managed invalidates baseline and resets pending bytes', () => {
  const leaf = new Leaf('A');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.add(leaf);
  const rr = createRenderRoot({ width: 3, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  expect(rr.serialize().length).toBeGreaterThan(0);
  enableHostFrameConsumption(rr);
  leaf.invalidate();
  rr.flush();
  const bytes = peekPaintBytes(rr);
  expect(bytes.match(/A/g)?.length).toBe(6);
  consumePaintBytes(rr);
});

test('event loop reentrant invalidation during flush queues next paint without nested flush', () => {
  let trigger = true;
  let draws = 0;
  class Reentrant extends View {
    draw(ctx: DrawContext): void {
      draws += 1;
      ctx.fill('R');
      if (trigger) {
        trigger = false;
        this.invalidate();
      }
    }
  }
  const loop = createEventLoop({ width: 4, height: 1 }, { caps: caps() });
  const root = new Group();
  const view = new Reentrant();
  view.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: 4, height: 1 } });
  root.add(view);
  enableHostFrameConsumption(loop.renderRoot);
  loop.mount(root);
  const pending = peekPaintBytes(loop.renderRoot);
  expect(pending).toContain('R');
  expect(draws).toBe(1);
  consumePaintBytes(loop.renderRoot);
  expect(peekPaintBytes(loop.renderRoot)).toBe('');
  loop.dispose();
});

test('preparing host-managed helpers on an unmounted root is safe', () => {
  const rr: RenderRoot = createRenderRoot({ width: 2, height: 2 }, { caps: caps(), schedule: () => {} });
  enableHostFrameConsumption(rr);
  expect(peekPaintBytes(rr)).toBe('');
  expect(consumePaintBytes(rr)).toBe('');
  rr.resetFrame();
  rr.flush();
  expect(rr.serialize()).toBe('');
});

test('serializer call counts: one mount/full flush, zero no-op, one dirty flush, no consume calls', () => {
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.add(leaf);
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  enableHostFrameConsumption(rr);
  serializeSpy.mockClear();
  rr.mount(root);
  expect(serializeSpy).toHaveBeenCalledTimes(1);
  rr.flush();
  expect(serializeSpy).toHaveBeenCalledTimes(1);
  const bytes = peekPaintBytes(rr);
  expect(bytes.length).toBeGreaterThan(0);
  consumePaintBytes(rr);
  expect(serializeSpy).toHaveBeenCalledTimes(1);
  leaf.ch = 'Y';
  leaf.invalidate();
  rr.flush();
  expect(serializeSpy).toHaveBeenCalledTimes(2);
  expect(peekPaintBytes(rr)).toContain('Y');
  consumePaintBytes(rr);
  expect(serializeSpy).toHaveBeenCalledTimes(2);
});

test('app steady-state tick serializes once and no-op tick writes caret only with no copyFrom', async () => {
  const value = signal('A');
  class KeyView extends View {
    constructor() {
      super();
      this.focusable = true;
    }
    draw(ctx: DrawContext): void {
      ctx.text(0, 0, value(), ctx.color('staticText'));
    }
    override onEvent(ev: DispatchEvent): void {
      if (ev.event.type === 'key' && ev.event.key === 'a') {
        ev.handled = true;
        value.set('B');
        this.invalidate();
      }
    }
  }
  const runtime = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  const content = new KeyView();
  const app = createApplication({
    caps: caps(),
    content,
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 12, height: 3 },
  });
  serializeSpy.mockClear();
  const runP = app.run();
  await new Promise((resolve) => setImmediate(resolve));
  expect(serializeSpy).toHaveBeenCalledTimes(1);
  app.loop.focusView(content);
  await new Promise((resolve) => setImmediate(resolve));
  let frames = 0;
  const originalFrame = app.loop.onFrame!;
  app.loop.onFrame = (buffer) => {
    frames += 1;
    originalFrame(buffer);
  };
  const copySpy = vi.spyOn(ScreenBuffer.prototype, 'copyFrom');
  serializeSpy.mockClear();
  output.chunks.length = 0;
  frames = 0;
  app.loop.dispatch({ type: 'key', key: 'a', ctrl: false, alt: false, shift: false });
  expect(serializeSpy).toHaveBeenCalledTimes(1);
  expect(frames).toBe(1);
  expect(output.chunks).toHaveLength(1);
  expect(output.chunks[0]).toContain('B');
  expect(copySpy).toHaveBeenCalledTimes(1);

  serializeSpy.mockClear();
  copySpy.mockClear();
  output.chunks.length = 0;
  frames = 0;
  app.loop.dispatch({ type: 'key', key: 'z', ctrl: false, alt: false, shift: false });
  expect(frames).toBe(1);
  expect(serializeSpy).not.toHaveBeenCalled();
  expect(copySpy).not.toHaveBeenCalled();
  expect(output.chunks).toEqual([cursor.hide()]);
  copySpy.mockRestore();
  app.loop.emitCommand('quit');
  await runP;
});

test('async probe window keeps pre-start dirty paints as standalone diffs and writes one adapted full frame', async () => {
  const value = signal('');
  class ProbeView extends View {
    constructor() {
      super();
      this.onMount(() => this.bind(() => value()));
    }
    draw(ctx: DrawContext): void {
      ctx.text(0, 0, ctx.caps.glyphs.boxDrawing ? '┌' : '+', ctx.color('staticText'));
      if (value() !== '') ctx.text(0, 1, value(), ctx.color('staticText'));
    }
  }
  const runtime = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  const app = createApplication({
    caps: caps(),
    content: new ProbeView(),
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: true,
    systemClipboard: false,
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 12, height: 3 },
  });
  serializeSpy.mockClear();
  serializeResults.length = 0;
  const runP = app.run();
  await Promise.resolve();
  value.set('x');
  await Promise.resolve();
  const framesBefore = output.chunks.filter((chunk) => chunk.includes('\x1b[1;1H'));
  expect(framesBefore).toHaveLength(0);
  expect(serializeSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
  const callsBeforeFeed = serializeSpy.mock.calls.length;
  for (const call of serializeSpy.mock.calls) expect(call[1]).not.toBeNull();
  const probeBytes = serializeResults.find((bytes) => bytes.includes('x'));
  expect(probeBytes).toBeDefined();
  expect((probeBytes ?? '').length).toBeLessThan(400);
  input.feed(twoCprs(17, 17));
  await new Promise((resolve) => setImmediate(resolve));
  expect(serializeSpy).toHaveBeenCalledTimes(callsBeforeFeed + 1);
  const fullCall = serializeSpy.mock.calls.at(-1);
  expect(fullCall?.[1]).toBeNull();
  const fullBytes = serializeResults.at(-1) ?? '';
  expect(fullBytes).toContain('+');
  expect(fullBytes).not.toContain('┌');
  const frameChunks = output.chunks.filter((chunk) => chunk.includes('\x1b[1;1H'));
  expect(frameChunks).toHaveLength(1);
  expect(frameChunks[0]).toContain('+');
  expect(frameChunks[0]).not.toContain('┌');
  expect(frameChunks[0]).toContain('x');
  app.loop.emitCommand('quit');
  await runP;
});

test('reveal accelerators recomposes and emits updated frame bytes', () => {
  let draws = 0;
  class RevealView extends View {
    draw(ctx: DrawContext): void {
      draws += 1;
      ctx.fill(' ', ctx.color('staticText'));
      ctx.text(0, 0, ctx.revealAccelerators ? 'U' : 'N', ctx.color('buttonShortcut'));
    }
  }
  const leaf = new RevealView();
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.add(leaf);
  const rr = createRenderRoot({ width: 3, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  rr.serialize();
  expect(rr.buffer().get(0, 0)?.char).toBe('N');
  const before = draws;
  rr.setRevealAccelerators(true);
  rr.flush();
  expect(draws).toBeGreaterThan(before);
  expect(rr.buffer().get(0, 0)?.char).toBe('U');
  expect(rr.serialize()).toContain('U');
});

test('unmount clears pending paint bytes and remount paints a full frame', () => {
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.add(leaf);
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  enableHostFrameConsumption(rr);
  rr.mount(root);
  expect(peekPaintBytes(rr).length).toBeGreaterThan(0);
  rr.unmount();
  expect(peekPaintBytes(rr)).toBe('');
  expect(consumePaintBytes(rr)).toBe('');
  rr.mount(root);
  const bytes = peekPaintBytes(rr);
  expect(bytes.match(/X/g)?.length).toBe(8);
  consumePaintBytes(rr);
});

test('a later dirty empty flush replaces earlier pending host-managed bytes', () => {
  const root = new Group();
  const leaf = new Leaf('X');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  root.add(leaf);
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  enableHostFrameConsumption(rr);
  rr.mount(root);
  consumePaintBytes(rr);
  leaf.ch = 'Y';
  leaf.invalidate();
  rr.flush();
  expect(peekPaintBytes(rr)).toContain('Y');
  leaf.ch = 'X';
  leaf.invalidate();
  rr.flush();
  expect(peekPaintBytes(rr)).toBe('');
  expect(consumePaintBytes(rr)).toBe('');
});

test('resize with no pending work still forces a full repaint on the next flush', () => {
  const leaf = new Leaf('Z');
  leaf.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.add(leaf);
  const rr = createRenderRoot({ width: 2, height: 1 }, { caps: caps({ colorDepth: 'mono' }), schedule: () => {} });
  rr.mount(root);
  rr.serialize();
  rr.resize({ width: 2, height: 1 });
  rr.flush();
  expect(rr.serialize().match(/Z/g)?.length).toBe(2);
});
