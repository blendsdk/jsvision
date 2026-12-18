/**
 * Display-width helpers shared by the controls, plus the word-wrap built on them. The measures report
 * how many terminal columns a grapheme cluster or string occupies, using the same Unicode width
 * rules the screen buffer uses, so wrapping and centering math agrees with what actually gets drawn
 * (wide CJK = 2 columns, combining marks = 0, emoji clusters = 2 under the default wide-compatible
 * policy and 1 under `emoji: 'narrow'`). {@link wrapText} is the wrap a `Text` view draws with,
 * exposed here so a caller can pre-count the lines a message needs.
 */
import {
  graphemeSegments,
  graphemeWidth,
  resolveTextWidthPolicy,
  stringWidth as coreStringWidth,
} from '@jsvision/core';
import type { TextWidthPolicy, WidthMode } from '@jsvision/core';

/** Width-resolution mode — the stand-alone default matches the screen buffer's default. */
export const WIDTH_MODE: WidthMode = 'wcwidth';

/** Input accepted by UI width helpers: a legacy width mode or an explicit text width policy. */
type WidthPolicyInput = WidthMode | TextWidthPolicy;

/**
 * Display width of a single glyph or grapheme cluster.
 *
 * @param ch A glyph or cluster string.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'` with emoji `'unknown'`.
 * @returns 0 (zero-width), 1 (narrow), or 2 (wide).
 */
export function glyphWidth(ch: string, policy: WidthPolicyInput = WIDTH_MODE): number {
  return graphemeWidth(ch, policy);
}

/**
 * Display width of a string in whole grapheme clusters. Use this to measure text the way the screen
 * buffer draws it — feed it to a grid's column-width / alignment math so auto-sized and CJK columns
 * line up with what actually renders (a naive `s.length` counts a wide glyph as one column and
 * drifts). Emoji ZWJ/skin-tone/VS16/flag clusters count as one cluster rather than their separate
 * code points: 2 columns under the default wide-compatible policy and 1 under `emoji: 'narrow'`.
 *
 * @param s The string to measure.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'` with emoji
 *   `'unknown'`. Pass `'ambiguous-wide'` to widen East-Asian Ambiguous characters, or
 *   `{ emoji: 'narrow' }` to measure emoji-presentation clusters as one cell.
 * @returns The total display width in columns.
 * @example
 * ```ts
 * import { stringWidth } from '@jsvision/ui';
 *
 * stringWidth('ab');      // 2 — two narrow glyphs
 * stringWidth('日本');    // 4 — each wide CJK glyph is 2 columns
 * stringWidth('👨‍👩‍👧'); // 2 — one emoji cluster
 * stringWidth('¡');       // 1
 * stringWidth('¡', 'ambiguous-wide'); // 2
 * stringWidth('👨‍👩‍👧', { emoji: 'narrow' }); // 1 — narrow emoji policy
 * ```
 */
export function stringWidth(s: string, policy: WidthPolicyInput = WIDTH_MODE): number {
  return coreStringWidth(s, policy);
}

/**
 * Clip text to complete terminal cells within a display-cell limit.
 *
 * Grapheme clusters are kept whole: a cluster that would straddle the limit is omitted rather than
 * split. Zero-width combining marks are retained only after a visible base cluster; a leading
 * zero-width mark with no base before it is dropped.
 *
 * @param text Text to clip.
 * @param width Maximum terminal-cell width.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'` with emoji `'unknown'`.
 * @returns The longest complete-cluster prefix that fits.
 */
export function clipCellText(text: string, width: number, policy: WidthPolicyInput = WIDTH_MODE): string {
  if (!Number.isSafeInteger(width) || width <= 0) return '';
  const resolved = resolveTextWidthPolicy(policy);
  let result = '';
  let cells = 0;
  for (const { segment } of graphemeSegments(text)) {
    const glyphCells = graphemeWidth(segment, resolved);
    if (glyphCells === 0) {
      if (result.length > 0) result += segment;
      continue;
    }
    if (cells + glyphCells > width) break;
    result += segment;
    cells += glyphCells;
  }
  return result;
}

