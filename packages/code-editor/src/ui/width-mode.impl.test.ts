/**
 * Implementation tests — code-editor UI width-mode mount sync and presentation edges.
 */
import { test, expect } from 'vitest';
import { Group, createRenderRoot, resolveCapabilities } from '@jsvision/ui';
import type { CapabilityProfile } from '@jsvision/core';
import { createCodeEditorController } from '../controller.js';
import { createDocumentModel } from '../document/model.js';
import { createEnglishCodeEditorI18n } from '../i18n/catalog.js';
import { clipCodeEditorDisplayText, formatCodeEditorDiagnosticOverlay } from '../i18n/presentation.js';
import { projectCodeEditorSearchPresentation } from './search-presentation.js';
import { CodeEditor } from './code-editor.js';

function capsWith(widthMode: 'wcwidth' | 'ambiguous-wide'): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { colorDepth: 'truecolor', unicode: { utf8: true, widthMode }, glyphs: { boxDrawing: true } },
  }).profile;
}

test('mounting under a render root syncs document width mode before interaction', () => {
  const controller = createCodeEditorController({
    document: createDocumentModel({ text: '¡a' }),
  });
  const editor = new CodeEditor({ controller });
  editor.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: 10, height: 2 } });
  const root = new Group();
  root.add(editor);
  const render = createRenderRoot({ width: 10, height: 2 }, { caps: capsWith('ambiguous-wide') });
  render.mount(root);
  expect(controller.document.widthMode).toBe('ambiguous-wide');
  expect(controller.document.visualColumnAt(1)).toBe(2);
});

test('presentation helpers clip and format with an explicit width mode', () => {
  const i18n = createEnglishCodeEditorI18n();
  expect(clipCodeEditorDisplayText('¡¡x', 3, false, 'wcwidth')).toBe('¡¡x');
  expect(clipCodeEditorDisplayText('¡¡x', 3, false, 'ambiguous-wide')).toBe('¡');
  const rows = formatCodeEditorDiagnosticOverlay(
    { kind: 'diagnostic', items: ['¡¡'], selected: 0 },
    i18n,
    2,
    'ambiguous-wide',
  );
  expect(rows[0]).toBe('¡');
  const search = projectCodeEditorSearchPresentation(
    {
      open: true,
      replace: false,
      activeField: 'query',
      query: 'abc',
      replacement: '',
      caseSensitive: false,
      current: 0,
      total: 1,
    },
    i18n,
    2,
    'ambiguous-wide',
  );
  expect(search.rows[0]?.length).toBeGreaterThan(0);
});
