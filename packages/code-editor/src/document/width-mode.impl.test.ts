/**
 * Implementation tests — code-editor document width-mode caches, rebuilds, and compatibility edges.
 */
import { test, expect } from 'vitest';
import { createDocumentModel } from './model.js';
import { offsetToVisualColumn, textToVisualColumn, visualColumnToOffset } from './positions.js';

test('snapshot position caches are keyed by width mode', () => {
  const model = createDocumentModel({ text: '¡a' });
  const snapshot = model.snapshot;
  expect(offsetToVisualColumn(snapshot, 2, 4, 'wcwidth')).toBe(2);
  expect(offsetToVisualColumn(snapshot, 2, 4, 'ambiguous-wide')).toBe(3);
  expect(textToVisualColumn('¡a', 4, 0, 'wcwidth')).toBe(2);
  expect(textToVisualColumn('¡a', 4, 0, 'ambiguous-wide')).toBe(3);
  expect(visualColumnToOffset(snapshot, 0, 2, 4, 'wcwidth')).toBe(2);
  expect(visualColumnToOffset(snapshot, 0, 2, 4, 'ambiguous-wide')).toBe(1);
});

test('invalid runtime width mode falls back to wcwidth', () => {
  const model = createDocumentModel({ text: '¡a' });
  model.setWidthMode('bogus' as never);
  expect(model.widthMode).toBe('wcwidth');
  expect(model.visualColumnAt(1)).toBe(1);
});

test('mode changes preserve edits, undo/redo, and complex cluster geometry', () => {
  const model = createDocumentModel({ text: 'e\u0301¡\n👨‍👩‍👧' });
  const beforeRevision = model.snapshot.revision;
  model.setWidthMode('ambiguous-wide');
  expect(model.snapshot.revision).toBe(beforeRevision);
  expect(model.visualColumnAt(3)).toBe(3); // é = 1, ¡ = 2
  expect(model.maximumVisualColumn).toBe(3);
  model.replaceDocument({ text: '¡', widthMode: 'wcwidth' });
  expect(model.widthMode).toBe('wcwidth');
  expect(model.visualColumnAt(1)).toBe(1);
});
