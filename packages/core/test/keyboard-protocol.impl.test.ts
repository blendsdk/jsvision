/**
 * Implementation tests — keyboard protocol resolution edges, explicit mode option behavior,
 * restore idempotency/non-TTY, lifecycle ordering, and host option teardown.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '../src/engine/capability/index.js';
import type { CapabilityProfile, DeepPartial } from '../src/engine/capability/index.js';
import { enterMode, leaveMode, resolveKeyboardProtocol } from '../src/engine/host/modes.js';
import { createRestore } from '../src/engine/host/restore.js';
import { createHost } from '../src/engine/host/host.js';
import type { KeyboardProtocolMode } from '../src/engine/host/types.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter } from './host-doubles.js';

const KITTY_ENTER = '\x1b[>1u';
const KITTY_LEAVE = '\x1b[<u';
const XTERM_ENTER = '\x1b[>4;2m';
const XTERM_LEAVE = '\x1b[>4;0m';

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

const KITTY_CAPS = caps({ keyboard: { kittyFlags: true, modifyOtherKeys: true } });
const XTERM_CAPS = caps({ keyboard: { kittyFlags: false, modifyOtherKeys: true } });
const NO_KB_CAPS = caps({ keyboard: { kittyFlags: false, modifyOtherKeys: false } });

test('resolveKeyboardProtocol maps off/undefined/unknown to null and auto by caps order', () => {
  expect(resolveKeyboardProtocol(KITTY_CAPS, undefined)).toBe(null);
  expect(resolveKeyboardProtocol(KITTY_CAPS, 'off')).toBe(null);
  expect(resolveKeyboardProtocol(KITTY_CAPS, 'unknown' as KeyboardProtocolMode)).toBe(null);
  expect(resolveKeyboardProtocol(KITTY_CAPS, 'auto')).toBe('kitty');
  expect(resolveKeyboardProtocol(XTERM_CAPS, 'auto')).toBe('modifyOtherKeys');
  expect(resolveKeyboardProtocol(NO_KB_CAPS, 'auto')).toBe(null);
});

test('explicit mode options append enter protocol and prepend leave protocol as strict inverse', () => {
  const kittyEnter = enterMode(NO_KB_CAPS, { focus: false, keyboardProtocol: 'kitty' });
  const kittyLeave = leaveMode(NO_KB_CAPS, { focus: false, keyboardProtocol: 'kitty' });
  expect(kittyEnter).toBe('\x1b[?1049h\x1b[?25l\x1b[?7l' + KITTY_ENTER);
  expect(kittyLeave).toBe(KITTY_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l');

  const xtermEnter = enterMode(NO_KB_CAPS, { focus: false, keyboardProtocol: 'modifyOtherKeys' });
  const xtermLeave = leaveMode(NO_KB_CAPS, { focus: false, keyboardProtocol: 'modifyOtherKeys' });
  expect(xtermEnter).toBe('\x1b[?1049h\x1b[?25l\x1b[?7l' + XTERM_ENTER);
  expect(xtermLeave).toBe(XTERM_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l');

  expect(enterMode(KITTY_CAPS, { focus: false, keyboardProtocol: null })).toBe('\x1b[?1049h\x1b[?25l\x1b[?7l');
  expect(leaveMode(KITTY_CAPS, { focus: false, keyboardProtocol: null })).toBe('\x1b[?7h\x1b[?25h\x1b[?1049l');
});

test('createRestore is idempotent and respects keyboardProtocol, teardown, and non-TTY', () => {
  const adapter = new FakeRuntimeAdapter();
  const output = new CaptureStream();
  const input = new FakeInput();
  const restore = createRestore({
    adapter,
    output: output.asOutput(),
    input: input.asInput(),
    caps: KITTY_CAPS,
    focus: false,
    keyboardProtocol: 'kitty',
    isTTY: true,
  });
  restore.run();
  restore.run(true);
  expect(output.data).toBe(KITTY_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l');
  expect(adapter.writeSyncCalls).toHaveLength(0);
  expect(adapter.rawModeCalls).toStrictEqual([false]);
  restore.teardown();
  expect(adapter.pendingExitHandlers).toBe(0);

  const nonTtyAdapter = new FakeRuntimeAdapter();
  const nonTtyOutput = new CaptureStream();
  nonTtyOutput.isTTY = false;
  const nonTty = createRestore({
    adapter: nonTtyAdapter,
    output: nonTtyOutput.asOutput(),
    input: new FakeInput(false).asInput(),
    caps: KITTY_CAPS,
    keyboardProtocol: 'kitty',
    isTTY: false,
  });
  nonTty.run();
  nonTty.run(true);
  expect(nonTtyOutput.data).toBe('');
  expect(nonTtyAdapter.rawModeCalls).toHaveLength(0);
  expect(nonTtyAdapter.writeSyncCalls).toHaveLength(0);
  nonTty.teardown();
});

test('non-TTY host with auto emits nothing, including the sync exit backstop', async () => {
  const adapter = new FakeRuntimeAdapter();
  const input = new FakeInput(false);
  const output = new CaptureStream();
  output.isTTY = false;
  const host = createHost({
    caps: KITTY_CAPS,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    focus: false,
    keyboardProtocol: 'auto',
  });
  await host.start();
  adapter.emitProcessExit();
  await host.stop();
  expect(output.data).toBe('');
  expect(adapter.rawModeCalls).toHaveLength(0);
  expect(adapter.writeSyncCalls).toHaveLength(0);
  expect(adapter.pendingExitHandlers).toBe(0);
  expect(adapter.pendingSignalHandlers).toBe(0);
});

test('host resolves keyboard protocol once from original caps and restarts cleanly', async () => {
  const adapter = new FakeRuntimeAdapter();
  const input = new FakeInput();
  const output = new CaptureStream();
  const host = createHost({
    caps: KITTY_CAPS,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    focus: false,
    keyboardProtocol: 'auto',
    env: { JSVISION_ASCII: '1' }, // effective caps degrade, but input/mode caps stay original
  });
  await host.start();
  await host.stop();
  await host.start();
  await host.stop();
  const enter = '\x1b[?1049h\x1b[?25l\x1b[?7l' + KITTY_ENTER;
  const leave = KITTY_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l';
  expect(output.data).toBe(enter + leave + enter + leave);
  expect(adapter.pendingSignalHandlers).toBe(0);
  expect(adapter.pendingExitHandlers).toBe(0);
});

test('suspend/resume with explicit modifyOtherKeys keeps exact leave/enter order', async () => {
  const adapter = new FakeRuntimeAdapter();
  const input = new FakeInput();
  const output = new CaptureStream();
  const host = createHost({
    caps: XTERM_CAPS,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    focus: false,
    keyboardProtocol: 'auto',
  });
  await host.start();
  output.data = '';
  adapter.emit('suspend');
  expect(output.data).toBe(XTERM_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l');
  adapter.emit('continue');
  expect(output.data).toBe(XTERM_LEAVE + '\x1b[?7h\x1b[?25h\x1b[?1049l' + '\x1b[?1049h\x1b[?25l\x1b[?7l' + XTERM_ENTER);
  await host.stop();
});
