/**
 * Specification oracle for deduplicating cross-package re-exports in the generated skill API
 * reference. Each declaration must render once on its canonical package page, while genuinely
 * distinct same-name declarations across packages remain documented.
 */
import { expect, test } from 'vitest';

import { CATEGORIES, generateApiDocs } from '../../../scripts/gen-skill-api.mjs';

const generated = generateApiDocs();
const pages = Object.entries(generated.files).filter(([name]) => name !== 'index.md');

function occurrences(name: string): number {
  const heading = new RegExp(`^## ${name}$`, 'gm');
  return pages.reduce((total, [, content]) => total + (content.match(heading)?.length ?? 0), 0);
}

function headingCount(slug: string): number {
  const page = generated.files[`${slug}.md`] ?? '';
  return page.match(/^## /gm)?.length ?? 0;
}

test('ST-REEXPORT-1: cross-package re-exports render once on their canonical declaration page', () => {
  expect(generated.names.filter((name) => name === 'KeyboardProtocolMode')).toHaveLength(1);
  expect(occurrences('KeyboardProtocolMode')).toBe(1);
  expect(generated.files['core-essentials.md']).toMatch(/^## KeyboardProtocolMode$/m);

  expect(generated.names.filter((name) => name === 'Catalog')).toHaveLength(1);
  expect(occurrences('Catalog')).toBe(1);
  expect(generated.files['i18n.md']).toMatch(/^## Catalog$/m);
  expect(generated.files['core-essentials.md']).not.toMatch(/^## Catalog$/m);

  expect(generated.names.filter((name) => name === 'ColumnAlign')).toHaveLength(1);
  expect(occurrences('ColumnAlign')).toBe(1);
  expect(generated.files['data-views.md']).toMatch(/^## ColumnAlign$/m);
});

test('ST-REEXPORT-2: distinct same-name declarations stay documented as separate exports', () => {
  const repeated = generated.names.filter((name, index) => generated.names.indexOf(name) !== index);
  expect(repeated).toEqual(['VERSION', 'setClipboard', 'stringWidth']);

  expect(occurrences('setClipboard')).toBe(2);
  expect(occurrences('stringWidth')).toBe(2);
  expect(generated.files['core-essentials.md']).toMatch(/^## VERSION$/m);
  expect(generated.files['web.md']).toMatch(/^## setClipboard$/m);
  expect(generated.files['controls.md']).toMatch(/^## stringWidth$/m);
});

test('ST-REEXPORT-3: index category counts match rendered sections and total generated names', () => {
  for (const category of CATEGORIES) {
    if (generated.files[`${category.slug}.md`] === undefined) continue;
    expect(generated.files['index.md']).toContain(
      `[${category.title}](./${category.slug}.md) — ${category.blurb} (${headingCount(category.slug)} exports)`,
    );
  }
  const totalHeadings = CATEGORIES.reduce((total, category) => {
    return generated.files[`${category.slug}.md`] === undefined ? total : total + headingCount(category.slug);
  }, 0);
  expect(generated.names).toHaveLength(totalHeadings);
});
