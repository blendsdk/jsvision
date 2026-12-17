/**
 * Specification tests — UI policy-aware measurement helpers, layout context propagation, and
 * RenderRoot caps/reflow behavior for narrow/wide/unknown emoji policies.
 */
import { test, expect, vi } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, EmojiWidthMode, WidthMode } from '@jsvision/core';
import { createI18n, defineCatalog } from '@jsvision/i18n';
import {
  Button,
  Calendar,
  Group,
  Switch,
  Text,
  View,
  createRenderRoot,
  layout,
  measureButtonGroup,
  signal,
  statusItem,
  stringWidth,
  wrapText,
} from '../src/index.js';
import type { DrawContext, LayoutBox, LayoutMeasureContext, Size2D } from '../src/index.js';
import { clipCellText, glyphWidth } from '../src/controls/measure.js';

const STYLE = { fg: 'default', bg: 'default' } as const;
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

// ST-6 (UI part) — repeated non-ASCII UI measurement reuses segmentation
test('ST-6 UI: repeated stringWidth/measurement calls reuse segmentation for identical text', () => {
  const label = 'ui-cache-单😀-policy-212';
  const spy = vi.spyOn(Intl.Segmenter.prototype, 'segment');
  const before = spy.mock.calls.length;
  expect(stringWidth(label)).toBe(24);
  const afterFirst = spy.mock.calls.length;
  expect(afterFirst).toBe(before + 1);
  expect(stringWidth(label)).toBe(24);
  expect(stringWidth(label, { emoji: 'narrow' })).toBe(23);
  expect(spy.mock.calls.length).toBe(afterFirst);
  spy.mockRestore();
});

// ST-8 — UI helper policy objects and legacy width-mode strings
test('ST-8: UI width helpers honor narrow/wide/unknown policies and legacy width modes', () => {
  expect(stringWidth(FAMILY)).toBe(2);
  expect(stringWidth(FAMILY, { emoji: 'narrow' })).toBe(1);
  expect(stringWidth(FAMILY, { emoji: 'wide' })).toBe(2);
  expect(stringWidth(FAMILY, { emoji: 'unknown' })).toBe(2);
  expect(stringWidth('¡', 'ambiguous-wide')).toBe(2);
  expect(glyphWidth('😀', { emoji: 'narrow' })).toBe(1);
  expect(glyphWidth('😀', { emoji: 'wide' })).toBe(2);

  expect(clipCellText('😀😀', 1, { emoji: 'narrow' })).toBe('😀');
  expect(clipCellText('😀😀', 2, { emoji: 'wide' })).toBe('😀');
  expect(clipCellText('a😀b', 2, { emoji: 'narrow' })).toBe('a😀');
  expect(wrapText('😀😀', 2, { emoji: 'narrow' })).toEqual(['😀😀']);
  expect(wrapText('😀😀', 3, { emoji: 'wide' })).toEqual(['😀', '😀']);
  expect(wrapText('日本語', 4)).toEqual(['日本', '語']);
});

// ST-9 — layout context and representative measures
test('ST-9: layout threads optional emoji through measure contexts and defaults missing emoji to unknown', () => {
  const seen: Array<LayoutMeasureContext | undefined> = [];
  const auto: LayoutBox = {
    props: { size: { kind: 'auto' } },
    children: [],
    measure: (_available, context) => {
      seen.push(context);
      return { width: stringWidth('😀', context), height: 1 };
    },
  };
  const root: LayoutBox = { props: { direction: 'row' }, children: [auto] };
  expect(layout(root, { width: 8, height: 1 }, { widthMode: 'wcwidth', emoji: 'narrow' }).get(auto)?.width).toBe(1);
  expect(layout(root, { width: 8, height: 1 }, { widthMode: 'wcwidth' }).get(auto)?.width).toBe(2);
  expect(seen[0]).toMatchObject({ widthMode: 'wcwidth', emoji: 'narrow' });
  expect(seen[1]).toMatchObject({ widthMode: 'wcwidth', emoji: 'unknown' });
});

