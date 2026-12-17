/**
 * Specification tests — grapheme-aware Input editing, selection, clipboard, maxLength, rendering,
 * display-column scrolling, and mouse mapping.
 *
 * Immutable oracle derived from the Unicode text requirements: public caret/selection offsets stay
 * UTF-16 cluster boundaries, and every edit/render/mouse operation keeps clusters whole.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities, defaultTheme } from '@jsvision/core';
import type { CapabilityProfile, KeyEvent, MouseEvent as CoreMouseEvent, PasteEvent } from '@jsvision/core';
import { View, Group, createEventLoop, createRenderRoot, signal } from '../src/index.js';
import type { DrawContext } from '../src/index.js';
import { Input, picture } from '../src/controls/index.js';
import type { Validator } from '../src/controls/index.js';

const FAMILY = '👨‍👩‍👧';
const TECH = '👩🏽‍💻';
const caps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { colorDepth: 'truecolor', osc: { clipboard52: true } },
}).profile;
const wideCaps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { colorDepth: 'truecolor', unicode: { utf8: true, widthMode: 'ambiguous-wide' } },
}).profile;

function key(k: string, mods: Partial<Pick<KeyEvent, 'alt' | 'ctrl' | 'shift'>> = {}): KeyEvent {
  return { type: 'key', key: k, ctrl: false, alt: false, shift: false, ...mods };
}
function paste(text: string): PasteEvent {
  return { type: 'paste', text, truncated: false };
}
function mouse(kind: CoreMouseEvent['kind'], x: number, y = 0): CoreMouseEvent {
  return { type: 'mouse', kind, button: 0, x: x + 1, y: y + 1 };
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
  const clip: string[] = [];
  loop.writeClipboard = (seq) => clip.push(seq);
  loop.mount(root);
  loop.focusView(input);
  return { loop, input, clip, stub };
}
// ST-9 — cluster navigation and deletion

test('ST-9: Left/Right/Home/End stop only on cluster boundaries', () => {
  const value = signal(`a${FAMILY}e\u0301世`);
  const { loop, input } = mountInput({ value });
  const stops: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    loop.dispatch(key('right'));
    stops.push(input.caretPos);
  }
  expect(stops).toEqual([1, 9, 11, 12]);
  loop.dispatch(key('left'));
  expect(input.caretPos).toBe(11);
  loop.dispatch(key('home'));
  expect(input.caretPos).toBe(0);
  loop.dispatch(key('end'));
  expect(input.caretPos).toBe(12);
});
test('ST-9: Backspace, Delete, and word delete remove whole clusters only', () => {
  const value = signal(`a${FAMILY}e\u0301世`);
  const { loop, input } = mountInput({ value });
  loop.dispatch(key('end'));
  loop.dispatch(key('backspace'));
  expect(value()).toBe(`a${FAMILY}e\u0301`);
  expect(input.caretPos).toBe(11);
  loop.dispatch(key('backspace'));
  expect(value()).toBe(`a${FAMILY}`);
  expect(input.caretPos).toBe(9);
  loop.dispatch(key('backspace'));
  expect(value()).toBe('a');
  expect(input.caretPos).toBe(1);

  const forward = signal(`${FAMILY}b`);
  const fwd = mountInput({ value: forward });
  fwd.loop.dispatch(key('delete'));
  expect(forward()).toBe('b');
  expect(fwd.input.caretPos).toBe(0);

  const word = signal(`a${FAMILY} bcd`);
  const w = mountInput({ value: word });
  w.loop.dispatch(key('end'));
  w.loop.dispatch(key('backspace', { ctrl: true }));
  expect(word()).toBe(`a${FAMILY} `);
  expect(w.input.caretPos).toBe(10);

  const forwardWord = signal(`a${FAMILY} bcd`);
  const fw = mountInput({ value: forwardWord });
  fw.loop.dispatch(key('delete', { ctrl: true }));
  expect(forwardWord()).toBe('bcd');
});

// ST-10 — selection, clipboard, paste, and whole-cluster validators

test('ST-10: selection, copy, cut, and paste preserve exact cluster text', () => {
  const value = signal(`a${FAMILY}e\u0301`);
  const { loop, input, clip } = mountInput({ value }, 18);
  loop.dispatch(key('right'));
  loop.dispatch(key('right', { shift: true }));
  expect(input.selection).toEqual({ start: 1, end: 9 });
  loop.dispatch(key('insert', { ctrl: true }));
  expect(clip.at(-1)).toContain(Buffer.from(FAMILY, 'utf8').toString('base64'));
  expect(value()).toBe(`a${FAMILY}e\u0301`);

  loop.dispatch(key('delete', { shift: true }));
  expect(value()).toBe('ae\u0301');
  expect(input.selection).toEqual({ start: 1, end: 1 });
  expect(input.caretPos).toBe(1);
  loop.dispatch(paste(FAMILY));
  expect(value()).toBe(`a${FAMILY}e\u0301`);
  expect(input.caretPos).toBe(9);

  loop.dispatch(key('a', { ctrl: true }));
  expect(input.selection).toEqual({ start: 0, end: value().length });
  loop.dispatch(paste(`${TECH}e\u0301`));
  expect(value()).toBe(`${TECH}e\u0301`);
  expect(input.caretPos).toBe(value().length);
});

test('ST-10: validators see whole inserted clusters; rejection leaves state unchanged', () => {
  const accepted: string[] = [];
  const validator: Validator = {
    isValidInput: (s) => {
      accepted.push(s);
      return !s.includes('x');
    },
    isValid: () => true,
  };
  const value = signal('a');
  const { loop, input } = mountInput({ value, validator });
  loop.dispatch(key('end'));
  loop.dispatch(paste(FAMILY));
  expect(value()).toBe(`a${FAMILY}`);
  expect(accepted).toContain(`a${FAMILY}`);
  const before = { caret: input.caretPos, selection: input.selection, value: value() };
  loop.dispatch(paste('x'));
  expect(value()).toBe(before.value);
  expect(input.caretPos).toBe(before.caret);
  expect(input.selection).toEqual(before.selection);
  loop.dispatch(key('a', { ctrl: true }));
  const selected = { caret: input.caretPos, selection: input.selection, value: value() };
  loop.dispatch(paste('x'));
  loop.dispatch(key('x'));
  expect(value()).toBe(selected.value);
  expect(input.caretPos).toBe(selected.caret);
  expect(input.selection).toEqual(selected.selection);
});

test('ST-10: paste sanitizes controls inside clusters and drops other C0/DEL', () => {
  const value = signal('');
  const { loop } = mountInput({ value });
  loop.dispatch(paste(`a\tb\x07c\r\nd${FAMILY}`));
  expect(value()).toBe(`a bc  d${FAMILY}`);
});

// ST-11 — maxLength and validator fill at whole-cluster boundaries

test('ST-11: maxLength never stores a partial cluster or lone surrogate', () => {
  const value = signal('');
  const { loop, input } = mountInput({ value, maxLength: 2 }, 10);
  loop.dispatch(key('😀'));
  expect(value()).toBe('😀');
  expect(input.caretPos).toBe(2);
  loop.dispatch(key('a'));
  expect(value()).toBe('😀');
  expect(input.caretPos).toBe(2);

  const prefixed = signal('a');
  const p = mountInput({ value: prefixed, maxLength: 2 }, 10);
  p.loop.dispatch(key('end'));
  p.loop.dispatch(key('😀'));
  expect(prefixed()).toBe('a');
  expect(p.input.caretPos).toBe(1);

  const combined = signal('');
  const c = mountInput({ value: combined, maxLength: 2 }, 10);
  c.loop.dispatch(paste('e'));
  c.loop.dispatch(paste('\u0301'));
  expect(combined()).toBe('e\u0301');
  c.loop.dispatch(key('backspace'));
  expect(combined()).toBe('');
});

test('ST-11: paste/type over the cap drops crossing clusters; HR-58 fill truncates at cluster boundaries', () => {
  const pasted = signal('a');
  const p = mountInput({ value: pasted, maxLength: 3 }, 10);
  p.loop.dispatch(key('end'));
  p.loop.dispatch(paste('😀b'));
  expect(pasted()).toBe('a😀');

  const hr58 = signal('');
  const h = mountInput({ value: hr58, maxLength: 1, validator: picture('#-') }, 10);
  h.loop.dispatch(key('5'));
  expect(hr58()).toBe('5');

  const fillValidator: Validator = {
    isValidInput: () => true,
    isValid: () => true,
    fill: (s) => `${s}${FAMILY}`,
  };
  const clipped = signal('');
  const c = mountInput({ value: clipped, maxLength: 2, validator: fillValidator }, 10);
  c.loop.dispatch(key('5'));
  expect(clipped()).toBe('5');
  expect(c.input.caretPos).toBe(1);

  const whole = signal('');
  const w = mountInput({ value: whole, maxLength: 9, validator: fillValidator }, 10);
  w.loop.dispatch(key('5'));
  expect(whole()).toBe(`5${FAMILY}`);
});

// ST-12 — rendering, display-column scroll, and mouse mapping

test('ST-12: wide clusters render lead/continuation cells, selection spans them, caret aligns', () => {
  const value = signal(`${FAMILY}a`);
  const { loop } = mountInput({ value }, 8);
  const buf = loop.renderRoot.buffer();
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(2, 0)?.width).toBe(0);
  expect(buf.get(3, 0)?.char).toBe('a');

  loop.dispatch(key('right', { shift: true }));
  const selected = loop.renderRoot.buffer();
  expect(selected.get(1, 0)?.bg).toBe(defaultTheme.inputSelection.bg);
  expect(selected.get(2, 0)?.bg).toBe(defaultTheme.inputSelection.bg);
  expect(selected.get(3, 0)?.bg).toBe(defaultTheme.inputSelected.fg); // caret reversed over 'a'
});

test('ST-12: horizontal scroll uses cluster-aligned display columns and arrow clicks step clusters', () => {
  const value = signal(`${FAMILY}世a`);
  const { loop } = mountInput({ value }, 4);
  let buf = loop.renderRoot.buffer();
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(3, 0)?.char).toBe('►');

  loop.dispatch(key('end'));
  buf = loop.renderRoot.buffer();
  expect(buf.get(0, 0)?.char).toBe('◄');
  expect(buf.get(1, 0)?.char).toBe('a');
  expect(buf.get(3, 0)?.char).toBe(' ');

  loop.dispatch(mouse('down', 0));
  buf = loop.renderRoot.buffer();
  expect(buf.get(1, 0)?.char).toBe('世');
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(3, 0)?.char).toBe('►');

  loop.dispatch(mouse('down', 3));
  buf = loop.renderRoot.buffer();
  expect(buf.get(0, 0)?.char).toBe('◄');
  expect(buf.get(1, 0)?.char).toBe('a');

  const ambiguous = mountInput({ value: signal('¡¡a') }, 4, wideCaps);
  ambiguous.loop.dispatch(key('end'));
  expect(ambiguous.loop.renderRoot.buffer().get(1, 0)?.char).toBe('a');
  expect(ambiguous.loop.renderRoot.buffer().get(0, 0)?.char).toBe('◄');
});

test('ST-12: mouse clicks/drags resolve lead and continuation cells to the cluster start boundary', () => {
  const value = signal(`${FAMILY}a`);
  const { loop, input } = mountInput({ value }, 8);
  const clicks: number[] = [];
  for (const x of [1, 2, 3, 4]) {
    loop.dispatch(mouse('down', x));
    clicks.push(input.caretPos);
  }
  expect(clicks).toEqual([0, 0, 8, 9]);

  const dragValue = signal(`${FAMILY}abc`);
  const drag = mountInput({ value: dragValue }, 8);
  drag.loop.dispatch(mouse('down', 2)); // continuation of the family cluster → index 0
  drag.loop.dispatch(mouse('drag', 4)); // cell over 'b' → cluster start index 9
  drag.loop.dispatch(mouse('up', 4));
  expect(drag.input.selection).toEqual({ start: 0, end: 9 });
});

test('ST-12: placeholder clips by display cells without splitting clusters', () => {
  const input = new Input({ value: signal(''), placeholder: `${FAMILY}abcdef` });
  const rr = createRenderRoot({ width: 4, height: 1 }, { caps });
  rr.mount(input);
  const buf = rr.buffer();
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(2, 0)?.width).toBe(0);
  expect(buf.get(3, 0)?.char).toBe('a');
  const rowText = [0, 1, 2, 3].map((x) => buf.get(x, 0)?.char ?? ' ').join('');
  expect(rowText).not.toContain('b');
});
