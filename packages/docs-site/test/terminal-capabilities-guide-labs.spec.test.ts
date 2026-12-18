/**
 * Immutable oracle for the two Terminal capabilities & portability Guide laboratories.
 */
import { fallbackGlyph } from '@jsvision/core';
import type { CapabilityProfile, CapabilityResolution } from '@jsvision/core';
import { Button, View } from '@jsvision/ui';
import { describe, expect, test } from 'vitest';
import type { ExampleDefinition } from '../examples/_contract.js';
import { EXAMPLES } from '../examples/index.js';
import {
  absoluteOrigin,
  buildLabExample,
  collectTemplate1Evidence,
  dispatchExampleAction,
  frameText,
  viewsIn,
} from './example-lab-harness.js';

const RESOLUTION_ID = 'guides/capability-resolution';
const FALLBACK_ID = 'guides/portable-fallbacks';
const labIds = [RESOLUTION_ID, FALLBACK_ID] as const;

interface CapabilityResolutionPanel extends View {
  readonly lessonName: 'Capability resolution evidence';
  readonly scenarioName: 'Unknown' | 'Environment' | 'Runtime query' | 'Override';
  readonly scenarioChanges: number;
  readonly evidenceChecks: number;
  readonly unsupportedClaims: number;
  readonly passthroughBytes: number;
  readonly resolution: CapabilityResolution;
  readonly cleanupCount: number;
  whenRuntimeReady(): Promise<void>;
}

interface PortableFallbackPanel extends View {
  readonly lessonName: 'Portable fallback evidence';
  readonly profileName:
    'Rich' | 'Monochrome' | 'No mouse' | 'ASCII' | 'SSH' | 'tmux' | 'Windows' | 'Browser' | 'Narrow';
  readonly profileChanges: number;
  readonly renderedChecks: number;
  readonly unsupportedClaims: number;
  readonly clippingFailures: number;
  readonly profile: CapabilityProfile;
  readonly renderedGlyphs: string;
  readonly keyboardAvailable: boolean;
  readonly cleanupCount: number;
}

function registryEntry(id: string) {
  return EXAMPLES.find((candidate) => candidate.id === id);
}

async function loadDefinition(id: string): Promise<ExampleDefinition> {
  const entry = registryEntry(id);
  if (entry === undefined) throw new Error(`missing example registry entry: ${id}`);
  return (await entry.load()).default;
}

function resolutionPanel(dialog: View): CapabilityResolutionPanel {
  const panel = viewsIn(dialog).find(
    (view): view is CapabilityResolutionPanel =>
      'lessonName' in view && view.lessonName === 'Capability resolution evidence',
  );
  if (panel === undefined) throw new Error('the capability-resolution laboratory is missing its panel');
  return panel;
}

function fallbackPanel(dialog: View): PortableFallbackPanel {
  const panel = viewsIn(dialog).find(
    (view): view is PortableFallbackPanel => 'lessonName' in view && view.lessonName === 'Portable fallback evidence',
  );
  if (panel === undefined) throw new Error('the portable-fallback laboratory is missing its panel');
  return panel;
}

function clickButton(app: ReturnType<typeof buildLabExample>['app'], dialog: View, label: string): void {
  const button = viewsIn(dialog).find(
    (view): view is Button => view instanceof Button && view.activation.label === label,
  );
  if (button === undefined) throw new Error(`the capability laboratory is missing "${label}"`);
  const origin = absoluteOrigin(button);
  dispatchExampleAction(app, {
    kind: 'mouse',
    gesture: 'click',
    at: { x: origin.x + Math.floor(button.bounds.width / 2), y: origin.y },
  });
}

function resizeDialog(
  app: ReturnType<typeof buildLabExample>['app'],
  dialog: ReturnType<typeof buildLabExample>['dialog'],
): void {
  const origin = absoluteOrigin(dialog);
  const corner = {
    x: origin.x + dialog.bounds.width - 1,
    y: origin.y + dialog.bounds.height - 1,
  };
  dispatchExampleAction(app, {
    kind: 'mouse',
    gesture: 'drag',
    at: corner,
    to: { x: corner.x + 9, y: corner.y + 3 },
  });
}

