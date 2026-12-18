/**
 * Specification tests — OSC 8 cell hyperlinks and link-aware serialization.
 *
 * Immutable oracle: expectations derive from the issue contract and the plan's
 * behavior specification, not from implementation details. If a test fails after
 * implementation, fix the implementation instead of editing these expectations.
 */
import { test, expect } from 'vitest';
import { ScreenBuffer, hyperlink, resolveCapabilities, sanitizeHyperlinkUrl, serialize } from '../src/engine/index.js';
import type { CapabilityProfile, DeepPartial } from '../src/engine/capability/index.js';
import type { Style } from '../src/engine/render/types.js';

const STYLE: Style = { fg: 'default', bg: 'default' };
const URL_A = 'https://example.com/docs';
const URL_B = 'https://example.org/other';
const OPEN_A = `\x1b]8;;${URL_A}\x1b\\`;
const OPEN_B = `\x1b]8;;${URL_B}\x1b\\`;
const CLOSE = '\x1b]8;;\x1b\\';
const RESET = '\x1b[0m';

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({ env: {}, platform: 'linux', override }).profile;
}
function linkedCaps(sync2026 = false): CapabilityProfile {
  return caps({ osc: { hyperlink8: true }, sync2026, unicode: { utf8: true } });
}
function blank(w: number, h = 1): ScreenBuffer {
  return new ScreenBuffer(w, h, { fg: 'default', bg: 'default' });
}
function count(haystack: string, needle: string): number {
  if (needle === '') return 0;
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    n += 1;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return n;
}

// ST-1 — URL validation/sanitization and hyperlink() boundary
test('ST-1: sanitizeHyperlinkUrl accepts cleaned http/https/mailto URLs and rejects unsafe input', () => {
  expect(sanitizeHyperlinkUrl(`  ${URL_A}?q=1#top  `)).toBe(`${URL_A}?q=1#top`);
  expect(sanitizeHyperlinkUrl('http://example.com')).toBe('http://example.com');
  expect(sanitizeHyperlinkUrl('mailto:dev@example.com')).toBe('mailto:dev@example.com');
  for (const bad of [
    '',
    '   ',
    'javascript:alert(1)',
    'file:///etc/passwd',
    '/relative',
    'https://example.com/a b',
    'https://example.com/\t',
    'https://example.com/\n',
    'https://',
    42,
    null,
    undefined,
    {},
  ]) {
    expect(sanitizeHyperlinkUrl(bad as unknown)).toBeUndefined();
  }
  // Control bytes are stripped before validation; no ESC/BEL can survive.
  expect(sanitizeHyperlinkUrl(`https://example.com/\x1b]8;;evil\x07`)).toBe('https://example.com/]8;;evil');
  expect(sanitizeHyperlinkUrl(`\x1b]8;;${URL_A}\x07`)).toBeUndefined();
});

test('ST-1: hyperlink() wraps valid text only with support and degrades invalid URLs to sanitized text', () => {
  const on = caps({ osc: { hyperlink8: true } });
  expect(hyperlink('Docs', URL_A, on)).toBe(`${OPEN_A}Docs${CLOSE}`);
  const plain = 'Docs\x1b]0;x\x07';
  expect(hyperlink(plain, URL_A, caps({ osc: { hyperlink8: true } }))).toBe(`${OPEN_A}Docs]0;x${CLOSE}`);
  expect(hyperlink('Docs', URL_A, caps({ osc: { hyperlink8: false } }))).toBe('Docs');
  expect(hyperlink('Docs', 'javascript:alert(1)', on)).toBe('Docs');
  expect(hyperlink('Docs', 'https://example.com/a b', on)).toBe('Docs');
});

// ST-2 — buffer link writes, clearing, wide sharing, fill/box, shadow
test('ST-2: ScreenBuffer stores sanitized links on writes and clears them on plain writes and orphan repair', () => {
  const buf = new ScreenBuffer(10, 2, STYLE);
  buf.text(0, 0, 'Docs', { ...STYLE, link: URL_A });
  for (let x = 0; x < 4; x += 1) expect(buf.get(x, 0)?.link).toBe(URL_A);
  expect(buf.get(4, 0)?.link).toBeUndefined();

  buf.set(0, 0, 'X', STYLE);
  expect(buf.get(0, 0)?.char).toBe('X');
  expect(buf.get(0, 0)?.link).toBeUndefined();

  buf.set(1, 0, 'Y', { ...STYLE, link: 'javascript:alert(1)' });
  expect(buf.get(1, 0)?.link).toBeUndefined();

  buf.text(0, 1, '界', { ...STYLE, link: URL_A });
  expect(buf.get(0, 1)).toMatchObject({ char: '界', width: 2, link: URL_A });
  expect(buf.get(1, 1)).toMatchObject({ char: '', width: 0, link: URL_A });
  expect(buf.get(2, 1)?.link).toBeUndefined();

  // Overwriting the continuation blanks the lead and clears its link.
  buf.set(1, 1, 'x', STYLE);
  expect(buf.get(0, 1)).toMatchObject({ char: ' ', width: 1 });
  expect(buf.get(0, 1)?.link).toBeUndefined();

  buf.fillRect(5, 0, 2, 1, '#', { ...STYLE, link: URL_B });
  expect(buf.get(5, 0)?.link).toBe(URL_B);
  expect(buf.get(6, 0)?.link).toBe(URL_B);

  buf.box(0, 0, 4, 2, { ...STYLE, link: URL_A }, 'single', 'Ti');
  expect(buf.get(3, 0)).toMatchObject({ char: '┐', link: URL_A });
});

