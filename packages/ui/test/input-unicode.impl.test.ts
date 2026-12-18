/**
 * Implementation tests — Input cluster-helper edges, scroll/mouse bounds, hostile strings, and
 * ASCII/maxLength compatibility.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, KeyEvent, MouseEvent as CoreMouseEvent } from '@jsvision/core';
import { View, Group, createEventLoop, createRenderRoot, signal } from '../src/index.js';
import type { DrawContext } from '../src/index.js';
import { Input, picture } from '../src/controls/index.js';
import { applyPaste, insertFilled, mapPasteChar, truncateToMaxLength } from '../src/controls/input-clipboard.js';
import { clampBoundary, computeDelete, nextWord, prevWord } from '../src/controls/input-editing.js';
import { caretAfterMotion, mousePos, selectionBlock } from '../src/controls/input-selection.js';
import {
  canScrollRight,
  clampScrollPos,
  displayedPos,
  displayScrollStops,
  glyphAt,
  nextScrollPos,
  prevScrollPos,
} from '../src/controls/input-render.js';

const FAMILY = '👨‍👩‍👧';
const caps: CapabilityProfile = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { colorDepth: 'truecolor', unicode: { utf8: true, widthMode: 'wcwidth' } },
}).profile;
const wideCaps: CapabilityProfile = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { colorDepth: 'truecolor', unicode: { utf8: true, widthMode: 'ambiguous-wide' } },
}).profile;

function key(k: string, mods: Partial<Pick<KeyEvent, 'alt' | 'ctrl' | 'shift'>> = {}): KeyEvent {
  return { type: 'key', key: k, ctrl: false, alt: false, shift: false, ...mods };
}
function mouse(kind: CoreMouseEvent['kind'], x: number): CoreMouseEvent {
  return { type: 'mouse', kind, button: 0, x: x + 1, y: 1 };
}
class FocusStub extends View {
  override focusable = true;
  draw(_ctx: DrawContext): void {}
}
function mountInput(opts: ConstructorParameters<typeof Input>[0], w = 15, useCaps: CapabilityProfile = caps) {
  const input = new Input(opts);
  const stub = new FocusStub();
  const root = new Group();
  root.setLayout({ direction: 'col' });
  input.setLayout({ size: { kind: 'fixed', cells: 1 } });
  stub.setLayout({ size: { kind: 'fixed', cells: 1 } });
  root.add(input);
  root.add(stub);
  const loop = createEventLoop({ width: w, height: 3 }, { caps: useCaps, commands: ['copy', 'cut', 'paste'] });
  loop.mount(root);
  loop.focusView(input);
  return { loop, input };
}

test('boundary/word/caret helpers clamp hostile indices and step whole clusters', () => {
  const text = `a${FAMILY}b`;
  expect(clampBoundary(text, Number.NaN)).toBe(0);
  expect(clampBoundary(text, -5)).toBe(0);
  expect(clampBoundary(text, 2)).toBe(1);
  expect(clampBoundary(text, 8)).toBe(1);
  expect(clampBoundary(text, 9)).toBe(9);
  expect(clampBoundary(text, 999)).toBe(text.length);
  expect(prevWord('aa  bb', 7)).toBe(4);
  expect(nextWord('aa  bb', 0)).toBe(4);
  expect(computeDelete({ value: 'a😀b', curPos: 3, selStart: 0, selEnd: 0 }, 'backspace')).toMatchObject({
    value: 'ab',
    curPos: 1,
  });
  expect(computeDelete({ value: 'a😀b', curPos: 1, selStart: 0, selEnd: 0 }, 'forward')).toMatchObject({
    value: 'ab',
    curPos: 1,
  });
  expect(caretAfterMotion('right', 1, 'a😀b')).toBe(3);
  expect(caretAfterMotion('left', 3, 'a😀b')).toBe(1);
  expect(selectionBlock(3, 1)).toEqual({ start: 1, end: 3 });
});

test('display-column helpers align scroll stops, glyphs, and mouse mapping to clusters', () => {
  const text = `${FAMILY}世a`;
  expect(displayScrollStops(text)).toEqual([0, 2, 4, 5]);
  expect(displayedPos(text, 8)).toBe(2);
  expect(displayedPos(text, 99)).toBe(5);
  expect(prevScrollPos(text, 4)).toBe(2);
  expect(prevScrollPos(text, 0)).toBe(0);
  expect(nextScrollPos(text, 0)).toBe(2);
  expect(nextScrollPos(text, 4)).toBe(5);
  expect(nextScrollPos(text, 5)).toBe(5);
  expect(clampScrollPos(text, 10, 4, 0)).toBe(4);
  expect(clampScrollPos(text, 10, 4, 3)).toBe(4);
  expect(clampScrollPos(text, 0, 4, 4)).toBe(0);
  expect(canScrollRight(text, 4, 0)).toBe(true);
  expect(canScrollRight(text, 4, 4)).toBe(false);
  expect(glyphAt(1, text, 4, 0)).toBe(FAMILY);
  expect(glyphAt(2, text, 4, 0)).toBe('');
  expect(glyphAt(3, text, 4, 0)).toBe('►');
  expect(glyphAt(0, text, 4, 4)).toBe('◄');

  expect(mousePos(1, 2, '¡¡a', 'ambiguous-wide')).toBe(1);
  expect(mousePos(2, 2, '¡¡a', 'ambiguous-wide')).toBe(1);
  expect(mousePos(3, 2, '¡¡a', 'ambiguous-wide')).toBe(2);
  expect(mousePos(99, 0, '¡¡a', 'ambiguous-wide')).toBe(3);
});

test('clipboard helpers truncate only at cluster boundaries and preserve ASCII insert semantics', () => {
  expect(truncateToMaxLength(`a${FAMILY}b`, 2)).toBe('a');
  expect(truncateToMaxLength(`a${FAMILY}b`, 9)).toBe(`a${FAMILY}`);
  expect(truncateToMaxLength('abc', 0)).toBe('');
  expect(mapPasteChar('\r\n')).toBe('  ');
  expect(mapPasteChar('\t')).toBe(' ');
  expect(mapPasteChar('\x07')).toBeNull();
  expect(mapPasteChar(`e\u0301`)).toBe(`e\u0301`);
  expect(insertFilled('X', 'ab', 1, Infinity)).toEqual({ value: 'aXb', curPos: 2 });
  expect(insertFilled('😀', 'a', 1, 2)).toEqual({ value: 'a', curPos: 1 });
  expect(applyPaste('12ab34', '', 0, Infinity, { isValidInput: (s) => !/[ab]/.test(s), isValid: () => true })).toEqual({
    value: '1234',
    curPos: 4,
  });
  expect(applyPaste(`a\x07b\tc`, '', 0, Infinity)).toEqual({ value: 'ab c', curPos: 4 });
});

test('external value updates clamp state to cluster boundaries; lone surrogates stay safe', () => {
  const value = signal('abc');
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('right'));
  loop.dispatch(key('right')); // caret 2
  value.set(`a${FAMILY}b`);
  loop.renderRoot.flush();
  expect(input.caretPos).toBe(1); // index 2 was inside the family cluster → snapped to start
  expect(input.selection).toEqual({ start: 0, end: 0 });

  const lone = signal(`a\ud83db`);
  const l = mountInput({ value: lone });
  const stops: number[] = [];
  for (let i = 0; i < 3; i += 1) {
    l.loop.dispatch(key('right'));
    stops.push(l.input.caretPos);
  }
  expect(stops).toEqual([1, 2, 3]);
  l.loop.dispatch(key('backspace'));
  expect(lone()).toBe('a\ud83d');
});

test('scroll and mouse edges stay on cluster starts and desiredCaret matches displayed columns', () => {
  const value = signal(`${FAMILY}界a`);
  const { loop, input } = mountInput({ value }, 4);
  loop.dispatch(key('end'));
  expect(input.desiredCaret()).toEqual({ x: 2, y: 0 });
  const buf = loop.renderRoot.buffer();
  expect(buf.get(1, 0)?.char).toBe('a');
  expect(buf.get(2, 0)?.bg).toBeDefined();
  loop.dispatch(mouse('down', 0));
  expect(loop.renderRoot.buffer().get(1, 0)?.char).toBe('界');
  expect(loop.renderRoot.buffer().get(1, 0)?.width).toBe(2);

  const ambiguous = mountInput({ value: signal('¡¡a') }, 4, wideCaps);
  ambiguous.loop.dispatch(key('end'));
  expect(ambiguous.input.desiredCaret()).toEqual({ x: 2, y: 0 });
  expect(ambiguous.loop.renderRoot.buffer().get(1, 0)?.char).toBe('a');
  ambiguous.loop.dispatch(mouse('down', 0));
  expect(ambiguous.loop.renderRoot.buffer().get(1, 0)?.char).toBe('¡');
  expect(ambiguous.loop.renderRoot.buffer().get(1, 0)?.width).toBe(2);
});

test('validator rejection of a selection deletion leaves value and selection unchanged', () => {
  const value = signal('a');
  const validator = { isValidInput: (s: string) => s.length > 0, isValid: () => true };
  const { loop, input } = mountInput({ value, validator });
  loop.dispatch(key('a', { ctrl: true }));
  expect(input.selection).toEqual({ start: 0, end: 1 });
  loop.dispatch(key('backspace'));
  expect(value()).toBe('a');
  expect(input.selection).toEqual({ start: 0, end: 1 });
  expect(input.caretPos).toBe(1);
});

test('HR-58 full fill and partial-cluster fill truncation keep valid values', () => {
  const value = signal('');
  const { loop, input } = mountInput({ value, maxLength: 1, validator: picture('#-') });
  loop.dispatch(key('5'));
  expect(value()).toBe('5');
  expect(input.caretPos).toBe(1);

  const value2 = signal('');
  const fill = { isValidInput: () => true, isValid: () => true, fill: (s: string) => `${s}${FAMILY}` };
  const second = mountInput({ value: value2, maxLength: 3, validator: fill });
  second.loop.dispatch(key('5'));
  expect(value2()).toBe('5');
  expect(second.input.caretPos).toBe(1);
});

test('hostile leading marks and control placeholders render without leaking control bytes', () => {
  const value = signal('\u0301a');
  const { loop } = mountInput({ value }, 8);
  expect(loop.renderRoot.buffer().get(1, 0)?.char).toBe('a');
  loop.dispatch(mouse('down', 1));
  expect(loop.renderRoot.buffer().get(1, 0)?.char).toBe('a'); // still displays the base cluster
  const marked = mountInput({ value: signal('\u0301a') }, 8);
  marked.loop.dispatch(mouse('down', 1));
  expect(marked.input.caretPos).toBe(1); // clicking the displayed base lands after the hidden mark

  const input = new Input({ value: signal(''), placeholder: `\u0301${FAMILY}ab\x07c` });
  const rr = createRenderRoot({ width: 5, height: 1 }, { caps });
  rr.mount(input);
  const buf = rr.buffer();
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(2, 0)?.width).toBe(0);
  for (const cell of buf.rows()[0]) expect(cell.char.includes('\x07')).toBe(false);
});

test('width-mode caps changes realign display-column scroll offsets to new cluster stops', () => {
  const value = signal('¡¡¡a');
  const { loop, input } = mountInput({ value }, 3);
  loop.dispatch(key('end'));
  expect(loop.renderRoot.buffer().get(1, 0)?.char).toBe('a');
  loop.renderRoot.setCaps(wideCaps);
  loop.renderRoot.flush();
  expect(loop.renderRoot.buffer().get(1, 0)?.char).toBe('a');
  expect(loop.renderRoot.buffer().get(0, 0)?.char).toBe('◄');
  expect(input.desiredCaret()).toEqual({ x: 2, y: 0 });
});
