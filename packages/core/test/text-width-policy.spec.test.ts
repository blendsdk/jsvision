/**
 * Specification tests — explicit text width policy, emoji width semantics, validation, and
 * policy-aware ScreenBuffer behavior. Expectations derive from the requirements/contract only.
 */
import { test, expect } from 'vitest';
import {
  ScreenBuffer,
  charWidth,
  graphemeSegments,
  graphemeWidth,
  nextGraphemeBoundary,
  prevGraphemeBoundary,
  resolveCapabilities,
  resolveTextWidthPolicy,
  stringWidth,
} from '../src/engine/index.js';
import type {
  DeepPartial,
  CapabilityProfile,
  Style,
  TextWidthPolicy,
  WidthMode,
} from '../src/engine/index.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const FAMILY = '👨‍👩‍👧';
const TECH = '👩🏽‍💻';
const HEART = '\u2764\ufe0f';
const FLAG = '🇳🇱';
const KEYCAP = '1\ufe0f\u20e3';

function capsWith(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({ env: {}, platform: 'linux', override }).profile;
}

function buffer(width = 10, height = 2, policy?: WidthMode | TextWidthPolicy): ScreenBuffer {
  return policy === undefined
    ? new ScreenBuffer(width, height, STYLE)
    : new ScreenBuffer(width, height, STYLE, policy);
}

// ---------------------------------------------------------------------------
// ST-1 — policy resolution, defaults, legacy strings, caps structural input
// ---------------------------------------------------------------------------

test('ST-1: policy resolution normalizes defaults, legacy width modes, and invalid fields', () => {
  expect(resolveTextWidthPolicy()).toEqual({ widthMode: 'wcwidth', emoji: 'unknown' });
  expect(resolveTextWidthPolicy('wcwidth')).toEqual({ widthMode: 'wcwidth', emoji: 'unknown' });
  expect(resolveTextWidthPolicy('ambiguous-wide')).toEqual({ widthMode: 'ambiguous-wide', emoji: 'unknown' });
  expect(resolveTextWidthPolicy({ widthMode: 'ambiguous-wide', emoji: 'narrow' })).toEqual({
    widthMode: 'ambiguous-wide',
    emoji: 'narrow',
  });
  expect(resolveTextWidthPolicy({ emoji: 'narrow' })).toEqual({ widthMode: 'wcwidth', emoji: 'narrow' });
  expect(resolveTextWidthPolicy({ widthMode: 'bogus', emoji: 'bogus' } as never)).toEqual({
    widthMode: 'wcwidth',
    emoji: 'unknown',
  });
  expect(resolveTextWidthPolicy(null as never)).toEqual({ widthMode: 'wcwidth', emoji: 'unknown' });
  expect(resolveTextWidthPolicy(7 as never)).toEqual({ widthMode: 'wcwidth', emoji: 'unknown' });

  const caps = capsWith({ unicode: { utf8: true, widthMode: 'ambiguous-wide', emoji: 'narrow' } });
  expect(resolveTextWidthPolicy(caps.unicode)).toEqual({ widthMode: 'ambiguous-wide', emoji: 'narrow' });
});

// ---------------------------------------------------------------------------
// ST-2 — narrow/wide/unknown emoji width table and preserved non-emoji rules
// ---------------------------------------------------------------------------

test('ST-2: narrow emoji measures emoji-presentation clusters as 1 and keeps CJK/ambiguous rules', () => {
  const narrow: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'narrow' };
  for (const cluster of ['😀', FAMILY, TECH, HEART, FLAG, KEYCAP]) {
    expect(stringWidth(cluster, narrow), cluster).toBe(1);
    expect(graphemeWidth(cluster, narrow), cluster).toBe(1);
  }
  expect(stringWidth('界', narrow)).toBe(2);
  expect(stringWidth(`a${FAMILY}b`, narrow)).toBe(3);
  expect(stringWidth('¡', narrow)).toBe(1);
  expect(stringWidth('¡', { widthMode: 'ambiguous-wide', emoji: 'narrow' })).toBe(2);
  expect(stringWidth('e\u0301', narrow)).toBe(1);
  expect(stringWidth('\u0301', narrow)).toBe(0);
  expect(stringWidth('\x1b', narrow)).toBe(0);
});