describe('Terminal capability laboratories contract', () => {
  test('should register two distinct accurately described application laboratories', async () => {
    expect(registryEntry(RESOLUTION_ID)).toMatchObject({
      id: RESOLUTION_ID,
      kind: 'app',
      themeMenu: true,
      sourcePath: 'examples/guides/capability-resolution.ts',
    });
    expect(registryEntry(FALLBACK_ID)).toMatchObject({
      id: FALLBACK_ID,
      kind: 'app',
      themeMenu: true,
      sourcePath: 'examples/guides/portable-fallbacks.ts',
    });
    const resolution = await loadDefinition(RESOLUTION_ID);
    const fallback = await loadDefinition(FALLBACK_ID);
    expect(resolution.blurb).toMatch(/profile.+reason.+query.+override/iu);
    expect(fallback.blurb).toMatch(/SSH.+tmux.+Windows.+browser.+mouse.+glyph/iu);
  });

  test.each(labIds)('should open %s as a centered compact Classic template1 application', async (id) => {
    const { app, dialog } = buildLabExample(id, await loadDefinition(id));
    const evidence = collectTemplate1Evidence(app, dialog);
    expect(evidence.viewport).toEqual({ width: 80, height: 24 });
    expect(evidence.dialogInterior.join('\n')).toMatch(/profile|reason|evidence|fallback/iu);
    app.loop.dispose();
  });

  test('should explain unknown, environment, query, and override scenarios by keyboard', async () => {
    const { app, dialog } = buildLabExample(RESOLUTION_ID, await loadDefinition(RESOLUTION_ID));
    const panel = resolutionPanel(dialog);
    await panel.whenRuntimeReady();
    const observed = new Set([panel.scenarioName]);
    for (let index = 0; index < 3; index += 1) {
      dispatchExampleAction(app, { kind: 'key', key: 'E', modifiers: ['Alt'] });
      observed.add(panel.scenarioName);
      expect(panel.evidenceChecks).toBe(index + 1);
      expect(panel.unsupportedClaims).toBe(0);
      const expectedReason =
        panel.scenarioName === 'Environment'
          ? 'env'
          : panel.scenarioName === 'Runtime query'
            ? 'runtime'
            : panel.scenarioName === 'Override'
              ? 'override'
              : 'default';
      expect(Object.values(panel.resolution.reasons)).toContain(expectedReason);
      expect(frameText(app)).toContain(`colorDepth=${panel.resolution.profile.colorDepth}`);
      expect(frameText(app)).toContain(`(${panel.resolution.reasons.colorDepth})`);
    }
    expect(observed).toEqual(new Set(['Unknown', 'Environment', 'Runtime query', 'Override']));
    expect(panel.passthroughBytes).toBeGreaterThanOrEqual(0);
    app.loop.dispose();
  });

  test('should provide mouse parity for evidence inspection without accessing visitor state', async () => {
    const { app, dialog } = buildLabExample(RESOLUTION_ID, await loadDefinition(RESOLUTION_ID));
    const panel = resolutionPanel(dialog);
    await panel.whenRuntimeReady();
    clickButton(app, dialog, 'Explain next');
    expect(panel.scenarioChanges).toBe(1);
    expect(panel.evidenceChecks).toBe(1);
    expect(frameText(app)).toMatch(/deterministic fixture|no live query|simulated/iu);
    app.loop.dispose();
  });

  test('should adapt honestly across all declared portable profiles', async () => {
    const { app, dialog } = buildLabExample(FALLBACK_ID, await loadDefinition(FALLBACK_ID));
    const panel = fallbackPanel(dialog);
    const observed = new Set([panel.profileName]);
    for (let index = 0; index < 8; index += 1) {
      dispatchExampleAction(app, { kind: 'key', key: 'P', modifiers: ['Alt'] });
      observed.add(panel.profileName);
      expect(panel.renderedChecks).toBe(index + 1);
      expect(panel.unsupportedClaims).toBe(0);
      expect(panel.clippingFailures).toBe(0);
      expect(panel.keyboardAvailable).toBe(true);
      const expectedBorder = fallbackGlyph('│', panel.profile);
      const expectedBlock = fallbackGlyph('█', panel.profile);
      expect(panel.renderedGlyphs).toContain(expectedBorder);
      expect(panel.renderedGlyphs).toContain(expectedBlock);
      expect(frameText(app)).toContain(panel.renderedGlyphs);
      expect(frameText(app)).toMatch(/(?:keyboard-only|mono|ASCII|remote|multiplexer|win32|browser|narrow|rich)/iu);
    }
    expect(observed).toEqual(
      new Set(['Rich', 'Monochrome', 'No mouse', 'ASCII', 'SSH', 'tmux', 'Windows', 'Browser', 'Narrow']),
    );
    app.loop.dispose();
  });

  test.each(labIds)('should keep %s padded and unclipped through resize, maximize, and restore', async (id) => {
    const { app, dialog } = buildLabExample(id, await loadDefinition(id));
    const compact = { ...dialog.bounds };
    resizeDialog(app, dialog);
    collectTemplate1Evidence(app, dialog, { startup: 'resized' });
    expect(frameText(app)).toMatch(/profile|evidence|fallback|reason/iu);
    dispatchExampleAction(app, { kind: 'key', key: 'z', modifiers: ['Alt'] });
    collectTemplate1Evidence(app, dialog, { startup: 'maximized' });
    dispatchExampleAction(app, { kind: 'key', key: 'z', modifiers: ['Alt'] });
    expect(dialog.bounds).not.toEqual(compact);
    collectTemplate1Evidence(app, dialog, { startup: 'resized' });
    app.loop.dispose();
  });

  test.each(labIds)('should clean up %s ownership exactly once', async (id) => {
    const { app, dialog } = buildLabExample(id, await loadDefinition(id));
    const panel = id === RESOLUTION_ID ? resolutionPanel(dialog) : fallbackPanel(dialog);
    app.loop.dispose();
    expect(panel.cleanupCount).toBe(1);
    expect(() => app.loop.dispose()).not.toThrow();
    expect(panel.cleanupCount).toBe(1);
  });
});
