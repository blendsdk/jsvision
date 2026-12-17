/**
 * Package-internal per-Editor width-mode slot. The editor learns the active caps mode from its draw
 * context and reuses it for caret/mouse column geometry on subsequent edits.
 */
import type { WidthMode } from '@jsvision/core';
import type { Editor } from './editor.js';

const modes = new WeakMap<Editor, WidthMode>();

/**
 * Read the width mode most recently observed by an Editor.
 *
 * @param ed The editor instance.
 * @returns Its active width mode, defaulting to `'wcwidth'` before the first draw.
 */
export function editorWidthMode(ed: Editor): WidthMode {
  return modes.get(ed) ?? 'wcwidth';
}

/**
 * Record the active caps width mode for an Editor.
 *
 * @param ed The editor instance.
 * @param mode The width mode from its paint context.
 */
export function setEditorWidthMode(ed: Editor, mode: WidthMode): void {
  modes.set(ed, mode);
}