test('ST-2: wide and unknown emoji preserve the legacy width-2 emoji behavior', () => {
  for (const emoji of ['wide', 'unknown'] as const) {
    const policy: TextWidthPolicy = { widthMode: 'wcwidth', emoji };
    for (const cluster of ['😀', FAMILY, TECH, HEART, FLAG, KEYCAP]) {
      expect(stringWidth(cluster, policy), `${emoji}:${cluster}`).toBe(2);
      expect(graphemeWidth(cluster, policy), `${emoji}:${cluster}`).toBe(2);
    }
    expect(stringWidth('界', policy)).toBe(2);
    expect(stringWidth('¡', policy)).toBe(1);
    expect(stringWidth(`a${FAMILY}b`, policy)).toBe(4);
  }
  // Legacy/default calls equal unknown behavior.
  for (const cluster of ['😀', FAMILY, HEART, FLAG]) {
    expect(stringWidth(cluster)).toBe(2);
    expect(stringWidth(cluster, 'wcwidth')).toBe(2);
    expect(stringWidth(cluster, 'ambiguous-wide')).toBe(2);
  }
});

// ---------------------------------------------------------------------------
// ST-3 — charWidth with policy and legacy compatibility
// ---------------------------------------------------------------------------

test('ST-3: charWidth honors narrow emoji presentation/modifiers while preserving other widths', () => {
  const narrow: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'narrow' };
  expect(charWidth(0x1f600, narrow)).toBe(1); // 😀 Emoji_Presentation
  expect(charWidth(0x1f3fb, narrow)).toBe(1); // emoji modifier
  expect(charWidth(0x1f1f3, narrow)).toBe(1); // regional indicator N
  expect(charWidth(0x1f600, { emoji: 'wide' })).toBe(2);
  expect(charWidth(0x1f600, { emoji: 'unknown' })).toBe(2);
  expect(charWidth(0x4e00, narrow)).toBe(2); // 一 CJK
  expect(charWidth(0x00a1, narrow)).toBe(1);
  expect(charWidth(0x00a1, { widthMode: 'ambiguous-wide', emoji: 'narrow' })).toBe(2);
  expect(charWidth(0x0301, narrow)).toBe(0);
  expect(charWidth(0x1b, narrow)).toBe(0);
  // Legacy behavior unchanged.
  expect(charWidth(0x1f600)).toBe(2);
  expect(charWidth(0x00a1, 'ambiguous-wide')).toBe(2);
});

// ---------------------------------------------------------------------------
// ST-4 — ScreenBuffer policy constructor/setter/overrides/fill/box/clone/copyFrom
// ---------------------------------------------------------------------------

test('ST-4: ScreenBuffer constructor and setTextWidthPolicy drive narrow/wide emoji cells', () => {
  const narrow = buffer(6, 2, { emoji: 'narrow' });
  expect(narrow.text(0, 0, `😀a`, STYLE)).toBe(2);
  expect(narrow.get(0, 0)?.char).toBe('😀');
  expect(narrow.get(0, 0)?.width).toBe(1);
  expect(narrow.get(1, 0)?.char).toBe('a');
  expect(narrow.get(1, 0)?.width).toBe(1);

  const wide = buffer(6, 2, { emoji: 'wide' });
  expect(wide.text(0, 0, `😀a`, STYLE)).toBe(3);
  expect(wide.get(0, 0)?.width).toBe(2);
  expect(wide.get(1, 0)?.width).toBe(0);
  expect(wide.get(2, 0)?.char).toBe('a');

  const legacy = buffer(6, 2, 'ambiguous-wide');
  legacy.setWidthMode('wcwidth');
  legacy.set(0, 0, '¡', STYLE);
  expect(legacy.get(0, 0)?.width).toBe(1);

  narrow.setWidthMode('ambiguous-wide');
  narrow.set(2, 0, '¡', STYLE);
  expect(narrow.get(2, 0)?.width).toBe(2);
  narrow.set(4, 0, '😀', STYLE);
  expect(narrow.get(4, 0)?.width).toBe(1); // width-mode change preserved emoji policy

  wide.setTextWidthPolicy({ emoji: 'narrow' });
  wide.text(0, 1, FAMILY, STYLE);
  expect(wide.get(0, 1)?.width).toBe(1);
});

