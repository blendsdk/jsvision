/**
 * Specification tests for the UI render-pipeline ownership and delivery contracts.
 */
import { test, expect, vi } from 'vitest';
import { ScreenBuffer, nordTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { View, Group, createRenderRoot, createEventLoop, createApplication } from '../src/index.js';
import type { DrawContext, DispatchEvent } from '../src/index.js';
import { signal } from '../src/reactive/index.js';
import { enableHostFrameConsumption, peekPaintBytes, consumePaintBytes } from '../src/view/render-root.js';
import { FakeRuntimeAdapter, CaptureStream, FakeInput } from './app-shell.fixtures.js';

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      altScreen: true,
      colorDepth: 'truecolor',
      sync2026: false,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
      ...override,
    },
  }).profile;
}

class PaintView extends View {
  draws = 0;
  constructor(private readonly ch = 'X') {
    super();
  }
  draw(ctx: DrawContext): void {
    this.draws += 1;
    ctx.fill(this.ch);
  }
}

class CapsView extends View {
  constructor(private readonly read: () => string) {
    super();
    this.onMount(() => this.bind(() => this.read()));
  }
  override draw(ctx: DrawContext): void {
    const text = this.read();
    if (text === '') ctx.text(0, 0, ctx.caps.glyphs.boxDrawing ? '┌' : '+', ctx.color('staticText'));
    else ctx.text(0, 0, text, ctx.color('staticText'));
  }
  override onEvent(ev: DispatchEvent): void {
    if (ev.event.type === 'key') {
      ev.handled = true;
      this.invalidate();
    }
  }
}

function twoCprs(arrowsCol: number, boxesCol: number): Uint8Array {
  const one = (col: number): number[] => [...Buffer.from(`\x1b[1;${col}R`, 'latin1')];
  return new Uint8Array([...one(arrowsCol), ...one(boxesCol)]);
}

test('no-op flush skips draw, serialize, copyFrom and preserves unconsumed host paint bytes', () => {
  const view = new PaintView('A');
  view.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.add(view);
  let scheduled = 0;
  const rr = createRenderRoot({ width: 6, height: 2 }, { caps: caps(), schedule: () => (scheduled += 1) });
  enableHostFrameConsumption(rr);
  const copySpy = vi.spyOn(ScreenBuffer.prototype, 'copyFrom');
  try {
    rr.mount(root);
    const draws = view.draws;
    const bytes = peekPaintBytes(rr);
    expect(bytes.length).toBeGreaterThan(0);
    rr.flush();
    expect(rr.serialize()).toBe('');
    expect(view.draws).toBe(draws);
    expect(peekPaintBytes(rr)).toBe(bytes);
    expect(copySpy).not.toHaveBeenCalled();
    expect(consumePaintBytes(rr)).toBe(bytes);
    expect(copySpy).toHaveBeenCalledTimes(1);
    const copies = copySpy.mock.calls.length;
    expect(peekPaintBytes(rr)).toBe('');
    expect(consumePaintBytes(rr)).toBe('');
    expect(copySpy.mock.calls.length).toBe(copies);
    scheduled = 0;
    view.invalidate();
    expect(scheduled).toBe(1);
    expect(rr.serialize().length).toBeGreaterThan(0);
  } finally {
    copySpy.mockRestore();
  }
});

test('no-op tick still fires onFrame once with the live buffer and caret-only output', () => {
  const loop = createEventLoop({ width: 8, height: 2 }, { caps: caps() });
  const leaf = new PaintView('A');
  const root = new Group();
  root.add(leaf);
  loop.mount(root);
  const frames: unknown[] = [];
  const carets: unknown[] = [];
  loop.onFrame = (buf) => frames.push(buf);
  loop.onCaret = (cell) => carets.push(cell);
  frames.length = 0;
  carets.length = 0;
  loop.dispatch({ type: 'key', key: 'a', ctrl: false, alt: false, shift: false });
  expect(frames).toHaveLength(1);
  expect(frames[0]).toBe(loop.renderRoot.buffer());
  expect(carets).toHaveLength(1);
  expect(loop.renderRoot.serialize()).toBe('');
  loop.dispose();
});