test('ST-2: shadow changes colors only and preserves link metadata', () => {
  const buf = new ScreenBuffer(5, 3, STYLE);
  buf.set(2, 1, 'S', { ...STYLE, link: URL_A });
  buf.shadow(0, 0, 2, 1, { fg: 'black', bg: 'black' });
  expect(buf.get(2, 1)).toMatchObject({ char: 'S', fg: 'black', bg: 'black', link: URL_A });
});

// ST-3 — clone/copyFrom preserve links
test('ST-3: clone and copyFrom reproduce cell link metadata', () => {
  const source = new ScreenBuffer(6, 1, STYLE);
  source.text(0, 0, 'AB', { ...STYLE, link: URL_A });
  const clone = source.clone();
  expect(clone.get(0, 0)?.link).toBe(URL_A);
  expect(clone.get(1, 0)?.link).toBe(URL_A);
  expect(clone.get(2, 0)?.link).toBeUndefined();
  clone.set(0, 0, 'Z', STYLE);
  expect(source.get(0, 0)?.link).toBe(URL_A);

  const target = new ScreenBuffer(6, 1, STYLE);
  target.copyFrom(source);
  expect(target.get(0, 0)?.link).toBe(URL_A);
  expect(target.get(1, 0)?.link).toBe(URL_A);
});

// ST-4 — link-free serialized bytes unchanged and no OSC 8
test('ST-4: link-free cells serialize to the existing exact bytes with no OSC 8', () => {
  const previous = blank(6);
  const current = blank(6);
  current.set(0, 0, 'A', STYLE);
  current.set(1, 0, 'B', STYLE);
  current.set(2, 0, 'C', STYLE);
  const out = serialize(current, previous, { caps: linkedCaps(false) });
  expect(out).toBe(`\x1b[1;1HABC${RESET}`);
  expect(out.includes('\x1b]8')).toBe(false);
});

// ST-5 / ST-6 — capability gating, coalescing, transitions, diffs, wide/emoji, sync, closes
test('ST-5: supported serialization coalesces one linked run and gates output on caps', () => {
  const buf = blank(3);
  buf.text(0, 0, 'ABC', { ...STYLE, link: URL_A });
  const out = serialize(buf, null, { caps: linkedCaps(false) });
  expect(out).toBe(`\x1b[1;1H${OPEN_A}ABC${CLOSE}${RESET}`);
  expect(count(out, OPEN_A)).toBe(1);
  expect(count(out, CLOSE)).toBe(1);

  const unsupported = blank(3);
  unsupported.text(0, 0, 'ABC', { ...STYLE, link: URL_A });
  const plain = blank(3);
  plain.text(0, 0, 'ABC', STYLE);
  const unsupportedOut = serialize(unsupported, null, { caps: caps({ osc: { hyperlink8: false } }) });
  expect(unsupportedOut).toBe(serialize(plain, null, { caps: caps({ osc: { hyperlink8: false } }) }));
  expect(unsupportedOut.includes('\x1b]8')).toBe(false);
  expect(unsupported.get(0, 0)?.char).toBe('A');
});

test('ST-5: style and link boundaries close/reopen; adjacent links and out-of-order spans serialize correctly', () => {
  const styleChange = blank(4);
  styleChange.text(0, 0, 'AB', { ...STYLE, link: URL_A });
  styleChange.set(1, 0, 'B', { ...STYLE, fg: 'red', link: URL_A });
  const out = serialize(styleChange, null, { caps: linkedCaps(false) });
  expect(count(out, OPEN_A)).toBe(2);
  expect(count(out, CLOSE)).toBe(2);

  const mixed = blank(6);
  mixed.text(0, 0, 'AB', { ...STYLE, link: URL_A });
  mixed.text(2, 0, 'CD', { ...STYLE, link: URL_B });
  mixed.text(4, 0, 'EF', { ...STYLE, link: URL_A });
  const mixedOut = serialize(mixed, null, { caps: linkedCaps(false) });
  expect(count(mixedOut, OPEN_A)).toBe(2);
  expect(count(mixedOut, OPEN_B)).toBe(1);
  expect(count(mixedOut, CLOSE)).toBe(3);
  expect(mixedOut.indexOf(OPEN_A)).toBeLessThan(mixedOut.indexOf(OPEN_B));
  expect(mixedOut.indexOf(OPEN_B)).toBeLessThan(mixedOut.lastIndexOf(OPEN_A));
});