test('ST-4: per-call policy overrides, fillRect, box titles, clone, and copyFrom semantics', () => {
  const buf = buffer(8, 2, { emoji: 'wide' });
  buf.set(0, 0, '😀', STYLE, { emoji: 'narrow' });
  expect(buf.get(0, 0)?.width).toBe(1);
  buf.text(0, 1, '😀', STYLE, { emoji: 'narrow' });
  expect(buf.get(0, 1)?.width).toBe(1);

  const fill = buffer(4, 1, { emoji: 'narrow' });
  fill.fillRect(0, 0, 2, 1, '😀', STYLE);
  expect(fill.get(0, 0)?.width).toBe(1);
  expect(fill.get(1, 0)?.width).toBe(1);

  const box = buffer(10, 3, { emoji: 'narrow' });
  box.box(0, 0, 10, 3, STYLE, 'single', '😀');
  expect(box.get(4, 0)?.char).toBe('😀');
  expect(box.get(4, 0)?.width).toBe(1);
  expect(box.get(0, 0)?.width).toBe(1); // chrome stays single-cell
});

test('ST-4: clone preserves narrow policy; copyFrom leaves target policy unchanged', () => {
  const narrow = buffer(6, 1, { emoji: 'narrow' });
  narrow.set(0, 0, '😀', STYLE);
  const clone = narrow.clone();
  clone.set(2, 0, '😀', STYLE);
  expect(clone.get(2, 0)?.width).toBe(1);

  const target = buffer(6, 1, { emoji: 'wide' });
  target.copyFrom(narrow);
  expect(target.get(0, 0)?.char).toBe('😀');
  target.set(3, 0, '😀', STYLE);
  expect(target.get(3, 0)?.width).toBe(2); // target policy unchanged
});

// ---------------------------------------------------------------------------
// ST-5 — validation, mutation safety, hostile inputs
// ---------------------------------------------------------------------------

test('ST-5: non-string text fails fast before segmentation and cache access', () => {
  expect(() => stringWidth(42 as never)).toThrow(TypeError);
  expect(() => graphemeWidth(null as never)).toThrow(TypeError);
  expect(() => [...graphemeSegments(undefined as never)]).toThrow(TypeError);
  expect(() => nextGraphemeBoundary({} as never, 0)).toThrow(TypeError);
  expect(() => prevGraphemeBoundary([] as never, 0)).toThrow(TypeError);
});

test('ST-5: policy mutation does not poison cached results and hostile strings stay bounded', () => {
  const policy: TextWidthPolicy = { widthMode: 'wcwidth', emoji: 'narrow' };
  expect(stringWidth(FAMILY, policy)).toBe(1);
  (policy as { emoji: string }).emoji = 'wide';
  expect(stringWidth(FAMILY, policy)).toBe(2);
  expect(stringWidth(FAMILY, { emoji: 'narrow' })).toBe(1);

  const hostile = `a\ud83d${FAMILY}\u0301b\x1b`;
  expect(stringWidth(hostile, { emoji: 'narrow' })).toBe(
    stringWidth(hostile, { emoji: 'narrow' }),
  );
  expect(Number.isFinite(stringWidth(hostile, { emoji: 'narrow' }))).toBe(true);
  expect(stringWidth('a\ud83db', { emoji: 'narrow' })).toBe(3);
  expect(stringWidth('a\u0301', { emoji: 'narrow' })).toBe(1);
});
