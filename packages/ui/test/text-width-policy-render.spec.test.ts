/**
 * Specification tests — policy-aware DrawContext/buffer/Surface rendering, RenderRoot drawing, and
 * representative controls/geometry consistency under narrow/wide emoji policies.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, defaultTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, EmojiWidthMode, Style, WidthMode } from '@jsvision/core';
import {
  Button,
  Group,
  GroupBox,
  GridRows,
  Input,
  ProgressBar,
  Surface,
  Text,
  createRenderRoot,
  frameTitleMinimumWidth,
  signal,
  stringWidth,
  at,
} from '../src/index.js';
import type { DrawContext, GridRowsConfig } from '../src/index.js';
import { makeDrawContext } from '../src/view/index.js';
import { mousePos } from '../src/controls/input-selection.js';
import { metricsFor } from '../src/date/calendar-metrics.js';
import { stripGeometry } from '../src/tabs/tab-strip.js';
import { GapBuffer } from '../src/editor/buffer/index.js';
import { formatLine } from '../src/editor/format.js';
import { charPos } from '../src/editor/buffer/navigate.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const FAMILY = '👨‍👩‍👧';

function caps(emoji: EmojiWidthMode = 'unknown', widthMode: WidthMode = 'wcwidth'): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      colorDepth: 'truecolor',
      unicode: { utf8: true, widthMode, emoji },
      glyphs: { boxDrawing: true, halfBlocks: true },
    },
  }).profile;
}

function drawContext(buf: ScreenBuffer, emoji: EmojiWidthMode): DrawContext {
  const rect = { x: 0, y: 0, width: buf.width, height: buf.height };
  return makeDrawContext(buf, rect, rect, defaultTheme, caps(emoji));
}

// ST-10 — DrawContext and Surface rendering under narrow/wide/unknown caps
test('ST-10: DrawContext writes narrow emoji as width 1 and wide/unknown as lead+continuation', () => {
  const narrowBuf = new ScreenBuffer(8, 2, STYLE);
  drawContext(narrowBuf, 'narrow').text(0, 0, `a${FAMILY}b`, STYLE);
  expect(narrowBuf.get(0, 0)?.char).toBe('a');
  expect(narrowBuf.get(1, 0)?.char).toBe(FAMILY);
  expect(narrowBuf.get(1, 0)?.width).toBe(1);
  expect(narrowBuf.get(2, 0)?.char).toBe('b');

  const wideBuf = new ScreenBuffer(8, 2, STYLE);
  drawContext(wideBuf, 'wide').text(0, 0, `a${FAMILY}b`, STYLE);
  expect(wideBuf.get(1, 0)?.width).toBe(2);
  expect(wideBuf.get(2, 0)?.width).toBe(0);
  expect(wideBuf.get(3, 0)?.char).toBe('b');

  const unknownBuf = new ScreenBuffer(8, 2, STYLE);
  drawContext(unknownBuf, 'unknown').text(0, 0, FAMILY, STYLE);
  expect(unknownBuf.get(0, 0)?.width).toBe(2);
  expect(unknownBuf.get(1, 0)?.width).toBe(0);
});

test('ST-10: DrawContext clipping, box titles, and fills follow the active emoji policy', () => {
  const clipped = new ScreenBuffer(2, 1, STYLE);
  drawContext(clipped, 'narrow').text(0, 0, 'a😀', STYLE);
  expect(clipped.get(0, 0)?.char).toBe('a');
  expect(clipped.get(1, 0)?.char).toBe('😀');
  expect(clipped.get(1, 0)?.width).toBe(1);

  const narrowBox = new ScreenBuffer(10, 3, STYLE);
  drawContext(narrowBox, 'narrow').box(0, 0, 10, 3, STYLE, '😀');
  expect(narrowBox.get(0, 0)?.width).toBe(1);
  expect(narrowBox.get(4, 0)?.char).toBe('😀');
  expect(narrowBox.get(4, 0)?.width).toBe(1);

  const wideBox = new ScreenBuffer(10, 3, STYLE);
  drawContext(wideBox, 'wide').box(0, 0, 10, 3, STYLE, FAMILY);
  expect(wideBox.get(0, 0)?.width).toBe(1); // chrome stays single-cell
  expect(wideBox.get(4, 0)?.char).toBe(FAMILY);
  expect(wideBox.get(4, 0)?.width).toBe(2);
  expect(wideBox.get(5, 0)?.width).toBe(0);

  const fill = new ScreenBuffer(4, 1, STYLE);
  drawContext(fill, 'narrow').fillRect(0, 0, 2, 1, '😀', STYLE);
  expect(fill.get(0, 0)?.width).toBe(1);
  expect(fill.get(1, 0)?.width).toBe(1);
});

test('ST-10: Surface and RenderRoot honor caps emoji policy through draw and resize', () => {
  expect(Surface.from(['😀'], { caps: caps('narrow') }).size.x).toBe(1);
  expect(Surface.from(['😀'], { caps: caps('wide') }).size.x).toBe(2);
  const surface = new Surface({ size: { x: 3, y: 1 }, caps: caps('narrow') });
  surface.getDrawContext().text(0, 0, '😀a', STYLE);
  expect(surface.at(0, 0)?.width).toBe(1);
  expect(surface.at(1, 0)?.char).toBe('a');
  surface.resize({ x: 4, y: 1 });
  expect(surface.at(0, 0)?.width).toBe(1);

  const narrowRoot = createRenderRoot({ width: 6, height: 2 }, { caps: caps('narrow') });
  narrowRoot.mount(new Text('😀😀'));
  expect(narrowRoot.buffer().get(0, 0)?.char).toBe('😀');
  expect(narrowRoot.buffer().get(0, 0)?.width).toBe(1);
  expect(narrowRoot.buffer().get(1, 0)?.char).toBe('😀');
  const wideRoot = createRenderRoot({ width: 6, height: 2 }, { caps: caps('wide') });
  wideRoot.mount(new Text('😀'));
  expect(wideRoot.buffer().get(0, 0)?.width).toBe(2);
  expect(wideRoot.buffer().get(1, 0)?.width).toBe(0);
});

// ST-12 — representative controls and geometry helpers agree with policy
test('ST-12: Button, GroupBox, window frame, and ProgressBar use the active emoji policy', () => {
  expect(new Button('😀').measure(undefined, { widthMode: 'wcwidth', emoji: 'narrow' }).width).toBe(5);
  expect(new Button('😀').measure(undefined, { widthMode: 'wcwidth', emoji: 'wide' }).width).toBe(6);
  const button = new Button('😀');
  const br = createRenderRoot({ width: 6, height: 2 }, { caps: caps('narrow') });
  br.mount(at(button, 0, 0, 6, 2));
  const emojiCell = br.buffer().rows()[0].find((cell) => cell.char === '😀');
  expect(emojiCell?.width).toBe(1);

  const box = new GroupBox({ title: '😀' });
  const boxRoot = createRenderRoot({ width: 10, height: 3 }, { caps: caps('narrow') });
  boxRoot.mount(box);
  expect(boxRoot.buffer().rows()[0].some((cell) => cell.char === '😀' && cell.width === 1)).toBe(true);

  expect(frameTitleMinimumWidth(FAMILY, false, { emoji: 'narrow' })).toBe(
    frameTitleMinimumWidth(FAMILY, false, { emoji: 'wide' }) - 1,
  );

  const barNarrow = new ProgressBar({ value: signal(0), label: '😀' });
  const narrowBar = createRenderRoot({ width: 8, height: 1 }, { caps: caps('narrow') });
  narrowBar.mount(barNarrow);
  expect(narrowBar.buffer().get(0, 0)?.width).toBe(1);
  expect(narrowBar.buffer().get(2, 0)?.char).toBe('░');
  const barWide = new ProgressBar({ value: signal(0), label: '😀' });
  const wideBar = createRenderRoot({ width: 8, height: 1 }, { caps: caps('wide') });
  wideBar.mount(barWide);
  expect(wideBar.buffer().get(2, 0)?.char).toBe(' ');
  expect(wideBar.buffer().get(3, 0)?.char).toBe('░');
});

test('ST-12: Calendar metrics, tabs, Input, grid rows, and editor geometry use the policy', () => {
  const weekdayNames = {
    short2: ['😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀'],
    short3: ['😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀'],
  };
  const narrowCalendar = metricsFor('comfortable', false, 'Today', [], weekdayNames, { emoji: 'narrow' });
  const wideCalendar = metricsFor('comfortable', false, 'Today', [], weekdayNames, { emoji: 'wide' });
  expect(narrowCalendar.width).toBeLessThan(wideCalendar.width);

  const tabs = [{ title: '😀' }, { title: 'a' }];
  const narrowTabs = stripGeometry(tabs, 0, 20, 0, { emoji: 'narrow' });
  const wideTabs = stripGeometry(tabs, 0, 20, 0, { emoji: 'wide' });
  expect(wideTabs.slots[0].width).toBe(narrowTabs.slots[0].width + 1);

  expect(mousePos(2, 0, '😀a', { emoji: 'narrow' })).toBe(2);
  expect(mousePos(2, 0, '😀a', { emoji: 'wide' })).toBe(0);

  const input = new Input({ value: signal('😀a') });
  const ir = createRenderRoot({ width: 6, height: 1 }, { caps: caps('narrow') });
  ir.mount(input);
  expect(ir.buffer().get(1, 0)?.char).toBe('😀');
  expect(ir.buffer().get(1, 0)?.width).toBe(1);
  expect(ir.buffer().get(2, 0)?.char).toBe('a');

  const narrowCells = formatLine(new GapBuffer('😀a'), 0, 0, 4, null, { emoji: 'narrow' });
  const wideCells = formatLine(new GapBuffer('😀a'), 0, 0, 4, null, { emoji: 'wide' });
  expect(narrowCells[0]).toMatchObject({ ch: '😀', width: 1 });
  expect(narrowCells[1]).toMatchObject({ ch: 'a', width: 1 });
  expect(wideCells[0]).toMatchObject({ ch: '😀', width: 2 });
  expect(charPos(new GapBuffer('😀a'), 0, 2, { emoji: 'narrow' })).toBe(1);
  expect(charPos(new GapBuffer('😀a'), 0, 2, { emoji: 'wide' })).toBe(2);
  expect(charPos(new GapBuffer('😀a'), 0, 3, { emoji: 'narrow' })).toBe(2);

  const seen: unknown[] = [];
  const rowsCfg: GridRowsConfig<{ v: string }> = {
    display: () => [{ v: '😀😀' }],
    columns: [{ title: 'E', accessor: (r) => r.v, width: 'auto' }],
    autoWidths: (policy) => {
      seen.push(policy);
      return [stringWidth('😀😀', policy ?? 'wcwidth')];
    },
    indent: signal(0),
    focused: signal(0),
    selected: signal(-1),
    zebra: false,
  };
  const gridRoot = createRenderRoot({ width: 8, height: 2 }, { caps: caps('narrow') });
  gridRoot.mount(new GridRows(rowsCfg));
  expect(seen.at(-1)).toMatchObject({ widthMode: 'wcwidth', emoji: 'narrow' });
  expect(gridRoot.buffer().get(0, 0)?.width).toBe(1);
  expect(gridRoot.buffer().get(1, 0)?.width).toBe(1);
});

test('ST-12: RenderRoot group composition with narrow caps keeps auto-sized text and labels aligned', () => {
  const root = new Group();
  root.add(at(new Text('😀label'), 0, 0, 7, 1));
  const rr = createRenderRoot({ width: 7, height: 1 }, { caps: caps('narrow') });
  rr.mount(root);
  expect(rr.buffer().get(0, 0)?.width).toBe(1);
  expect(rr.buffer().get(1, 0)?.char).toBe('l');
});
