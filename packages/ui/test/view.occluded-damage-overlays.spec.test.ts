/**
 * Specification tests — occluded-damage overlays, reveal, loop integration, and bounded fixtures.
 *
 * Real application/event-loop/render-root objects; no rendering mocks. Traceability comments are
 * plain language only.
 */
import { test, expect } from 'vitest';
import { createLogger, defaultTheme } from '@jsvision/core';
import { Group } from '../src/view/index.js';
import type { Point } from '../src/view/index.js';
import { createApplication, syncOverlayVisible } from '../src/app/index.js';
import { createEventLoop } from '../src/event/index.js';
import { Dialog } from '../src/dialog/index.js';
import { Input } from '../src/controls/index.js';
import { signal } from '../src/reactive/index.js';
import { consumePaintBytes, enableHostFrameConsumption, peekPaintBytes } from '../src/view/render-root.js';
import {
  Block,
  RevealBlock,
  ThrowGroup,
  TransparentCatcher,
  addAll,
  desktopRoot,
  expectParity,
  mountPair,
  place,
  snapshot,
  trueCaps,
} from './occluded-damage.fixtures.js';
function buildOverlayFixture(): {
  app: ReturnType<typeof createApplication>;
  back: Block;
  unrelated: Block;
  popupChild: Block;
} {
  const root = desktopRoot();
  const back = place(new Block('B'), 1, 1, 10, 5);
  const unrelated = place(new Block('U'), 26, 6, 4, 2);
  addAll(root, back, unrelated);
  const app = createApplication({
    caps: trueCaps,
    viewport: { width: 32, height: 10 },
    content: root,
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
  });
  const overlay = app.loop.popupHost?.overlay;
  if (overlay === undefined) throw new Error('missing overlay');
  const catcher = place(new TransparentCatcher(), 0, 0, 32, 10);
  const frame = place(new Group(), 20, 2, 8, 4);
  frame.castsShadow = true;
  const popupChild = place(new Block('P'), 0, 0, 8, 4);
  frame.add(popupChild);
  addAll(overlay, catcher, frame);
  syncOverlayVisible(overlay);
  app.loop.renderRoot.flush();
  return { app, back, unrelated, popupChild };
}

// An open shared overlay with a transparent full-viewport catcher plus a shadow popup must not
// force full-tree compose; a modal dialog over a dirty background renders identically to full.
test('should keep bounded parity under the shared popup overlay and modal dialog', () => {
  const partialFixture = buildOverlayFixture();
  const oracleFixture = buildOverlayFixture();
  partialFixture.back.draws = 0;
  partialFixture.popupChild.draws = 0;
  partialFixture.unrelated.draws = 0;
  partialFixture.back.ch = 'b';
  partialFixture.back.invalidate();
  oracleFixture.back.ch = 'b';
  oracleFixture.app.loop.renderRoot.setTheme(defaultTheme);
  partialFixture.app.loop.renderRoot.flush();
  oracleFixture.app.loop.renderRoot.flush();
  expect(snapshot(partialFixture.app.loop.renderRoot.buffer())).toEqual(
    snapshot(oracleFixture.app.loop.renderRoot.buffer()),
  );
  expect(partialFixture.app.loop.renderRoot.serialize()).toBe(oracleFixture.app.loop.renderRoot.serialize());
  expect(partialFixture.back.draws).toBe(1);
  expect(partialFixture.popupChild.draws).toBe(0);
  expect(partialFixture.unrelated.draws).toBe(0);
  const buildModal = () => {
    const app = createApplication({
      caps: trueCaps,
      viewport: { width: 36, height: 12 },
      warnAmbiguousWidth: false,
      adaptAmbiguousWidth: false,
      systemClipboard: false,
    });
    const desktop = app.desktop;
    const back = place(new Block('B'), 1, 1, 12, 6);
    const unrelated = place(new Block('U'), 30, 8, 4, 2);
    const dialog = new Dialog({ title: 'M', rect: { x: 8, y: 2, width: 12, height: 6 } });
    addAll(desktop, back, unrelated);
    desktop.addWindow(dialog);
    app.loop.renderRoot.flush();
    return { app, back, unrelated };
  };
  const partialModal = buildModal();
  const oracleModal = buildModal();
  partialModal.back.draws = 0;
  partialModal.unrelated.draws = 0;
  partialModal.back.ch = 'b';
  partialModal.back.invalidate();
  oracleModal.back.ch = 'b';
  oracleModal.app.loop.renderRoot.setTheme(defaultTheme);
  partialModal.app.loop.renderRoot.flush();
  oracleModal.app.loop.renderRoot.flush();
  expect(snapshot(partialModal.app.loop.renderRoot.buffer())).toEqual(
    snapshot(oracleModal.app.loop.renderRoot.buffer()),
  );
  expect(partialModal.back.draws).toBe(1);
  expect(partialModal.unrelated.draws).toBe(0);
});

