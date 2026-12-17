/**
 * Implementation tests — keyboard capability parser/table edges: malformed and duplicate replies,
 * nested hint merging, query-kind boundaries, and table precedence/prefix ordering.
 */
import { test, expect } from 'vitest';
import { resolveCapabilitiesAsync } from '../src/engine/capability/index.js';
import { runQueries } from '../src/engine/capability/query.js';
import { matchResponse } from '../src/engine/capability/responses.js';
import { lookupTable } from '../src/engine/capability/table.js';
import type { TerminalQuery } from '../src/engine/capability/profile.js';
import { createDecoderState, decode } from '../src/engine/input/decoder.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Stub terminal query over canned byte chunks; optionally blocks after them. */
function stubQuery(chunks: Uint8Array[], neverEnd = false): TerminalQuery {
  return {
    write() {
      /* requests are discarded */
    },
    async *read(): AsyncIterable<Uint8Array> {
      for (const chunk of chunks) yield chunk;
      if (neverEnd) {
        await new Promise<void>(() => {
          /* never resolves */
        });
      }
    },
  };
}

test('mixed and duplicate replies merge nested keyboard hints and preserve passthrough order', async () => {
  const stream = enc.encode(
    ['\x1b[?2026;2$y', '\x1b[?1u', '\x1b[?0u', '\x1b[>4;2m', '\x1b[>4;0m', 'a', '\x1b[?64;1;2c'].join(''),
  );
  const result = await runQueries(stubQuery([stream.subarray(0, 11), stream.subarray(11)]), 50);
  expect(result.parsed).toEqual({
    sync2026: true,
    keyboard: { kittyFlags: true, modifyOtherKeys: true },
  });
  expect(dec.decode(result.passthrough)).toBe('a');

  const onlyKitty = await runQueries(stubQuery([enc.encode('\x1b[?1u\x1b[?0u')]), 50);
  expect(onlyKitty.parsed.keyboard).toEqual({ kittyFlags: true });
  const onlyXterm = await runQueries(stubQuery([enc.encode('\x1b[>4;3m\x1b[>4;0m')]), 50);
  expect(onlyXterm.parsed.keyboard).toEqual({ modifyOtherKeys: true });
});

test('malformed, truncated, and out-of-range reply grammars never match or hint', async () => {
  const incomplete = ['\x1b[?1', '\x1b[?', '\x1b[>4;2', '\x1b[>4;'];
  for (const sequence of incomplete) {
    expect(matchResponse(enc.encode(sequence), 0), JSON.stringify(sequence)).toBe('incomplete');
    const parsed = await runQueries(stubQuery([enc.encode(sequence)]), 50);
    expect(parsed.parsed.keyboard, JSON.stringify(sequence)).toBeUndefined();
    expect(dec.decode(parsed.passthrough), JSON.stringify(sequence)).toBe(sequence);
  }
  const invalid = [
    '\x1b[?u',
    '\x1b[?1;2u',
    '\x1b[?1:2u',
    '\x1b[?65536u',
    '\x1b[?99999u',
    '\x1b[?000000u',
    '\x1b[?1$u',
    '\x1b[?1 u',
    '\x1b[>4;m',
    '\x1b[>4;4m',
    '\x1b[>4;65535m',
    '\x1b[>4;99m',
    '\x1b[>4;04m',
    '\x1b[>4;2;3m',
    '\x1b[>5;2m',
    '\x1b[>4;2 u',
  ];
  for (const sequence of invalid) {
    const bytes = enc.encode(sequence);
    expect(matchResponse(bytes, 0), JSON.stringify(sequence)).toBe(null);
    const parsed = await runQueries(stubQuery([bytes]), 50);
    expect(parsed.parsed.keyboard, JSON.stringify(sequence)).toBeUndefined();
    expect(dec.decode(parsed.passthrough), JSON.stringify(sequence)).toBe(sequence);
  }
});

test('matchResponse honours non-zero offsets and reports exact end indexes for keyboard replies', () => {
  const kitty = enc.encode('\x1b[?0u');
  const xtq = enc.encode('\x1b[>4;3m');
  const prefix = enc.encode('ab');
  const combined = new Uint8Array(prefix.length + kitty.length + xtq.length);
  combined.set(prefix, 0);
  combined.set(kitty, prefix.length);
  combined.set(xtq, prefix.length + kitty.length);

  const first = matchResponse(combined, 2);
  expect(first).not.toBe(null);
  if (first === null || first === 'incomplete') throw new Error('expected kitty match');
  expect(first.kind).toBe('kitty-flags');
  expect(first.end).toBe(2 + kitty.length);
  expect(first.hint.keyboard).toEqual({ kittyFlags: true });

  const second = matchResponse(combined, first.end);
  expect(second).not.toBe(null);
  if (second === null || second === 'incomplete') throw new Error('expected xtq match');
  expect(second.kind).toBe('xtqmodkeys');
  expect(second.end).toBe(combined.length);
  expect(second.hint.keyboard).toEqual({ modifyOtherKeys: true });
});

