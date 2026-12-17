/**
 * Implementation tests — UI unicode internals, width-mode helpers, editor delegation, and caps-change edges.
 */
import { test, expect } from 'vitest';
import { createI18n, defineCatalog } from '@jsvision/i18n';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial, Style, WidthMode } from '@jsvision/core';
import {
  Button,
  Calendar,
  Group,
  GroupBox,
  ProgressBar,
  Surface,
  Text,
  View,
  buttonGroup,
  createRenderRoot,
  frameTitleMinimumWidth,
  measureButtonGroup,
  signal,
  statusItem,
  stringWidth,
  wrapText,
} from '../src/index.js';
import type { DrawContext, LayoutMeasureContext, Size2D } from '../src/index.js';
import { clipCellText, glyphWidth } from '../src/controls/measure.js';
import { frameworkDialogGeometry } from '../src/dialog/message-box.js';
import {
  GapBuffer,
  charPos,
  charPtr,
  isClusterStart,
  lineMove,
  nextClusterEnd,
  prevClusterStart,
} from '../src/editor/buffer/index.js';
import { formatLine } from '../src/editor/format.js';
import { metricsFor } from '../src/date/calendar-metrics.js';
import { stripGeometry } from '../src/tabs/tab-strip.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const FAMILY = '👨‍👩‍👧';

function caps(widthMode: WidthMode, override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      colorDepth: 'truecolor',
      ...override,
      unicode: { utf8: true, widthMode, ...(override.unicode ?? {}) },
      glyphs: { boxDrawing: true, halfBlocks: true, ...(override.glyphs ?? {}) },
    },
  }).profile;
}

test('glyphWidth, clipCellText, and wrapText reject hostile inputs and keep leading marks per helper', () => {
  expect(glyphWidth(FAMILY)).toBe(2);
  expect(glyphWidth('¡', 'ambiguous-wide')).toBe(2);
  expect(clipCellText('abc', -1)).toBe('');
  expect(clipCellText('abc', Number.NaN)).toBe('');
  expect(clipCellText('abc', Number.POSITIVE_INFINITY)).toBe('');
  expect(clipCellText('\u0301\u0301a', 1)).toBe('a');
  expect(wrapText('a\u0301b', 1)).toEqual(['a\u0301', 'b']);
  expect(wrapText('\u0301', 1)).toEqual(['\u0301']);
  expect(wrapText('a\ud83db', 2)).toEqual(['a\ud83d', 'b']);
  expect(wrapText('anything', -3)).toEqual([]);
});

test('editor segment wrapper preserves boundary/clamping behavior on clusters and lone surrogates', () => {
  const text = `a${FAMILY}e\u0301`;
  expect(nextClusterEnd(text, 0)).toBe(1);
  expect(nextClusterEnd(text, 1)).toBe(9);
  expect(nextClusterEnd(text, 2)).toBe(9);
  expect(nextClusterEnd(text, 999)).toBe(text.length);
  expect(prevClusterStart(text, 11)).toBe(9);
  expect(prevClusterStart(text, 9)).toBe(1);
  expect(prevClusterStart(text, 8)).toBe(1);
  expect(prevClusterStart(text, 0)).toBe(0);
  expect(isClusterStart(text, 0)).toBe(true);
  expect(isClusterStart(text, 1)).toBe(true);
  expect(isClusterStart(text, 2)).toBe(false);
  expect(isClusterStart(text, 999)).toBe(false);
  const lone = 'a\ud83db';
  expect(nextClusterEnd(lone, 1)).toBe(2);
  expect(prevClusterStart(lone, 2)).toBe(1);
});

test('editor geometry helpers accept an optional widthMode and default to wcwidth', () => {
  const b = new GapBuffer('¡¡');
  const narrow = formatLine(b, 0, 0, 4, null);
  expect(narrow.map((cell) => cell.width)).toEqual([1, 1, 1, 1]);
  const wide = formatLine(b, 0, 0, 4, null, 'ambiguous-wide');
  expect(wide.map((cell) => cell.ch)).toEqual(['¡', '¡']);
  expect(wide.map((cell) => cell.width)).toEqual([2, 2]);

  const mixed = new GapBuffer('¡a');
  expect(charPos(mixed, 0, 1)).toBe(1);
  expect(charPos(mixed, 0, 1, 'ambiguous-wide')).toBe(2);
  expect(charPos(mixed, 0, 2, 'ambiguous-wide')).toBe(3);
  expect(charPtr(mixed, 0, 2, 'ambiguous-wide')).toBe(1);
  expect(charPtr(mixed, 0, 1, 'ambiguous-wide')).toBe(0);
  expect(lineMove(mixed, 0, 0, 'ambiguous-wide')).toBe(0);
});

