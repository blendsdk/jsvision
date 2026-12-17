import { resolveCapabilities } from '@jsvision/core';
import { describe, expect, it } from 'vitest';

import { createCodeEditorController } from '../controller.js';
import { createDocumentModel } from '../document/model.js';
import { documentRevision } from '../document/types.js';
import type { LocalLanguageResult, SyntaxSpan } from '../languages/contracts.js';
import { typescriptLanguageAdapter } from '../languages/typescript.js';
import { createLanguageScheduler } from '../languages/scheduler.js';
import { CodeEditor } from './code-editor.js';

const caps = resolveCapabilities({
  env: {},
  platform: 'linux',
  override: { colorDepth: 'truecolor', unicode: { utf8: true }, glyphs: { boxDrawing: true } },
}).profile;

const syntaxRoles = new Set([
  'keyword',
  'comment',
  'string',
  'number',
  'operator',
  'punctuation',
  'variable',
  'property',
  'function',
  'type',
  'namespace',
  'invalid',
]);

function languageResult(
  controller: ReturnType<typeof createCodeEditorController>,
  overrides: Partial<LocalLanguageResult> = {},
): LocalLanguageResult {
  return {
    identity: controller.document.identity,
    adapterId: 'typescript',
    generation: 1,
    state: 'ready',
    syntax: [],
    folds: [],
    brackets: [],
    ...overrides,
  };
}

function keyword(from: number, to: number): SyntaxSpan {
  return { from, to, category: 'keyword' };
}

