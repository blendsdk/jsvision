/**
 * Public entry point of the core grapheme text module: cluster iteration, boundary navigation,
 * cluster widths, and string measurement.
 */

export { graphemeSegments, nextGraphemeBoundary, prevGraphemeBoundary } from './segment.js';
export type { GraphemeSegment } from './segment.js';
export { graphemeWidth, stringWidth } from './width.js';
export type { EmojiWidthMode, TextWidthPolicy, ResolvedTextWidthPolicy } from '../render/width.js';
