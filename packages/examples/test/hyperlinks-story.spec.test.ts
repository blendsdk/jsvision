/**
 * Specification tests — kitchen-sink Hyperlinks story contract.
 *
 * Immutable oracle: the story must be registered with its metadata, paint linked cells and a
 * truthful capability status, serialize OSC 8 only under supported caps, and preserve layout
 * geometry and shared content while keeping all lines unclipped.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, DeepPartial } from '@jsvision/core';
import { createRenderRoot } from '@jsvision/ui';
import type { View } from '@jsvision/ui';
import { STORIES } from '../kitchen-sink/stories/index.js';
import { at } from '../kitchen-sink/story.js';
import type { StoryContext } from '../kitchen-sink/story.js';

const STORY_ID = 'foundations/hyperlinks';
const STATUS_ROW = 6;

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { unicode: { utf8: true }, colorDepth: 'truecolor', ...override },
  }).profile;
}
function context(c: CapabilityProfile, width = 72, height = 16): StoryContext {
  return { caps: c, width, height };
}
function frameText(view: View, c: CapabilityProfile, width = 72, height = 16) {
  const rr = createRenderRoot({ width, height }, { caps: c, schedule: () => {} });
  rr.mount(at(view, 0, 0, width, height));
  const bytes = rr.serialize();
  const rows = rr.buffer().rows();
  rr.unmount();
  const lines = rows.map((row) => row.map((cell) => cell.char).join(''));
  const links = rows.flat().map((cell) => cell.link);
  const layout = rows.map((row) => row.map((cell) => ({ char: cell.char, width: cell.width })));
  return { bytes, text: lines.join('\n'), lines, links, layout };
}

test('ST-12: foundations/hyperlinks story is registered with metadata and linked spans', () => {
  const story = STORIES.find((candidate) => candidate.id === STORY_ID);
  expect(story).toBeTruthy();
  expect(story?.category).toBe('Foundations');
  expect(story?.title).toBeTruthy();
  expect(story?.blurb).toMatch(/link/i);
  const supported = caps({ osc: { hyperlink8: true } });
  const result = frameText(story!.build(context(supported)), supported);
  expect(result.text).toMatch(/Hyperlinks/i);
  expect(result.links.some((link) => typeof link === 'string' && /^https:\/\//.test(link))).toBe(true);
  expect(result.bytes).toContain('\x1b]8;;https://');
  expect(result.bytes).toContain('\x1b]8;;\x1b\\');
});

test('ST-12: unsupported caps keep layout geometry/shared content with no OSC 8 output', () => {
  const story = STORIES.find((candidate) => candidate.id === STORY_ID);
  expect(story).toBeTruthy();
  const supported = caps({ osc: { hyperlink8: true } });
  const unsupported = caps({ osc: { hyperlink8: false } });
  const on = frameText(story!.build(context(supported)), supported);
  const off = frameText(story!.build(context(unsupported)), unsupported);
  // Every cell keeps the same display width; shared content rows are cell-for-cell identical.
  expect(off.layout.flat().map((cell) => cell.width)).toEqual(on.layout.flat().map((cell) => cell.width));
  expect(off.layout.slice(0, STATUS_ROW)).toEqual(on.layout.slice(0, STATUS_ROW));
  expect(off.layout.slice(STATUS_ROW + 1)).toEqual(on.layout.slice(STATUS_ROW + 1));
  expect(on.lines[STATUS_ROW]).toMatch(/OSC 8 links: supported/);
  expect(off.lines[STATUS_ROW]).toMatch(/plain-text fallback/);
  expect(off.bytes).not.toContain('\x1b]8');
  expect(on.bytes).toContain('\x1b]8');
});

test('ST-12: story capability status and instructions stay unclipped at 54x12 and 48x12', () => {
  const story = STORIES.find((candidate) => candidate.id === STORY_ID);
  expect(story).toBeTruthy();
  for (const [width, height] of [
    [54, 12],
    [48, 12],
  ] as const) {
    const supported = caps({ osc: { hyperlink8: true } });
    const on = frameText(story!.build(context(supported, width, height)), supported, width, height);
    const joinedOn = on.lines.join('\n');
    expect(joinedOn).toContain('OSC 8 links: supported. Click a label.');
    expect(joinedOn).toContain('URLs validated; layout stays identical.');
    expect(joinedOn).toContain('Try clicking a link in an OSC 8 terminal.');

    const unsupported = caps({ osc: { hyperlink8: false } });
    const off = frameText(story!.build(context(unsupported, width, height)), unsupported, width, height);
    const joinedOff = off.lines.join('\n');
    expect(joinedOff).toContain('OSC 8 links: plain-text fallback.');
    expect(joinedOff).toContain('URLs validated; layout stays identical.');
    expect(joinedOff).toContain('Try clicking a link in an OSC 8 terminal.');
  }
});
