#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PERFORMANCE_TESTS = [
  ['--filter', '@jsvision/core', 'run', 'test', 'test/perf-budget.spec.test.ts', '--maxWorkers=1'],
  // The immutable integration oracle lives at test/performance.spec.test.ts; the authoritative
  // wall-clock gate executes the same package's built-artifact benchmark.
  ['--filter', '@jsvision/i18n', 'run', 'bench'],
  ['--filter', '@jsvision/ui', 'run', 'test', 'test/editor-perf.spec.test.ts', '--maxWorkers=1'],
  ['--filter', '@jsvision/datagrid', 'run', 'test', 'test/perf-grid-bench.spec.test.ts', '--maxWorkers=1'],
  [
    '--filter',
    '@jsvision/code-editor',
    'run',
    'test',
    'test/code-editor-architecture.spec.test.ts',
    'src/quality.perf.test.ts',
    'src/languages/languages.perf.test.ts',
    'src/syntax-rebase.perf.test.ts',
    'src/ui/folding.perf.test.ts',
    'src/ui/viewport-long-line.perf.test.ts',
    '--maxWorkers=1',
  ],
];

/**
 * Run each wall-clock budget in its own single-worker process.
 *
 * The marker makes a locally invoked serial check authoritative even if a parent Turbo task leaked
 * its hash. CI and the explicit local skip return before any wall-clock workload starts because
 * shared or deliberately excluded environments cannot produce actionable performance evidence.
 *
 * @returns {number} Zero when every performance specification passes.
 * @example
 * process.exitCode = runPerformanceChecks();
 */
export function runPerformanceChecks() {
  if (process.env.CI || process.env.TUI_SKIP_PERF) {
    process.stdout.write('perf:check skipped: wall-clock tests are not actionable in this environment.\n');
    return 0;
  }

  const useShell = process.platform === 'win32';
  const env = { ...process.env, JSVISION_PERF_CHECK: '1' };

  for (const args of PERFORMANCE_TESTS) {
    const result = spawnSync('pnpm', args, { env, stdio: 'inherit', shell: useShell });
    if (result.error) {
      process.stderr.write(`perf:check could not start ${args[1]}: ${result.error.message}\n`);
      return 1;
    }
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runPerformanceChecks();
}
