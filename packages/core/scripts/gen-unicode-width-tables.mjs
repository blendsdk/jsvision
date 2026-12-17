#!/usr/bin/env node
/**
 * Dev-only generator for the Unicode 15.1 width/property tables used by `@jsvision/core`.
 *
 * Reads the pinned Unicode Character Database (UCD) text files and emits the TypeScript data
 * module `src/engine/text/tables.ts`. It is **not shipped, not a build step, and not run in CI**;
 * the checked-in tables are the single runtime source, and this script documents their derivation
 * from the Unicode standard.
 *
 * Usage:
 *   node packages/core/scripts/gen-unicode-width-tables.mjs <ucd-dir> [output.ts]
 *
 * Expected files in `<ucd-dir>` (Unicode 15.1.0):
 *   - EastAsianWidth.txt        https://www.unicode.org/Public/15.1.0/ucd/EastAsianWidth.txt
 *   - DerivedGeneralCategory.txt
 *       https://www.unicode.org/Public/15.1.0/ucd/extracted/DerivedGeneralCategory.txt
 *   - emoji-data.txt            https://www.unicode.org/Public/15.1.0/ucd/emoji/emoji-data.txt
 *
 * The emitted tables are strict UCD 15.1 sets (no coarse overrides), sorted ascending and merged
 * so binary search is total and non-overlapping.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Parse a UCD semicolon file, keeping rows whose trimmed property matches `wanted`. */
function parseUcdRanges(text, wanted) {
  /** @type {Array<[number, number]>} */
  const ranges = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.split('#')[0].trim();
    if (line === '') continue;
    const [codes, prop] = line.split(';').map((part) => part.trim());
    if (!wanted(prop)) continue;
    const [loHex, hiHex] = codes.includes('..') ? codes.split('..') : [codes, codes];
    ranges.push([parseInt(loHex, 16), parseInt(hiHex, 16)]);
  }
  return ranges;
}

/** Sort and merge adjacent/overlapping `[lo, hi]` ranges. */
function mergeRanges(ranges) {
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  /** @type {Array<[number, number]>} */
  const merged = [];
  for (const [lo, hi] of ranges) {
    const last = merged[merged.length - 1];
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else merged.push([lo, hi]);
  }
  return merged;
}

/** Format a table as a TypeScript `readonly CodePointRange[]`, a few ranges per line. */
function formatTable(name, doc, ranges) {
  const lines = [`/** ${doc} */`, '// prettier-ignore', `export const ${name}: readonly CodePointRange[] = [`];
  const hex = (n) => `0x${n.toString(16)}`;
  const perLine = 4;
  for (let i = 0; i < ranges.length; i += perLine) {
    const chunk = ranges
      .slice(i, i + perLine)
      .map(([lo, hi]) => `[${hex(lo)}, ${hex(hi)}]`)
      .join(', ');
    lines.push(`  ${chunk},`);
  }
  lines.push('];', '');
  return lines.join('\n');
}

function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node gen-unicode-width-tables.mjs <ucd-dir> [output.ts]');
    process.exit(1);
  }
  const wide = mergeRanges(
    parseUcdRanges(readFileSync(join(dir, 'EastAsianWidth.txt'), 'utf8'), (p) => p === 'W' || p === 'F'),
  );
  const ambiguous = mergeRanges(
    parseUcdRanges(readFileSync(join(dir, 'EastAsianWidth.txt'), 'utf8'), (p) => p === 'A'),
  );
  const zeroWidth = mergeRanges(
    parseUcdRanges(
      readFileSync(join(dir, 'DerivedGeneralCategory.txt'), 'utf8'),
      (p) => p === 'Mn' || p === 'Me' || p === 'Cf',
    ),
  );
  const emojiPresentation = mergeRanges(
    parseUcdRanges(readFileSync(join(dir, 'emoji-data.txt'), 'utf8'), (p) => p === 'Emoji_Presentation'),
  );

  const header = `/**
 * Generated Unicode 15.1.0 code-point property ranges.
 *
 * Dev-only generator input:
 *   - https://www.unicode.org/Public/15.1.0/ucd/EastAsianWidth.txt (W/F and A)
 *   - https://www.unicode.org/Public/15.1.0/ucd/extracted/DerivedGeneralCategory.txt (Mn/Me/Cf)
 *   - https://www.unicode.org/Public/15.1.0/ucd/emoji/emoji-data.txt (Emoji_Presentation)
 *
 * Tables are sorted ascending, non-overlapping, and adjacent ranges are merged. Do not edit by
 * hand; regenerate with \`packages/core/scripts/gen-unicode-width-tables.mjs\`.
 */
export type CodePointRange = readonly [number, number];

`;
  const body = [
    formatTable('WIDE_RANGES', 'Strict Unicode EastAsianWidth W/F code-point ranges (width 2).', wide),
    formatTable(
      'AMBIGUOUS_RANGES',
      "Strict Unicode EastAsianWidth A code-point ranges (width 2 only under 'ambiguous-wide').",
      ambiguous,
    ),
    formatTable(
      'ZERO_WIDTH_RANGES',
      'Zero-width combining, enclosing, and format code-point ranges (General_Category Mn/Me/Cf).',
      zeroWidth,
    ),
    formatTable(
      'EMOJI_PRESENTATION_RANGES',
      'Code points whose default emoji presentation is wide (Emoji_Presentation=Yes).',
      emojiPresentation,
    ),
  ].join('\n');

  const out = header + body;
  const output = process.argv[3];
  if (output) writeFileSync(output, out);
  else process.stdout.write(out);
  console.error(
    `// Unicode 15.1 tables: ${wide.length} wide, ${ambiguous.length} ambiguous, ${zeroWidth.length} zero-width, ${emojiPresentation.length} emoji-presentation ranges`,
  );
}

main();