// Reveal underlines stay identical to full compose for whole-tree and modal-scoped reveal.
test('should preserve reveal overlay state across overlapping partial repaints', () => {
  for (const scoped of [false, true]) {
    const { partial, oracle, a, b } = mountPair({ width: 20, height: 6 }, () => {
      const root = desktopRoot();
      const back = place(new RevealBlock('B'), 1, 1, 8, 4);
      const scope = place(new Group(), 7, 1, 8, 4);
      const front = place(new RevealBlock('F'), 0, 0, 8, 4);
      scope.add(front);
      const unrelated = place(new Block('U'), 16, 4, 3, 2);
      addAll(root, back, scope, unrelated);
      return { root, back, scope, front, unrelated };
    });
    partial.setRevealAccelerators(true, scoped ? a.scope : null);
    oracle.setRevealAccelerators(true, scoped ? b.scope : null);
    partial.flush();
    oracle.flush();
    a.back.draws = 0;
    a.front.draws = 0;
    a.unrelated.draws = 0;
    a.back.ch = 'b';
    a.back.invalidate();
    b.back.ch = 'b';
    b.back.invalidateLayout();
    oracle.flush();
    partial.flush();
    expect(a.back.draws).toBe(1);
    expect(a.front.draws).toBe(1);
    expect(a.unrelated.draws).toBe(0);
    expectParity(partial, oracle);
  }
});

// Event-loop caret, origin persistence, and host-managed frame consumption survive overlapping
// partial repaints and match a forced full compose.
test('should preserve caret, origin, and host-managed bytes through an overlapping loop tick', () => {
  const value = signal('');
  const root = desktopRoot();
  const backGroup = place(new Group(), 1, 1, 10, 4);
  const input = place(new Input({ value }), 0, 0, 8, 1);
  const backFill = place(new Block('B'), 0, 0, 10, 4);
  addAll(backGroup, backFill, input);
  const front = place(new Block('F'), 7, 1, 10, 4);
  const unrelated = place(new Block('U'), 18, 4, 4, 2);
  addAll(root, backGroup, front, unrelated);
  const loop = createEventLoop({ width: 24, height: 6 }, { caps: trueCaps });
  loop.mount(root);
  loop.focusView(input);
  enableHostFrameConsumption(loop.renderRoot);
  const frames: ReturnType<typeof snapshot>[] = [];
  const carets: Array<Point | null> = [];
  loop.onFrame = (buf) => frames.push(snapshot(buf));
  loop.onCaret = (cell) => carets.push(cell);
  backFill.draws = 0;
  unrelated.draws = 0;
  backFill.ch = 'b';
  backFill.invalidate();
  loop.emitCommand('noop');
  const pending = peekPaintBytes(loop.renderRoot);
  expect(pending.length).toBeGreaterThan(0);
  expect(consumePaintBytes(loop.renderRoot)).toBe(pending);
  expect(peekPaintBytes(loop.renderRoot)).toBe('');
  expect(backFill.draws).toBe(1);
  expect(unrelated.draws).toBe(0);
  expect(carets.at(-1)).toEqual({ x: 2, y: 1 });
  const partialFrame = frames.at(-1);
  loop.renderRoot.setTheme(defaultTheme);
  loop.emitCommand('noop');
  expect(frames.at(-1)).toEqual(partialFrame);
  expect(carets.at(-1)).toEqual({ x: 2, y: 1 });
  loop.dispose();
});