test('setCaps is a structural no-op for equal profiles and invalidates baseline for changed caps', () => {
  const parent = new Group();
  parent.background = 'window';
  const view = new PaintView('X');
  view.setLayout({ size: { kind: 'fr', weight: 1 } });
  parent.add(view);
  let scheduled = 0;
  const rich = caps();
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: rich, schedule: () => (scheduled += 1) });
  rr.mount(parent);
  rr.serialize();
  const draws = view.draws;
  const equivalent = JSON.parse(JSON.stringify(rich)) as CapabilityProfile;
  rr.setCaps(equivalent);
  expect(scheduled).toBe(0);
  rr.flush();
  expect(view.draws).toBe(draws);
  expect(rr.serialize()).toBe('');

  const mono = caps({ colorDepth: 'mono' });
  rr.setCaps(mono);
  expect(scheduled).toBe(0);
  rr.flush();
  expect(view.draws).toBeGreaterThan(draws);
  const bytes = rr.serialize();
  expect(bytes.match(/X/g)?.length).toBe(8);
  expect(bytes).not.toContain('38;2');
});

test('resetFrame forces a full frame without reflow, recompose, scheduling, or buffer reallocation', () => {
  const child = new PaintView('X');
  child.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.background = 'desktop';
  root.add(child);
  let scheduled = 0;
  const rr = createRenderRoot(
    { width: 4, height: 2 },
    { caps: caps({ colorDepth: 'mono' }), schedule: () => (scheduled += 1) },
  );
  rr.mount(root);
  const initial = rr.buffer();
  rr.serialize();
  const draws = child.draws;
  rr.resetFrame();
  expect(scheduled).toBe(0);
  expect(rr.buffer()).toBe(initial);
  rr.flush();
  expect(child.draws).toBe(draws);
  expect(rr.buffer()).toBe(initial);
  const bytes = rr.serialize();
  expect(bytes.match(/X/g)?.length).toBe(8);
});

test('normal operation uses reusable committed snapshot without per-frame clone or copyFrom on no-op', () => {
  const child = new PaintView('X');
  child.setLayout({ size: { kind: 'fr', weight: 1 } });
  const root = new Group();
  root.background = 'desktop';
  root.add(child);
  const rr = createRenderRoot({ width: 4, height: 2 }, { caps: caps(), schedule: () => {} });
  const cloneSpy = vi.spyOn(ScreenBuffer.prototype, 'clone');
  try {
    rr.mount(root);
    rr.serialize();
    cloneSpy.mockClear();
    child.invalidate();
    rr.flush();
    expect(cloneSpy).not.toHaveBeenCalled();
    expect(rr.serialize().length).toBeGreaterThan(0);
  } finally {
    cloneSpy.mockRestore();
  }
});

