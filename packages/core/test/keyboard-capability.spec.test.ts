/**
 * Specification tests — keyboard capability probe, table truth, and docs/API contracts (ST-6..ST-8).
 */
import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { resolveCapabilities, resolveCapabilitiesAsync } from '../src/engine/capability/index.js';
import { runQueries } from '../src/engine/capability/query.js';
import { lookupTable } from '../src/engine/capability/table.js';
import type { TerminalQuery } from '../src/engine/capability/profile.js';
import { createDecoderState, decode } from '../src/engine/input/decoder.js';
import type { KeyboardProtocolMode } from '../src/engine/index.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const FULL_MOUSE = { sgr: true, drag: true, wheel: true } as const;

/** Stub terminal query over canned byte chunks, recording requests and optionally never ending. */
function stubQuery(chunks: Uint8Array[], opts: { neverEnd?: boolean; writes?: string[] } = {}): TerminalQuery {
  return {
    write(data: string) {
      opts.writes?.push(data);
    },
    async *read(): AsyncIterable<Uint8Array> {
      for (const chunk of chunks) yield chunk;
      if (opts.neverEnd === true) {
        await new Promise<void>(() => {
          /* never resolves: models a silent terminal */
        });
      }
    },
  };
}

// ST-6 — keyboard probe requests, bounded replies, hint merging, query kinds, security
test('ST-6: probe requests keyboard queries and merges verified hints with sync2026', async () => {
  const writes: string[] = [];
  const reply = '\x1b[?64;1;2c\x1b[?2026;2$y\x1b[?1u\x1b[>4;2mok';
  const result = await resolveCapabilitiesAsync({
    env: {},
    platform: 'linux',
    query: stubQuery([enc.encode(reply)], { writes }),
    timeoutMs: 50,
  });
  expect(writes).toContain('\x1b[?u');
  expect(writes).toContain('\x1b[?4m');
  expect(result.profile.keyboard).toEqual({ kittyFlags: true, modifyOtherKeys: true });
  expect(result.profile.sync2026).toBe(true);
  expect(result.reasons.keyboard).toBe('runtime');
  expect(result.reasons.sync2026).toBe('runtime');
  expect(dec.decode(result.passthrough ?? new Uint8Array())).toBe('ok');
});

test('ST-6: zero and in-range values mean supported; out-of-range/65535/malformed replies give no hint', async () => {
  const valid = [
    ['\x1b[?0u', { kittyFlags: true, modifyOtherKeys: false }],
    ['\x1b[?65535u', { kittyFlags: true, modifyOtherKeys: false }],
    ['\x1b[>4;0m', { kittyFlags: false, modifyOtherKeys: true }],
    ['\x1b[>4;3m', { kittyFlags: false, modifyOtherKeys: true }],
  ] as const;
  for (const [reply, expected] of valid) {
    const result = await resolveCapabilitiesAsync({
      env: {},
      platform: 'linux',
      query: stubQuery([enc.encode(reply)]),
      timeoutMs: 50,
    });
    expect(result.profile.keyboard, reply).toEqual(expected);
    expect(result.reasons.keyboard, reply).toBe('runtime');
  }

  const invalid = [
    '\x1b[?65536u',
    '\x1b[?99999u',
    '\x1b[?000000u',
    '\x1b[?u',
    '\x1b[?1;2u',
    '\x1b[>4;4m',
    '\x1b[>4;65535m',
    '\x1b[>4;99m',
    '\x1b[>4;m',
    '\x1b[>5;2m',
  ];
  for (const reply of invalid) {
    const result = await runQueries(stubQuery([enc.encode(reply)]), 50);
    expect(result.parsed.keyboard, reply).toBeUndefined();
    expect(dec.decode(result.passthrough), reply).toBe(reply);
  }
});

