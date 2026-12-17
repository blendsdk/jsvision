/**
 * Implementation tests — occluded-damage internals, masked write edges, and failure/timeline states.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, createLogger, defaultTheme } from '@jsvision/core';
import { Group, View, createRenderRoot, makeDrawContext } from '../src/view/index.js';
import type { DrawContext, RenderRoot } from '../src/view/index.js';
import { composeFull, drawDropShadow, replayDirtyFrame } from '../src/view/compose.js';
import type { ComposeContext, PaintItem, RevealState } from '../src/view/compose.js';
import { makeMaskedDrawContext, maskContains } from '../src/view/draw-context.js';
import type { WriteMask } from '../src/view/draw-context.js';
import { consumePaintBytes, enableHostFrameConsumption, peekPaintBytes } from '../src/view/render-root.js';
import type { Rect } from '../src/layout/index.js';
import { Block, ThrowGroup, addAll, desktopRoot, place, snapshot, trueCaps } from './occluded-damage.fixtures.js';

const logger = createLogger({ sink: 'ring' });

function emptyBuffer(width: number, height: number): ScreenBuffer {
  return new ScreenBuffer(width, height, { fg: 'default', bg: 'default', char: '.' });
}

function expectMaskedParity(width: number, height: number, mask: WriteMask, draw: (ctx: DrawContext) => void): void {
  const rect: Rect = { x: 0, y: 0, width, height };
  const original = emptyBuffer(width, height);
  const full = original.clone();
  const masked = original.clone();
  draw(makeDrawContext(full, rect, rect, defaultTheme, trueCaps));
  draw(makeMaskedDrawContext(masked, rect, rect, defaultTheme, trueCaps, false, mask));
  const orig = snapshot(original);
  const fullSnap = snapshot(full);
  const maskedSnap = snapshot(masked);
  for (let i = 0; i < orig.length; i += 1) {
    const x = i % width;
    const y = Math.floor(i / width);
    if (maskContains(mask, x, y)) expect(maskedSnap[i]).toEqual(fullSnap[i]);
    else expect(maskedSnap[i]).toEqual(orig[i]);
  }
}

class StaticLeaf extends View {
  draws = 0;
  constructor(public ch: string) {
    super();
  }
  draw(ctx: DrawContext): void {
    this.draws += 1;
    ctx.fill(this.ch, ctx.color('staticText'));
  }
}

test('composeFull records view and shadow items in paint order with matching cache contexts', () => {
  const root = desktopRoot();
  const before = place(new StaticLeaf('A'), 0, 0, 4, 3);
  const outer = place(new Group(), 5, 0, 6, 3);
  outer.castsShadow = true;
  const inner = place(new StaticLeaf('B'), 0, 0, 6, 3);
  outer.add(inner);
  addAll(root, before, outer);
  const buffer = emptyBuffer(12, 5);
  const cache = new Map<View, ComposeContext>();
  const timeline: PaintItem[] = [];
  const reveal: RevealState = { on: false, scope: null };
  expect(composeFull(root, buffer, defaultTheme, trueCaps, reveal, logger, cache, timeline)).toBe(true);
  expect(timeline.map((item) => (item.kind === 'view' ? item.view : item.caster))).toEqual([
    root,
    before,
    outer,
    outer,
    inner,
  ]);
  const shadow = timeline.find((item) => item.kind === 'shadow');
  expect(shadow?.kind === 'shadow' ? shadow.clip : null).toEqual(cache.get(root)?.clip);
  for (const [view, ctx] of cache) {
    const item = timeline[ctx.order];
    expect(item?.kind === 'view' && item.view === view).toBe(true);
  }
});

test('replayDirtyFrame reports inconsistent timelines and draw-failed replays without mutating cache', () => {
  const root = desktopRoot();
  const leaf = place(new ThrowGroup(), 0, 0, 4, 3);
  const child = place(new StaticLeaf('C'), 0, 0, 4, 3);
  leaf.add(child);
  addAll(root, leaf);
  const buffer = emptyBuffer(8, 4);
  const cache = new Map<View, ComposeContext>();
  const timeline: PaintItem[] = [];
  const reveal: RevealState = { on: false, scope: null };
  composeFull(root, buffer, defaultTheme, trueCaps, reveal, logger, cache, timeline);
  const beforeOrder = cache.get(leaf)?.order;
  const beforeTimeline = [...timeline];
  leaf.throwNow = true;
  expect(replayDirtyFrame(buffer, [leaf], cache, timeline, defaultTheme, trueCaps, reveal, logger)).toBe('draw-failed');
  expect(cache.get(leaf)?.order).toBe(beforeOrder);
  expect(timeline).toEqual(beforeTimeline);

  const emptyCache = new Map<View, ComposeContext>();
  expect(replayDirtyFrame(buffer, [leaf], emptyCache, [], defaultTheme, trueCaps, reveal, logger)).toBe('ok');
  const rootCache = new Map<View, ComposeContext>([
    [leaf, { origin: { x: 0, y: 0 }, clip: { x: 0, y: 0, width: 4, height: 3 }, order: 5 }],
  ]);
  expect(replayDirtyFrame(buffer, [leaf], rootCache, timeline, defaultTheme, trueCaps, reveal, logger)).toBe(
    'inconsistent',
  );
});

test('masked draw context matches full compose inside masks and leaves outside cells untouched', () => {
  const masks: WriteMask[] = [
    [{ x: 0, y: 0, width: 1, height: 1 }],
    [{ x: 1, y: 1, width: 3, height: 2 }],
    [{ x: 6, y: 0, width: 2, height: 4 }],
    [
      { x: 0, y: 2, width: 2, height: 1 },
      { x: 5, y: 3, width: 2, height: 1 },
    ],
    [],
  ];
  const styles = { fg: 'red', bg: 'blue' } as const;
  const draws: Array<(ctx: DrawContext) => void> = [
    (ctx) => ctx.fillRect(0, 0, 8, 4, '界', styles),
    (ctx) => ctx.fillRect(0, 0, 8, 4, '#', styles),
    (ctx) => ctx.text(0, 0, 'abc界e\u0301\x1b[31mX\x1b]0;t\x07', styles),
    (ctx) => ctx.box(0, 0, 8, 4, styles, '界 title'),
    (ctx) => ctx.shadow(1, 1, 5, 2, ctx.color('shadow')),
  ];
  for (const mask of masks) {
    for (const draw of draws) expectMaskedParity(8, 4, mask, draw);
  }
});

test('masked writes repair an orphaned wide pair inside the mask from a boundary write outside it', () => {
  const buffer = emptyBuffer(6, 1);
  buffer.set(1, 0, '界', { fg: 'red', bg: 'blue' });
  expect(buffer.get(1, 0)?.width).toBe(2);
  expect(buffer.get(2, 0)?.width).toBe(0);
  const rect: Rect = { x: 0, y: 0, width: 6, height: 1 };
  const mask: WriteMask = [{ x: 1, y: 0, width: 1, height: 1 }];
  // Writing narrow at the continuation cell (outside the mask) must blank the masked lead cell.
  const ctx = makeMaskedDrawContext(buffer, rect, rect, defaultTheme, trueCaps, false, mask);
  ctx.text(2, 0, 'x', { fg: 'green', bg: 'black' });
  expect(buffer.get(1, 0)?.char).toBe(' ');
  expect(buffer.get(1, 0)?.width).toBe(1);
  // The unmasked target cell keeps its original continuation fields.
  expect(buffer.get(2, 0)?.char).toBe('');
  expect(buffer.get(2, 0)?.width).toBe(0);
});

test('drawDropShadow respects the exact L bands, clip, and mask', () => {
  const buffer = emptyBuffer(10, 6);
  buffer.fillRect(0, 0, 10, 6, '.', { fg: 'default', bg: 'default' });
  const rect: Rect = { x: 1, y: 1, width: 3, height: 3 };
  const clip: Rect = { x: 0, y: 0, width: 8, height: 5 };
  const mask: WriteMask = [{ x: 4, y: 1, width: 1, height: 5 }];
  drawDropShadow(buffer, rect, clip, defaultTheme, mask);
  // Right band starts at x=4, y=2; the masked x=4 column is darkened on rows 2..4.
  expect(buffer.get(4, 1)?.bg).toBe('default');
  expect(buffer.get(4, 2)?.bg).toBe(defaultTheme.shadow.bg);
  expect(buffer.get(4, 3)?.bg).toBe(defaultTheme.shadow.bg);
  expect(buffer.get(4, 4)?.bg).toBe(defaultTheme.shadow.bg);
  // Unmasked right-band cells and the bottom band stay untouched.
  expect(buffer.get(5, 2)?.bg).toBe('default');
  expect(buffer.get(2, 4)?.bg).toBe('default');
});

test('a zero-area dirty root still draws once per frame', () => {
  const root = desktopRoot();
  const zero = place(new StaticLeaf('Z'), 2, 2, 0, 0);
  addAll(root, zero);
  const rr = createRenderRoot({ width: 8, height: 5 }, { caps: trueCaps, schedule: () => {} });
  rr.mount(root);
  zero.draws = 0;
  zero.invalidate();
  rr.flush();
  expect(zero.draws).toBe(1);
});

test('reentrant invalidation during replay queues the next frame without a nested flush', () => {
  let armed = false;
  let draws = 0;
  let flushes = 0;
  class Reentrant extends View {
    draw(ctx: DrawContext): void {
      draws += 1;
      ctx.fill('R', ctx.color('staticText'));
      if (armed) {
        armed = false;
        this.invalidate();
      }
    }
  }
  const root = desktopRoot();
  const reentrant = place(new Reentrant(), 4, 1, 4, 2);
  const unrelated = place(new Block('U'), 12, 1, 3, 2);
  addAll(root, reentrant, unrelated);
  const rr = createRenderRoot(
    { width: 16, height: 5 },
    {
      caps: trueCaps,
      schedule: () => {
        flushes += 1;
      },
    },
  );
  rr.mount(root);
  unrelated.draws = 0;
  const base = draws;
  armed = true;
  reentrant.invalidate();
  rr.flush();
  expect(draws).toBe(base + 1);
  expect(flushes).toBe(2);
  expect(unrelated.draws).toBe(0);
  rr.flush();
  expect(draws).toBe(base + 2);
  expect(unrelated.draws).toBe(0);
});

test('host-managed pending bytes and commits preserve overlapped front pixels', () => {
  const root = desktopRoot();
  const back = place(new Block('B'), 1, 1, 6, 4);
  const front = place(new Block('F'), 4, 1, 6, 4);
  addAll(root, back, front);
  const rr: RenderRoot = createRenderRoot({ width: 12, height: 6 }, { caps: trueCaps, schedule: () => {} });
  rr.mount(root);
  enableHostFrameConsumption(rr);
  back.ch = 'b';
  back.invalidate();
  rr.flush();
  const bytes = peekPaintBytes(rr);
  expect(bytes).toContain('b');
  expect(consumePaintBytes(rr)).toBe(bytes);
  expect(peekPaintBytes(rr)).toBe('');
  expect(rr.buffer().get(1, 1)?.char).toBe('b');
  expect(rr.buffer().get(4, 1)?.char).toBe('F');
});
