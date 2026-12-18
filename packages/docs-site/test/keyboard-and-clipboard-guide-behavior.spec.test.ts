/** Immutable oracle for the public keyboard and clipboard behavior taught by the Keyboard & clipboard course. */
import { boundPasteText, createKeymap, createLogger, setClipboard as encodeOscClipboard } from '@jsvision/core';
import { Group, View, buildKeymap, createEventLoop, type DispatchEvent, type DrawContext } from '@jsvision/ui';
import { setClipboard as setBrowserClipboard } from '@jsvision/web';
import { describe, expect, test } from 'vitest';
import { EXAMPLE_CAPS, key } from './example-lab-harness.js';

async function drainAsyncClipboard(): Promise<void> {
  for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
}
/** A focusable public View that exposes canonical copy and paste behavior for control tests. */
class ClipboardProbe extends View {
  readonly pastes: Array<{ text: string; truncated: boolean }> = [];
  copyText = 'local canonical';
  constructor() {
    super();
    this.focusable = true;
  }
  draw(_ctx: DrawContext): void {}
  override onEvent(event: DispatchEvent): void {
    if (event.event.type === 'command' && event.event.command === 'copy') {
      event.setClipboard?.(this.copyText);
      event.handled = true;
      return;
    }
    if (event.event.type === 'command' && event.event.command === 'paste') {
      this.pastes.push({ text: event.readClipboard?.() ?? '', truncated: false });
      event.handled = true;
      return;
    }
    if (event.event.type === 'paste') {
      this.pastes.push({
        text: event.event.text,
        truncated: event.event.truncated,
      });
      event.handled = true;
    }
  }
}