test('ST-6: silent and oversized probes fall back without false keyboard hints', async () => {
  const silent = await resolveCapabilitiesAsync({
    env: {},
    platform: 'linux',
    query: stubQuery([], { neverEnd: true }),
    timeoutMs: 50,
  });
  expect(silent.profile.keyboard).toEqual({ kittyFlags: false, modifyOtherKeys: false });
  expect(silent.reasons.keyboard).toBe('default');

  const oversized = await resolveCapabilitiesAsync({
    env: {},
    platform: 'linux',
    query: stubQuery([new Uint8Array(2048).fill(0x1b)]),
    timeoutMs: 50,
  });
  expect(oversized.profile.keyboard).toEqual({ kittyFlags: false, modifyOtherKeys: false });
  expect(oversized.reasons.keyboard).toBe('default');
  expect(oversized.passthrough).toBeUndefined();
});

test('ST-6: keyboard replies route to queries with named kinds and never leak as keys', () => {
  const result = decode(enc.encode('\x1b[?1u\x1b[>4;2m\x1b[97u'), createDecoderState());
  expect(result.queries.map((query) => query.kind)).toEqual(['kitty-flags', 'xtqmodkeys']);
  expect([...(result.queries[1]?.raw ?? [])]).toEqual([...enc.encode('\x1b[>4;2m')]);
  expect(result.events).toHaveLength(1);
  expect(result.events[0]).toMatchObject({ type: 'key', key: 'a', codepoint: 97 });
});

