/**
 * Implementation tests — UI cache reuse through helpers, setCaps edge semantics, policy-keyed
 * calendar/grid geometry, Input/editor narrow policy math, Surface policy persistence, and hostile
 * text handling.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, EmojiWidthMode, Style, WidthMode } from '@jsvision/core';
import { createI18n, defineCatalog } from '@jsvision/i18n';
import {
  Button,
  Calendar,
  Editor,
  GridRows,
  Group,
  Input,
  Surface,
  Text,
  View,
  createRenderRoot,
  signal,
  stringWidth,
  wrapText,
} from '../src/index.js';
import type { DrawContext, GridRowsConfig, LayoutMeasureContext, Size2D } from '../src/index.js';
import { canScrollRight, displayScrollStops, displayedPos, glyphAt } from '../src/controls/input-render.js';
import { mousePos } from '../src/controls/input-selection.js';
import { charPos, charPtr } from '../src/editor/buffer/navigate.js';
import { GapBuffer } from '../src/editor/buffer/index.js';
import { metricsFor } from '../src/date/calendar-metrics.js';
import { frameworkDialogGeometry } from '../src/dialog/message-box.js';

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

class MeasureProbe extends View {
  measures = 0;
  constructor(private readonly content: string) {
    super();
    this.setLayout({ size: { kind: 'auto' } });
  }
  override measure(_available?: Size2D, context?: LayoutMeasureContext): Size2D {
    this.measures += 1;
    return { width: stringWidth(this.content, context), height: 1 };
  }
  override draw(ctx: DrawContext): void {
    ctx.text(0, 0, this.content);
  }
}

describe('UI policy cache reuse and caps edges', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('UI stringWidth, Text.measure, and wrapText reuse segmentation/measurement for repeated text', () => {
    const label = 'ui-impl-cache-2026-单😀-x';
    const spy = vi.spyOn(Intl.Segmenter.prototype, 'segment');
    const start = spy.mock.calls.length;
    const width = stringWidth(label);
    expect(spy.mock.calls.length).toBe(start + 1);
    expect(stringWidth(label)).toBe(width);
    expect(new Text(label).measure().width).toBe(width);
    expect(new Text(label).measure(undefined, { widthMode: 'wcwidth', emoji: 'narrow' }).width).toBe(width - 1);
    expect(wrapText(label, 40).join('')).toBe(label);
    expect(spy.mock.calls.length).toBe(start + 1);
  });

  test('setCaps equal profiles are no-ops; measurement changes reflow non-scheduling; unrelated caps stay recompose', () => {
    const probe = new MeasureProbe(FAMILY);
    const root = new Group();
    root.add(probe);
    let scheduled = 0;
    const rr = createRenderRoot({ width: 4, height: 1 }, { caps: caps('wide'), schedule: () => (scheduled += 1) });
    rr.mount(root);
    const initialMeasures = probe.measures;
    expect(probe.bounds.width).toBe(2);

    rr.setCaps(caps('wide'));
    expect(scheduled).toBe(0);
    expect(probe.measures).toBe(initialMeasures);

    rr.setCaps(caps('narrow'));
    expect(scheduled).toBe(0);
    rr.flush();
    expect(probe.measures).toBeGreaterThan(initialMeasures);
    expect(probe.bounds.width).toBe(1);
    expect(rr.buffer().get(0, 0)?.width).toBe(1);

    const afterNarrow = probe.measures;
    rr.setCaps(
      resolveCapabilities({
        env: {},
        platform: 'linux',
        override: {
          colorDepth: 'mono',
          unicode: { utf8: true, widthMode: 'wcwidth', emoji: 'narrow' },
          glyphs: { boxDrawing: true, halfBlocks: true },
        },
      }).profile,
    );
    expect(scheduled).toBe(0);
    rr.flush();
    expect(probe.measures).toBe(afterNarrow);

    // Width-mode change still triggers measurement + reflow.
    rr.setCaps(caps('narrow', 'ambiguous-wide'));
    rr.flush();
    expect(probe.measures).toBeGreaterThan(afterNarrow);
    rr.buffer().set(2, 0, '¡', STYLE);
    expect(rr.buffer().get(2, 0)?.width).toBe(2);
  });

  test('Calendar caches metrics per normalized policy without colliding narrow/wide/width-mode keys', () => {
    const weekdayNames = {
      short2: ['😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀'],
      short3: ['😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀', '😀😀'],
    };
    const months = ['¡'.repeat(10)];
    const base = metricsFor('comfortable', false, 'Today', months, weekdayNames, { emoji: 'narrow' });
    expect(metricsFor('comfortable', false, 'Today', months, weekdayNames, { emoji: 'narrow' })).toEqual(base);
    const wide = metricsFor('comfortable', false, 'Today', months, weekdayNames, { emoji: 'wide' });
    const ambiguousNarrow = metricsFor('comfortable', false, 'Today', months, weekdayNames, {
      widthMode: 'ambiguous-wide',
      emoji: 'narrow',
    });
    expect(wide.width).toBeGreaterThan(base.width);
    expect(ambiguousNarrow.width).toBeGreaterThan(base.width);

    const messages: Record<string, string> = {};
    for (const day of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
      messages[`ui.calendar.weekday.${day}.short3`] = '😀😀';
    }
    const i18n = createI18n({ locale: 'en', catalogs: [defineCatalog({ schema: 1, locale: 'en', messages })] });
    const cal = new Calendar({ i18n, value: signal(null), today: { year: 2026, month: 9, day: 3 } });
    const first = cal.measure(undefined, { widthMode: 'wcwidth', emoji: 'narrow' });
    expect(cal.measure(undefined, { widthMode: 'wcwidth', emoji: 'narrow' })).toEqual(first);
    expect(cal.measure(undefined, { widthMode: 'wcwidth', emoji: 'wide' }).width).toBeGreaterThan(first.width);
  });

  test('GridRows receives normalized policy and updates when RenderRoot caps change', () => {
    const seen: unknown[] = [];
    const cfg: GridRowsConfig<{ v: string }> = {
      display: () => [{ v: '😀😀' }],
      columns: [{ title: 'E', accessor: (r) => r.v, width: 'auto' }],
      autoWidths: (widthMode, policy) => {
        const resolved = policy ?? widthMode ?? 'wcwidth';
        seen.push(resolved);
        return [stringWidth('😀😀', resolved)];
      },
      indent: signal(0),
      focused: signal(0),
      selected: signal(-1),
      zebra: false,
    };
    const rr = createRenderRoot({ width: 8, height: 1 }, { caps: caps('narrow') });
    rr.mount(new GridRows(cfg));
    expect(seen.at(-1)).toMatchObject({ widthMode: 'wcwidth', emoji: 'narrow' });
    expect(rr.buffer().get(0, 0)?.width).toBe(1);

    rr.setCaps(caps('wide'));
    rr.flush();
    expect(seen.at(-1)).toMatchObject({ widthMode: 'wcwidth', emoji: 'wide' });
    expect(rr.buffer().get(0, 0)?.width).toBe(2);
  });
});

describe('Input/editor/Surface policy edges', () => {
  test('Input display/caret/mouse/scroll helpers honor narrow and wide emoji policies', () => {
    expect(displayedPos('😀a', 2, { emoji: 'narrow' })).toBe(1);
    expect(displayedPos('😀a', 2, { emoji: 'wide' })).toBe(2);
    expect(displayScrollStops('😀a', { emoji: 'narrow' })).toEqual([0, 1, 2]);
    expect(displayScrollStops('😀a', { emoji: 'wide' })).toEqual([0, 2, 3]);
    expect(glyphAt(2, '😀a', 5, 0, { emoji: 'narrow' })).toBe('a');
    expect(glyphAt(2, '😀a', 5, 0, { emoji: 'wide' })).toBe('');
    expect(canScrollRight('😀a', 4, 0, { emoji: 'narrow' })).toBe(false);
    expect(canScrollRight('😀a', 4, 0, { emoji: 'wide' })).toBe(true);
    expect(mousePos(2, 0, '😀a', { emoji: 'narrow' })).toBe(2);
    expect(mousePos(2, 0, '😀a', { emoji: 'wide' })).toBe(0);

    const input = new Input({ value: signal('😀a') });
    const wideRoot = createRenderRoot({ width: 6, height: 1 }, { caps: caps('wide') });
    wideRoot.mount(input);
    expect(wideRoot.buffer().get(1, 0)?.width).toBe(2);
    expect(wideRoot.buffer().get(2, 0)?.width).toBe(0);
    expect(wideRoot.buffer().get(3, 0)?.char).toBe('a');
  });

  test('editor charPos/charPtr honor narrow and wide emoji policies', () => {
    const narrow = { emoji: 'narrow' } as const;
    const wide = { emoji: 'wide' } as const;
    expect(charPos(new GapBuffer('😀a'), 0, 2, narrow)).toBe(1);
    expect(charPos(new GapBuffer('😀a'), 0, 2, wide)).toBe(2);
    expect(charPos(new GapBuffer('😀a'), 0, 3, narrow)).toBe(2);
    expect(charPtr(new GapBuffer('😀a'), 0, 1, narrow)).toBe(2);
    expect(charPtr(new GapBuffer('😀a'), 0, 1, wide)).toBe(0);
  });

  test('Surface resize and snapshot keep narrow emoji policy; hostile text stays bounded', () => {
    const surface = new Surface({ size: { x: 3, y: 1 }, caps: caps('narrow') });
    surface.getDrawContext().text(0, 0, '😀a', STYLE);
    expect(surface.at(0, 0)?.width).toBe(1);
    surface.resize({ x: 5, y: 1 });
    expect(surface.at(0, 0)?.width).toBe(1);
    const snapshot = surface.snapshot();
    snapshot.set(3, 0, '😀', STYLE);
    expect(snapshot.get(3, 0)?.width).toBe(1); // clone preserved the narrow policy

    const hostile = `a\ud83d${FAMILY}\u0301b\x1b`;
    expect(Number.isFinite(stringWidth(hostile, { emoji: 'narrow' }))).toBe(true);
    const rr = createRenderRoot({ width: 4, height: 1 }, { caps: caps('narrow') });
    rr.mount(new Text(hostile));
    expect(
      rr
        .buffer()
        .rows()[0]
        .some((cell) => cell.char.includes('\x1b')),
    ).toBe(false);
  });

  test('frameworkDialogGeometry reads the host textWidthPolicy for emoji button sizing', () => {
    const desktop = {
      bounds: { x: 0, y: 0, width: 80, height: 24 },
      addWindow: () => undefined,
      removeWindow: () => undefined,
    };
    const host = (emoji: EmojiWidthMode) => ({
      i18n: createI18n(),
      loop: { execView: () => Promise.reject(new Error('geometry only')) },
      desktop,
      textWidthPolicy: { widthMode: 'wcwidth' as const, emoji },
    });
    const label = '😀'.repeat(8);
    const narrow = frameworkDialogGeometry(host('narrow'), { width: 10, height: 6 }, [1], [new Button(label)]);
    const wide = frameworkDialogGeometry(host('wide'), { width: 10, height: 6 }, [1], [new Button(label)]);
    expect(narrow.width).toBe(18);
    expect(wide.width).toBe(26);
  });

  test('editor policy change recomputes caret column from the cursor line, not the scroll anchor', () => {
    const editor = new Editor();
    const indicator = { setValue: vi.fn() };
    editor.attachGadgets(undefined, undefined, indicator);
    const rr = createRenderRoot({ width: 10, height: 2 }, { caps: caps('wide'), schedule: () => {} });
    rr.mount(editor);
    editor.setText('top line\n😀abc');
    editor.execute('lineDown');
    editor.execute('charRight');
    expect(editor.curX).toBe(2);
    rr.setCaps(caps('narrow'));
    rr.flush();
    expect(editor.curX).toBe(1);
    expect(editor.curPos()).toEqual({ line: 2, col: 2 });
    expect(indicator.setValue).toHaveBeenLastCalledWith({ line: 2, col: 2 }, false);
  });
});
