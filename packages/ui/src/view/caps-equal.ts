/**
 * Structural capability-profile equality used by the render root to make repeated `setCaps` calls
 * with equivalent profiles a no-op.
 */
import type { CapabilityProfile } from '@jsvision/core';

/**
 * Compare two resolved capability profiles field by field, including nested capability records.
 *
 * @param a First profile.
 * @param b Second profile.
 * @returns `true` when every compared capability field is equal.
 */
export function capsEqual(a: CapabilityProfile, b: CapabilityProfile): boolean {
  if (a === b) return true;
  return (
    a.colorDepth === b.colorDepth &&
    a.mouse.sgr === b.mouse.sgr &&
    a.mouse.drag === b.mouse.drag &&
    a.mouse.wheel === b.mouse.wheel &&
    a.unicode.utf8 === b.unicode.utf8 &&
    a.unicode.widthMode === b.unicode.widthMode &&
    a.unicode.emoji === b.unicode.emoji &&
    a.osc.hyperlink8 === b.osc.hyperlink8 &&
    a.osc.clipboard52 === b.osc.clipboard52 &&
    a.osc.title === b.osc.title &&
    a.osc.notify9 === b.osc.notify9 &&
    a.osc.notify777 === b.osc.notify777 &&
    a.osc.notify99 === b.osc.notify99 &&
    a.osc.progress9_4 === b.osc.progress9_4 &&
    a.sync2026 === b.sync2026 &&
    a.altScreen === b.altScreen &&
    a.bracketedPaste === b.bracketedPaste &&
    a.keyboard.kittyFlags === b.keyboard.kittyFlags &&
    a.keyboard.modifyOtherKeys === b.keyboard.modifyOtherKeys &&
    a.glyphs.boxDrawing === b.glyphs.boxDrawing &&
    a.glyphs.halfBlocks === b.glyphs.halfBlocks &&
    a.glyphs.ambiguousWide === b.glyphs.ambiguousWide &&
    a.platform === b.platform &&
    a.multiplexer === b.multiplexer
  );
}