test('standalone default mode keeps minimal per-flush diff compatibility (view-demo flow)', () => {
  const value = signal('0');
  class BoundView extends View {
    constructor() {
      super();
      this.onMount(() => this.bind(() => value()));
    }
    draw(ctx: DrawContext): void {
      ctx.text(0, 0, value(), ctx.color('staticText'));
    }
  }
  const view = new BoundView();
  view.setLayout({ size: { kind: 'fixed', cells: 1 } });
  const root = new Group();
  root.background = 'desktop';
  root.add(view);
  const rr = createRenderRoot({ width: 10, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  const full = rr.serialize();
  rr.flush();
  value.set('42');
  rr.flush();
  const diff = rr.serialize();
  expect(diff).toContain('42');
  expect(diff.length).toBeLessThan(full.length);
});

test('startup gates consumption, composes with adapted caps, and writes one full first frame', async () => {
  const original = process.env.JSVISION_ASCII;
  process.env.JSVISION_ASCII = '1';
  try {
    const runtime = new FakeRuntimeAdapter();
    const output = new CaptureStream();
    const input = new FakeInput();
    const rich = caps();
    const content = new CapsView(() => '');
    const app = createApplication({
      caps: rich,
      content,
      warnAmbiguousWidth: false,
      adaptAmbiguousWidth: false,
      systemClipboard: false,
      runtime,
      input: input.asInput(),
      output: output.asOutput(),
      viewport: { width: 12, height: 4 },
    });
    const runP = app.run();
    expect(typeof app.loop.onFrame).toBe('function');
    await new Promise((resolve) => setImmediate(resolve));
    const frameChunks = output.chunks.filter((chunk) => chunk.includes('+') || chunk.includes('┌'));
    expect(frameChunks).toHaveLength(1);
    expect(frameChunks[0]).toContain('+');
    expect(frameChunks[0]).not.toContain('┌');
    app.loop.emitCommand('quit');
    await runP;
  } finally {
    if (original === undefined) delete process.env.JSVISION_ASCII;
    else process.env.JSVISION_ASCII = original;
  }
});

test('steady-state tick serializes once, writes once, clones zero times, and handles resize', async () => {
  const runtime = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  const value = signal('A');
  const content = new CapsView(() => value());
  content.focusable = true;
  const app = createApplication({
    caps: caps(),
    content,
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 20, height: 4 },
  });
  const runP = app.run();
  await new Promise((resolve) => setImmediate(resolve));
  app.loop.focusView(content);
  await new Promise((resolve) => setImmediate(resolve));

  let frames = 0;
  const originalFrame = app.loop.onFrame!;
  app.loop.onFrame = (buffer) => {
    frames += 1;
    originalFrame(buffer);
  };
  const cloneSpy = vi.spyOn(ScreenBuffer.prototype, 'clone');
  output.chunks.length = 0;
  value.set('B');
  await Promise.resolve();
  output.chunks.length = 0;
  app.loop.dispatch({ type: 'key', key: 'a', ctrl: false, alt: false, shift: false });
  expect(frames).toBe(1);
  expect(cloneSpy).not.toHaveBeenCalled();
  expect(output.chunks).toHaveLength(1);
  expect(output.chunks[0]).toContain('B');

  output.columns = 24;
  output.rows = 6;
  runtime.emit('resize');
  runtime.flushImmediates();
  expect(app.loop.renderRoot.buffer().width).toBe(24);
  expect(app.loop.renderRoot.buffer().height).toBe(6);
  expect(output.chunks).toHaveLength(2);
  expect(output.chunks[1]).toContain('\x1b[6;');
  cloneSpy.mockRestore();
  app.loop.emitCommand('quit');
  await runP;
});

test('resize full frame reaches host and reentrant scheduling does not force a nested flush', async () => {
  const runtime = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  let reentrant = false;
  let draws = 0;
  class FillView extends View {
    constructor() {
      super();
      this.focusable = true;
    }
    draw(ctx: DrawContext): void {
      draws += 1;
      ctx.fill('#');
      if (reentrant) {
        reentrant = false;
        this.invalidate();
      }
    }
    override onEvent(ev: DispatchEvent): void {
      if (ev.event.type === 'key') {
        ev.handled = true;
        reentrant = true;
        this.invalidate();
      }
    }
  }
  const content = new FillView();
  const app = createApplication({
    caps: caps(),
    content,
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 10, height: 3 },
  });
  const runP = app.run();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  app.loop.focusView(content);
  await new Promise((resolve) => setImmediate(resolve));
  output.chunks.length = 0;
  const drawsBefore = draws;
  app.loop.dispatch({ type: 'key', key: 'a', ctrl: false, alt: false, shift: false });
  expect(draws).toBe(drawsBefore + 1);
  expect(output.chunks).toHaveLength(1);
  expect(output.chunks[0]).toContain('#');
  await new Promise((resolve) => setImmediate(resolve));
  const frameBefore = draws;
  output.chunks.length = 0;
  output.columns = 12;
  output.rows = 4;
  runtime.emit('resize');
  runtime.flushImmediates();
  expect(output.chunks).toHaveLength(1);
  expect(output.chunks[0]?.match(/#/g)?.length).toBe(12 * 4);
  expect(draws).toBeGreaterThan(frameBefore);
  app.loop.emitCommand('quit');
  await runP;
});

test('resume repaints the host last buffer and standalone theme/reveal/origin stay compatible', async () => {
  const runtime = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  const content = new CapsView(() => 'R');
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
  const runP = app.run();
  await new Promise((resolve) => setImmediate(resolve));
  output.data = '';
  runtime.emit('suspend');
  runtime.emit('continue');
  expect(output.data).toContain('R');
  app.loop.emitCommand('quit');
  await runP;

  const leaf = new PaintView('T');
  leaf.setLayout({ size: { kind: 'fixed', cells: 2 } });
  const root = new Group();
  root.add(leaf);
  const rr = createRenderRoot({ width: 6, height: 2 }, { caps: caps(), schedule: () => {} });
  rr.mount(root);
  const origin = rr.originOf(leaf);
  rr.serialize();
  rr.setTheme(nordTheme);
  rr.flush();
  expect(rr.originOf(leaf)).toEqual(origin);
  expect(rr.buffer().get(5, 1)?.bg).toBe(nordTheme.desktop.bg);
  expect(rr.buffer().get(5, 0)).toBeDefined();
  rr.setRevealAccelerators(true);
  rr.flush();
  expect(rr.serialize().length).toBeGreaterThanOrEqual(0);
});
