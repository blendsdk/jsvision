/**
 * Specification tests — Application keyboardProtocol option forwarding (ST-3): default off,
 * explicit auto protocol activation/restore, modifyOtherKeys fallback, and public type availability.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { createApplication } from '../src/index.js';
import type { ApplicationOptions, KeyboardProtocolMode } from '../src/index.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter } from './app-shell.fixtures.js';

const KITTY_ENTER = '\x1b[>1u';
const KITTY_LEAVE = '\x1b[<u';
const XTERM_ENTER = '\x1b[>4;2m';
const XTERM_LEAVE = '\x1b[>4;0m';
const MODES_ENTER = '\x1b[?1049h\x1b[?25l\x1b[?7l';
const MODES_LEAVE = '\x1b[?7h\x1b[?25h\x1b[?1049l';
const PROTOCOL_BYTES = /\x1b\[>\d*u|\x1b\[<\d*u|\x1b\[>4;\d+m/;

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      altScreen: true,
      bracketedPaste: false,
      mouse: { sgr: false, drag: false, wheel: false },
      ...override,
    },
  }).profile;
}

function makeApp(
  keyboardProtocol?: KeyboardProtocolMode,
  profile: CapabilityProfile = caps({ keyboard: { kittyFlags: true, modifyOtherKeys: true } }),
) {
  const runtime = new FakeRuntimeAdapter();
  const input = new FakeInput();
  const output = new CaptureStream();
  const app = createApplication({
    caps: profile,
    runtime,
    input: input.asInput(),
    output: output.asOutput(),
    viewport: { width: 20, height: 4 },
    warnAmbiguousWidth: false,
    adaptAmbiguousWidth: false,
    systemClipboard: false,
    ...(keyboardProtocol === undefined ? {} : { keyboardProtocol }),
  });
  return { app, runtime, input, output };
}

async function runQuit(app: ReturnType<typeof makeApp>['app']): Promise<void> {
  const running = app.run();
  app.loop.emitCommand('quit');
  await running;
}

test('ST-3: Application run defaults to off with no keyboard-protocol bytes', async () => {
  const { app, output } = makeApp();
  await runQuit(app);
  expect(output.data).toContain(MODES_ENTER);
  expect(output.data).toContain(MODES_LEAVE);
  expect(output.data).not.toMatch(PROTOCOL_BYTES);
});

test('ST-3: explicit off emits no protocol bytes', async () => {
  const { app, output } = makeApp('off');
  await runQuit(app);
  expect(output.data).not.toMatch(PROTOCOL_BYTES);
});

test('ST-3: explicit auto forwards Kitty activation on start and restores on quit', async () => {
  const { app, output } = makeApp('auto');
  const running = app.run();
  expect(output.countOf(KITTY_ENTER)).toBe(1);
  app.loop.emitCommand('quit');
  await running;
  expect(output.countOf(KITTY_ENTER)).toBe(1);
  expect(output.countOf(KITTY_LEAVE)).toBe(1);
  expect(output.data.indexOf(KITTY_LEAVE)).toBeLessThan(output.data.lastIndexOf('\x1b[?1049l'));
});

test('ST-3: auto uses modifyOtherKeys when Kitty is unsupported', async () => {
  const { app, output } = makeApp('auto', caps({ keyboard: { kittyFlags: false, modifyOtherKeys: true } }));
  await runQuit(app);
  expect(output.countOf(XTERM_ENTER)).toBe(1);
  expect(output.countOf(XTERM_LEAVE)).toBe(1);
  expect(output.data).not.toContain(KITTY_ENTER);
  expect(output.data).not.toContain(KITTY_LEAVE);
});

test('ST-3: ApplicationOptions and public UI entry expose KeyboardProtocolMode', () => {
  const mode: KeyboardProtocolMode = 'auto';
  const options: ApplicationOptions = { keyboardProtocol: mode };
  expect(options.keyboardProtocol).toBe('auto');
  const off: KeyboardProtocolMode = 'off';
  expect(off).toBe('off');
});
