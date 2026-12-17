import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';

import { extractPackageApi, generateApiDocs } from '../../../scripts/gen-skill-api.mjs';

test('interface extraction preserves optional method markers', () => {
  const fixtureDir = mkdtempSync(join(tmpdir(), 'jsvision-api-extract-'));
  const entry = join(fixtureDir, 'index.ts');
  writeFileSync(
    entry,
    [
      'export interface TerminalAdapter {',
      '  attachCustomKeyEventHandler?(handler: (key: string) => boolean): void;',
      '  focus?(): void;',
      '  dispose?(): void;',
      '}',
    ].join('\n'),
    'utf8',
  );

  try {
    const terminal = extractPackageApi(entry, fixtureDir).find((item) => item.name === 'TerminalAdapter');
    expect(terminal?.fields?.map((field) => field.sig)).toEqual([
      'attachCustomKeyEventHandler?(handler: (key: string) => boolean): void',
      'focus?(): void',
      'dispose?(): void',
    ]);
  } finally {
    rmSync(fixtureDir, { recursive: true, force: true });
  }
});

test('generateApiDocs dedupes same-file re-exports while keeping distinct same-name declarations', () => {
  const fixtureDir = mkdtempSync(join(tmpdir(), 'jsvision-api-dedupe-'));
  const write = (relative: string, content: string) => {
    const path = join(fixtureDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, 'utf8');
  };
  write('packages/core/src/shared.ts', 'export interface Shared { value: string }\n');
  write(
    'packages/core/src/engine/index.ts',
    "export { Shared } from '../shared.js';\nexport const coreOnly = 'core';\n",
  );
  write('packages/i18n/src/index.ts', 'export {};\n');
  write('packages/ui/src/index.ts', "export { Shared } from '../../core/src/shared.js';\n");
  write('packages/forms/src/index.ts', 'export {};\n');
  write('packages/datagrid/src/index.ts', "export { Shared } from '../../core/src/shared.js';\n");
  write('packages/code-editor/src/index.ts', 'export {};\n');
  write('packages/files/src/index.ts', 'export interface Shared { other: number }\n');
  write('packages/web/src/index.ts', 'export {};\n');

  try {
    const generated = generateApiDocs(fixtureDir);
    expect(generated.names.filter((name) => name === 'Shared')).toHaveLength(2);
    expect(generated.files['core-essentials.md']).toMatch(/^## Shared$/m);
    expect(generated.files['core-essentials.md']).toMatch(/value: string/);
    expect(generated.files['core-essentials.md']).not.toMatch(/other: number/);
    expect(generated.files['files.md']).toMatch(/^## Shared$/m);
    expect(generated.files['files.md']).toMatch(/other: number/);
    expect(generated.files['datagrid.md']).toBeUndefined();
  } finally {
    rmSync(fixtureDir, { recursive: true, force: true });
  }
});
