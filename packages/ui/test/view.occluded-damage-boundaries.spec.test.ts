/**
 * Specification tests — occluded-damage wide-glyph boundary parity and bounded cell work.
 */
import { test, expect, vi } from 'vitest';
import { ScreenBuffer } from '@jsvision/core';
import { createRenderRoot } from '../src/view/index.js';
import {
  Block,
  EdgeWriter,
  WideGlyphView,
  addAll,
  desktopRoot,
  expectParity,
  mountPair,
  place,
  trueCaps,
} from './occluded-damage.fixtures.js';

// A shrinking/transparent dirty view reveals an earlier layer's wide glyphs straddling both
// damage-region edges; full compose restores both halves of each pair.
test('should restore crossing wide pairs when a dirty view stops painting', () => {
  const { partial, oracle, a, b } = mountPair({ width: 16, height: 5 }, () => {
    const root = desktopRoot();
    const wide = place(new WideGlyphView(), 0, 0, 12, 4);
    const writer = place(new EdgeWriter(), 4, 0, 4, 4);
    writer.active = true;
    const unrelated = place(new Block('U'), 14, 4, 2, 1);
    addAll(root, wide, writer, unrelated);
    return { root, wide, writer, unrelated };
  });
  a.wide.draws = 0;
  a.unrelated.draws = 0;
  a.writer.active = false;
  a.writer.invalidate();
  b.writer.active = false;
  b.writer.invalidateLayout();
  oracle.flush();
  partial.flush();

  expect(partial.buffer().get(3, 0)?.char).toBe('界');
  expect(partial.buffer().get(4, 0)?.width).toBe(0);
  expect(partial.buffer().get(7, 1)?.char).toBe('界');
  expect(partial.buffer().get(8, 1)?.width).toBe(0);
  // Crossing-pair recovery falls back to a full compose for this frame.
  expect(a.unrelated.draws).toBe(1);
  expectParity(partial, oracle);
});

// A wide glyph owner crossing the damage boundary is replayed once, while far content is skipped.
test('should replay a crossing wide-pair owner once and skip unrelated content', () => {
  const { partial, oracle, a, b } = mountPair({ width: 16, height: 5 }, () => {
    const root = desktopRoot();
    const wide = place(new WideGlyphView(), 0, 0, 12, 4);
    const writer = place(new EdgeWriter(), 4, 0, 4, 4);
    const unrelated = place(new Block('U'), 14, 4, 2, 1);
    addAll(root, wide, writer, unrelated);
    return { root, wide, writer, unrelated };
  });
  a.wide.draws = 0;
  a.unrelated.draws = 0;
  a.writer.active = true;
  a.writer.invalidate();
  b.writer.active = true;
  b.writer.invalidateLayout();
  oracle.flush();
  partial.flush();

  expect(a.wide.draws).toBe(1);
  expect(a.unrelated.draws).toBe(0);
  expectParity(partial, oracle);
});

// Masked replay cell reads stay bounded to the damage regions, not the whole viewport or the gap
// between disjoint mask rects.
test('should bound masked cell work to disjoint damage regions', () => {
  const root = desktopRoot();
  const first = place(new Block('A'), 2, 2, 2, 1);
  const second = place(new Block('B'), 76, 17, 2, 1);
  addAll(root, first, second);
  const rr = createRenderRoot({ width: 80, height: 20 }, { caps: trueCaps, schedule: () => {} });
  rr.mount(root);
  first.ch = 'x';
  second.ch = 'y';
  const getSpy = vi.spyOn(ScreenBuffer.prototype, 'get');
  try {
    first.invalidate();
    second.invalidate();
    rr.flush();
    expect(getSpy.mock.calls.length).toBeLessThan(300);
  } finally {
    getSpy.mockRestore();
  }
});
