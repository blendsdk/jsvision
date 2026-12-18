/**
 * Package-internal per-Editor width-policy slot. The editor learns the active caps policy from its
 * draw context and reuses it for caret/mouse column geometry on subsequent edits.
 */
import { resolveTextWidthPolicy } from '@jsvision/core';
import type { ResolvedTextWidthPolicy, TextWidthPolicy, WidthMode } from '@jsvision/core';
import type { Editor } from './editor.js';

const policies = new WeakMap<Editor, ResolvedTextWidthPolicy>();

/**
 * Read the width policy most recently observed by an Editor.
 *
 * @param ed The editor instance.
 * @returns Its active normalized width policy, defaulting to `wcwidth`/`unknown` before the first draw.
 */
export function editorWidthMode(ed: Editor): ResolvedTextWidthPolicy {
  return policies.get(ed) ?? resolveTextWidthPolicy();
}

/**
 * Record the active caps width policy for an Editor.
 *
 * @param ed The editor instance.
 * @param policy The width mode or policy from its paint context.
 */
export function setEditorWidthMode(ed: Editor, policy: WidthMode | TextWidthPolicy): void {
  policies.set(ed, resolveTextWidthPolicy(policy));
}
