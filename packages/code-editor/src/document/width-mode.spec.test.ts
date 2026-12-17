/**
 * Specification tests — Unicode width-mode propagation through code-editor document geometry.
 */
import { test, expect } from 'vitest';
import { createDocumentModel } from './model.js';
import { offsetToVisualColumn, textToVisualColumn, visualColumnToOffset } from './positions.js';

test('document geometry measures ambiguous characters with the model width mode', () => {
  const narrow = createDocumentModel({ text: '¡a' });
  expect(narrow.widthMode).toBe('wcwidth');
  expect(narrow.visualColumnAt(1)).toBe(1);
  expect(narrow.visualColumnAt(2)).toBe(2);
  expect(narrow.maximumVisualColumn).toBe(2);

  const wide = createDocumentModel({ text: '¡a', widthMode: 'ambiguous-wide' });
  expect(wide.widthMode).toBe('ambiguous-wide');
  expect(wide.visualColumnAt(1)).toBe(2);
  expect(wide.visualColumnAt(2)).toBe(3);
  expect(wide.maximumVisualColumn).toBe(3);
  expect(wide.offsetAtVisualColumn(0, 2)).toBe(1);
});

test('standalone position helpers accept an optional trailing width mode', () => {
  const model = createDocumentModel({ text: '¡a' });
  expect(offsetToVisualColumn(model.snapshot, 1)).toBe(1);
  expect(offsetToVisualColumn(model.snapshot, 1, 4, 'ambiguous-wide')).toBe(2);
  expect(textToVisualColumn('¡a', 4, 0, 'ambiguous-wide')).toBe(3);
  expect(visualColumnToOffset(model.snapshot, 0, 2, 4, 'ambiguous-wide')).toBe(1);
});

test('setWidthMode rebuilds geometry without touching text, revision, selection, or history', () => {
  const model = createDocumentModel({ text: '¡a\nb' });
  model.setSelection({ anchor: 1, head: 2 });
  const before = {
    text: model.text,
    revision: model.snapshot.revision,
    selection: model.selection,
    undo: model.undoDepth,
    redo: model.redoDepth,
  };
  expect(model.visualColumnAt(2)).toBe(2);
  model.setWidthMode('ambiguous-wide');
  expect(model.visualColumnAt(2)).toBe(3);
  expect(model.widthMode).toBe('ambiguous-wide');
  expect({
    text: model.text,
    revision: model.snapshot.revision,
    selection: model.selection,
    undo: model.undoDepth,
    redo: model.redoDepth,
  }).toEqual(before);
  model.setWidthMode('wcwidth');
  expect(model.visualColumnAt(2)).toBe(2);
});

test('replaceDocument preserves the active width mode unless options specify one', () => {
  const model = createDocumentModel({ text: '¡', widthMode: 'ambiguous-wide' });
  model.replaceDocument({ text: '¡a' });
  expect(model.widthMode).toBe('ambiguous-wide');
  expect(model.visualColumnAt(1)).toBe(2);
  model.replaceDocument({ text: '¡a', widthMode: 'wcwidth' });
  expect(model.widthMode).toBe('wcwidth');
  expect(model.visualColumnAt(1)).toBe(1);
});
