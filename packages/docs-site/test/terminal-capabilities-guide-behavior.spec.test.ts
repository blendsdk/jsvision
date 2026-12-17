/**
 * Immutable oracle for the public capability controls taught by the Terminal capabilities &
 * portability course.
 */
import {
  ScreenBuffer,
  degradeCapsFully,
  dumpCaps,
  evaluateEssentials,
  fallbackGlyph,
  resolveCapabilities,
  resolveCapabilitiesAsync,
  serialize,
} from '@jsvision/core';
import type { TerminalQuery } from '@jsvision/core';
import { buildBrowserCaps } from '@jsvision/web';
import { describe, expect, test } from 'vitest';

const style = { fg: '#ffffff' as const, bg: '#000000' as const };

describe('public capability controls taught by the course', () => {
  test('should return a frozen conservative resolution and mark explicit overrides', () => {
    const conservative = resolveCapabilities({ env: {}, platform: 'linux' });
    expect(Object.isFrozen(conservative.profile)).toBe(true);
    expect(Object.isFrozen(conservative.reasons)).toBe(true);
    expect(conservative.profile.colorDepth).toBe('16');
    expect(conservative.profile.mouse.sgr).toBe(false);
    expect(conservative.reasons.colorDepth).toBe('default');

    const forced = resolveCapabilities({
      env: {},
      platform: 'linux',
      override: {
        colorDepth: '256',
        mouse: { sgr: true },
        glyphs: { boxDrawing: true },
      },
    });
    expect(forced.profile.colorDepth).toBe('256');
    expect(forced.profile.mouse).toMatchObject({ sgr: true, drag: false, wheel: false });
    expect(forced.reasons.colorDepth).toBe('override');
    expect(forced.reasons.mouse).toBe('override');
    expect(forced.reasons.glyphs).toBe('override');
  });

  test('should preserve precedence and identify tmux without inventing extra support', () => {
    const resolution = resolveCapabilities({
      env: {
        NO_COLOR: '',
        FORCE_COLOR: '3',
        COLORTERM: 'truecolor',
        TERM: 'tmux-256color',
        TMUX: '/tmp/tmux-session',
      },
      platform: 'linux',
    });
    expect(resolution.profile.colorDepth).toBe('mono');
    expect(resolution.reasons.colorDepth).toBe('env');
    expect(resolution.profile.multiplexer).toBe(true);
    expect(resolution.reasons.multiplexer).toBe('env');
    expect(resolution.profile.osc.clipboard52).toBe(false);
  });

  test('should keep live-query evidence fresh and preserve unrelated input bytes', async () => {
    const encoder = new TextEncoder();
    const query: TerminalQuery = {
      write: () => {},
      async *read() {
        yield encoder.encode('\x1b[?2026;2$yq');
      },
    };
    const resolution = await resolveCapabilitiesAsync({
      env: {},
      platform: 'linux',
      query,
      timeoutMs: 20,
    });
    expect(resolution.profile.sync2026).toBe(true);
    expect(resolution.reasons.sync2026).toBe('runtime');
    expect(new TextDecoder().decode(resolution.passthrough)).toBe('q');
  });

  test('should distinguish Windows and browser host facts', () => {
    const windows = resolveCapabilities({ env: {}, platform: 'win32' });
    expect(windows.profile).toMatchObject({
      platform: 'win32',
      colorDepth: 'truecolor',
      unicode: { utf8: true },
      mouse: { sgr: true },
      altScreen: true,
    });
    expect(windows.reasons.colorDepth).toBe('default');

    const browser = buildBrowserCaps({ colorDepth: '16' });
    expect(browser).toMatchObject({
      platform: 'linux',
      colorDepth: '16',
      unicode: { utf8: true },
      mouse: { sgr: true, drag: true, wheel: true },
      bracketedPaste: true,
    });
  });

  test('should render authentic degraded evidence without making no-mouse fatal', () => {
    const degraded = resolveCapabilities({
      env: {},
      platform: 'linux',
      override: {
        colorDepth: 'mono',
        mouse: { sgr: false, drag: false, wheel: false },
        unicode: { utf8: false, widthMode: 'wcwidth', emoji: 'unknown' },
        glyphs: { boxDrawing: false, halfBlocks: false, ambiguousWide: true },
        altScreen: false,
      },
    });
    const report = evaluateEssentials(degraded.profile, { isTTY: true });
    expect(report.met).toBe(true);
    expect(report.degradations.map((item) => item.mode)).toEqual(['keyboard-only', 'monochrome', 'inline']);
    const ascii = degradeCapsFully(degraded.profile);
    expect(fallbackGlyph('│', ascii)).toBe('|');
    expect(fallbackGlyph('█', ascii)).toBe('#');

    const buffer = new ScreenBuffer(12, 1, style);
    buffer.text(0, 0, 'STATE: OK', style);
    const rendered = serialize(buffer, null, { caps: ascii });
    expect(rendered).toContain('STATE: OK');
    expect(dumpCaps(degraded)).toContain('mouse=- (override)');
  });
});
