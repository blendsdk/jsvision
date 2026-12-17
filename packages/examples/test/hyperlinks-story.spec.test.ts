/**
 * Specification tests — kitchen-sink Hyperlinks story contract.
 *
 * Immutable oracle: the story must be registered with its metadata, paint linked cells and
 * capability status, serialize OSC 8 only under supported caps, and preserve plain layout.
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

function caps(override: DeepPartial<CapabilityProfile> = {}): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { unicode: { utf8: true }, colorDepth: 'truecolor', ...override },
  }).profile;
}
function context(c: CapabilityProfile): StoryContext {
  return { caps: c, width: 72, height: 16 };
}
function frameText(view: View, c: CapabilityProfile) {
  const rr = createRenderRoot({ width: 72, height: 16 }, { caps: c, schedule: () => {} });
  rr.mount(at(view, 0, 0, 72, 16));
  const rows = rr.buffer().rows();
  const text = rows.map((row) => row.map((cell) => cell.char).join('')).join('\n');
  const links = rows.flat().map((cell) => cell.link);
  const layout = rows.map((row) => row.map((cell) => ({ char: cell.char, width: cell.width })));
  return { bytes: rr.serialize(), text, links, layout };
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

test('ST-12: unsupported caps keep identical layout/text with no OSC 8 output', () => {
  const story = STORIES.find((candidate) => candidate.id === STORY_ID);
  expect(story).toBeTruthy();
  const supported = caps({ osc: { hyperlink8: true } });
  const unsupported = caps({ osc: { hyperlink8: false } });
  const on = frameText(story!.build(context(supported)), supported);
  const off = frameText(story!.build(context(unsupported)), unsupported);
  expect(off.text).toBe(on.text);
  expect(off.layout).toEqual(on.layout);
  expect(off.bytes).not.toContain('\x1b]8');
  expect(on.bytes).toContain('\x1b]8');
});

test('ST-12: story exposes a visible capability status hint', () => {
  const story = STORIES.find((candidate) => candidate.id === STORY_ID);
  const supported = caps({ osc: { hyperlink8: true } });
  const on = frameText(story!.build(context(supported)), supported);
  expect(on.text).toMatch(/OSC 8|link/i);
  const noCaps = caps({ osc: { hyperlink8: false } });
  const off = frameText(story!.build(context(noCaps)), noCaps);
  expect(off.text).toMatch(/plain|fallback|unsupported/i);
});
