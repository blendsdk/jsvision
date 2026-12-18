// Integrity gate for the canonical agent-neutral JSVision skill under tools/jsvision-skill/.
//
// Runs directly (not through turbo) as the last step of `pnpm verify`, so a repo-root change can't
// be masked by a cached package task. It guards five things and exits non-zero on any failure:
//   1. link-graph           — every markdown link in the skill tree resolves; router paths exist
//   2. snippet-drift        — each recipe page's embedded code equals its source module region
//   3. barrel-coverage      — every @jsvision/ui widget class is documented, and vice versa
//   4. gotchas completeness — the footgun catalog keeps the required entries
//   5. API reference        — generated API pages equal a fresh generation from public barrels
//
// The pure check functions are exported so their behavior is spec-tested with good/broken inputs.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

import { checkApiDrift } from './gen-skill-api.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKILL_ROOT = join(ROOT, 'tools', 'jsvision-skill');
export const CATALOG = join(SKILL_ROOT, 'references', 'component-catalog.md');
const GOTCHAS = join(SKILL_ROOT, 'references', 'gotchas.md');
const RECIPE_DIR = join(ROOT, 'packages', 'examples', 'recipes');
const UI_BARREL = join(ROOT, 'packages', 'ui', 'src', 'index.ts');
const I18N_BARREL = join(ROOT, 'packages', 'i18n', 'src', 'index.ts');

const REQUIRED_GOTCHAS = 17;

// Class exports that need not appear in the component catalog: the abstract base and the error type.
export const CATALOG_DENYLIST = ['View', 'ReactiveCycleError'];

// Recipe/authoring pages and the source module region each embeds (drift is checked between them).
export const DRIFT_PAIRS = [
  { md: join('references', 'recipes', 'data-driven.md'), module: 'data-grid' },
  { md: join('references', 'recipes', 'forms-dialogs.md'), module: 'form-dialog' },
  { md: join('references', 'recipes', 'file-text.md'), module: 'file-tools' },
  { md: join('references', 'recipes', 'live-dashboard.md'), module: 'live-dashboard' },
  { md: join('references', 'widget-authoring.md'), module: 'custom-widget' },
];

function walkMarkdown(dir) {
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, name.name);
    if (name.isDirectory()) out.push(...walkMarkdown(full));
    else if (name.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/**
 * Check that every relative markdown link in the `.md` files under `dir` resolves on disk. External
 * (`http(s):`) links and bare anchors are ignored.
 *
 * @param {string} dir The directory to walk.
 * @returns {string[]} Errors naming the file and the dead target (empty when all links resolve).
 * @example
 * const errors = checkLinksInDir('tools/jsvision-skill');
 */
export function checkLinksInDir(dir) {
  const errors = [];
  for (const file of walkMarkdown(dir)) {
    const content = readFileSync(file, 'utf8');
    for (const m of content.matchAll(/\]\(([^)]+)\)/g)) {
      let target = m[1].trim();
      if (/^https?:/.test(target) || target.startsWith('#')) continue;
      target = target.split('#')[0];
      if (target === '') continue;
      if (!existsSync(resolve(dirname(file), target))) {
        errors.push(`${relative(dir, file)}: dead link -> ${target}`);
      }
    }
  }
  return errors;
}

function extractTsBlock(md) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l.trim() === '```ts');
  if (start === -1) return null;
  const end = lines.findIndex((l, i) => i > start && l.trim() === '```');
  if (end === -1) return null;
  return lines.slice(start + 1, end).join('\n');
}

/**
 * Extract the text between `// #region example` and `// #endregion example` in a source module.
 *
 * @param {string} src The source module text.
 * @returns {string | null} The region body, or `null` when either marker is absent.
 * @example
 * extractRegion('// #region example\nconst a = 1;\n// #endregion example');
 */
export function extractRegion(src) {
  const lines = src.split('\n');
  const a = lines.findIndex((l) => l.trim() === '// #region example');
  const b = lines.findIndex((l) => l.trim() === '// #endregion example');
  if (a === -1 || b === -1) return null;
  return lines.slice(a + 1, b).join('\n');
}

/**
 * Check that a markdown page's embedded ` ```ts ` block matches a source region verbatim (ignoring
 * only surrounding whitespace), so taught code never drifts from running code.
 *
 * @param {string} mdContent The markdown page content.
 * @param {string} regionText The source module's region text.
 * @returns {string[]} A single drift error, or empty when they match.
 * @example
 * checkDrift('```ts\nconst a = 1;\n```', 'const a = 1;'); // → []
 */
export function checkDrift(mdContent, regionText) {
  const block = extractTsBlock(mdContent);
  if (block === null) return ['no ```ts code block found to compare'];
  return block.trim() === regionText.trim() ? [] : ['embedded code block differs from its source region'];
}

/**
 * Count the numbered footgun headings (`### N.`) in a gotchas page.
 *
 * @param {string} content The gotchas markdown.
 * @returns {number} The number of numbered footguns.
 * @example
 * countGotchas('### 1. first\n\n### 2. second\n'); // → 2
 */
