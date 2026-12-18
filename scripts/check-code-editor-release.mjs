#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

const repositoryRoot = resolve(import.meta.dirname, '..');
const packageRoot = resolve(repositoryRoot, 'packages/code-editor');
const packageManifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
const packageDependencies = Object.keys(packageManifest.dependencies ?? {});

/**
 * Fails release preparation when the packed package or built public barrel is incomplete.
 *
 * A real tarball is extracted into a temporary consumer. Its dependencies are linked from this
 * already-installed workspace, so the check never downloads or mutates dependency state.
 */
async function main() {
  const scratch = mkdtempSync(join(tmpdir(), 'jsvision-code-editor-release-'));
  try {
    const output = execFileSync('pnpm', ['pack', '--json', '--pack-destination', scratch], {
      cwd: packageRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    const report = JSON.parse(output);
    const packed = Array.isArray(report) ? report[0] : report;
    const files = new Set(packed?.files?.map((entry) => entry.path) ?? []);
    for (const required of ['README.md', 'CHANGELOG.md', 'LICENSE', 'dist/index.js', 'dist/index.d.ts']) {
      if (!files.has(required)) throw new Error(`Packed Code Editor is missing ${required}.`);
    }
    if (typeof packed?.filename !== 'string') throw new Error('pnpm pack did not report a tarball filename.');
    const tarballPath = isAbsolute(packed.filename) ? packed.filename : resolve(packageRoot, packed.filename);

    const consumer = join(scratch, 'consumer');
    const packageDestination = join(consumer, 'node_modules', '@jsvision', 'code-editor');
    mkdirSync(packageDestination, { recursive: true });
    execFileSync('tar', ['-xzf', tarballPath, '--strip-components=1', '-C', packageDestination]);
    for (const packageName of packageDependencies) linkInstalledDependency(consumer, packageName);

    const probe = [
      "const root = await import('@jsvision/code-editor');",
      "for (const name of ['CodeEditor','CodeEditorWindow','createCodeEditorController','createDocumentModel'])",
      '  if (!(name in root)) throw new Error(`missing ${name}`);',
      "await import('@jsvision/code-editor/languages/javascript');",
      "await import('@jsvision/code-editor/languages/typescript');",
      "await import('@jsvision/code-editor/languages/postgresql');",
      "await import('@jsvision/code-editor/node');",
    ].join('\n');
    execFileSync(process.execPath, ['--input-type=module', '--eval', probe], {
      cwd: consumer,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const docs = readFileSync(resolve(repositoryRoot, 'packages/docs-site/components/code-editor/index.md'), 'utf8');
    if (!docs.includes('demo:code-editor')) throw new Error('Code Editor guide does not link the standalone demo.');
    process.stdout.write(`Code Editor release check passed (${files.size} packed files, 5 public entry points).\n`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Links one existing dependency into the temporary consumer without invoking a package manager. */
function linkInstalledDependency(consumer, packageName) {
  const source = resolve(packageRoot, 'node_modules', packageName);
  const destination = resolve(consumer, 'node_modules', packageName);
  mkdirSync(dirname(destination), { recursive: true });
  if (!readdirSync(dirname(source)).includes(basename(source))) {
    throw new Error(`Code Editor dependency is not installed: ${packageName}`);
  }
  symlinkSync(source, destination, process.platform === 'win32' ? 'junction' : 'dir');
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
