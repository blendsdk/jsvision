/**
 * Implementation tests — RD-07 `Input` selection internals + edges (P1.4). Boundaries the ST-01…04
 * oracles don't pin: caret at the value ends, maxLength on a selection-replace, firstPos scroll with
 * a selection, word-nav edges, selectAll(false), and the code-unit (DEF-21) treatment of a wide glyph.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { KeyEvent, MouseEvent } from '@jsvision/core';
import { View, Group } from '../src/view/index.js';
import type { DrawContext } from '../src/view/index.js';
import { createEventLoop } from '../src/event/index.js';
import { signal } from '../src/reactive/index.js';
import { Input, filter } from '../src/controls/index.js';
import { prevWord, nextWord, selectionBlock, mousePos } from '../src/controls/input-selection.js';

const caps = resolveCapabilities({ env: {}, platform: 'linux', override: { colorDepth: 'truecolor' } }).profile;

function key(k: string, mods: Partial<Pick<KeyEvent, 'alt' | 'ctrl' | 'shift'>> = {}): KeyEvent {
  return { type: 'key', key: k, ctrl: false, alt: false, shift: false, ...mods };
}
function mouse(kind: MouseEvent['kind'], x: number, y: number): MouseEvent {
  return { type: 'mouse', kind, button: 0, x: x + 1, y: y + 1 };
}
class FocusStub extends View {
  override focusable = true;
  draw(_ctx: DrawContext): void {}
}
function mountInput(opts: ConstructorParameters<typeof Input>[0], w = 15) {
  const input = new Input(opts);
  const stub = new FocusStub();
  const root = new Group();
  root.setLayout({ direction: 'col' });
  input.setLayout({ size: { kind: 'fixed', cells: 1 } });
  stub.setLayout({ size: { kind: 'fixed', cells: 1 } });
  root.add(input);
  root.add(stub);
  const loop = createEventLoop({ width: w, height: 3 }, { caps });
  loop.mount(root);
  loop.focusView(input);
  return { loop, input, stub };
}

// --- Pure helpers (input-selection.ts) --------------------------------------------------------------
test('selectionBlock orders caret + anchor into [start, end]', () => {
  expect(selectionBlock(5, 2)).toEqual({ start: 2, end: 5 });
  expect(selectionBlock(2, 5)).toEqual({ start: 2, end: 5 });
  expect(selectionBlock(3, 3)).toEqual({ start: 3, end: 3 });
});

test('prevWord/nextWord are space-delimited (PA-12) with clamped ends', () => {
  const s = 'aa bb cc';
  expect(nextWord(s, 0)).toBe(3); // start of "bb"
  expect(nextWord(s, 3)).toBe(6); // start of "cc"
  expect(nextWord(s, 6)).toBe(s.length); // none right → length
  expect(prevWord(s, 8)).toBe(6); // start of "cc"
  expect(prevWord(s, 6)).toBe(3); // start of "bb"
  expect(prevWord(s, 2)).toBe(0); // none left → 0
});

test('mousePos maps display columns to cluster-boundary value indices', () => {
  expect(mousePos(0, 0, 'abcdefghij')).toBe(0); // col 0 → gutter offset 0
  expect(mousePos(3, 0, 'abcdefghij')).toBe(2); // col 3 → display offset 2
  expect(mousePos(3, 4, 'abcdefghij')).toBe(6); // + firstPos 4 display columns
  expect(mousePos(99, 0, 'abcde')).toBe(5); // clamped to length

  const family = '👨‍👩‍👧a';
  expect(mousePos(2, 0, family)).toBe(0); // continuation cell maps to the cluster start
  expect(mousePos(3, 0, family)).toBe(8); // next cell maps to the following cluster
  expect(mousePos(99, 0, family)).toBe(9);
});

// --- Edges ------------------------------------------------------------------------------------------
test('Shift+Left at curPos 0 leaves an empty selection (caret clamps at the start)', () => {
  const value = signal('abc');
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('left', { shift: true })); // already at 0
  expect(input.caretPos).toBe(0);
  expect(input.selection.start).toBe(input.selection.end);
});

test('Shift+End then Shift+Right at the end does not overrun the value length', () => {
  const value = signal('abc');
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('end', { shift: true }));
  loop.dispatch(key('right', { shift: true })); // at end → no-op
  expect(input.selection).toEqual({ start: 0, end: 3 });
});

test('typing over a full selection respects maxLength measured AFTER the delete', () => {
  const value = signal('abc');
  const { loop, input } = mountInput({ value, maxLength: 3 });
  loop.dispatch(key('a', { ctrl: true })); // select all "abc"
  loop.dispatch(key('X')); // deleteSelect → "" then insert → "X" (1 ≤ 3)
  expect(value()).toBe('X');
  expect(input.caretPos).toBe(1);
});

test('a live filter rejecting an invalid char typed over a selection preserves the selection', () => {
  const value = signal('12');
  const { loop, input } = mountInput({ value, validator: filter('0-9') });
  loop.dispatch(key('a', { ctrl: true })); // select "12"
  loop.dispatch(key('x')); // not a digit → rejected edit leaves value/caret/selection unchanged
  expect(value()).toBe('12');
  expect(input.selection).toEqual({ start: 0, end: 2 });
  expect(input.caretPos).toBe(2);
});

test('Delete with an empty selection removes the code point under the caret', () => {
  const value = signal('abc');
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('delete')); // caret 0 → remove 'a'
  expect(value()).toBe('bc');
  expect(input.caretPos).toBe(0);
});

test('firstPos scroll is preserved while extending a selection past the right edge', () => {
  const value = signal('abcdefghij');
  const { loop, input } = mountInput({ value }, 6); // narrow field
  loop.dispatch(key('end', { shift: true })); // select to end; firstPos scrolls
  expect(input.selection).toEqual({ start: 0, end: 10 });
  // The right edge is visible: no ► (caret is at the end, nothing beyond).
  expect(loop.renderRoot.buffer().get(0, 0)?.char).toBe('◄'); // ◄ shown (scrolled)
});

test('mouse press collapses any prior selection before starting a new drag', () => {
  const value = signal('hello world');
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('a', { ctrl: true })); // select all
  loop.dispatch(mouse('down', 3, 0)); // press → collapse + anchor at offset 2
  expect(input.selection.start).toBe(input.selection.end); // collapsed on press
  expect(input.caretPos).toBe(2);
});

test('a wide cluster is one caret step while public offsets remain UTF-16 boundaries', () => {
  const value = signal('世界'); // each is a 2-column cluster and one UTF-16 unit
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('right'));
  expect(input.caretPos).toBe(1);
  loop.dispatch(key('right'));
  expect(input.caretPos).toBe(2); // at end after two cluster steps (not 4 display columns)
});