/**
 * Word-wrap `content` to `width` display columns — the same wrapping a {@link Text} view applies
 * when it draws. Reach for it when you need the line count *before* laying anything out, e.g. to
 * size a dialog tall enough that its message cannot be clipped.
 *
 * Each output line is a verbatim slice of the source, so whitespace *between* words and leading
 * indentation are preserved, not collapsed. The wrap breaks after the last whole word that fits; a
 * single word wider than the view is hard-broken at the width boundary; the spaces at a break are
 * dropped from the start of the next line. An explicit `\n` always forces a line break, and a blank
 * source line stays a blank output line. A `width` of zero or less yields no lines at all.
 *
 * Widths are measured in display columns rather than characters, so wide CJK glyphs wrap where they
 * actually render instead of where `String.length` would guess. Breaks always fall on grapheme
 * cluster boundaries: emoji ZWJ sequences, skin-tone modifiers, variation selectors, flags, and
 * combining sequences never split across lines. A cluster too wide to ever fit — a 2-column cluster
 * at width 1 — is still emitted on its own line, so wrapping always terminates. Leading zero-width
 * marks stay verbatim in the wrapped slices and consume no columns.
 *
 * @param content The text to wrap.
 * @param width   The available width in display columns.
 * @param policy Legacy width mode or text width policy; defaults to `'wcwidth'` with emoji `'unknown'`.
 * @returns The wrapped lines — one or more per source paragraph, or an empty array when `width` is
 *          zero or less.
 * @example
 * ```ts
 * import { wrapText } from '@jsvision/ui';
 *
 * wrapText('the quick brown fox', 10); // ['the quick', 'brown fox']
 * wrapText('one\n\ntwo', 10);          // ['one', '', 'two'] — the blank line survives
 * wrapText('a👨‍👩‍👧b', 3);              // ['a👨‍👩‍👧', 'b'] — the emoji stays whole
 *
 * // Size a message box so nothing is clipped: frame (2) + button band (2) + the wrapped text.
 * const message = 'The file could not be opened.';
 * const width = 40;
 * const height = wrapText(message, width - 2).length + 4; // 5
 * ```
 */
export function wrapText(content: string, width: number, policy: WidthPolicyInput = WIDTH_MODE): string[] {
  const lines: string[] = [];
  if (width <= 0) return lines;
  const resolved = resolveTextWidthPolicy(policy);
  for (const paragraph of content.split('\n')) {
    const n = paragraph.length;
    if (n === 0) {
      lines.push(''); // a blank source line stays a blank output line
      continue;
    }
    // Pre-segment the paragraph once so every scan step advances a whole cluster at a known index
    // and its width under the active mode.
    const clusters = [...graphemeSegments(paragraph)].map((part) => ({
      index: part.index,
      end: part.index + part.segment.length,
      segment: part.segment,
      width: graphemeWidth(part.segment, resolved),
    }));
    const clusterIndex = new Map<number, number>();
    clusters.forEach((cluster, index) => clusterIndex.set(cluster.index, index));

    let i = 0; // the start index of the current output line (always a cluster boundary)
    while (i < n) {
      let p = i;
      let w = 0;
      let lastWordEnd = -1; // index just past the last whole word that fits within `width`
      let fitsAll = true;
      let stopWidth = 1; // UTF-16 length of the cluster that did not fit
      while (p < n) {
        const at = clusterIndex.get(p);
        if (at === undefined) {
          // Defensive fallback for an unexpected non-boundary index: consume one code unit.
          fitsAll = false;
          stopWidth = 1;
          break;
        }
        const cluster = clusters[at];
        if (w + cluster.width > width) {
          fitsAll = false;
          stopWidth = cluster.segment.length;
          break;
        }
        w += cluster.width;
        p = cluster.end;
        if (cluster.segment !== ' ' && (p >= n || paragraph[p] === ' ')) lastWordEnd = p; // just passed a word-end
      }
      let end: number; // exclusive end of this line's verbatim source
      if (fitsAll) {
        end = n;
      } else if (lastWordEnd > i) {
        end = lastWordEnd; // back up to break after the last whole word that fit
      } else {
        // One cluster wider than the whole view: emit it alone so the wrap makes progress. It must
        // be the WHOLE cluster — advancing inside it would split an emoji/combining sequence.
        end = p > i ? p : i + stopWidth;
      }
      lines.push(paragraph.slice(i, end)); // verbatim — whitespace between words is kept
      let next = end;
      while (next < n && paragraph[next] === ' ') next += 1; // drop the break spaces before the next line
      i = fitsAll ? n : next;
    }
  }
  return lines;
}
