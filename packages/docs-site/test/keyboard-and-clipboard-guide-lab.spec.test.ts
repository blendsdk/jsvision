/** Immutable oracle for the Clipboard boundary Guide laboratory. */
import { Button, View, createRoot } from '@jsvision/ui';
import { describe, expect, test } from 'vitest';
import type { ExampleDefinition } from '../examples/_contract.js';
import { EXAMPLES } from '../examples/index.js';
import {
  absoluteOrigin,
  buildLabExample,
  collectTemplate1Evidence,
  dispatchExampleAction,
  frameText,
  key,
  viewsIn,
} from './example-lab-harness.js';

const labId = 'guides/clipboard-boundary';
function registryEntry() {
  return EXAMPLES.find((candidate) => candidate.id === labId);
}
async function loadDefinition(): Promise<ExampleDefinition> {
  const entry = registryEntry();
  if (entry === undefined) throw new Error(`Missing example registry entry: ${labId}`);
  return (await entry.load()).default;
}
function resizeDialog(
  app: ReturnType<typeof buildLabExample>['app'],
  dialog: ReturnType<typeof buildLabExample>['dialog'],
): void {
  const origin = absoluteOrigin(dialog);
  const from = {
    x: origin.x + dialog.bounds.width - 1,
    y: origin.y + dialog.bounds.height - 1,
  };
  dispatchExampleAction(app, {
    kind: 'mouse',
    gesture: 'drag',
    at: from,
    to: { x: from.x + 8, y: from.y + 3 },
  });
}
function clickButton(
  app: ReturnType<typeof buildLabExample>['app'],
  dialog: ReturnType<typeof buildLabExample>['dialog'],
  label: string,
): void {
  const button = viewsIn(dialog).find(
    (view): view is Button => view instanceof Button && view.activation.label === label,
  );
  if (button === undefined) throw new Error(`Clipboard laboratory is missing "${label}"`);
  const origin = absoluteOrigin(button);
  dispatchExampleAction(app, {
    kind: 'mouse',
    gesture: 'click',
    at: { x: origin.x + 1, y: origin.y },
  });
}

