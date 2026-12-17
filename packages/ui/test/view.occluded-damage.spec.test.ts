/**
 * Specification tests — occluded-damage timeline replay parity and bounded work.
 *
 * Expectations compare a dirty partial frame against a forced full-compose oracle (all cell
 * fields and serialized bytes). Traceability comments are plain language only.
 */
import { test, expect } from 'vitest';
import { defaultTheme, nordTheme } from '@jsvision/core';
import { Group } from '../src/view/index.js';
import type { RenderRoot } from '../src/view/index.js';
import { createRenderRoot } from '../src/view/index.js';
import {
  Block,
  EdgeWriter,
  WideGlyphView,
  addAll,
  desktopRoot,
  expectParity,
  forceFull,
  monoCaps,
  mountPair,
  place,
  snapshot,
  trueCaps,
} from './occluded-damage.fixtures.js';

// A partly covered background edit redraws the dirty view and only the paint stack that
// intersects its clip; an unrelated view is not drawn, and cells/bytes match full compose.
test('should repaint a partly covered view with bounded draws when its content changes', () => {
  const { partial, oracle, a, b } = mountPair({ width: 24, height: 9 }, () => {
    const root = desktopRoot();
    const backGroup = place(new Group(), 2, 2, 10, 4);
    const backContent = place(new Block('B'), 0, 0, 10, 4);
    backGroup.add(backContent);
    const frontGroup = place(new Group(), 8, 2, 10, 4);
    const frontContent = place(new Block('F'), 0, 0, 10, 4);
    frontGroup.add(frontContent);
    const unrelated = place(new Block('U'), 0, 7, 6, 2);
    addAll(root, backGroup, frontGroup, unrelated);
    return { root, backContent, frontContent, unrelated };
  });
  a.backContent.draws = 0;
  a.frontContent.draws = 0;
  a.unrelated.draws = 0;

  a.backContent.ch = 'b';
  a.backContent.invalidate();
  b.backContent.ch = 'b';
  forceFull(oracle, b.backContent);
  partial.flush();

  expect(a.backContent.draws).toBe(1);
  expect(a.frontContent.draws).toBe(1);
  expect(a.unrelated.draws).toBe(0);
  expectParity(partial, oracle);
});

// Two overlapping dirty sibling views keep z-order regardless of invalidation order.
test('should preserve z-order and full parity for multiple overlapping dirty roots', () => {
  for (const order of ['back-first', 'front-first'] as const) {
    const { partial, oracle, a, b } = mountPair({ width: 22, height: 6 }, () => {
      const root = desktopRoot();
      const left = place(new Block('A'), 2, 1, 8, 4);
      const right = place(new Block('C'), 6, 1, 8, 4);
      const unrelated = place(new Block('U'), 17, 1, 4, 2);
      addAll(root, left, right, unrelated);
      return { root, left, right, unrelated };
    });
    a.left.draws = 0;
    a.right.draws = 0;
    a.unrelated.draws = 0;
    const first = order === 'back-first' ? a.left : a.right;
    const second = order === 'back-first' ? a.right : a.left;
    a.left.ch = 'x';
    a.right.ch = 'y';
    b.left.ch = 'x';
    b.right.ch = 'y';
    first.invalidate();
    second.invalidate();
    forceFull(oracle, b.left);
    partial.flush();

    expect(a.left.draws).toBe(1);
    expect(a.right.draws).toBe(1);
    expect(a.unrelated.draws).toBe(0);
    expectParity(partial, oracle);
  }
});