test('ST-9: Text, Button, Switch, StatusItem, ButtonGroup, and Calendar measures honor emoji policy', () => {
  const narrow = { widthMode: 'wcwidth', emoji: 'narrow' } as const;
  const wide = { widthMode: 'wcwidth', emoji: 'wide' } as const;

  expect(new Text(`a${FAMILY}b`).measure(undefined, narrow).width).toBe(3);
  expect(new Text(`a${FAMILY}b`).measure(undefined, wide).width).toBe(4);
  expect(new Button(FAMILY).measure(undefined, narrow).width).toBe(5);
  expect(new Button(FAMILY).measure(undefined, wide).width).toBe(6);
  expect(measureButtonGroup([new Button(FAMILY)], {}, narrow).buttonWidth).toBe(5);
  expect(measureButtonGroup([new Button(FAMILY)], {}, wide).buttonWidth).toBe(6);
  expect(new Switch({ value: signal(false), label: FAMILY }).measure(undefined, narrow).width).toBe(
    new Switch({ value: signal(false), label: FAMILY }).measure(undefined, wide).width - 1,
  );
  expect(statusItem(FAMILY).measure(undefined, narrow).width).toBe(3);
  expect(statusItem(FAMILY).measure(undefined, wide).width).toBe(4);

  const messages: Record<string, string> = {};
  for (const day of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
    messages[`ui.calendar.weekday.${day}.short3`] = '😀😀';
  }
  const i18n = createI18n({ locale: 'en', catalogs: [defineCatalog({ schema: 1, locale: 'en', messages })] });
  const cal = new Calendar({ i18n, value: signal(null), today: { year: 2026, month: 9, day: 3 } });
  expect(cal.measure(undefined, narrow).width).toBeLessThan(cal.measure(undefined, wide).width);
});

// ST-11 — RenderRoot setCaps reflow and buffer policy updates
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

test('ST-11: setCaps emoji change updates buffer policy, schedules nothing, and reflows on flush', () => {
  const probe = new MeasureProbe(FAMILY);
  const root = new Group();
  root.add(probe);
  let scheduled = 0;
  const rr = createRenderRoot({ width: 6, height: 1 }, { caps: caps('wide'), schedule: () => (scheduled += 1) });
  rr.mount(root);
  expect(probe.bounds.width).toBe(2);
  expect(rr.buffer().get(0, 0)?.width).toBe(2);
  const measures = probe.measures;

  rr.setCaps(caps('narrow'));
  expect(scheduled).toBe(0);
  // Existing buffer policy updates immediately for direct writes after setCaps.
  rr.buffer().set(4, 0, '😀', STYLE);
  expect(rr.buffer().get(4, 0)?.width).toBe(1);
  rr.flush();
  expect(probe.bounds.width).toBe(1);
  expect(probe.measures).toBeGreaterThan(measures);
  expect(rr.buffer().get(0, 0)?.char).toBe(FAMILY);
  expect(rr.buffer().get(0, 0)?.width).toBe(1);

  const afterEmoji = probe.measures;
  const mono = resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { colorDepth: 'mono', unicode: { utf8: true, widthMode: 'wcwidth', emoji: 'narrow' } },
  }).profile;
  rr.setCaps(mono);
  expect(scheduled).toBe(0);
  rr.flush();
  expect(probe.measures).toBe(afterEmoji); // unrelated caps change stays recompose-only
});

test('ST-11: widthMode change still reflows while legacy caps remain compatible', () => {
  const probe = new MeasureProbe('¡');
  const root = new Group();
  root.add(probe);
  const rr = createRenderRoot({ width: 4, height: 1 }, { caps: caps('unknown', 'wcwidth'), schedule: () => {} });
  rr.mount(root);
  expect(probe.bounds.width).toBe(1);
  rr.setCaps(caps('unknown', 'ambiguous-wide'));
  rr.flush();
  expect(probe.bounds.width).toBe(2);
  expect(rr.buffer().get(0, 0)?.width).toBe(2);
});