describe('Clipboard boundary laboratory contract', () => {
  test('registers the catalog-declared Guide laboratory as an application', () => {
    expect(registryEntry()).toMatchObject({
      id: labId,
      kind: 'app',
      sourcePath: 'examples/guides/clipboard-boundary.ts',
    });
  });
  test('opens in a compact centered padded Classic template1 shell at 80x24', async () => {
    const definition = await loadDefinition();
    createRoot((dispose) => {
      const { app, dialog } = buildLabExample(labId, definition);
      const evidence = collectTemplate1Evidence(app, dialog);
      const desktop = app.desktop;
      if (desktop === undefined) throw new Error('template1 requires a desktop');

      expect(evidence.viewport).toEqual({ width: 80, height: 24 });
      expect(dialog.closable).toBe(false);
      expect(dialog.background).toBeUndefined();
      expect(dialog.centered).toBe(true);
      expect(dialog.bounds.x).toBeGreaterThan(0);
      expect(dialog.bounds.y).toBeGreaterThan(0);
      expect(dialog.bounds.x + dialog.bounds.width).toBeLessThan(desktop.bounds.width);
      expect(dialog.bounds.y + dialog.bounds.height).toBeLessThan(desktop.bounds.height);
      expect(evidence.dialogInterior.join('\n')).toMatch(/(?:Alt|Ctrl|Enter|mouse|click)/i);

      app.loop.dispose();
      expect(dialog.mounted).toBe(false);
      dispose();
    });
  });
  test('stays padded and unclipped through resize, maximize, and restore', async () => {
    const definition = await loadDefinition();
    createRoot((dispose) => {
      const { app, dialog } = buildLabExample(labId, definition, {
        viewport: { width: 120, height: 40 },
      });
      const authored = { ...dialog.bounds };

      resizeDialog(app, dialog);
      expect(dialog.bounds.width).toBeGreaterThan(authored.width);
      expect(dialog.bounds.height).toBeGreaterThan(authored.height);
      const resized = { ...dialog.bounds };
      collectTemplate1Evidence(app, dialog, { startup: 'resized' });

      dialog.zoom();
      app.loop.renderRoot.flush();
      app.loop.renderRoot.flush();
      collectTemplate1Evidence(app, dialog, { startup: 'maximized' });

      dialog.zoom();
      app.loop.renderRoot.flush();
      app.loop.renderRoot.flush();
      expect(dialog.bounds).toEqual(resized);
      collectTemplate1Evidence(app, dialog, { startup: 'resized' });

      app.loop.dispose();
      expect(dialog.mounted).toBe(false);
      dispose();
    });
  });
  test('uses only a deterministic virtual host and shows unavailable, denied, and authorized copy', async () => {
    const definition = await loadDefinition();
    createRoot((dispose) => {
      const { app, dialog } = buildLabExample(labId, definition);
      expect(frameText(app)).toMatch(/Host seam:\s*virtual/i);
      expect(frameText(app)).toMatch(/Visitor clipboard:\s*never requested/i);
      expect(frameText(app)).toMatch(/Authorization:\s*unavailable/i);

      app.loop.dispatch(key('c', { alt: true }));
      expect(frameText(app)).toMatch(/Copy:\s*local success[\s\S]{0,100}host unavailable/i);

      app.loop.dispatch(key('a', { alt: true }));
      expect(frameText(app)).toMatch(/Authorization:\s*denied/i);
      app.loop.dispatch(key('c', { alt: true }));
      expect(frameText(app)).toMatch(/Copy:\s*local success[\s\S]{0,100}host denied/i);

      app.loop.dispatch(key('a', { alt: true }));
      expect(frameText(app)).toMatch(/Authorization:\s*authorized/i);
      app.loop.dispatch(key('c', { alt: true }));
      expect(frameText(app)).toMatch(/Host write:\s*success/i);

      clickButton(app, dialog, 'Copy sample');
      expect(frameText(app)).toMatch(/Action source:\s*mouse/i);
      app.loop.dispose();
      dispose();
    });
  });
  test('shows canonical fallback and stale async results without leaking clipboard content', async () => {
    const definition = await loadDefinition();
    createRoot((dispose) => {
      const { app } = buildLabExample(labId, definition);
      app.loop.dispatch(key('f', { alt: true }));
      app.loop.dispatch(key('v', { alt: true }));
      expect(frameText(app)).toMatch(/Paste:\s*canonical fallback/i);
      expect(frameText(app)).toMatch(/Diagnostic:\s*host clipboard read failed/i);
      expect(frameText(app)).not.toMatch(/HOST-SECRET-42|visitor-owned text/i);

      app.loop.dispatch(key('p', { alt: true }));
      expect(frameText(app)).toMatch(/Native read:\s*pending/i);
      app.loop.dispatch(key('n', { alt: true }));
      app.loop.dispatch(key('r', { alt: true }));
      expect(frameText(app)).toMatch(/Paste:\s*stale result discarded/i);
      expect(frameText(app)).toMatch(/Reason:\s*focus changed/i);
      app.loop.dispose();
      dispose();
    });
  });
  test('keeps keyboard, mouse, non-colour, and ASCII-safe evidence visible and cleans up', async () => {
    const definition = await loadDefinition();
    let mountedViews: View[] = [];
    createRoot((dispose) => {
      const { app, dialog } = buildLabExample(labId, definition);
      mountedViews = viewsIn(dialog);
      const text = frameText(app);
      expect(text).toMatch(/Alt\+[ACFV]/);
      expect(text).toMatch(/(?:Authorization|Copy|Paste|Diagnostic):/i);
      expect(text).toMatch(/(?:yes|no|success|denied|unavailable|fallback)/i);
      expect(text).toContain('>');
      expect(viewsIn(dialog).some((view) => view.focusable)).toBe(true);
      app.loop.dispose();
      dispose();
    });
    expect(mountedViews.length).toBeGreaterThan(0);
    expect(mountedViews.every((view) => !view.mounted && view.scope === null)).toBe(true);
  });
});