// Shadow-only overhang and a nested shadow caster restore shadow colors over a dirty view.
test('should restore shadow overhang and nested caster cells without drawing non-intersecting content', () => {
  const { partial, oracle, a, b } = mountPair({ width: 18, height: 8 }, () => {
    const root = desktopRoot();
    const back = place(new Block('B'), 4, 0, 4, 4);
    // Shadow-only caster: its rect ends at x=4, its L-shadow overhangs x=4..5.
    const shadowOnly = place(new Group(), 0, 0, 4, 4);
    shadowOnly.castsShadow = true;
    const shadowOnlyChild = place(new Block('S'), 0, 0, 4, 4);
    shadowOnly.add(shadowOnlyChild);
    // Nested shadow caster: an ancestor overlaps the dirty clip and contains a shadow-casting child.
    const outer = place(new Group(), 0, 0, 10, 6);
    const inner = place(new Group(), 0, 0, 4, 4);
    inner.castsShadow = true;
    const innerChild = place(new Block('I'), 0, 0, 4, 4);
    inner.add(innerChild);
    outer.add(inner);
    const unrelated = place(new Block('U'), 14, 0, 3, 2);
    addAll(root, back, shadowOnly, outer, unrelated);
    return { root, back, shadowOnlyChild, innerChild, unrelated };
  });
  a.back.draws = 0;
  a.shadowOnlyChild.draws = 0;
  a.innerChild.draws = 0;
  a.unrelated.draws = 0;

  a.back.ch = 'b';
  a.back.invalidate();
  b.back.ch = 'b';
  forceFull(oracle, b.back);
  partial.flush();

  expect(a.back.draws).toBe(1);
  // Casters adjacent to the expanded damage edge may replay once; far content stays untouched.
  expect(a.shadowOnlyChild.draws).toBeLessThanOrEqual(1);
  expect(a.innerChild.draws).toBeLessThanOrEqual(1);
  expect(a.unrelated.draws).toBe(0);
  expect(partial.buffer().get(4, 1)?.bg).toBe(defaultTheme.shadow.bg);
  expectParity(partial, oracle);
});

// A child clipped by a smaller ancestor damages only its cached clip and keeps cached origins.
test('should repaint only the cached clip of a partially clipped child and keep origins stable', () => {
  const { partial, oracle, a, b } = mountPair({ width: 20, height: 8 }, () => {
    const root = desktopRoot();
    const clipper = place(new Group(), 2, 2, 4, 3);
    clipper.background = 'window';
    const clipped = place(new Block('C'), 0, 0, 8, 6);
    clipper.add(clipped);
    const front = place(new Block('F'), 4, 2, 4, 4);
    const unrelated = place(new Block('U'), 12, 2, 4, 2);
    addAll(root, clipper, front, unrelated);
    return { root, clipped, front, unrelated };
  });
  const origin = partial.originOf(a.clipped);
  a.clipped.draws = 0;
  a.front.draws = 0;
  a.unrelated.draws = 0;

  a.clipped.ch = 'c';
  a.clipped.invalidate();
  b.clipped.ch = 'c';
  forceFull(oracle, b.clipped);
  partial.flush();

  expect(a.clipped.draws).toBe(1);
  expect(a.front.draws).toBe(1);
  expect(a.unrelated.draws).toBe(0);
  expect(partial.originOf(a.clipped)).toEqual(origin);
  expectParity(partial, oracle);

  // A second partial frame still uses the full cached clip (not a narrowed damage clip).
  a.clipped.ch = 'd';
  a.clipped.invalidate();
  b.clipped.ch = 'd';
  forceFull(oracle, b.clipped);
  partial.flush();
  expect(partial.originOf(a.clipped)).toEqual(origin);
  expectParity(partial, oracle);
});

// Wide glyphs and combining marks straddling the dirty edge, plus hostile text, match full compose
// under both truecolor and monochrome profiles.
test('should match full compose for wide, combining, and hostile text at damage edges', () => {
  for (const caps of [trueCaps, monoCaps]) {
    const text = 'abc界e\u0301\x1b[31mX\x1b]0;t\x07';
    const { partial, oracle, a, b } = mountPair(
      { width: 16, height: 5 },
      () => {
        const root = desktopRoot();
        const back = place(new Block('B'), 4, 0, 6, 4);
        const front = place(new Block(' ', { text }), 0, 0, 12, 4);
        const unrelated = place(new Block('U'), 13, 4, 2, 1);
        addAll(root, back, front, unrelated);
        return { root, back, front, unrelated };
      },
      { caps },
    );
    a.back.draws = 0;
    a.front.draws = 0;
    a.unrelated.draws = 0;

    a.back.ch = 'b';
    a.back.invalidate();
    b.back.ch = 'b';
    forceFull(oracle, b.back);
    partial.flush();

    expect(a.back.draws).toBe(1);
    expect(a.front.draws).toBe(1);
    expect(a.unrelated.draws).toBe(0);
    expectParity(partial, oracle);
    expect(snapshot(partial.buffer()).some((cell) => /[\x00-\x1f\x7f]/u.test(cell.char))).toBe(false);
    expect(partial.serialize()).not.toContain('\x1b]0;t');
    expect(partial.serialize()).not.toContain('\x07');
  }
});

