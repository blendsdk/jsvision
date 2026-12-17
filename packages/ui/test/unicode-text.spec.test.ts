/**
 * Specification tests — UI grapheme measurement, layout context, DrawContext width mode, and
 * RenderRoot caps propagation.
 *
 * Immutable oracle derived from the Unicode text requirements: cluster-safe UI width/wrap/clip,
 * layout and control measurement under the active width mode, DrawContext cluster/box rendering,
 * RenderRoot non-scheduling caps reflow, and representative control/surface consistency.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, defaultTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial, Style, WidthMode } from '@jsvision/core';
import { createI18n, defineCatalog } from '@jsvision/i18n';
import {
  Button,
  Calendar,
  Group,
  GroupBox,
  ProgressBar,
  Surface,
  Text,
  View,
  createRenderRoot,
  frameTitleMinimumWidth,
  layout,
  measureButtonGroup,
  signal,
  statusItem,
  stringWidth,
  wrapText,
} from '../src/index.js';
import type { DrawContext, LayoutBox, LayoutMeasureContext, Size2D } from '../src/index.js';
import { clipCellText } from '../src/controls/measure.js';
import { makeDrawContext } from '../src/view/index.js';
import { alignCell } from '../src/table/index.js';
import { GapBuffer, isClusterStart, nextClusterEnd, prevClusterStart } from '../src/editor/buffer/index.js';
import { formatLine } from '../src/editor/format.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const fill: Style = { fg: 'default', bg: 'default' };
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

function drawContext(buf: ScreenBuffer, widthMode: WidthMode): DrawContext {
  const rect = { x: 0, y: 0, width: buf.width, height: buf.height };
  return makeDrawContext(buf, rect, rect, defaultTheme, caps(widthMode));
}

// ST-5 (UI part) — stringWidth, wrapText, clipCellText

test('ST-5: UI stringWidth delegates cluster widths and width modes', () => {
  expect(stringWidth(FAMILY)).toBe(2);
  expect(stringWidth('e\u0301')).toBe(1);
  expect(stringWidth('¡')).toBe(1);
  expect(stringWidth('¡', 'ambiguous-wide')).toBe(2);
});

test('ST-5: wrapText never splits clusters and honors widthMode', () => {
  expect(wrapText(`a${FAMILY}b`, 3)).toEqual([`a${FAMILY}`, 'b']);
  expect(wrapText('👩‍💻👩‍💻', 3)).toEqual(['👩‍💻', '👩‍💻']);
  expect(wrapText('🇳🇱🇳🇱', 3)).toEqual(['🇳🇱', '🇳🇱']);
  expect(wrapText('e\u0301 e\u0301', 2)).toEqual(['e\u0301', 'e\u0301']);
  expect(wrapText('¡¡', 2)).toEqual(['¡¡']);
  expect(wrapText('¡¡', 2, 'ambiguous-wide')).toEqual(['¡', '¡']);
  expect(wrapText('one\n\ntwo', 10)).toEqual(['one', '', 'two']);
  expect(wrapText('anything', 0)).toEqual([]);
  expect(wrapText('\u0301ab', 1)).toEqual(['\u0301a', 'b']); // leading zero-width survives verbatim
});

test('ST-5: clipCellText keeps complete clusters and drops leading zero-width marks', () => {
  expect(clipCellText(`a${FAMILY}b`, 3)).toBe(`a${FAMILY}`);
  expect(clipCellText(FAMILY, 1)).toBe('');
  expect(clipCellText('\u0301a', 1)).toBe('a');
  expect(clipCellText('a\u0301', 1)).toBe('a\u0301');
  expect(clipCellText('¡¡', 2)).toBe('¡¡');
  expect(clipCellText('¡¡', 2, 'ambiguous-wide')).toBe('¡');
});

// ST-7 — layout context and Text.measure width mode

test('ST-7: layout threads widthMode to auto-sized measure callbacks', () => {
  const auto: LayoutBox = {
    props: { size: { kind: 'auto' } },
    children: [],
    measure: (_available, context) => ({ width: stringWidth('¡', context?.widthMode ?? 'wcwidth'), height: 1 }),
  };
  const root: LayoutBox = { props: { direction: 'row' }, children: [auto] };
  expect(layout(root, { width: 8, height: 1 }).get(auto)?.width).toBe(1);
  expect(layout(root, { width: 8, height: 1 }, { widthMode: 'ambiguous-wide' }).get(auto)?.width).toBe(2);
  expect(new Text('¡').measure().width).toBe(1);
  expect(new Text('¡').measure(undefined, { widthMode: 'ambiguous-wide' }).width).toBe(2);
});

// ST-6 — DrawContext cluster text and box titles

test('ST-6: DrawContext.text stores clusters whole, clips at the edge, and honors width mode', () => {
  const buf = new ScreenBuffer(12, 2, fill);
  const ctx = drawContext(buf, 'wcwidth');
  ctx.text(0, 0, `a${FAMILY}e\u0301`, STYLE);
  expect(buf.get(0, 0)?.char).toBe('a');
  expect(buf.get(1, 0)?.char).toBe(FAMILY);
  expect(buf.get(1, 0)?.width).toBe(2);
  expect(buf.get(2, 0)?.width).toBe(0);
  expect(buf.get(3, 0)?.char).toBe('e\u0301');
  ctx.text(0, 1, '\u0301z', STYLE);
  expect(buf.get(0, 1)?.char).toBe('z');

  const clipped = new ScreenBuffer(4, 1, fill);
  drawContext(clipped, 'wcwidth').text(3, 0, FAMILY, STYLE);
  expect(clipped.get(3, 0)?.char).toBe(' ');
  expect(clipped.get(3, 0)?.width).toBe(1);

  const wide = new ScreenBuffer(4, 1, fill, 'ambiguous-wide');
  drawContext(wide, 'ambiguous-wide').text(0, 0, '¡a', STYLE);
  expect(wide.get(0, 0)?.char).toBe('¡');
  expect(wide.get(0, 0)?.width).toBe(2);
  expect(wide.get(1, 0)?.width).toBe(0);
  expect(wide.get(2, 0)?.char).toBe('a');
});

test('ST-6: DrawContext.box centers/clips CJK titles and keeps chrome single-cell under ambiguous-wide', () => {
  const buf = new ScreenBuffer(12, 3, fill);
  drawContext(buf, 'wcwidth').box(0, 0, 12, 3, STYLE, '中文标题');
  expect(buf.get(0, 0)?.char).toBe('┌');
  expect(buf.get(0, 0)?.width).toBe(1);
  expect(buf.get(2, 0)?.char).toBe('中');
  expect(buf.get(2, 0)?.width).toBe(2);
  expect(buf.get(3, 0)?.width).toBe(0);
  expect(buf.get(10, 0)?.char).toBe(' ');
  expect(buf.get(11, 0)?.char).toBe('┐');

  const clipped = new ScreenBuffer(8, 3, fill);
  drawContext(clipped, 'wcwidth').box(0, 0, 8, 3, STYLE, '中文标题');
  expect(clipped.get(4, 0)?.char).toBe('文');
  expect(clipped.get(5, 0)?.width).toBe(0);
  expect(clipped.get(6, 0)?.char).toBe('─');
  expect(clipped.get(7, 0)?.char).toBe('┐');

  const wide = new ScreenBuffer(10, 3, fill, 'ambiguous-wide');
  drawContext(wide, 'ambiguous-wide').box(0, 0, 10, 3, STYLE, '¡');
  expect(wide.get(0, 0)?.char).toBe('┌');
  expect(wide.get(0, 0)?.width).toBe(1);
  expect(wide.get(9, 0)?.char).toBe('┐');
  expect(wide.get(9, 0)?.width).toBe(1);
  expect(wide.get(4, 0)?.char).toBe('¡');
  expect(wide.get(4, 0)?.width).toBe(2);
  expect(wide.get(5, 0)?.width).toBe(0);
});

// ST-8 — RenderRoot caps propagation, setCaps reflow, controls

class MeasureProbe extends View {
  measures = 0;
  constructor(private readonly content: string) {
    super();
  }
  override measure(_available?: Size2D, context?: LayoutMeasureContext): Size2D {
    this.measures += 1;
    return { width: stringWidth(this.content, context?.widthMode ?? 'wcwidth'), height: 1 };
  }
  override draw(ctx: DrawContext): void {
    ctx.text(0, 0, this.content);
  }
}

test('ST-8: RenderRoot.setCaps widthMode change marks a reflow; non-width caps stay recompose-only', () => {
  const probe = new MeasureProbe('¡');
  probe.setLayout({ size: { kind: 'auto' } });
  const root = new Group();
  root.add(probe);
  let scheduled = 0;
  const rr = createRenderRoot({ width: 8, height: 1 }, { caps: caps('wcwidth'), schedule: () => (scheduled += 1) });
  rr.mount(root);
  expect(probe.bounds.width).toBe(1);
  expect(rr.buffer().get(0, 0)?.width).toBe(1);
  const measures = probe.measures;

  rr.setCaps(caps('wcwidth', { colorDepth: 'mono' }));
  expect(scheduled).toBe(0);
  rr.flush();
  expect(probe.bounds.width).toBe(1);
  expect(probe.measures).toBe(measures);

  rr.setCaps(caps('ambiguous-wide'));
  expect(scheduled).toBe(0);
  rr.flush();
  expect(probe.bounds.width).toBe(2);
  expect(probe.measures).toBeGreaterThan(measures);
  expect(rr.buffer().get(0, 0)?.char).toBe('¡');
  expect(rr.buffer().get(0, 0)?.width).toBe(2);
  expect(rr.buffer().get(1, 0)?.width).toBe(0);

  rr.setCaps(caps('wcwidth'));
  rr.flush();
  expect(probe.bounds.width).toBe(1);
});

test('ST-8: RenderRoot composes and wraps text under caps.unicode.widthMode', () => {
  const narrow = createRenderRoot({ width: 2, height: 2 }, { caps: caps('wcwidth') });
  narrow.mount(new Text('¡¡'));
  expect(narrow.buffer().get(0, 0)?.char).toBe('¡');
  expect(narrow.buffer().get(1, 0)?.char).toBe('¡');

  const wide = createRenderRoot({ width: 2, height: 2 }, { caps: caps('ambiguous-wide') });
  wide.mount(new Text('¡¡'));
  expect(wide.buffer().get(0, 0)?.char).toBe('¡');
  expect(wide.buffer().get(0, 0)?.width).toBe(2);
  expect(wide.buffer().get(0, 1)?.char).toBe('¡');
});

test('ST-8: Surface, ProgressBar, ButtonGroup, and StatusItem honor active width mode', () => {
  const surface = new Surface({ size: { x: 4, y: 1 }, caps: caps('ambiguous-wide') });
  surface.getDrawContext().text(0, 0, '¡', STYLE);
  expect(surface.at(0, 0)?.width).toBe(2);
  expect(surface.at(1, 0)?.width).toBe(0);
  surface.resize({ x: 3, y: 1 });
  expect(surface.at(0, 0)?.width).toBe(2);
  expect(Surface.from(['¡'], { caps: caps('ambiguous-wide') }).size.x).toBe(2);
  expect(Surface.from(['¡'], { caps: caps('wcwidth') }).size.x).toBe(1);

  const barNarrow = new ProgressBar({ value: signal(0), label: '¡' });
  const nr = createRenderRoot({ width: 8, height: 1 }, { caps: caps('wcwidth') });
  nr.mount(barNarrow);
  expect(nr.buffer().get(2, 0)?.char).toBe('░');
  const barWide = new ProgressBar({ value: signal(0), label: '¡' });
  const wr = createRenderRoot({ width: 8, height: 1 }, { caps: caps('ambiguous-wide') });
  wr.mount(barWide);
  expect(wr.buffer().get(2, 0)?.char).toBe(' ');
  expect(wr.buffer().get(3, 0)?.char).toBe('░');
  expect(wr.buffer().get(7, 0)?.char).toBe('░');

  expect(measureButtonGroup([new Button('¡')]).buttonWidth).toBe(5);
  expect(measureButtonGroup([new Button('¡')], {}, { widthMode: 'ambiguous-wide' }).buttonWidth).toBe(6);

  const item = statusItem('¡');
  expect(item.measure().width).toBe(3);
  expect(item.measure(undefined, { widthMode: 'ambiguous-wide' }).width).toBe(4);
  const sr = createRenderRoot({ width: 4, height: 1 }, { caps: caps('ambiguous-wide') });
  sr.mount(statusItem('¡'));
  expect(sr.buffer().get(1, 0)?.char).toBe('¡');
  expect(sr.buffer().get(1, 0)?.width).toBe(2);
  expect(sr.buffer().get(2, 0)?.width).toBe(0);
});

test('ST-8: Calendar, frame, GroupBox, and table helpers agree with the active width mode', () => {
  const messages: Record<string, string> = {};
  for (const day of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
    messages[`ui.calendar.weekday.${day}.short3`] = '¡¡¡';
  }
  const i18n = createI18n({ locale: 'en', catalogs: [defineCatalog({ schema: 1, locale: 'en', messages })] });
  const today = { year: 2026, month: 9, day: 3 };
  const cal = new Calendar({ i18n, value: signal(null), today, density: 'comfortable' });
  expect(cal.measure(undefined, { widthMode: 'ambiguous-wide' }).width).toBeGreaterThan(
    cal.measure(undefined, { widthMode: 'wcwidth' }).width,
  );
  const wideCal = createRenderRoot({ width: 50, height: 10 }, { caps: caps('ambiguous-wide') });
  wideCal.mount(new Calendar({ i18n, value: signal(null), today, density: 'comfortable' }));
  expect(wideCal.buffer().get(8, 1)?.char).toBe('¡');
  expect(wideCal.buffer().get(8, 1)?.width).toBe(2);
  const narrowCal = createRenderRoot({ width: 50, height: 10 }, { caps: caps('wcwidth') });
  narrowCal.mount(new Calendar({ i18n, value: signal(null), today, density: 'comfortable' }));
  expect(narrowCal.buffer().get(8, 1)?.char).toBe(' ');

  expect(frameTitleMinimumWidth('¡', false, 'ambiguous-wide')).toBe(frameTitleMinimumWidth('¡') + 1);
  const groupBox = createRenderRoot({ width: 10, height: 3 }, { caps: caps('ambiguous-wide') });
  groupBox.mount(new GroupBox({ title: '¡¡' }));
  expect(groupBox.buffer().get(0, 0)?.char).toBe('┌');
  expect(groupBox.buffer().get(0, 0)?.width).toBe(1);
  expect(groupBox.buffer().get(2, 0)?.char).toBe('¡');
  expect(groupBox.buffer().get(2, 0)?.width).toBe(2);
  expect(groupBox.buffer().get(3, 0)?.width).toBe(0);
  expect(groupBox.buffer().get(9, 0)?.char).toBe('┐');

  expect(alignCell(`a${FAMILY}b`, 3, 'left', (s) => stringWidth(s))).toBe(`a${FAMILY}`);
  expect(alignCell('¡¡', 2, 'left', (s) => stringWidth(s, 'ambiguous-wide'))).toBe('¡');
});

test('ST-13: editor segment helpers and formatLine use cluster boundaries and widthMode', () => {
  const text = `a${FAMILY}e\u0301`;
  expect(nextClusterEnd(text, 1)).toBe(9);
  expect(prevClusterStart(text, 9)).toBe(1);
  expect(isClusterStart(text, 2)).toBe(false);
  expect(isClusterStart(text, 9)).toBe(true);
  const narrow = formatLine(new GapBuffer('¡¡'), 0, 0, 4, null);
  expect(narrow.map((cell) => cell.width)).toEqual([1, 1, 1, 1]);
  expect(formatLine(new GapBuffer('¡¡'), 0, 0, 4, null, 'ambiguous-wide').map((cell) => cell.width)).toEqual([2, 2]);
});