test('ST-5: link changes and removals are damage and emit only the changed linkage', () => {
  const previous = blank(4);
  previous.text(0, 0, 'ABC', { ...STYLE, link: URL_A });
  const current = blank(4);
  current.text(0, 0, 'ABC', { ...STYLE, link: URL_A });
  current.text(1, 0, 'B', { ...STYLE, link: URL_B });
  const change = serialize(current, previous, { caps: linkedCaps(false) });
  expect(change).toBe(`\x1b[1;2H${OPEN_B}B${CLOSE}${RESET}`);

  const removed = blank(4);
  removed.text(0, 0, 'ABC', STYLE);
  const removal = serialize(removed, previous, { caps: linkedCaps(false) });
  expect(removal).toBe(`\x1b[1;1HABC${RESET}`);
  expect(removal.includes('\x1b]8')).toBe(false);

  // Overlapping spans: only changed cells repaint; unchanged linked tail stays clean.
  const before = blank(4);
  before.text(0, 0, 'ABCD', { ...STYLE, link: URL_A });
  const after = blank(4);
  after.text(0, 0, 'AB', { ...STYLE, link: URL_B });
  after.text(2, 0, 'CD', { ...STYLE, link: URL_A });
  const overlap = serialize(after, before, { caps: linkedCaps(false) });
  expect(overlap).toBe(`\x1b[1;1H${OPEN_B}AB${CLOSE}${RESET}`);
});

test('ST-6: wide/emoji links, continuation changes, and sync output close links before resets/frame end', () => {
  const wide = blank(6);
  wide.text(0, 0, '界😀', { ...STYLE, link: URL_A });
  const wideOut = serialize(wide, null, { caps: linkedCaps(false) });
  expect(count(wideOut, '界')).toBe(1);
  expect(count(wideOut, '😀')).toBe(1);
  expect(count(wideOut, OPEN_A)).toBe(1);
  expect(count(wideOut, CLOSE)).toBe(1);
  expect(wideOut.indexOf(CLOSE)).toBeLessThan(wideOut.indexOf(RESET));

  // Continuation-only link change re-emits the lead glyph under the continuation link.
  const prevWide = blank(4);
  prevWide.text(0, 0, '界', { ...STYLE, link: URL_A });
  const nextWide = prevWide.clone();
  const cont = nextWide.get(1, 0);
  if (cont === undefined) throw new Error('expected continuation cell');
  cont.link = URL_B;
  const contOut = serialize(nextWide, prevWide, { caps: linkedCaps(false) });
  expect(contOut).toContain(`\x1b[1;1H${OPEN_B}界${CLOSE}${RESET}`);

  const sync = blank(4);
  sync.text(0, 0, 'AB', { ...STYLE, link: URL_A });
  const syncOut = serialize(sync, null, { caps: linkedCaps(true) });
  expect(syncOut.startsWith('\x1b[?2026h')).toBe(true);
  expect(syncOut.endsWith('\x1b[?2026l')).toBe(true);
  expect(syncOut.indexOf(CLOSE)).toBeLessThan(syncOut.indexOf('\x1b[?2026l'));
  expect(syncOut.indexOf(OPEN_A)).toBeLessThan(syncOut.indexOf(CLOSE));
});

// ST-7 — hostile URLs/text and direct cell mutation cannot inject sequences
test('ST-7: hostile links and direct cell mutations are sanitized or dropped before OSC 8 emission', () => {
  const buf = blank(4);
  buf.text(0, 0, 'Hi', { ...STYLE, link: 'https://example.com/\x1b]8;;evil\x1b\\' });
  expect(buf.get(0, 0)?.link).toBe('https://example.com/]8;;evil');
  const out = serialize(buf, null, { caps: linkedCaps(false) });
  expect(out).not.toContain('\x07');
  expect(count(out, '\x1b]8;;')).toBe(2); // one open frame + one close frame only
  expect(out).toContain(`https://example.com/]8;;evil`);

  const mutated = blank(1);
  mutated.set(0, 0, 'X', STYLE);
  const cell = mutated.get(0, 0);
  if (cell === undefined) throw new Error('expected cell');
  cell.link = 'javascript:alert(1)';
  expect(serialize(mutated, null, { caps: linkedCaps(false) })).toBe(`\x1b[1;1HX${RESET}`);
  cell.link = `\x1b]8;;${URL_A}\x07`;
  const safe = serialize(mutated, null, { caps: linkedCaps(false) });
  expect(safe).toBe(`\x1b[1;1HX${RESET}`);
  expect(safe).not.toContain('\x07');
});