// ST-7 — evidence-backed terminal support table and precedence
test('ST-7: table adds verified keyboard/sync fields for WezTerm, Ghostty, WT, vscode, iTerm2, Alacritty', () => {
  const wez = lookupTable({ TERM_PROGRAM: 'WezTerm', WT_SESSION: 'abc', TERM: 'xterm' });
  expect(wez).toMatchObject({
    colorDepth: 'truecolor',
    mouse: FULL_MOUSE,
    keyboard: { kittyFlags: true, modifyOtherKeys: true },
    osc: { hyperlink8: true, clipboard52: true, title: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  });
  expect(wez.unicode).toBeUndefined();

  for (const env of [{ TERM_PROGRAM: 'ghostty' }, { TERM: 'xterm-ghostty' }]) {
    const ghostty = lookupTable(env);
    expect(ghostty, JSON.stringify(env)).toMatchObject({
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      keyboard: { kittyFlags: true },
      osc: {
        hyperlink8: true,
        clipboard52: true,
        title: true,
        notify9: true,
        notify777: true,
      },
      sync2026: true,
      altScreen: true,
      bracketedPaste: true,
    });
    expect(ghostty.keyboard?.modifyOtherKeys, JSON.stringify(env)).toBeUndefined();
  }

  const wt = lookupTable({ WT_SESSION: 'abc', TERM: 'xterm' });
  expect(wt).toMatchObject({
    colorDepth: 'truecolor',
    unicode: { utf8: true },
    glyphs: { boxDrawing: true, halfBlocks: true },
    keyboard: { kittyFlags: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  });
  expect(wt.keyboard?.modifyOtherKeys).toBeUndefined();

  const vscode = lookupTable({ TERM_PROGRAM: 'vscode' });
  expect(vscode).toMatchObject({ colorDepth: 'truecolor', sync2026: true, altScreen: true, bracketedPaste: true });
  expect(vscode.keyboard).toBeUndefined();

  expect(lookupTable({ TERM_PROGRAM: 'iTerm.app' }).keyboard).toEqual({ kittyFlags: true });
  expect(lookupTable({ TERM: 'alacritty' }).keyboard).toEqual({ kittyFlags: true });
});

test('ST-7: ghostty prefix outranks generic xterm while xterm/modern multiplexers stay intact', () => {
  const ghosttyByTerm = lookupTable({ TERM_PROGRAM: 'Unknown.app', TERM: 'xterm-ghostty' });
  expect(ghosttyByTerm).toMatchObject({ sync2026: true, keyboard: { kittyFlags: true } });

  const xterm = lookupTable({ TERM: 'xterm-256color' });
  expect(xterm.keyboard).toEqual({ modifyOtherKeys: true });
  expect(xterm.sync2026).toBeUndefined();
  expect(lookupTable({ TERM: 'screen-256color' }).multiplexer).toBe(true);
  expect(lookupTable({ TERM: 'tmux-256color' }).multiplexer).toBe(true);
  expect(lookupTable({ TERM: 'totally-unknown' })).toStrictEqual({});

  const iterm = resolveCapabilities({ env: { TERM_PROGRAM: 'iTerm.app' }, platform: 'linux' });
  expect(iterm.reasons.keyboard).toBe('table');
  expect(iterm.profile.keyboard.kittyFlags).toBe(true);
});

// ST-8 — docs, public JSDoc/API generation, and skill-reference availability
test('ST-8: shipped guides and generated API/skill surfaces state the verified capability truth', () => {
  const keyboardGuide = readFileSync(
    new URL('../../docs-site/guide/keyboard-and-clipboard.md', import.meta.url),
    'utf8',
  );
  const capabilitiesGuide = readFileSync(
    new URL('../../docs-site/guide/terminal-capabilities.md', import.meta.url),
    'utf8',
  );
  expect(keyboardGuide).toMatch(/keyboardProtocol[\s\S]{0,500}(?:'off'|`off`)/);
  expect(keyboardGuide).toMatch(/(?:'auto'|`auto`)/);
  expect(keyboardGuide).toMatch(/\brestore/i);
  expect(capabilitiesGuide).toMatch(/WezTerm[\s\S]{0,400}enable_kitty_keyboard/);
  expect(capabilitiesGuide).toMatch(/Windows Terminal[\s\S]{0,250}1\.25/);
  expect(capabilitiesGuide).toMatch(/(?:VS Code|xterm\.js)[\s\S]{0,250}6\.0/);
  expect(capabilitiesGuide).toMatch(/widthMode[\s\S]{0,300}(?:consumed|measurement|layout|render)/i);
  expect(capabilitiesGuide).toMatch(/emoji[\s\S]{0,300}(?:TextWidthPolicy|narrow|wide|unknown)/i);
  expect(capabilitiesGuide).toMatch(/no live emoji-width probe/i);
  expect(capabilitiesGuide).not.toMatch(/width models/i);

  const profileSource = readFileSync(new URL('../src/engine/capability/profile.ts', import.meta.url), 'utf8');
  expect(profileSource).toMatch(/Cluster-width policy consumed[\s\S]{0,200}rendering controls/);
  expect(profileSource).toMatch(/Emoji-presentation width policy consumed[\s\S]{0,300}(?:narrow|wide|unknown)/);
  expect(profileSource).toMatch(
    /not whether the host enabled a protocol[\s\S]{0,600}enable_kitty_keyboard=true[\s\S]{0,400}Windows Terminal Kitty support is 1\.25\+[\s\S]{0,400}iTerm2 is approximately 3\.5\+[\s\S]{0,400}Alacritty is 0\.13\+/,
  );
  const hostTypes = readFileSync(new URL('../src/engine/host/types.ts', import.meta.url), 'utf8');
  expect(hostTypes).toMatch(/@example[\s\S]{0,200}createHost\(\{ caps, keyboardProtocol: 'auto' \}\)/);
  const appSource = readFileSync(new URL('../../ui/src/app/application.ts', import.meta.url), 'utf8');
  expect(appSource).toMatch(/@example[\s\S]{0,200}createApplication\(\{ keyboardProtocol: 'auto' \}\)/);

  const mode: KeyboardProtocolMode = 'auto';
  expect(mode).toBe('auto');

  const skillApi = readFileSync(
    new URL('../../../tools/jsvision-skill/references/api/core-essentials.md', import.meta.url),
    'utf8',
  );
  expect(skillApi).toMatch(/## KeyboardProtocolMode[\s\S]{0,500}type KeyboardProtocolMode = 'off' \| 'auto'/);
  expect(skillApi).toMatch(
    /keyboardProtocol\?: KeyboardProtocolMode;[\s\S]{0,500}Defaults to `'off'`[\s\S]{0,500}restored on stop, exit, signal/,
  );
  expect(skillApi).toMatch(/## KeyboardCaps[\s\S]{0,1200}Whether Kitty keyboard protocol support is advertised/);
  expect(skillApi).toMatch(/## UnicodeCaps[\s\S]{0,1200}Cluster-width policy consumed/);
  expect(skillApi).toMatch(/## UnicodeCaps[\s\S]{0,1200}Emoji-presentation width policy consumed/);
});