test('decoder routes only bounded keyboard replies to queries and drops malformed shapes safely', () => {
  const valid = decode(enc.encode('\x1b[?0u\x1b[>4;0mz'), createDecoderState());
  expect(valid.queries.map((query) => query.kind)).toEqual(['kitty-flags', 'xtqmodkeys']);
  expect(valid.events.map((event) => (event.type === 'key' ? event.key : null))).toEqual(['z']);

  const malformed = ['\x1b[?65536u', '\x1b[?1;2u', '\x1b[>4;4m', '\x1b[>4;65535m', '\x1b[>4;m', '\x1b[?1$u'];
  for (const sequence of malformed) {
    const result = decode(enc.encode(`${sequence}z`), createDecoderState());
    expect(result.queries, sequence).toHaveLength(0);
    expect(
      result.events.map((event) => (event.type === 'key' ? event.key : null)),
      sequence,
    ).toEqual(['z']);
    expect(result.rest, sequence).toHaveLength(0);
  }
});

test('runtime keyboard hints deep-merge with table defaults without overwriting sync provenance', async () => {
  const result = await resolveCapabilitiesAsync({
    env: { TERM_PROGRAM: 'iTerm.app' },
    platform: 'linux',
    query: stubQuery([enc.encode('\x1b[>4;2m')]),
    timeoutMs: 50,
  });
  expect(result.profile.keyboard).toEqual({ kittyFlags: true, modifyOtherKeys: true });
  expect(result.reasons.keyboard).toBe('runtime');
  expect(result.profile.sync2026).toBe(true);
  expect(result.reasons.sync2026).toBe('table');

  const tableless = await resolveCapabilitiesAsync({
    env: { TERM_PROGRAM: 'vscode' },
    platform: 'linux',
    query: stubQuery([enc.encode('\x1b[?1u')]),
    timeoutMs: 50,
  });
  expect(tableless.profile.keyboard).toEqual({ kittyFlags: true, modifyOtherKeys: false });
  expect(tableless.reasons.keyboard).toBe('runtime');
});

test('unrecognised probe bytes remain passthrough and do not become runtime fields', async () => {
  const reply = enc.encode('\x1b[?65536u\x1b[>4;9m\x1b[?2026;0$y!');
  const result = await resolveCapabilitiesAsync({
    env: { TERM_PROGRAM: 'iTerm.app' },
    platform: 'linux',
    query: stubQuery([reply]),
    timeoutMs: 50,
  });
  expect(result.profile.keyboard).toEqual({ kittyFlags: true, modifyOtherKeys: false });
  expect(result.reasons.keyboard).toBe('table');
  expect(result.profile.sync2026).toBe(true);
  expect(result.reasons.sync2026).toBe('table');
  expect(dec.decode(result.passthrough ?? new Uint8Array())).toContain('\x1b[?65536u\x1b[>4;9m');
  expect(dec.decode(result.passthrough ?? new Uint8Array()).endsWith('!')).toBe(true);
});

test('table precedence and prefix ordering keep terminal-specific hints scoped', () => {
  expect(lookupTable({ TERM_PROGRAM: 'vscode', WT_SESSION: 'abc', TERM: 'xterm-kitty' })).toMatchObject({
    colorDepth: 'truecolor',
    sync2026: true,
  });
  expect(lookupTable({ TERM_PROGRAM: 'vscode', WT_SESSION: 'abc', TERM: 'xterm-kitty' }).keyboard).toBeUndefined();

  expect(lookupTable({ TERM_PROGRAM: 'Unknown.app', WT_SESSION: 'abc', TERM: 'xterm' })).toMatchObject({
    keyboard: { kittyFlags: true },
    sync2026: true,
  });
  expect(lookupTable({ TERM_PROGRAM: 'Unknown.app', TERM: 'xterm-ghostty' })).toMatchObject({
    osc: { notify9: true, notify777: true },
    keyboard: { kittyFlags: true },
  });
  expect(lookupTable({ TERM_PROGRAM: 'ghostty', TERM: 'alacritty' })).toMatchObject({
    osc: { notify9: true, notify777: true },
  });
  expect(lookupTable({ TERM: 'xterm-kitty' })).toMatchObject({ keyboard: { kittyFlags: true }, sync2026: true });
  expect(lookupTable({ TERM: 'xterm-256color' })).toMatchObject({ keyboard: { modifyOtherKeys: true } });
  expect(lookupTable({ TERM: 'alacritty-extra' })).toMatchObject({ keyboard: { kittyFlags: true } });
  expect(lookupTable({ TERM: 'screen-256color', VTE_VERSION: '6800' }).multiplexer).toBe(true);
  expect(lookupTable({ TERM: 'screen-256color', VTE_VERSION: '6800' }).colorDepth).toBeUndefined();
  expect(lookupTable({ VTE_VERSION: '6800', KONSOLE_VERSION: '220400' }).colorDepth).toBe('truecolor');
  expect(lookupTable({ KONSOLE_VERSION: '220400' }).colorDepth).toBe('truecolor');
  expect(lookupTable({})).toStrictEqual({});
});
