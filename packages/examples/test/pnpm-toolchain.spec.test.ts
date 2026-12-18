import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, test } from 'vitest';

const monorepoRoot = resolve(import.meta.dirname, '../../..');

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  '.turbo',
  '.vitepress',
  'coverage',
  '.git',
  '.scaffold-tmp',
  '.scaffold-probe',
]);

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.mdx',
  '.json',
  '.ts',
  '.mts',
  '.cts',
  '.mjs',
  '.cjs',
  '.js',
  '.jsx',
  '.tsx',
  '.yml',
  '.yaml',
  '.html',
  '.css',
  '.txt',
  '.sh',
  '.svg',
  '.vue',
]);

const ROOT_LIVE_FILES = ['README.md', 'AGENTS.md', 'JSDOC-CLEANUP-PLAN.md', 'package.json', 'pnpm-workspace.yaml'];
const LIVE_DIRECTORIES = ['.github', '.husky', 'docs', 'scripts', 'tools/jsvision-skill', 'packages'];

/**
 * Historical records may keep their original Yarn-era command text.
 * Live product, tooling, test, and guidance files may not.
 */
const HISTORICAL_ALLOWLIST = [
  /^CHANGELOG\.md$/u,
  /^packages\/[^/]+\/CHANGELOG\.md$/u,
  /^packages\/docs-site\/reference\/decisions\/(?:ADR-.+\.md|index\.md)$/u,
  /^packages\/code-editor\/bench\/evidence\/reference-node22-linux-x64\.json$/u,
  /^packages\/examples\/test\/pnpm-toolchain\.spec\.test\.ts$/u,
];

const YARN_MENTION = /\byarn\b/iu;

function toPosixPath(path: string): string {
  return path.split(sep).join('/');
}

function listLiveFiles(): string[] {
  const files: string[] = [];

  function addIfLive(path: string): void {
    const rel = toPosixPath(relative(monorepoRoot, path));
    if (HISTORICAL_ALLOWLIST.some((pattern) => pattern.test(rel))) return;
    if (rel.startsWith('packages/docs-site/api/')) return;
    files.push(path);
  }

  for (const rootFile of ROOT_LIVE_FILES) {
    const fullPath = join(monorepoRoot, rootFile);
    if (existsSync(fullPath)) addIfLive(fullPath);
  }

  function walk(directory: string): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRECTORIES.has(entry.name)) continue;
        walk(join(directory, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;

      const fullPath = join(directory, entry.name);
      const hasTextExtension = TEXT_EXTENSIONS.has(entry.name.includes('.') ? `.${entry.name.split('.').pop()}` : '');
      const isDotFile = entry.name.startsWith('.');
      const isHook = entry.name === 'commit-msg' || entry.name === 'pre-push';
      if (!hasTextExtension && !isDotFile && !isHook) continue;
      addIfLive(fullPath);
    }
  }

  for (const liveDirectory of LIVE_DIRECTORIES) {
    walk(join(monorepoRoot, liveDirectory));
  }

  return files;
}

function readManifest(path: string): {
  packageManager?: string;
  workspaces?: unknown;
  scripts?: Record<string, string>;
  devDependencies?: Record<string, string>;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
} {
  return JSON.parse(readFileSync(path, 'utf8'));
}

describe('pnpm toolchain contract', () => {
  test('pins pnpm and removes yarn workspace configuration from the root manifest', () => {
    const manifest = readManifest(join(monorepoRoot, 'package.json'));

    expect(manifest.packageManager).toBe('pnpm@12.30.1');
    expect(manifest.workspaces).toBeUndefined();
    expect(manifest.devDependencies?.tsx).toBeDefined();
    for (const [name, command] of Object.entries(manifest.scripts ?? {})) {
      expect(YARN_MENTION.test(command), `root script ${name} still mentions yarn`).toBe(false);
    }
  });

  test('declares the workspace and an explicit dependency-build allowlist in pnpm-workspace.yaml', () => {
    const workspaceConfig = readFileSync(join(monorepoRoot, 'pnpm-workspace.yaml'), 'utf8');

    expect(workspaceConfig).toMatch(/^packages:\s*\n\s*-\s*['"]?packages\/\*['"]?\s*$/mu);
    expect(workspaceConfig).toMatch(/^allowBuilds:\s*\n\s+esbuild:\s*true\s*$/mu);
    expect(workspaceConfig).not.toMatch(/dangerouslyAllowAllBuilds|onlyBuiltDependencies/u);
  });

  test('replaces the yarn lockfile with a committed pnpm lockfile', () => {
    expect(existsSync(join(monorepoRoot, 'pnpm-lock.yaml'))).toBe(true);
    expect(existsSync(join(monorepoRoot, 'yarn.lock'))).toBe(false);
  });

  test('uses the workspace protocol for every internal package dependency and leaves no yarn scripts', () => {
    const packagesDirectory = join(monorepoRoot, 'packages');
    for (const entry of readdirSync(packagesDirectory, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const manifestPath = join(packagesDirectory, entry.name, 'package.json');
      if (!existsSync(manifestPath)) continue;

      const manifest = readManifest(manifestPath);
      for (const [name, command] of Object.entries(manifest.scripts ?? {})) {
        expect(YARN_MENTION.test(command), `packages/${entry.name} script ${name} still mentions yarn`).toBe(false);
      }

      for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const) {
        for (const [dependency, range] of Object.entries(manifest[field] ?? {})) {
          if (!dependency.startsWith('@jsvision/')) continue;
          expect(range, `packages/${entry.name} ${dependency} must use workspace:*`).toBe('workspace:*');
        }
      }
    }
  });

  test('helper scripts spawn pnpm rather than yarn', () => {
    for (const script of ['scripts/gate.mjs', 'scripts/check-performance.mjs']) {
      const source = readFileSync(join(monorepoRoot, script), 'utf8');
      expect(YARN_MENTION.test(source), `${script} still mentions yarn`).toBe(false);
      expect(source).toContain('pnpm');
    }
  });

  test('all workflows use pnpm setup and commands, with pnpm-native audit and pack checks', () => {
    const workflowDirectory = join(monorepoRoot, '.github/workflows');
    const workflowFiles = readdirSync(workflowDirectory).filter((name) => /\.ya?ml$/u.test(name));

    for (const file of workflowFiles) {
      const workflow = readFileSync(join(workflowDirectory, file), 'utf8');
      expect(YARN_MENTION.test(workflow), `${file} still mentions yarn`).toBe(false);
      expect(workflow, `${file} must install pnpm`).toContain('pnpm/action-setup@v6');
      expect(workflow, `${file} must use frozen pnpm installs`).toContain('pnpm install --frozen-lockfile');
    }

    const ciWorkflow = readFileSync(join(workflowDirectory, 'ci.yml'), 'utf8');
    expect(ciWorkflow).toContain('pnpm audit --prod --audit-level=high');
    expect(ciWorkflow).toContain('pnpm --filter @jsvision/core pack --dry-run');
    expect(ciWorkflow).not.toContain('npm install --package-lock-only');
    expect(ciWorkflow).not.toContain('cache: yarn');
  });

  test('live operational files contain no yarn references outside the historical allowlist', () => {
    const violations: string[] = [];
    for (const file of listLiveFiles()) {
      const lines = readFileSync(file, 'utf8').split('\n');
      for (const [index, line] of lines.entries()) {
        if (!YARN_MENTION.test(line)) continue;
        const rel = toPosixPath(relative(monorepoRoot, file));
        violations.push(`${rel}:${index + 1}: ${line.trim()}`);
      }
    }

    expect(violations, 'live files must not mention yarn').toEqual([]);
  });
});
