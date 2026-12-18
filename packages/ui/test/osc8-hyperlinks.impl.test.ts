/**
 * Implementation tests — UI/Surface OSC 8 link edge cases and render-root transitions.
 *
 * Complements the UI specification oracle with masked wide writes, shadow preservation,
 * link-only dirty repaints, sync closure ordering, Surface snapshots, and hostile runtime inputs.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, defaultTheme, resolveCapabilities, serialize } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial, Style } from '@jsvision/core';
import { Group, View, createRenderRoot } from '../src/view/index.js';
import type { DrawContext } from '../src/view/index.js';
import { makeMaskedDrawContext } from '../src/view/draw-context.js';
import type { WriteMask } from '../src/view/draw-context.js';
import { Surface } from '../src/surface/surface.js';
import { SurfaceView } from '../src/surface/surface-view.js';

const BASE: Style = { fg: 'default', bg: 'default' };
const URL_A = 'https://example.com/a';
const URL_B = 'https://example.org/b';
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
function linkedCaps(sync2026 = false): CapabilityProfile {
  return caps({ osc: { hyperlink8: true }, sync2026 });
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

class LinkView extends View {
  link: string | undefined = URL_A;

  draw(ctx: DrawContext): void {
    ctx.fill(' ', ctx.color('window'));
    const style = { ...ctx.color('staticText'), ...(this.link === undefined ? {} : { link: this.link }) };
    ctx.text(0, 0, 'Link', style);
  }
}

test('masked DrawContext wide writes share links and plain overwrites clear both halves', () => {
  const buf = new ScreenBuffer(4, 1, BASE);
  const mask: WriteMask = [{ x: 0, y: 0, width: 4, height: 1 }];
  const ctx = makeMaskedDrawContext(buf, rect(4, 1), rect(4, 1), defaultTheme, linkedCaps(), false, mask);
  ctx.text(0, 0, '界', { ...BASE, link: URL_A });
  expect(buf.get(0, 0)).toMatchObject({ char: '界', width: 2, link: URL_A });
  expect(buf.get(1, 0)).toMatchObject({ char: '', width: 0, link: URL_A });

  ctx.text(0, 0, 'x', BASE);
  expect(buf.get(0, 0)).toMatchObject({ char: 'x', width: 1 });
  expect(buf.get(0, 0)?.link).toBeUndefined();
  expect(buf.get(1, 0)?.link).toBeUndefined();
});

test('masked fillRect and box apply/clear links inside the mask; shadow preserves links', () => {
  const buf = new ScreenBuffer(4, 3, BASE);
  const mask: WriteMask = [{ x: 0, y: 0, width: 4, height: 3 }];
  const ctx = makeMaskedDrawContext(buf, rect(4, 3), rect(4, 3), defaultTheme, linkedCaps(), false, mask);
  ctx.fillRect(0, 0, 4, 1, '#', { ...BASE, link: URL_A });
  for (let x = 0; x < 4; x += 1) expect(buf.get(x, 0)?.link).toBe(URL_A);
  ctx.fillRect(0, 0, 2, 1, '#', BASE);
  expect(buf.get(0, 0)?.link).toBeUndefined();
  expect(buf.get(1, 0)?.link).toBeUndefined();
  expect(buf.get(2, 0)?.link).toBe(URL_A);

  ctx.box(0, 0, 4, 3, { ...BASE, link: URL_B });
  expect(buf.get(0, 0)).toMatchObject({ char: '┌', link: URL_B });
  expect(buf.get(1, 1)).toMatchObject({ char: ' ', link: URL_B });

  ctx.shadow(0, 0, 2, 1, { fg: 'black', bg: 'black' });
  expect(buf.get(2, 1)).toMatchObject({ link: URL_B, fg: 'black', bg: 'black' });
});

test('RenderRoot dirty replay propagates link-only changes and closes links before sync end', () => {
  const view = new LinkView();
  view.setLayout({ position: 'absolute', rect: { x: 1, y: 0, width: 6, height: 1 } });
  const root = new Group();
  root.add(view);
  const rr = createRenderRoot({ width: 8, height: 1 }, { caps: linkedCaps(true), schedule: () => {} });
  rr.mount(root);
  expect(rr.buffer().get(1, 0)?.link).toBe(URL_A);

  view.link = URL_B;
  view.invalidate();
  rr.flush();
  expect(rr.buffer().get(1, 0)?.link).toBe(URL_B);
  const diff = rr.serialize();
  expect(diff).toContain(OPEN_B);
  expect(count(diff, OPEN_B)).toBe(1);
  expect(diff).not.toContain(OPEN_A);
  expect(diff.lastIndexOf(CLOSE)).toBeLessThan(diff.indexOf('\x1b[?2026l'));

  view.link = undefined;
  view.invalidate();
  rr.flush();
  expect(rr.buffer().get(1, 0)?.link).toBeUndefined();
  expect(rr.serialize()).not.toContain('\x1b]8');

  view.link = URL_A;
  view.invalidate();
  rr.flush();
  rr.setCaps(caps({ osc: { hyperlink8: false }, sync2026: true, unicode: { utf8: true } }));
  const unsupported = rr.serialize();
  expect(unsupported.startsWith('\x1b[?2026h')).toBe(true);
  expect(unsupported.includes('\x1b]8')).toBe(false);
  expect(rr.buffer().get(1, 0)?.link).toBe(URL_A);
});

test('Surface snapshot/resize/version and hostile runtime links stay safe', () => {
  const s = new Surface({ size: { x: 8, y: 2 } });
  const ctx = s.getDrawContext();
  ctx.text(0, 0, 'Link', { ...BASE, link: URL_A });
  const snap = s.snapshot();
  expect(snap.get(0, 0)?.link).toBe(URL_A);

  const v = s.version();
  s.set(1, 0, 'n', { ...BASE, link: URL_B });
  expect(s.version()).toBeGreaterThan(v);
  expect(s.at(1, 0)?.link).toBe(URL_B);

  s.resize({ x: 4, y: 2 });
  expect(s.at(0, 0)?.link).toBe(URL_A);
  expect(s.at(1, 0)?.link).toBe(URL_B);

  const hostile = new Surface({ size: { x: 4, y: 1 } });
  expect(() => hostile.getDrawContext().text(0, 0, 'H', { ...BASE, link: 42 as unknown as string })).not.toThrow();
  expect(hostile.at(0, 0)?.char).toBe('H');
  expect(hostile.at(0, 0)?.link).toBeUndefined();
  hostile.set(1, 0, 'N', { ...BASE, link: 'https://example.com/\n' });
  expect(hostile.at(1, 0)?.link).toBeUndefined();
  hostile.set(2, 0, 'E', { ...BASE, link: '' });
  expect(hostile.at(2, 0)?.link).toBeUndefined();

  const plain = Surface.from(['abc']);
  expect(plain.at(0, 0)?.link).toBeUndefined();
});

test('SurfaceView preserves cell links and Surface resize clears links on clipped wide glyphs', () => {
  const surface = new Surface({ size: { x: 4, y: 1 } });
  surface.getDrawContext().text(0, 0, 'Hi', { ...BASE, link: URL_A });
  const view = new SurfaceView({ surface });
  view.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: 4, height: 1 } });
  const root = new Group();
  root.add(view);
  const rr = createRenderRoot({ width: 4, height: 1 }, { caps: linkedCaps(), schedule: () => {} });
  rr.mount(root);
  expect(rr.buffer().get(0, 0)?.link).toBe(URL_A);
  expect(serialize(rr.buffer(), null, { caps: linkedCaps() })).toContain(OPEN_A);

  const wide = new Surface({ size: { x: 3, y: 1 } });
  wide.getDrawContext().text(1, 0, '界', { ...BASE, link: URL_A });
  wide.resize({ x: 2, y: 1 });
  expect(wide.at(1, 0)).toMatchObject({ char: ' ', width: 1 });
  expect(wide.at(1, 0)?.link).toBeUndefined();
});
