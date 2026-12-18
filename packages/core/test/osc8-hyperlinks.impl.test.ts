/**
 * Implementation tests — OSC 8 cell hyperlink edge cases and serializer internals.
 *
 * Complements the specification oracle with transition ordering, direct cell mutation,
 * continuation-only changes, capability fallbacks, and exact link-free byte fixtures.
 */
import { test, expect } from 'vitest';
import {
  ScreenBuffer,
  defaultEncodeStyle,
  resolveCapabilities,
  sanitizeHyperlinkUrl,
  serialize,
} from '../src/engine/index.js';
import type { CapabilityProfile, DeepPartial } from '../src/engine/capability/index.js';
import type { Style } from '../src/engine/render/types.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const URL_A = 'https://example.com/a';
const URL_B = 'https://example.org/b';
const OPEN_A = `\x1b]8;;${URL_A}\x1b\\`;
const OPEN_B = `\x1b]8;;${URL_B}\x1b\\`;
const CLOSE = '\x1b]8;;\x1b\\';
const RESET = '\x1b[0m';

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({ env: {}, platform: 'linux', override }).profile;
}
function linkedCaps(sync2026 = false, utf8 = true): CapabilityProfile {
  return caps({ osc: { hyperlink8: true }, sync2026, unicode: { utf8 } });
}
function blank(w: number, h = 1): ScreenBuffer {
  return new ScreenBuffer(w, h, { fg: 'default', bg: 'default' });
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

test('link-free output keeps exact style-run and sync bytes', () => {
  const capsTrue = caps({ sync2026: true });
  const current = blank(2);
  current.set(0, 0, 'A', { fg: '#ff0000', bg: 'default' });
  current.set(1, 0, 'B', { fg: '#ff0000', bg: 'default' });
  const out = serialize(current, null, { caps: capsTrue });
  const sgr = defaultEncodeStyle('#ff0000', 'default', 0, capsTrue);
  expect(out).toBe(`\x1b[?2026h\x1b[1;1H${sgr}AB${RESET}\x1b[?2026l`);
  expect(out.includes('\x1b]8')).toBe(false);
});

test('identical linked frames serialize to empty with sync on and off', () => {
  const a = blank(4);
  a.text(0, 0, 'AB', { ...STYLE, link: URL_A });
  expect(serialize(a.clone(), a, { caps: linkedCaps(true) })).toBe('');
  expect(serialize(a.clone(), a, { caps: linkedCaps(false) })).toBe('');
});

test('each row closes linked runs and every frame ends with all links closed', () => {
  const current = new ScreenBuffer(3, 2, STYLE);
  current.text(0, 0, 'A', { ...STYLE, link: URL_A });
  current.text(0, 1, 'B', { ...STYLE, link: URL_B });
  const out = serialize(current, null, { caps: linkedCaps(true) });
  expect(count(out, OPEN_A)).toBe(1);
  expect(count(out, OPEN_B)).toBe(1);
  expect(count(out, CLOSE)).toBe(2);
  expect(out.indexOf(OPEN_A)).toBeLessThan(out.indexOf(CLOSE));
  expect(out.indexOf(OPEN_B)).toBeGreaterThan(out.indexOf(CLOSE));
  expect(out.lastIndexOf(CLOSE)).toBeLessThan(out.indexOf('\x1b[?2026l'));
});

test('custom style encoder runs inside the OSC 8 frame and link close precedes reset', () => {
  const current = blank(1);
  current.text(0, 0, 'X', { ...STYLE, link: URL_A });
  const out = serialize(current, null, {
    caps: linkedCaps(false),
    encodeStyle: () => '\x1b[99m',
  });
  expect(out).toBe(`\x1b[1;1H${OPEN_A}\x1b[99mX${CLOSE}${RESET}`);
  expect(out.indexOf(OPEN_A)).toBeLessThan(out.indexOf('\x1b[99m'));
  expect(out.indexOf(CLOSE)).toBeLessThan(out.indexOf(RESET));
});

test('wide fallback padding stays inside the linked frame', () => {
  const current = blank(2);
  current.text(0, 0, '界', { ...STYLE, link: URL_A });
  const out = serialize(current, null, { caps: linkedCaps(false, false) });
  expect(out).toBe(`\x1b[1;1H${OPEN_A}? ${CLOSE}${RESET}`);
});

test('lead-only and continuation-only link edits re-emit one linked wide glyph', () => {
  const previous = blank(4);
  previous.text(0, 0, '界', { ...STYLE, link: URL_A });

  const leadChanged = previous.clone();
  leadChanged.get(0, 0)!.link = URL_B;
  const leadOut = serialize(leadChanged, previous, { caps: linkedCaps(false) });
  expect(leadOut).toBe(`\x1b[1;1H${OPEN_B}界${CLOSE}${RESET}`);

  const contChanged = previous.clone();
  contChanged.get(1, 0)!.link = URL_B;
  const contOut = serialize(contChanged, previous, { caps: linkedCaps(false) });
  expect(contOut).toBe(`\x1b[1;1H${OPEN_B}界${CLOSE}${RESET}`);
});

test('direct cell mutation is defensively sanitized at emit time', () => {
  const buf = blank(1);
  buf.text(0, 0, 'X', STYLE);
  const cell = buf.get(0, 0)!;
  cell.link = `HTTPS://EXAMPLE.COM/a`;
  expect(sanitizeHyperlinkUrl('HTTPS://EXAMPLE.COM/a')).toBe('HTTPS://EXAMPLE.COM/a');
  expect(serialize(buf, null, { caps: linkedCaps(false) })).toContain(
    '\x1b]8;;HTTPS://EXAMPLE.COM/a\x1b\\X\x1b]8;;\x1b\\',
  );
  cell.link = `https://example.com/\x1b]8;;evil\x07`;
  const sanitized = serialize(buf, null, { caps: linkedCaps(false) });
  expect(sanitized).toBe(`\x1b[1;1H${OPEN_A.replace(URL_A, 'https://example.com/]8;;evil')}X${CLOSE}${RESET}`);
  expect(sanitized.includes('\x07')).toBe(false);
  cell.link = `https://example.com/\n`;
  expect(serialize(buf, null, { caps: linkedCaps(false) })).toBe(`\x1b[1;1HX${RESET}`);
});

test('blank/orphan repair clears stale links and empty link strings clear on write', () => {
  const buf = new ScreenBuffer(4, 2, STYLE);
  buf.text(0, 0, '界', { ...STYLE, link: URL_A });
  buf.fillRect(0, 1, 4, 1, 'x', { ...STYLE, link: URL_A });
  buf.text(0, 1, 'yz', { ...STYLE, link: '' });
  expect(buf.get(0, 1)?.link).toBeUndefined();
  expect(buf.get(1, 1)?.link).toBeUndefined();
  expect(buf.get(2, 1)?.link).toBe(URL_A);
  buf.set(0, 0, ' ', STYLE);
  expect(buf.get(1, 0)?.link).toBeUndefined();
  expect(buf.rows()[0]?.[0]?.link).toBeUndefined();
});

test('constructor fill style applies a sanitized link to initial cells', () => {
  const filled = new ScreenBuffer(2, 1, { ...STYLE, link: ` ${URL_A} ` });
  expect(filled.get(0, 0)?.link).toBe(URL_A);
  expect(filled.get(1, 0)?.link).toBe(URL_A);
  const invalid = new ScreenBuffer(1, 1, { ...STYLE, link: 'javascript:alert(1)' });
  expect(invalid.get(0, 0)?.link).toBeUndefined();
});

test('copyFrom copies links without changing the target width policy', () => {
  const source = blank(4);
  source.text(0, 0, 'Li', { ...STYLE, link: URL_A });
  const target = new ScreenBuffer(4, 1, STYLE, 'ambiguous-wide');
  target.text(0, 0, 'xx', { ...STYLE, link: URL_B });
  target.copyFrom(source);
  expect(target.get(0, 0)?.link).toBe(URL_A);
  expect(target.get(1, 0)?.link).toBe(URL_A);
  target.text(2, 0, '¡', STYLE); // ambiguous-wide advances 2 columns; width policy kept
  expect(target.get(2, 0)?.width).toBe(2);
});

test('URL validation rejects malformed and multiline input while accepting trimmed valid URLs', () => {
  expect(sanitizeHyperlinkUrl('  mailto:dev@example.com  ')).toBe('mailto:dev@example.com');
  expect(sanitizeHyperlinkUrl('http://localhost:3000/a?b=c#d')).toBe('http://localhost:3000/a?b=c#d');
  expect(sanitizeHyperlinkUrl('')).toBeUndefined();
  expect(sanitizeHyperlinkUrl('   ')).toBeUndefined();
  expect(sanitizeHyperlinkUrl('https://example.com/\t')).toBeUndefined();
  expect(sanitizeHyperlinkUrl('https://example.com/\r')).toBe('https://example.com/'); // CR stripped
  expect(sanitizeHyperlinkUrl('javascript:alert(1)')).toBeUndefined();
  expect(sanitizeHyperlinkUrl('  \x1b  ')).toBeUndefined();
});
