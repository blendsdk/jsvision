/**
 * Implementation tests — Application keyboardProtocol plumbing edges: unknown runtime values,
 * non-TTY runs, callback teardown, signal paths, and suspend/resume protocol restoration.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { createApplication } from '../src/index.js';
import type { KeyboardProtocolMode } from '../src/index.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter } from './app-shell.fixtures.js';

const KITTY_ENTER = '\x1b[>1u';
const KITTY_LEAVE = '\x1b[<u';
const PROTOCOL_BYTES = /\x1b\[>\d*u|\x1b\[<\d*u|\x1b\[>4;\d+m/;

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      altScreen: true,
      bracketedPaste: false,
      mouse: { sgr: false, drag: false, wheel: false },
      keyboard: { kittyFlags: true, modifyOtherKeys: true },
      ...override,
    },
  }).profile;
}

function makeApp(
  opts: {
    readonly keyboardProtocol?: KeyboardProtocolMode;
    readonly isTTY?: boolean;
    readonly requireTty?: boolean;
  } = {},
) {
  const runtime = new FakeRuntimeAdapter();
  const input = new FakeInput();
  const output = new CaptureStream();
  input.isTTY = opts.isTTY ?? true;
  output.isTTY = opts.isTTY ?? true;
  const app = createApplication({
    caps: caps(),
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 20, height: 4 },
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
    requireTty: opts.requireTty ?? true,
    ...(opts.keyboardProtocol === undefined ? {} : { keyboardProtocol: opts.keyboardProtocol }),
  });
  return { app, runtime, input, output };
}

async function runQuit(app: ReturnType<typeof makeApp>['app']): Promise<void> {
  const running = app.run();
  app.loop.emitCommand('quit');
  await running;
}

test('unknown runtime keyboardProtocol value fails safe without protocol bytes', async () => {
  const { app, output } = makeApp({ keyboardProtocol: 'bogus' as KeyboardProtocolMode });
  await runQuit(app);
  expect(output.data).not.toMatch(PROTOCOL_BYTES);
});

test('non-TTY app run with requireTty false emits no protocol bytes', async () => {
  const { app, output } = makeApp({ keyboardProtocol: 'auto', isTTY: false, requireTty: false });
  await runQuit(app);
  expect(output.data).not.toMatch(PROTOCOL_BYTES);
  expect(output.data).not.toContain('\x1b[?1049h');
});

test('auto restores protocol on quit and clears run-owned loop callbacks', async () => {
  const { app, output } = makeApp({ keyboardProtocol: 'auto' });
  const running = app.run();
  expect(output.countOf(KITTY_ENTER)).toBe(1);
  expect(typeof app.loop.onFrame).toBe('function');
  app.loop.emitCommand('quit');
  await running;
  expect(output.countOf(KITTY_ENTER)).toBe(1);
  expect(output.countOf(KITTY_LEAVE)).toBe(1);
  expect(app.loop.onFrame).toBeUndefined();
  expect(app.loop.onCaret).toBeUndefined();
  expect(app.loop.writeClipboardText).toBeUndefined();
  expect(app.loop.readClipboardText).toBeUndefined();
});

test('suspend/resume in the app emits matching protocol leave/enter without duplicates', async () => {
  const { app, runtime, output } = makeApp({ keyboardProtocol: 'auto' });
  const running = app.run();
  runtime.emit('suspend');
  expect(output.countOf(KITTY_LEAVE)).toBe(1);
  runtime.emit('continue');
  expect(output.countOf(KITTY_ENTER)).toBe(2);
  expect(output.countOf(KITTY_LEAVE)).toBe(1);
  app.loop.emitCommand('quit');
  await running;
  expect(output.countOf(KITTY_ENTER)).toBe(2);
  expect(output.countOf(KITTY_LEAVE)).toBe(2);
});
