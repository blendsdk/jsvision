/**
 * Specification tests — opt-in enhanced keyboard protocol (ST-1, ST-2): default-off bytes,
 * auto selection matrix, exact sequence order, restore/stop/signal/suspend paths, and non-TTY.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '../src/engine/capability/index.js';
import type { CapabilityProfile, DeepPartial } from '../src/engine/capability/index.js';
import { createHost } from '../src/engine/host/host.js';
import { enterMode, leaveMode } from '../src/engine/host/modes.js';
import type { KeyboardProtocolMode } from '../src/engine/host/types.js';
import { CaptureStream, FakeInput, FakeRuntimeAdapter, expectExit } from './host-doubles.js';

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

const KITTY_CAPS = caps({ keyboard: { kittyFlags: true, modifyOtherKeys: true } });

function harness(profile: CapabilityProfile, keyboardProtocol?: KeyboardProtocolMode) {
  const adapter = new FakeRuntimeAdapter();
  const input = new FakeInput();
  const output = new CaptureStream();
  const host = createHost({
    caps: profile,
    runtime: adapter,
    input: input.asInput(),
    output: output.asOutput(),
    focus: false,
    ...(keyboardProtocol === undefined ? {} : { keyboardProtocol }),
  });
  return { host, adapter, input, output };
}

test('ST-1: direct enterMode/leaveMode default to no keyboard protocol bytes even with supporting caps', () => {
  expect(enterMode(KITTY_CAPS, { focus: false })).toBe(MODES_ENTER);
  expect(leaveMode(KITTY_CAPS, { focus: false })).toBe(MODES_LEAVE);
  expect(enterMode(KITTY_CAPS, { focus: false })).not.toMatch(PROTOCOL_BYTES);
  expect(leaveMode(KITTY_CAPS, { focus: false })).not.toMatch(PROTOCOL_BYTES);
});

test('ST-1: host defaults to off and emits no keyboard-protocol bytes', async () => {
  const { host, output } = harness(KITTY_CAPS);
  await host.start();
  await host.stop();
  expect(output.data).toBe(MODES_ENTER + MODES_LEAVE);
  expect(output.data).not.toMatch(PROTOCOL_BYTES);
});

test('ST-1: explicit off and unknown runtime values fail safe with no protocol bytes', async () => {
  const modes: readonly KeyboardProtocolMode[] = ['off', 'bogus' as KeyboardProtocolMode];
  for (const mode of modes) {
    const { host, output } = harness(KITTY_CAPS, mode);
    await host.start();
    await host.stop();
    expect(output.data, mode).toBe(MODES_ENTER + MODES_LEAVE);
  }
});

test('ST-2: auto selects Kitty with exact enter/leave order and idempotent stop', async () => {
  const { host, output } = harness(KITTY_CAPS, 'auto');
  await host.start();
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER);
  await host.stop();
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER + KITTY_LEAVE + MODES_LEAVE);
  const after = output.data;
  await host.stop();
  expect(output.data).toBe(after);
});

test('ST-2: auto prefers Kitty, falls back to modifyOtherKeys, and emits none when unsupported', async () => {
  const xtq = harness(caps({ keyboard: { kittyFlags: false, modifyOtherKeys: true } }), 'auto');
  await xtq.host.start();
  await xtq.host.stop();
  expect(xtq.output.data).toBe(MODES_ENTER + XTERM_ENTER + XTERM_LEAVE + MODES_LEAVE);

  const none = harness(caps({ keyboard: { kittyFlags: false, modifyOtherKeys: false } }), 'auto');
  await none.host.start();
  await none.host.stop();
  expect(none.output.data).toBe(MODES_ENTER + MODES_LEAVE);
  expect(none.output.data).not.toMatch(PROTOCOL_BYTES);
});

test('ST-2: signal restore writes matching leave bytes exactly once and disarms exit backstop', async () => {
  const { host, adapter, output } = harness(KITTY_CAPS, 'auto');
  await host.start();
  expectExit(() => adapter.emit('interrupt'));
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER + KITTY_LEAVE + MODES_LEAVE);
  adapter.emitProcessExit();
  expect(adapter.writeSyncCalls).toHaveLength(0);
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER + KITTY_LEAVE + MODES_LEAVE);
  await host.stop();
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER + KITTY_LEAVE + MODES_LEAVE);
});

test('ST-2: process-exit backstop writes matching leave synchronously once', async () => {
  const { host, adapter, output } = harness(KITTY_CAPS, 'auto');
  await host.start();
  adapter.emitProcessExit();
  expect(adapter.writeSyncCalls).toHaveLength(1);
  expect(adapter.writeSyncCalls[0]?.data).toBe(KITTY_LEAVE + MODES_LEAVE);
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER);
  await host.stop();
  expect(output.data).toBe(MODES_ENTER + KITTY_ENTER);
  expect(adapter.writeSyncCalls).toHaveLength(1);
});

test('ST-2: suspend leaves with protocol then raw-off; resume re-enters with same protocol', async () => {
  const { host, adapter, output } = harness(KITTY_CAPS, 'auto');
  await host.start();
  output.data = '';
  adapter.emit('suspend');
  expect(output.data).toBe(KITTY_LEAVE + MODES_LEAVE);
  expect(adapter.rawModeCalls[adapter.rawModeCalls.length - 1]).toBe(false);
  const suspendedLength = output.data.length;
  adapter.emit('continue');
  expect(adapter.rawModeCalls[adapter.rawModeCalls.length - 1]).toBe(true);
  expect(output.data.slice(suspendedLength)).toBe(MODES_ENTER + KITTY_ENTER);
  await host.stop();
  expect(output.data).toBe(KITTY_LEAVE + MODES_LEAVE + MODES_ENTER + KITTY_ENTER + KITTY_LEAVE + MODES_LEAVE);
});

test('ST-2: non-TTY host writes no mode or keyboard sequences', async () => {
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
  await host.stop();
  expect(output.data).toBe('');
  expect(adapter.rawModeCalls).toHaveLength(0);
  expect(adapter.writeSyncCalls).toHaveLength(0);
});