test('tab strip and calendar metrics helpers honor widthMode', () => {
  const tabs = [{ title: '¡' }, { title: 'a' }];
  const narrow = stripGeometry(tabs, 0, 20, 0);
  const wide = stripGeometry(tabs, 0, 20, 0, 'ambiguous-wide');
  expect(narrow.slots[0].width).toBe(3);
  expect(wide.slots[0].width).toBe(4);
  expect(wide.slots[1].x).toBe(narrow.slots[1].x + 1);

  const weekdays = {
    short2: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    short3: ['¡¡', '¡¡', '¡¡', '¡¡', '¡¡', '¡¡', '¡¡'],
  };
  const narrowMetrics = metricsFor('comfortable', false, 'Today', [], weekdays, 'wcwidth');
  const wideMetrics = metricsFor('comfortable', false, 'Today', [], weekdays, 'ambiguous-wide');
  expect(wideMetrics.width).toBeGreaterThan(narrowMetrics.width);
});

test('dialog geometry measures wide-mode buttons and defaults to wcwidth', () => {
  const host = {
    i18n: createI18n(),
    loop: { execView: () => Promise.reject(new Error('geometry only')) },
    desktop: {
      bounds: { x: 0, y: 0, width: 80, height: 24 },
      addWindow: () => undefined,
      removeWindow: () => undefined,
    },
  };
  const button = new Button('¡¡¡¡¡¡');
  const narrow = frameworkDialogGeometry(host, { width: 8, height: 6 }, [1], [button], 60);
  const wide = frameworkDialogGeometry(host, { width: 8, height: 6 }, [1], [button], 60, 'ambiguous-wide');
  expect(wide.width).toBeGreaterThan(narrow.width);
  expect(frameTitleMinimumWidth('¡', true, 'ambiguous-wide')).toBe(frameTitleMinimumWidth('¡', true) + 1);
  expect(measureButtonGroup([])).toEqual({ buttonWidth: 0, columnCount: 0, rowCount: 0, width: 0, height: 0 });
});

test('Surface honors per-call caps overrides and preserves policy/content across resize and growth', () => {
  const override = new Surface({ size: { x: 2, y: 1 }, caps: caps('wcwidth') });
  override.getDrawContext({ caps: caps('ambiguous-wide') }).text(0, 0, '¡', STYLE);
  expect(override.at(0, 0)?.width).toBe(2);
  expect(override.at(1, 0)?.width).toBe(0);

  const s = new Surface({ size: { x: 2, y: 1 }, caps: caps('ambiguous-wide') });
  s.getDrawContext().text(0, 0, '¡', STYLE);
  expect(s.at(0, 0)?.width).toBe(2);
  expect(s.at(1, 0)?.width).toBe(0);
  s.grow({ x: 2, y: 0 });
  expect(s.size).toEqual({ x: 4, y: 1 });
  expect(s.at(0, 0)?.char).toBe('¡');
  expect(s.at(1, 0)?.width).toBe(0);
  expect(s.snapshot().get(0, 0)?.width).toBe(2);
});

test('StatusItem hotkey position and GroupBox captions stay aligned with wide clusters', () => {
  const item = statusItem('界~A~');
  const rr = createRenderRoot({ width: 8, height: 1 }, { caps: caps('wcwidth') });
  rr.mount(item);
  const buf = rr.buffer();
  expect(buf.get(1, 0)?.char).toBe('界');
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(3, 0)?.char).toBe('A');

  const box = new GroupBox({ title: '\t界\n' });
  const br = createRenderRoot({ width: 10, height: 3 }, { caps: caps('wcwidth') });
  br.mount(box);
  expect(br.buffer().get(3, 0)?.char).toBe('界');
  expect(br.buffer().get(3, 0)?.width).toBe(2);
  expect(br.buffer().get(0, 0)?.char).toBe('┌');
  const control = new GroupBox({ title: '\x1b[31mred\x07' });
  const cr = createRenderRoot({ width: 16, height: 3 }, { caps: caps('wcwidth') });
  cr.mount(control);
  for (const cell of cr.buffer().rows()[0]) expect(cell.char.includes('\x1b')).toBe(false);
});