export function countGotchas(content) {
  return (content.match(/^###\s+\d+\./gm) ?? []).length;
}

/**
 * Check that a gotchas page documents exactly the required number of footguns.
 *
 * @param {string} content The gotchas markdown.
 * @param {number} required The expected count.
 * @returns {string[]} A single completeness error, or empty when the count matches.
 */
export function checkGotchas(content, required) {
  const n = countGotchas(content);
  return n === required ? [] : [`gotchas.md documents ${n} footguns, expected ${required}`];
}

/**
 * Barrel-coverage: every `@jsvision/ui` widget class (minus a small base-class denylist) must be
 * documented in the component catalog, and every class the catalog names must still be a public
 * JSVision export.
 *
 * @param {string[]} classNames All `@jsvision/ui` class value exports.
 * @param {string} catalogText The component-catalog markdown.
 * @param {string[]} denylist Class names that need not be documented (abstract bases, errors).
 * @param {string[]} additionalClassNames Public classes from other packages that the catalog
 *   intentionally documents without requiring every class from those packages to appear.
 * @returns {string[]} Errors for undocumented exports and catalog-named non-exports.
 * @example
 * checkBarrelCoverage(['Button'], '- **Button** — a button.\n', []); // → []
 */
export function checkBarrelCoverage(classNames, catalogText, denylist, additionalClassNames = []) {
  const errors = [];
  const deny = new Set(denylist);
  const known = new Set([...classNames, ...additionalClassNames]);
  for (const cls of classNames) {
    if (deny.has(cls)) continue;
    if (!new RegExp(`\\b${cls}\\b`).test(catalogText)) {
      errors.push(`component-catalog.md: missing entry for exported class "${cls}"`);
    }
  }
  for (const m of catalogText.matchAll(/\*\*([A-Z][A-Za-z0-9]+)\*\*/g)) {
    if (!known.has(m[1])) {
      errors.push(`component-catalog.md: names "${m[1]}", which is not a public JSVision class export`);
    }
  }
  return errors;
}

/**
 * Extract class value export names from one TypeScript package barrel.
 *
 * @param {string} barrel Absolute path to the package's public TypeScript entry point.
 * @returns {string[]} Sorted class export names, following re-export aliases.
 */
function extractClassExports(barrel) {
  const program = ts.createProgram([barrel], {
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    module: ts.ModuleKind.NodeNext,
    target: ts.ScriptTarget.ESNext,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  const moduleSymbol = checker.getSymbolAtLocation(program.getSourceFile(barrel));
  const names = [];
  for (const exported of checker.getExportsOfModule(moduleSymbol)) {
    let sym = exported;
    if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
    if (sym.flags & ts.SymbolFlags.Class) names.push(exported.getName());
  }
  return names.sort();
}

/**
 * Extract the class value exports of the `@jsvision/ui` barrel via the TypeScript checker — the same
 * mechanism the docs-site API reference uses to enumerate the public surface.
 *
 * @returns {string[]} Sorted class export names.
 * @example
 * extractUiClassExports().includes('Button'); // → true
 */
export function extractUiClassExports() {
  return extractClassExports(UI_BARREL);
}

/**
 * Run every integrity check against the real canonical skill tree.
 *
 * @returns {{ ok: boolean, errors: string[] }} `ok` is true only when no check produced an error.
 * @example
 * const { ok, errors } = runAllChecks();
 */
export function runAllChecks() {
  const errors = [];
  const add = (label, errs) => {
    for (const e of errs) errors.push(`[${label}] ${e}`);
  };

  // 1. link-graph: markdown links across the skill tree, plus the router's reference paths.
  add('links', checkLinksInDir(SKILL_ROOT));
  const skillMd = readFileSync(join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  for (const m of skillMd.matchAll(/`(references\/[\w./-]+\.md)`/g)) {
    if (!existsSync(join(SKILL_ROOT, m[1]))) errors.push(`[links] SKILL.md: router path -> ${m[1]} (missing)`);
  }

  // 2. snippet-drift
  for (const { md, module } of DRIFT_PAIRS) {
    const region = extractRegion(readFileSync(join(RECIPE_DIR, `${module}.ts`), 'utf8'));
    if (region === null) {
      errors.push(`[drift:${module}] source module has no #region example`);
      continue;
    }
    add(`drift:${module}`, checkDrift(readFileSync(join(SKILL_ROOT, md), 'utf8'), region));
  }

  // 3. barrel-coverage + gotchas completeness
  add(
    'barrel',
    checkBarrelCoverage(
      extractUiClassExports(),
      readFileSync(CATALOG, 'utf8'),
      CATALOG_DENYLIST,
      extractClassExports(I18N_BARREL),
    ),
  );
  add('gotchas', checkGotchas(readFileSync(GOTCHAS, 'utf8'), REQUIRED_GOTCHAS));

  // 4. generated API reference — the committed pages must equal a fresh generation from the source.
  add('api', checkApiDrift(ROOT));

  return { ok: errors.length === 0, errors };
}

function main() {
  const { ok, errors } = runAllChecks();
  if (ok) {
    process.stdout.write('check-skill: PASS — all integrity checks green\n');
  } else {
    process.stdout.write(`check-skill: FAIL — ${errors.length} issue(s)\n`);
    for (const e of errors) process.stdout.write(`  - ${e}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
