// Specification oracle for the check-skill.mjs integrity rules (ST-13, ST-15, ST-16, ST-18).
//
// The focused checks assert each integrity rule trips on a seeded-broken input. The real skill tree
// is validated once by the uncached `skill:check` step at the end of the repository-wide verify
// command, where TypeScript API extraction is not constrained by a per-test timeout.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

import {
  checkBarrelCoverage,
  checkDrift,
  checkGotchas,
  checkLinksInDir,
  countGotchas,
} from '../../../scripts/check-skill.mjs';

const CANONICAL_SKILL = fileURLToPath(new URL('../../../tools/jsvision-skill/', import.meta.url));

// ST-13 — a reference file linking to a missing target fails, naming the file + dead target.
test('ST-13: a dead link is reported with the file and the missing target', () => {
  const dir = fileURLToPath(new URL('./fixtures/skill-deadlink', import.meta.url));
  const errors = checkLinksInDir(dir);
  expect(errors.length).toBeGreaterThan(0);
  const joined = errors.join('\n');
  expect(joined).toContain('bad.md');
  expect(joined).toContain('nope.md');
});

// ST-15 — a recipe .md whose embedded block differs from its source region fails (snippet drift).
test('ST-15: snippet drift between an embedded block and its source region is reported', () => {
  const md = '# Recipe\n\n```ts\nconst answer = 1;\n```\n';
  expect(checkDrift(md, 'const answer = 2;').length).toBeGreaterThan(0); // differs
  expect(checkDrift(md, 'const answer = 1;')).toEqual([]); // matches
});

// ST-16 — removing a footgun from gotchas.md trips the completeness check.
test('ST-16: gotchas completeness requires all 16 footguns', () => {
  const fifteen = Array.from({ length: 15 }, (_, i) => `### ${i + 1}. footgun\n\ntext\n`).join('\n');
  expect(checkGotchas(fifteen, 16).length).toBeGreaterThan(0);
  const sixteen = Array.from({ length: 16 }, (_, i) => `### ${i + 1}. footgun\n\ntext\n`).join('\n');
  expect(checkGotchas(sixteen, 16)).toEqual([]);
  expect(countGotchas(sixteen)).toBe(16);
});

// ST-18 — barrel-coverage: an undocumented class export, or a catalog naming a removed class, fails.
test('ST-18: barrel-coverage catches undocumented and removed widget classes', () => {
  // A class export missing from the catalog (forward gap).
  const catalog = '- **Button** — a button.\n';
  expect(checkBarrelCoverage(['Button', 'GhostWidget'], catalog, []).length).toBeGreaterThan(0);
  // The catalog names a class that is no longer exported (reverse gap).
  const staleCatalog = '- **Button** — a button.\n- **RemovedThing** — gone.\n';
  expect(checkBarrelCoverage(['Button'], staleCatalog, []).length).toBeGreaterThan(0);
  // A denylisted base class need not be documented and is not required.
  expect(checkBarrelCoverage(['Button', 'View'], catalog, ['View'])).toEqual([]);
});

// ST-28 — the canonical Data Grid and internationalization skill references keep the hard-won
// consumer guidance that source changes must preserve.
test('ST-28: canonical Data Grid and internationalization references retain key guidance', () => {
  const datagridReference = readFileSync(join(CANONICAL_SKILL, 'references/datagrid.md'), 'utf8');
  expect(datagridReference).toContain('An open cell editor consumes Escape');
  expect(datagridReference).toContain('atomic `onRevertRow` callback');
  expect(datagridReference).toContain('row changes cannot be reverted');
  expect(datagridReference).toContain('Keep row keys and row object identity stable during a session');
  expect(datagridReference).toContain('cannot reattach retry state');
  expect(datagridReference).toContain('Never echo callback exceptions or row values in status text');

  const i18nReference = readFileSync(join(CANONICAL_SKILL, 'references/i18n.md'), 'utf8');
  expect(i18nReference).toContain('Pass that same service');
  expect(i18nReference).toContain('`EditableDataGrid`');
  expect(i18nReference).toContain('pending-revert, failed-revert, and unavailable-revert feedback');
});