test('RenderRoot resize keeps width policy and setCaps updates an existing buffer immediately', () => {
  const probe = new Text('¡');
  probe.setLayout({ size: { kind: 'auto' } });
  const root = new Group();
  root.add(probe);
  const rr = createRenderRoot({ width: 6, height: 1 }, { caps: caps('wcwidth'), schedule: () => {} });
  rr.mount(root);
  rr.setCaps(caps('ambiguous-wide'));
  rr.buffer().set(4, 0, '¡', STYLE);
  expect(rr.buffer().get(4, 0)?.width).toBe(2);
  rr.flush();
  rr.resize({ width: 4, height: 1 });
  rr.flush();
  expect(rr.buffer().width).toBe(4);
  rr.buffer().set(0, 0, '¡', STYLE);
  expect(rr.buffer().get(0, 0)?.width).toBe(2);
});

class HostileProbe extends View {
  override measure(_available?: Size2D, context?: LayoutMeasureContext): Size2D {
    return { width: stringWidth('\ud83d', context?.widthMode ?? 'wcwidth'), height: 1 };
  }
  override draw(ctx: DrawContext): void {
    ctx.text(0, 0, '\ud83d\u0301a');
  }
}

test('hostile lone-surrogate view renders without hanging or crashing caps changes', () => {
  const probe = new HostileProbe();
  probe.setLayout({ size: { kind: 'auto' } });
  const root = new Group();
  root.add(probe);
  const rr = createRenderRoot({ width: 4, height: 1 }, { caps: caps('wcwidth'), schedule: () => {} });
  rr.mount(root);
  rr.setCaps(caps('ambiguous-wide'));
  rr.flush();
  expect(probe.bounds.width).toBe(1);
});

test('Calendar reuses cached metrics per width mode and fits assigned widths for both', () => {
  const messages: Record<string, string> = {};
  for (const day of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
    messages[`ui.calendar.weekday.${day}.short3`] = '¡¡¡';
  }
  const i18n = createI18n({ locale: 'en', catalogs: [defineCatalog({ schema: 1, locale: 'en', messages })] });
  const cal = new Calendar({
    i18n,
    value: signal(null),
    today: { year: 2026, month: 9, day: 3 },
    density: 'comfortable',
  });
  const a = cal.measure(undefined, { widthMode: 'ambiguous-wide' });
  const b = cal.measure(undefined, { widthMode: 'ambiguous-wide' });
  expect(a).toEqual(b);
  const narrow = cal.measure(undefined, { widthMode: 'wcwidth' });
  expect(narrow.width).toBeLessThan(a.width);
});

test('ProgressBar blocks and composed ButtonGroup render single-cell chrome under ambiguous-wide', () => {
  const bar = new ProgressBar({ value: signal(1) });
  const br = createRenderRoot({ width: 6, height: 1 }, { caps: caps('ambiguous-wide') });
  br.mount(bar);
  for (let x = 0; x < 6; x += 1) {
    expect(br.buffer().get(x, 0)?.char).toBe('█');
    expect(br.buffer().get(x, 0)?.width).toBe(1);
  }
  const group = buttonGroup([new Button('¡')]);
  const gr = createRenderRoot({ width: 6, height: 2 }, { caps: caps('ambiguous-wide') });
  gr.mount(group);
  expect(
    gr
      .buffer()
      .rows()
      .some((cells) => cells.some((cell) => cell.char === '¡' && cell.width === 2)),
  ).toBe(true);
  expect(measureButtonGroup([new Button('¡')], {}, { widthMode: 'ambiguous-wide' }).buttonWidth).toBe(6);
});

test('chrome-only Surface paints bump the version and keep single-cell blocks', () => {
  const s = new Surface({ size: { x: 4, y: 1 }, caps: caps('ambiguous-wide') });
  const before = s.version();
  new ProgressBar({ value: signal(1) }).draw(s.getDrawContext());
  expect(s.version()).toBeGreaterThan(before);
  expect(s.at(0, 0)?.char).toBe('█');
  expect(s.at(0, 0)?.width).toBe(1);
});