describe('public keyboard and clipboard behavior taught by the course', () => {
  test('builds exact modern, classic, combined, and application-precedence keymaps', () => {
    const modern = buildKeymap('modern');
    expect(modern?.lookup(key('a', { ctrl: true }))).toBe('selectAll');
    expect(modern?.lookup(key('c', { ctrl: true }))).toBe('copy');
    expect(modern?.lookup(key('c', { ctrl: true, shift: true }))).toBe('copy');
    expect(modern?.lookup(key('x', { ctrl: true }))).toBe('cut');
    expect(modern?.lookup(key('v', { ctrl: true }))).toBe('paste');
    expect(modern?.lookup(key('insert', { ctrl: true }))).toBeUndefined();

    const classic = buildKeymap('classic');
    expect(classic?.lookup(key('insert', { ctrl: true }))).toBe('copy');
    expect(classic?.lookup(key('insert', { shift: true }))).toBe('paste');
    expect(classic?.lookup(key('delete', { shift: true }))).toBe('cut');
    expect(classic?.lookup(key('c', { ctrl: true }))).toBeUndefined();

    const both = buildKeymap('both', createKeymap({ 'ctrl+c': 'inspect' }));
    expect(both?.lookup(key('c', { ctrl: true }))).toBe('inspect');
    expect(both?.lookup(key('x', { ctrl: true }))).toBe('cut');
    expect(buildKeymap('none')).toBeUndefined();
  });
  test('commits app-local copy before an unavailable writer and keeps diagnostics payload-free', async () => {
    const payload = 'private local value';
    const logger = createLogger({ sink: 'ring', size: 8 });
    const hostWrites: string[] = [];
    const probe = new ClipboardProbe();
    probe.copyText = payload;
    const root = new Group();
    root.add(probe);
    const loop = createEventLoop(
      { width: 40, height: 8 },
      {
        caps: EXAMPLE_CAPS,
        logger,
        writeClipboardText: async (text) => {
          hostWrites.push(text);
          throw new Error(`denied ${text}`);
        },
      },
    );
    loop.mount(root);
    loop.focusView(probe);

    loop.emitCommand('copy');
    await drainAsyncClipboard();
    loop.emitCommand('paste');

    expect(hostWrites).toEqual([payload]);
    expect(probe.pastes.at(-1)).toEqual({ text: payload, truncated: false });
    const diagnostics = JSON.stringify(logger.entries());
    expect(diagnostics).toContain('host clipboard write failed');
    expect(diagnostics).not.toContain(payload);
    expect(diagnostics).not.toContain('denied');
    loop.dispose();
    logger.close();
  });
  test('adopts direct bracketed paste without invoking a native reader and preserves truncation', async () => {
    let reads = 0;
    const probe = new ClipboardProbe();
    const root = new Group();
    root.add(probe);
    const loop = createEventLoop(
      { width: 40, height: 8 },
      {
        caps: EXAMPLE_CAPS,
        readClipboardText: () => {
          reads += 1;
          return 'native';
        },
      },
    );
    loop.mount(root);
    loop.focusView(probe);

    loop.dispatch({ type: 'paste', text: 'bracketed', truncated: true });
    expect(reads).toBe(0);
    expect(probe.pastes).toContainEqual({ text: 'bracketed', truncated: true });

    loop.emitCommand('paste');
    await drainAsyncClipboard();
    expect(reads).toBe(1);
    expect(probe.pastes).toContainEqual({ text: 'native', truncated: false });
    loop.dispose();
  });
  test('bounds untrusted host text to a complete UTF-8 code-point prefix', () => {
    expect(boundPasteText('A😀B', 5)).toEqual({ text: 'A😀', truncated: true });

    const result = boundPasteText(`${'x'.repeat(1_048_576)}😀`);
    expect(result.truncated).toBe(true);
    expect(new TextEncoder().encode(result.text).byteLength).toBeLessThanOrEqual(1_048_576);
    expect(result.text.endsWith('\ud83d')).toBe(false);
  });
  test('keeps browser clipboard access outbound-only and graceful when unavailable', async () => {
    const calls: string[] = [];
    let reads = 0;
    const bridge = {
      writeText: async (text: string) => {
        calls.push(text);
      },
      readText: async () => {
        reads += 1;
        return 'visitor-owned';
      },
    };

    await setBrowserClipboard('copied', EXAMPLE_CAPS, bridge);
    await expect(setBrowserClipboard('ignored', EXAMPLE_CAPS, undefined)).resolves.toBeUndefined();
    expect(calls).toEqual(['copied']);
    expect(reads).toBe(0);
  });
  test('gates OSC 52 output by capability and encodes payload bytes safely', () => {
    const unsupported = {
      ...EXAMPLE_CAPS,
      osc: { ...EXAMPLE_CAPS.osc, clipboard52: false },
    };
    const supported = {
      ...EXAMPLE_CAPS,
      osc: { ...EXAMPLE_CAPS.osc, clipboard52: true },
    };

    expect(encodeOscClipboard('copied', unsupported)).toBe('');
    const sequence = encodeOscClipboard('copied\n安全', supported);
    expect(sequence).toContain(']52;c;');
    expect(sequence).not.toContain('copied');
    expect(sequence).not.toContain('安全');
  });
  test('discards an asynchronous native result after focus changes', async () => {
    let resolveRead: ((text: string) => void) | undefined;
    const reader = new Promise<string>((resolve) => {
      resolveRead = resolve;
    });
    const first = new ClipboardProbe();
    const second = new ClipboardProbe();
    const group = new Group();
    group.add(first);
    group.add(second);
    const loop = createEventLoop({ width: 40, height: 8 }, { caps: EXAMPLE_CAPS, readClipboardText: () => reader });
    loop.mount(group);
    loop.focusView(first);

    loop.emitCommand('paste');
    await drainAsyncClipboard();
    loop.focusView(second);
    resolveRead?.('stale host text');
    await drainAsyncClipboard();

    expect(first.pastes).toEqual([]);
    expect(second.pastes).toEqual([]);
    loop.dispose();
  });
});
