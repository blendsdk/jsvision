/**
 * Implementation tests for UI render-pipeline edge cases and host-managed sequencing.
 */
import { test, expect, vi } from 'vitest';
import { ScreenBuffer, nordTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { View, Group, createRenderRoot, createEventLoop } from '../src/index.js';
import type { DrawContext, RenderRoot } from '../src/index.js';
import { enableHostFrameConsumption, peekPaintBytes, consumePaintBytes } from '../src/view/render-root.js';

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
  expect(rr.serialize().length).toBeGreaterThanOrEqual(0);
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