describe('syntax continuity specification', () => {
  it('keeps unaffected syntax roles on the immediate frame after an accepted edit until exact analysis installs', async () => {
    const text = 'const value = 1;\nreturn value;\n';
    const document = createDocumentModel({
      text,
      languageId: 'typescript',
      uri: 'file:///continuity.ts',
    });
    const controller = createCodeEditorController({ document });
    const scheduler = createLanguageScheduler();
    const initial = await scheduler.analyze(typescriptLanguageAdapter, document.text, document.identity);
    controller.setLanguageResult(initial);
    let pending = Promise.resolve();
    const editor = new CodeEditor({
      controller,
      onDocumentChange: () => {
        pending = scheduler.analyze(typescriptLanguageAdapter, document.text, document.identity).then((result) => {
          controller.setLanguageResult(result);
        });
      },
    });

    const before = editor.project({ width: 40, height: 3, caps });
    expect(before.cellAtDocumentOffset(0)?.role).toBe('keyword');
    expect(before.cellAtDocumentOffset(6)?.role).toBe('variable');

    // Place the caret inside the first identifier and type without awaiting parser work.
    document.setSelection({ anchor: 8, head: 8 });
    expect(editor.routeKey({ key: 'x', text: 'x' }).owner).toBe('text');

    expect(document.text).toBe('const vaxlue = 1;\nreturn value;\n');
    expect(controller.languageResult).toBeUndefined();
    const immediate = editor.project({ width: 40, height: 3, caps });
    // Unaffected tokens before and after the edit keep their original categories and shift positions.
    expect(immediate.cellAtDocumentOffset(0)?.role).toBe('keyword');
    expect(immediate.cellAtDocumentOffset(15)?.role).toBe('number');
    expect(immediate.cellAtDocumentOffset(18)?.role).toBe('keyword');
    expect(immediate.cellAtDocumentOffset(25)?.role).toBe('variable');
    // The edited token contains inserted source with no guessed category.
    expect(syntaxRoles.has(immediate.cellAtDocumentOffset(8)?.role ?? '')).toBe(false);
    expect(
      immediate.cells[0]
        ?.map((cell) => cell.text)
        .join('')
        .startsWith('const vaxlue = 1;'),
    ).toBe(true);
    expect(immediate.caret.visible).toBe(true);
    expect(controller.presentationSyntax.length).toBeGreaterThan(0);
    expect(controller.folds).toEqual([]);

    await pending;
    expect(controller.languageResult?.identity).toEqual(document.identity);
    expect(controller.presentationSyntax).toEqual(controller.languageResult?.syntax);
    const exact = editor.project({ width: 40, height: 3, caps });
    expect(syntaxRoles.has(exact.cellAtDocumentOffset(8)?.role ?? '')).toBe(true);
    expect(exact.cellAtDocumentOffset(0)?.role).toBe('keyword');
  });

  it('preserves token boundaries around insertions and removes every intersecting category', () => {
    const document = createDocumentModel({ text: 'abcdefghij', languageId: 'plain' });
    const controller = createCodeEditorController({ document });
    const spans: readonly SyntaxSpan[] = [
      keyword(0, 3),
      { from: 3, to: 6, category: 'string' },
      { from: 6, to: 9, category: 'number' },
    ];
    controller.setLanguageResult(languageResult(controller, { syntax: spans }));

    // Inserting at a span boundary keeps the left span unchanged and shifts the right side.
    expect(
      controller.applyMutation({
        edits: [{ range: { from: 3, to: 3 }, text: 'XY' }],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    expect(controller.presentationSyntax).toEqual([
      keyword(0, 3),
      { from: 5, to: 8, category: 'string' },
      { from: 8, to: 11, category: 'number' },
    ]);

    // Inserting strictly inside a span removes only that span.
    expect(
      controller.applyMutation({
        edits: [{ range: { from: 6, to: 6 }, text: 'Z' }],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    expect(controller.presentationSyntax).toEqual([keyword(0, 3), { from: 9, to: 12, category: 'number' }]);

    // A replacement spanning multiple categories removes every intersecting span.
    expect(
      controller.applyMutation({
        edits: [{ range: { from: 1, to: 10 }, text: '' }],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    expect(controller.presentationSyntax).toEqual([]);
  });

  it('rejects malformed exact syntax without replacing exact or provisional state', () => {
    const document = createDocumentModel({ text: 'const value = 1;', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(languageResult(controller, { syntax: [keyword(0, 5)] }));
    expect(
      controller.applyMutation({
        edits: [{ range: { from: 6, to: 6 }, text: 'x' }],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    const presentation = controller.presentationSyntax;
    expect(presentation).toHaveLength(1);
    const metrics = controller.metrics;

    const malformed: readonly LocalLanguageResult[] = [
      languageResult(controller, { syntax: [{ from: -1, to: 2, category: 'keyword' }] }),
      languageResult(controller, { syntax: [{ from: 0, to: 999, category: 'keyword' }] }),
      languageResult(controller, { syntax: [{ from: 2, to: 2, category: 'keyword' }] }),
      languageResult(controller, { syntax: [{ from: 0, to: 2, category: 'bogus' }] as never }),
      languageResult(controller, { syntax: [keyword(5, 8), keyword(0, 2)] }),
      languageResult(controller, { syntax: [keyword(0, 5), keyword(3, 8)] }),
    ];
    for (const candidate of malformed) {
      controller.setLanguageResult(candidate);
      expect(controller.presentationSyntax).toEqual(presentation);
      expect(controller.languageResult).toBeUndefined();
      expect(controller.metrics).toEqual(metrics);
    }
  });

  it('keeps exact results strict while handling stale, foreign, degraded, clear, and replacement lifecycles', async () => {
    const document = createDocumentModel({
      text: 'const a = 1;\nconst b = 2;',
      languageId: 'typescript',
    });
    const controller = createCodeEditorController({ document });
    const spans = [keyword(0, 5), keyword(13, 18)];
    controller.setLanguageResult(
      languageResult(controller, {
        syntax: spans,
        folds: [{ from: 0, to: 10 }],
        brackets: [{ open: 0, close: 5 }],
      }),
    );
    expect(controller.presentationSyntax).toEqual(spans);

    expect(
      controller.applyMutation({
        edits: [{ range: { from: 0, to: 0 }, text: ' ' }],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    expect(controller.languageResult).toBeUndefined();
    const rebased = [keyword(1, 6), keyword(14, 19)];
    expect(controller.presentationSyntax).toEqual(rebased);

    const stale = languageResult(controller, {
      identity: {
        lineage: document.identity.lineage,
        revision: documentRevision(Number(document.identity.revision) - 1),
      },
      syntax: [{ from: 0, to: 1, category: 'string' }],
    });
    controller.setLanguageResult(stale);
    expect(controller.presentationSyntax).toEqual(rebased);
    expect(controller.languageResult).toBeUndefined();

    const foreign = languageResult(controller, {
      identity: { lineage: 'foreign-lineage', revision: document.identity.revision },
      syntax: [{ from: 0, to: 1, category: 'string' }],
    });
    controller.setLanguageResult(foreign);
    expect(controller.presentationSyntax).toEqual(rebased);
    expect(controller.languageResult).toBeUndefined();

    controller.setLanguageResult(languageResult(controller, { state: 'degraded', failure: 'parser failure' }));
    expect(controller.languageResult?.state).toBe('degraded');
    expect(controller.languageResult?.identity).toEqual(document.identity);
    expect(controller.presentationSyntax).toEqual(rebased);

    controller.setLanguageResult(
      languageResult(controller, { adapterId: 'other', state: 'degraded', failure: 'parser failure' }),
    );
    expect(controller.presentationSyntax).toEqual([]);

    controller.setLanguageResult(languageResult(controller, { syntax: [keyword(1, 6)] }));
    expect(controller.presentationSyntax).toEqual([keyword(1, 6)]);
    controller.setLanguageResult(undefined);
    expect(controller.languageResult).toBeUndefined();
    expect(controller.presentationSyntax).toEqual([]);

    controller.setLanguageResult(languageResult(controller, { syntax: [keyword(1, 6)] }));
    await expect(controller.resolveExternalChange({ text: 'reloaded', decision: 'reload' })).resolves.toBe('reloaded');
    expect(controller.presentationSyntax).toEqual([]);

    controller.setLanguageResult(languageResult(controller, { syntax: [keyword(0, 1)] }));
    document.replaceDocument({ text: 'next', languageId: 'typescript' });
    expect(controller.presentationSyntax).toEqual([]);

    const disposedDocument = createDocumentModel({ text: 'abc', languageId: 'typescript' });
    const disposed = createCodeEditorController({ document: disposedDocument });
    disposed.setLanguageResult(languageResult(disposed, { syntax: [keyword(0, 3)] }));
    disposed.dispose();
    expect(disposed.presentationSyntax).toEqual([]);
  });

  it('conservatively clears provisional syntax when history mutates the document outside the controller', () => {
    const document = createDocumentModel({ text: 'const value = 1;', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(
      languageResult(controller, {
        syntax: [keyword(0, 5), { from: 14, to: 15, category: 'number' }],
      }),
    );
    const editor = new CodeEditor({ controller });
    document.setSelection({ anchor: 0, head: 0 });
    expect(editor.routeKey({ key: 'x', text: 'x' }).owner).toBe('text');
    expect(controller.presentationSyntax).toHaveLength(2);

    expect(document.undo()).toEqual({ accepted: true });
    expect(controller.languageResult).toBeUndefined();
    expect(controller.presentationSyntax).toEqual([]);
    expect(controller.replaceSelection('y')).toBe(true);
    expect(controller.presentationSyntax).toEqual([]);
  });

  it('leaves presentation syntax unchanged for rejected, read-only, stale, and overlapping mutations', () => {
    const readOnlyDocument = createDocumentModel({
      text: 'const value = 1;',
      languageId: 'typescript',
      readOnly: true,
    });
    const readOnly = createCodeEditorController({ document: readOnlyDocument });
    readOnly.setLanguageResult(languageResult(readOnly, { syntax: [keyword(0, 5)] }));
    const readOnlyPresentation = readOnly.presentationSyntax;
    expect(readOnlyPresentation).toHaveLength(1);
    expect(
      readOnly.applyMutation({
        edits: [{ range: { from: 0, to: 0 }, text: 'x' }],
        origin: 'typing',
      }),
    ).toEqual({ accepted: false, reason: 'read-only' });
    expect(readOnly.presentationSyntax).toBe(readOnlyPresentation);

    const document = createDocumentModel({ text: 'const value = 1;', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(languageResult(controller, { syntax: [keyword(0, 5)] }));
    const staleBase = document.identity;
    expect(controller.replaceSelection('x')).toBe(true);
    const current = controller.presentationSyntax;
    expect(
      controller.applyMutation({
        base: staleBase,
        edits: [{ range: { from: 0, to: 0 }, text: 'y' }],
        origin: 'external',
      }),
    ).toEqual({ accepted: false, reason: 'stale' });
    expect(
      controller.applyMutation({
        edits: [
          { range: { from: 0, to: 2 }, text: '' },
          { range: { from: 1, to: 3 }, text: '' },
        ],
        origin: 'typing',
      }),
    ).toEqual({ accepted: false, reason: 'overlap' });
    expect(controller.presentationSyntax).toBe(current);
  });

  it('removes stale folds and bracket highlighting immediately while syntax presentation survives', () => {
    const text = 'function run() {\n  return 1;\n}\n';
    const document = createDocumentModel({ text, languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    const open = text.indexOf('{');
    const close = text.indexOf('}');
    controller.setLanguageResult(
      languageResult(controller, {
        syntax: [keyword(0, 8), keyword(19, 25), { from: 26, to: 27, category: 'number' }],
        folds: [{ from: 0, to: 30 }],
        brackets: [{ open, close }],
      }),
    );
    const editor = new CodeEditor({ controller });
    controller.foldAll();
    document.setSelection({ anchor: open, head: open });
    const before = editor.project({ width: 32, height: 4, caps });
    expect(controller.folds).toHaveLength(1);
    expect(before.cellAtDocumentOffset(open)?.role).toBe('bracket');
    expect(before.cellAtDocumentOffset(0)?.role).toBe('keyword');

    // Edit inside the return token; only syntax presentation should survive immediately.
    document.setSelection({ anchor: 20, head: 20 });
    expect(controller.replaceSelection('x')).toBe(true);
    const immediate = editor.project({ width: 32, height: 4, caps });
    expect(controller.languageResult).toBeUndefined();
    expect(controller.folds).toEqual([]);
    expect(controller.foldableRegions).toEqual([]);
    expect(immediate.cells.flat().some((cell) => cell.overlays.includes('bracket'))).toBe(false);
    expect(immediate.cells.flat().some((cell) => cell.role === 'bracket')).toBe(false);
    expect(immediate.cellAtDocumentOffset(0)?.role).toBe('keyword');
    expect(immediate.cellAtDocumentOffset(27)?.role).toBe('number');
  });
});
