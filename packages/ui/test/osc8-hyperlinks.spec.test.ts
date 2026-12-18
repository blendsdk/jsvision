/**
 * Specification tests — UI, masked replay, RenderRoot, and Surface OSC 8 link behavior.
 *
 * Immutable oracle: expectations derive from the issue contract and the plan's UI specification,
 * never from implementation details.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, defaultTheme, resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial, Style } from '@jsvision/core';
import { Group, View, createRenderRoot } from '../src/view/index.js';
import type { DrawContext } from '../src/view/index.js';
import { makeDrawContext, makeMaskedDrawContext } from '../src/view/draw-context.js';
import type { WriteMask } from '../src/view/draw-context.js';
import { Surface } from '../src/surface/surface.js';

const BASE: Style = { fg: 'default', bg: 'default' };
const URL_A = 'https://example.com/docs';
const URL_B = 'https://example.org/other';
const OPEN_A = `\x1b]8;;${URL_A}\x1b\\`;
const OPEN_B = `\x1b]8;;${URL_B}\x1b\\`;
const CLOSE = '\x1b]8;;\x1b\\';

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { unicode: { utf8: true }, colorDepth: 'truecolor', ...override },
  }).profile;
}
function linkedCaps(enabled = true): CapabilityProfile {
  return caps({ osc: { hyperlink8: enabled } });
}
function dotted(w: number, h: number): ScreenBuffer {
  return new ScreenBuffer(w, h, { fg: 'default', bg: 'default', char: '.' });
}
function rect(w: number, h: number) {
  return { x: 0, y: 0, width: w, height: h };
}
function count(haystack: string, needle: string): number {
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    n += 1;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return n;
}

class LinkedView extends View {
  label = 'Link';
  link: string | undefined = URL_A;

  draw(ctx: DrawContext): void {
    ctx.fill(' ', ctx.color('window'));
    const style = { ...ctx.color('staticText'), ...(this.link === undefined ? {} : { link: this.link }) };
    ctx.text(0, 0, this.label, style);
  }
}

// ST-8 — DrawContext linked writes, clipping, wide sharing, fill/box
test('ST-8: DrawContext applies sanitized links to text/fill/box and keeps layout/clipping', () => {
  const buf = dotted(10, 2);
  const ctx = makeDrawContext(buf, rect(10, 2), rect(10, 2), defaultTheme, linkedCaps());
  ctx.text(0, 0, 'Docs', { ...BASE, link: `  ${URL_A}  ` });
  for (let x = 0; x < 4; x += 1) expect(buf.get(x, 0)?.link).toBe(URL_A);
  expect(buf.get(4, 0)?.link).toBeUndefined();

  ctx.fillRect(5, 0, 2, 1, '#', { ...BASE, link: URL_B });
  expect(buf.get(5, 0)).toMatchObject({ char: '#', link: URL_B });
  expect(buf.get(6, 0)).toMatchObject({ char: '#', link: URL_B });

  ctx.text(0, 1, '界', { ...BASE, link: URL_B });
  expect(buf.get(0, 1)).toMatchObject({ char: '界', width: 2, link: URL_B });
  expect(buf.get(1, 1)).toMatchObject({ char: '', width: 0, link: URL_B });

  ctx.box(7, 0, 3, 2, { ...BASE, link: URL_A });
  expect(buf.get(7, 0)).toMatchObject({ char: '┌', link: URL_A });
  expect(buf.get(8, 1)).toMatchObject({ link: URL_A });

  // Wide glyph straddling the clip edge is dropped whole, with no link written.
  const clipBuf = dotted(6, 1);
  const clip = { x: 0, y: 0, width: 3, height: 1 };
  const clipped = makeDrawContext(clipBuf, rect(6, 1), clip, defaultTheme, linkedCaps());
  clipped.text(2, 0, '界', { ...BASE, link: URL_B });
  expect(clipBuf.get(2, 0)?.char).toBe('.');
  expect(clipBuf.get(2, 0)?.link).toBeUndefined();
  expect(clipBuf.get(3, 0)?.char).toBe('.');
});

// ST-8 — masked replay link writes and clears
test('ST-8: masked draws write links inside the mask, clear them on plain writes, and repair orphans', () => {
  const buf = dotted(6, 1);
  buf.text(0, 0, 'ABCDEF', { ...BASE, link: URL_A });
  const mask: WriteMask = [{ x: 2, y: 0, width: 2, height: 1 }];
  const masked = makeMaskedDrawContext(buf, rect(6, 1), rect(6, 1), defaultTheme, linkedCaps(), false, mask);
  masked.text(2, 0, 'PQ', { ...BASE, link: URL_B });
  expect(buf.get(0, 0)?.link).toBe(URL_A);
  expect(buf.get(1, 0)?.link).toBe(URL_A);
  expect(buf.get(2, 0)).toMatchObject({ char: 'P', link: URL_B });
  expect(buf.get(3, 0)).toMatchObject({ char: 'Q', link: URL_B });

  masked.text(2, 0, 'R', BASE); // plain masked write clears the link at cell 2
  expect(buf.get(2, 0)).toMatchObject({ char: 'R' });
  expect(buf.get(2, 0)?.link).toBeUndefined();
  expect(buf.get(3, 0)?.link).toBe(URL_B);

  const wide = new ScreenBuffer(4, 1, BASE);
  wide.text(0, 0, '界', { ...BASE, link: URL_A });
  const wideMask: WriteMask = [{ x: 0, y: 0, width: 2, height: 1 }];
  const wideCtx = makeMaskedDrawContext(wide, rect(4, 1), rect(4, 1), defaultTheme, linkedCaps(), false, wideMask);
  wideCtx.text(1, 0, 'x', BASE); // overwrites continuation → blanks lead and clears its link
  expect(wide.get(0, 0)).toMatchObject({ char: ' ', width: 1 });
  expect(wide.get(0, 0)?.link).toBeUndefined();
  expect(wide.get(1, 0)?.link).toBeUndefined();
});

// ST-8 / ST-9 — RenderRoot emits gated OSC 8 and keeps links through dirty replay/caps changes
test('ST-8: RenderRoot emits OSC 8 only under supported caps and preserves links on dirty replay', () => {
  const view = new LinkedView();
  view.setLayout({ position: 'absolute', rect: { x: 1, y: 0, width: 8, height: 1 } });
  const root = new Group();
  root.add(view);
  const rr = createRenderRoot({ width: 10, height: 1 }, { caps: linkedCaps(true), schedule: () => {} });
  rr.mount(root);
  expect(rr.buffer().get(1, 0)?.link).toBe(URL_A);
  const first = rr.serialize();
  expect(first).toContain(OPEN_A);
  expect(first).toContain(CLOSE);

  view.link = URL_B;
  view.invalidate();
  rr.flush();
  expect(rr.buffer().get(1, 0)?.link).toBe(URL_B);
  const changed = rr.serialize();
  expect(changed).toContain(OPEN_B);

  view.link = undefined;
  view.invalidate();
  rr.flush();
  expect(rr.buffer().get(1, 0)?.link).toBeUndefined();
  const plain = rr.serialize();
  expect(plain.includes('\x1b]8')).toBe(false);

  view.link = URL_A;
  view.invalidate();
  rr.flush();
  rr.setCaps(linkedCaps(false));
  const unsupported = rr.serialize();
  expect(unsupported.includes('\x1b]8')).toBe(false);
  expect(rr.buffer().get(1, 0)?.char).toBe('L');
  rr.setCaps(linkedCaps(true));
  expect(rr.serialize()).toContain(OPEN_A);
});

// ST-10 — Surface preserves/exposes link metadata across writes, resize, clears, and frozen reads
test('ST-10: Surface exposes, preserves, and clears links through at/set/draw-context/resize', () => {
  const s = new Surface({ size: { x: 12, y: 3 } });
  const v0 = s.version();
  const ctx = s.getDrawContext();
  ctx.text(0, 0, 'Link', { fg: 'brightBlue', bg: 'default', link: ` ${URL_A} ` });
  expect(s.version()).toBeGreaterThan(v0);
  expect(s.at(0, 0)?.link).toBe(URL_A);
  expect(s.at(3, 0)?.link).toBe(URL_A);
  expect(Object.isFrozen(s.at(0, 0))).toBe(true);

  s.set(1, 0, 'x', { fg: 'brightBlue', bg: 'default', link: URL_B });
  expect(s.at(1, 0)?.link).toBe(URL_B);

  s.getDrawContext().text(0, 1, '界', { fg: 'default', bg: 'default', link: URL_A });
  s.resize({ x: 14, y: 4 });
  expect(s.at(0, 0)?.link).toBe(URL_A);
  expect(s.at(1, 0)?.link).toBe(URL_B);
  expect(s.at(0, 1)).toMatchObject({ char: '界', width: 2, link: URL_A });
  expect(s.at(1, 1)).toMatchObject({ char: '', width: 0, link: URL_A });

  s.clear();
  expect(s.at(0, 0)).toMatchObject({ char: ' ' });
  expect(s.at(0, 0)?.link).toBeUndefined();
});

// ST-11 — hostile link values never inject terminal controls through UI paths
test('ST-11: hostile DrawContext and Surface links are sanitized or dropped without injection', () => {
  const buf = dotted(6, 1);
  const ctx = makeDrawContext(buf, rect(6, 1), rect(6, 1), defaultTheme, linkedCaps());
  ctx.text(0, 0, 'Safe', { ...BASE, link: 'https://example.com/\x1b]8;;evil\x07' });
  expect(buf.get(0, 0)?.link).toBe('https://example.com/]8;;evil');
  ctx.text(4, 0, 'Plain', { ...BASE, link: 'javascript:alert(1)' });
  expect(buf.get(4, 0)?.link).toBeUndefined();
  expect(buf.get(0, 0)?.char).toBe('S');

  const s = new Surface({ size: { x: 6, y: 1 } });
  s.getDrawContext().text(0, 0, 'Safe', { ...BASE, link: 'https://example.com/\x1b]8;;evil\x07' });
  expect(s.at(0, 0)?.link).toBe('https://example.com/]8;;evil');
  expect(count(s.at(0, 0)?.link ?? '', '\x1b')).toBe(0);
  expect(count(s.at(0, 0)?.link ?? '', '\x07')).toBe(0);
});