// Throwing draws stay isolated, skip descendants for that replay, and do not corrupt later frames.
test('should isolate throwing dirty or occluding draws and recover on the next frame', () => {
  const logger = createLogger({ sink: 'ring' });
  const { partial, oracle, a, b } = mountPair(
    { width: 18, height: 6 },
    () => {
      const root = desktopRoot();
      const bad = place(new ThrowGroup(), 1, 1, 5, 4);
      const badChild = place(new Block('C'), 0, 0, 5, 4);
      bad.add(badChild);
      const front = place(new Block('F'), 4, 1, 6, 4);
      const unrelated = place(new Block('U'), 14, 4, 3, 2);
      addAll(root, bad, front, unrelated);
      return { root, bad, badChild, front, unrelated };
    },
    { logger },
  );
  const before = logger.entries().length;
  a.bad.throwNow = true;
  b.bad.throwNow = true;
  a.bad.draws = 0;
  a.badChild.draws = 0;
  a.unrelated.draws = 0;
  a.bad.invalidate();
  b.bad.invalidateLayout();
  oracle.flush();
  partial.flush();
  expect(logger.entries().length).toBeGreaterThan(before);
  expect(a.bad.draws).toBe(1);
  expect(a.badChild.draws).toBe(0);
  expect(a.unrelated.draws).toBe(0);
  expectParity(partial, oracle);

  a.bad.throwNow = false;
  b.bad.throwNow = false;
  a.front.throwNow = true;
  b.front.throwNow = true;
  a.front.draws = 0;
  a.unrelated.draws = 0;
  a.front.invalidate();
  b.front.invalidateLayout();
  oracle.flush();
  partial.flush();
  expect(a.front.draws).toBe(1);
  // Resynchronizing after the previous throw falls back to a full compose, which draws all views.
  expect(a.unrelated.draws).toBe(1);
  expectParity(partial, oracle);

  // A throw during the initial full compose leaves the timeline incomplete; once the view
  // recovers, the next dirty frame full-composes so its missing descendants paint again.
  const recovered = mountPair({ width: 18, height: 6 }, () => {
    const root = desktopRoot();
    const bad = place(new ThrowGroup(), 1, 1, 5, 4);
    bad.throwNow = true;
    const child = place(new Block('C'), 0, 0, 5, 4);
    bad.add(child);
    const unrelated = place(new Block('U'), 14, 4, 3, 2);
    addAll(root, bad, unrelated);
    return { root, bad, child, unrelated };
  });
  recovered.a.bad.throwNow = false;
  recovered.b.bad.throwNow = false;
  recovered.a.child.draws = 0;
  recovered.a.unrelated.draws = 0;
  recovered.a.bad.invalidate();
  recovered.b.bad.invalidateLayout();
  recovered.oracle.flush();
  recovered.partial.flush();
  expect(recovered.a.child.draws).toBe(1);
  expect(recovered.a.unrelated.draws).toBe(1);
  expectParity(recovered.partial, recovered.oracle);
});

// Many windows plus an open transparent-catcher overlay: editing one covered view redraws only
// intersecting stack items, never unrelated window content, and matches full compose.
test('should keep work bounded across many windows with an open transparent-catcher overlay', () => {
  const { partial, oracle, a, b } = mountPair({ width: 56, height: 14 }, () => {
    const root = desktopRoot();
    const blocks: Block[] = [];
    for (let i = 0; i < 8; i += 1) {
      const win = place(new Group(), 2 + (i % 4) * 13, 1 + Math.floor(i / 4) * 7, 10, 5);
      const block = place(new Block(String.fromCharCode(65 + i)), 0, 0, 10, 5);
      win.add(block);
      root.add(win);
      blocks.push(block);
    }
    const overlay = place(new Group(), 0, 0, 56, 14);
    const catcher = place(new TransparentCatcher(), 0, 0, 56, 14);
    const popup = place(new Group(), 44, 8, 8, 4);
    popup.castsShadow = true;
    const popupChild = place(new Block('P'), 0, 0, 8, 4);
    popup.add(popupChild);
    addAll(overlay, catcher, popup);
    root.add(overlay);
    return { root, blocks, catcher, popupChild };
  });
  for (const block of a.blocks) block.draws = 0;
  a.catcher.draws = 0;
  a.popupChild.draws = 0;
  a.blocks[0]!.ch = 'z';
  a.blocks[0]!.invalidate();
  b.blocks[0]!.ch = 'z';
  b.blocks[0]!.invalidateLayout();
  oracle.flush();
  partial.flush();

  expect(a.blocks[0]!.draws).toBe(1);
  for (const block of a.blocks.slice(1)) expect(block.draws).toBe(0);
  expect(a.popupChild.draws).toBe(0);
  expect(a.catcher.draws).toBeLessThanOrEqual(1);
  expectParity(partial, oracle);
});
