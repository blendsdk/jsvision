/**
 * Specification tests — Unicode width-mode propagation through code-editor projection/presentation.
 */
import { test, expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/ui';
import type { CapabilityProfile } from '@jsvision/core';
import { createCodeEditorController } from '../controller.js';
import { createDocumentModel } from '../document/model.js';
import { clipCodeEditorDisplayText, formatCodeEditorStatus } from '../i18n/presentation.js';
import { createEnglishCodeEditorI18n } from '../i18n/catalog.js';
import { projectCodeEditorSearchPresentation } from './search-presentation.js';
import { CodeEditor } from './code-editor.js';

function capsWith(widthMode: 'wcwidth' | 'ambiguous-wide'): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      colorDepth: 'truecolor',
      unicode: { utf8: true, widthMode },
      glyphs: { boxDrawing: true },
    },
  }).profile;
}

function createController(text: string) {
  return createCodeEditorController({
    document: createDocumentModel({ text, uri: 'file:///fixture.ts', languageId: 'typescript', tabSize: 4 }),
  });
}

test('projection and caret use caps width mode and sync document geometry', () => {
  const controller = createController('¡a');
  const editor = new CodeEditor({ controller });
  const narrow = editor.project({ width: 10, height: 2, caps: capsWith('wcwidth') });
  expect(narrow.cells[0]?.slice(0, 3).map((c) => c.text)).toEqual(['¡', 'a', ' ']);
  expect(narrow.caret.x).toBe(0);

  controller.document.setSelection({ anchor: 2, head: 2 });
  const wide = editor.project({ width: 10, height: 2, caps: capsWith('ambiguous-wide') });
  expect(wide.cells[0]?.slice(0, 4).map((c) => c.text)).toEqual(['¡', ' ', 'a', ' ']);
  expect(wide.caret.x).toBe(3);
  expect(controller.document.widthMode).toBe('ambiguous-wide');
  expect(controller.document.visualColumnAt(2)).toBe(3);

  const back = editor.project({ width: 10, height: 2, caps: capsWith('wcwidth') });
  expect(back.cells[0]?.slice(0, 3).map((c) => c.text)).toEqual(['¡', 'a', ' ']);
  expect(back.caret.x).toBe(2);
  expect(controller.document.widthMode).toBe('wcwidth');
});

test('presentation clipping/status/search measure with the active width mode', () => {
  const i18n = createEnglishCodeEditorI18n();
  expect(clipCodeEditorDisplayText('¡¡', 2, false)).toBe('¡¡');
  expect(clipCodeEditorDisplayText('¡¡', 2, false, 'ambiguous-wide')).toBe('¡');
  expect(formatCodeEditorStatus({ language: '¡', line: 1, column: 1 }, i18n, 20, 'wcwidth')).toContain('¡');
  expect(formatCodeEditorStatus({ language: '¡', line: 1, column: 1 }, i18n, 20, 'ambiguous-wide')).toContain('¡');
  expect(
    projectCodeEditorSearchPresentation(
      {
        open: true,
        replace: false,
        activeField: 'query',
        query: '¡a',
        replacement: '',
        caseSensitive: false,
        current: 0,
        total: 1,
      },
      i18n,
      10,
      'ambiguous-wide',
    ).rowCount,
  ).toBe(1);
});