// Boundary writes orphan-repair wide glyph pairs on both left and right damage edges.
test('should match full compose when boundary writes orphan-repair wide glyph pairs', () => {
  const { partial, oracle, a, b } = mountPair({ width: 16, height: 5 }, () => {
    const root = desktopRoot();
    const wide = place(new WideGlyphView(), 0, 0, 12, 4);
    const writer = place(new EdgeWriter(), 4, 0, 4, 4);
    const unrelated = place(new Block('U'), 14, 4, 2, 1);
    addAll(root, wide, writer, unrelated);
    return { root, wide, writer, unrelated };
  });
  a.writer.draws = 0;
  a.unrelated.draws = 0;
  a.writer.active = true;
  a.writer.invalidate();
  b.writer.active = true;
  forceFull(oracle, b.writer);
  partial.flush();

  expect(a.writer.draws).toBe(1);
  expect(a.unrelated.draws).toBe(0);
  expect(partial.buffer().get(3, 0)?.char).toBe(' ');
  expect(partial.buffer().get(8, 1)?.char).toBe(' ');
  expectParity(partial, oracle);
});

// A dirty view that shrinks exposes the earlier intersecting layer again in cleared cells.
test('should restore earlier layers when a dirty view writes fewer cells than before', () => {
  const { partial, oracle, a, b } = mountPair({ width: 16, height: 6 }, () => {
    const root = desktopRoot();
    const earlier = place(new Block('E'), 2, 1, 8, 4);
    const dirty = place(new Block('D'), 2, 1, 8, 4);
    const unrelated = place(new Block('U'), 12, 4, 3, 2);
    addAll(root, earlier, dirty, unrelated);
    return { root, earlier, dirty, unrelated };
  });
  a.earlier.draws = 0;
  a.dirty.draws = 0;
  a.unrelated.draws = 0;

  a.dirty.ch = 'd';
  a.dirty.setPartial();
  a.dirty.invalidate();
  b.dirty.ch = 'd';
  b.dirty.setPartial();
  forceFull(oracle, b.dirty);
  partial.flush();

  expect(a.earlier.draws).toBe(1);
  expect(a.dirty.draws).toBe(1);
  expect(a.unrelated.draws).toBe(0);
  expect(partial.buffer().get(9, 4)?.char).toBe('E');
  expectParity(partial, oracle);
});

// Existing full-compose triggers stay full: layout, theme, reveal, caps, and visibility changes.
test('should keep full recompose for layout, theme, reveal, caps, and visibility changes', () => {
  const triggers: Array<[string, (c: { rr: RenderRoot; back: Block; unrelated: Block }) => void]> = [
    ['layout', (c) => c.back.invalidateLayout()],
    ['theme', (c) => c.rr.setTheme(nordTheme)],
    ['reveal', (c) => c.rr.setRevealAccelerators(true)],
    ['caps', (c) => c.rr.setCaps(monoCaps)],
    [
      'visibility',
      (c) => {
        c.back.state.visible = false;
        c.back.invalidate();
      },
    ],
  ];
  for (const [name, trigger] of triggers) {
    const root = desktopRoot();
    const back = place(new Block('B'), 1, 1, 6, 3);
    const front = place(new Block('F'), 4, 1, 6, 3);
    const unrelated = place(new Block('U'), 12, 4, 3, 2);
    addAll(root, back, front, unrelated);
    const rr = createRenderRoot({ width: 16, height: 6 }, { caps: trueCaps, schedule: () => {} });
    rr.mount(root);
    back.draws = 0;
    unrelated.draws = 0;
    trigger({ rr, back, unrelated });
    rr.flush();
    expect(unrelated.draws, name).toBeGreaterThanOrEqual(1);
  }
});
