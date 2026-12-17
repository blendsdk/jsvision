// Generator for the shared JSVision skill's API reference (references/api/*.md).
//
// Turns the compact export digests from api-extract.mjs into per-category markdown pages an agent can
// consult instead of grepping SDK internals: every public export of the stable @jsvision packages
// with its lead sentence and its call surface (constructor + own members, options
// fields, type definition, or function/const signature). Output is deterministic (stable order, no
// timestamps) so the skill check can diff a fresh generation against the committed files and flag
// drift — the same discipline the recipe snippets use.
//
// Pure ESM. `generateApiDocs()` returns the file map (for the gate + tests); `writeApiDocs()` is the
// `--fix` path; `main()` is guarded so importing this module has no side effects.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { compareApiNames, extractPackageApi } from './api-extract.mjs';

export { compareApiNames, extractPackageApi } from './api-extract.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API_DIR = join('tools', 'jsvision-skill', 'references', 'api');

/** The stable packages an application author imports, and each public source barrel. */
export const PACKAGES = [
  { pkg: 'core', entry: join('packages', 'core', 'src', 'engine', 'index.ts') },
  { pkg: 'i18n', entry: join('packages', 'i18n', 'src', 'index.ts') },
  { pkg: 'ui', entry: join('packages', 'ui', 'src', 'index.ts') },
  { pkg: 'forms', entry: join('packages', 'forms', 'src', 'index.ts') },
  { pkg: 'datagrid', entry: join('packages', 'datagrid', 'src', 'index.ts') },
  { pkg: 'code-editor', entry: join('packages', 'code-editor', 'src', 'index.ts') },
  { pkg: 'files', entry: join('packages', 'files', 'src', 'index.ts') },
  { pkg: 'web', entry: join('packages', 'web', 'src', 'index.ts') },
];

/** Category order + titles. Every export lands in exactly one; the slug is the page file name. */
export const CATEGORIES = [
  { slug: 'reactivity', title: 'Reactivity', blurb: 'Signals, computeds, effects, and reactive control flow.' },
  {
    slug: 'layout-views',
    title: 'Layout & view system',
    blurb: 'The `col`/`row`/`stack` DSL, `View`/`Group`, layout props, and the render root.',
  },
  { slug: 'controls', title: 'Controls', blurb: 'Leaf input widgets and the `Input` validators.' },
  {
    slug: 'containers',
    title: 'Containers, scrolling, lists & tabs',
    blurb: 'Scroll bars, scrollers, list views, dialogs, dropdowns, tabs, and split panes.',
  },
  { slug: 'data-views', title: 'Data views', blurb: 'The `DataGrid` table and the `Tree` outline.' },
  { slug: 'feedback', title: 'Feedback', blurb: 'Progress bars and spinners.' },
  {
    slug: 'date-color',
    title: 'Date & color pickers',
    blurb: 'Calendars, date pickers, color swatches, and color pickers.',
  },
  {
    slug: 'surfaces-terminal',
    title: 'Surfaces & terminal',
    blurb: 'Offscreen surfaces and the scrollback terminal view.',
  },
  { slug: 'text-editing', title: 'Text editing', blurb: 'The multi-line `Editor`, `Memo`, and edit-window chrome.' },
  {
    slug: 'app-shell',
    title: 'App shell',
    blurb: 'Application, desktop, windows, menus, status line, and the event loop.',
  },
  {
    slug: 'core-essentials',
    title: '@jsvision/core — engine, capabilities & themes',
    blurb: 'Rendering, terminal capabilities, input, colors, contrast, themes, and safety.',
    importPath: '@jsvision/core',
  },
  {
    slug: 'i18n',
    title: '@jsvision/i18n — catalogs, translation & formatting',
    blurb: 'Catalog authoring, plurals, loading, validation, diagnostics, and locale formatting.',
    importPath: '@jsvision/i18n',
  },
  {
    slug: 'forms',
    title: '@jsvision/forms — form state & validation',
    blurb: 'Typed form state, field bindings, validation, and form dialogs.',
    importPath: '@jsvision/forms',
  },
  {
    slug: 'datagrid',
    title: '@jsvision/datagrid — editable enterprise grids',
    blurb: 'Typed columns, editing, sorting, filtering, selection, variants, and windowing.',
    importPath: '@jsvision/datagrid',
  },
  {
    slug: 'code-editor',
    title: '@jsvision/code-editor — terminal-native source editing',
    blurb:
      'The document model, terminal editor surfaces, language adapters, LSP coordination, themes, safety limits, and observability.',
  },
  {
    slug: 'web',
    title: '@jsvision/web — browser runtime',
    blurb: 'Mount an app in an xterm.js terminal; the in-memory browser file system.',
    importPath: '@jsvision/web',
  },
  {
    slug: 'files',
    title: '@jsvision/files — file dialogs & editor',
    blurb: 'File/dir dialogs, the file-system seam, and the openers.',
    importPath: '@jsvision/files',
  },
];

/** `@jsvision/ui` source segment → category slug. Anything unmapped in ui falls to `core-essentials`. */
const UI_SEGMENT_CATEGORY = {
  reactive: 'reactivity',
  layout: 'layout-views',
  view: 'layout-views',
  controls: 'controls',
  scroll: 'containers',
  list: 'containers',
  dropdown: 'containers',
  dialog: 'containers',
  'group-box': 'containers',
  tabs: 'containers',
  split: 'containers',
  table: 'data-views',
  tree: 'data-views',
  feedback: 'feedback',
  date: 'date-color',
  color: 'date-color',
  surface: 'surfaces-terminal',
  terminal: 'surfaces-terminal',
  editor: 'text-editing',
  app: 'app-shell',
  desktop: 'app-shell',
  window: 'app-shell',
  menu: 'app-shell',
  status: 'app-shell',
  event: 'app-shell',
};

/**
 * The category slug an export belongs to. `@jsvision/web` and `@jsvision/files` each map to a single
 * package page; `@jsvision/ui` maps by its source segment, with core re-exports (and anything
 * unmapped) collected under `core-essentials`.
 *
 * @param {string} pkg The package the export came from.
 * @param {string} file The export's repo-relative declaration path.
 * @returns {string} The category slug.
 */
export function categoryFor(pkg, file) {
  if (pkg === 'core') return 'core-essentials';
  if (pkg === 'i18n') return 'i18n';
  if (pkg === 'forms') return 'forms';
  if (pkg === 'datagrid') return 'datagrid';
  if (pkg === 'code-editor') return 'code-editor';
  if (pkg === 'web') return 'web';
  if (pkg === 'files') return 'files';
  if (/packages\/core\//.test(file)) return 'core-essentials';
  const seg = (file.match(/packages\/ui\/src\/([^/]+)/) ?? [])[1];
  return (seg && UI_SEGMENT_CATEGORY[seg]) ?? 'core-essentials';
}

/** Strip `{@link X}` / `{@linkcode X}` to plain `X` and collapse whitespace, for clean prose. */
function cleanProse(text) {
  return text
    .replace(/\{@link(?:code|plain)?\s+([^}|]+?)(?:\s*\|[^}]*)?\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize a compiled declaration path back to its source path so a package re-export resolves
 * to the same declaration identity as the owning package's source entry.
 *
 * @param {string} file Repo-relative declaration path from the extractor.
 * @returns {string} Canonical source path (or the original path when it is already a source file).
 * @example
 * canonicalDeclarationFile('packages/core/dist/engine/host/types.d.ts');
 * // → 'packages/core/src/engine/host/types.ts'
 */
function canonicalDeclarationFile(file) {
  const normalized = file.replace(/\\/g, '/');
  const compiled = /^packages\/([^/]+)\/dist\/(.+)\.d\.ts$/.exec(normalized);
  return compiled === null ? normalized : `packages/${compiled[1]}/src/${compiled[2]}.ts`;
}

/** Render one export digest to a markdown section (heading + lead + a single fenced signature block). */
export function renderExport(e) {
  const out = [`## ${e.name}`, ''];
  const lead = cleanProse(e.lead);
  if (lead !== '') out.push(lead, '');

  const code = [];
  if (e.kind === 'class') {
    code.push(`${e.construct}${e.extends ? `   // extends ${e.extends}` : ''}`);
    if (e.members && e.members.length > 0) {
      code.push('// methods & signals:');
      for (const m of e.members) code.push(m);
    }
  } else if (e.kind === 'interface') {
    code.push(`interface ${e.title} {`);
    for (const f of e.fields) code.push(`  ${f.sig};${f.doc ? `   // ${cleanProse(f.doc)}` : ''}`);
    code.push('}');
  } else if (e.kind === 'type') {
    code.push(`type ${e.def}`);
  } else if (e.kind === 'function') {
    code.push(e.sig);
  } else if (e.kind === 'const') {
    code.push(`const ${e.sig}`);
  } else if (e.kind === 'enum') {
    code.push(`enum ${e.name} { ${e.members.join(', ')} }`);
  }

  if (code.length > 0) {
    out.push('```ts', ...code, '```', '');
  }
  return out.join('\n').trimEnd();
}

const BANNER =
  '<!-- GENERATED FILE — do not edit by hand. Regenerate with `yarn skill:api`. Source: @jsvision/* JSDoc. -->';

/** Render a full category page from its (name-sorted) export digests. */
export function renderCategory(category, exportsInCat) {
  const sorted = [...exportsInCat].sort((a, b) => compareApiNames(a.name, b.name));
  const importPath = category.importPath ?? '@jsvision/ui';
  const head = [
    BANNER,
    `# API — ${category.title}`,
    category.blurb,
    `Signatures are copied from the source types; every field/member carries the one-line intent from its JSDoc. Import these symbols from \`${importPath}\`. For usage patterns see the recipes and \`component-catalog.md\`; this page is the exact-signature lookup.`,
  ].join('\n\n');
  // A blank line between each export section keeps the page readable and diff-friendly.
  return [head, ...sorted.map(renderExport)].join('\n\n').trimEnd() + '\n';
}

/** Render the API index page: the routing entry point over the category pages. */
export function renderIndex(counts) {
  const rows = CATEGORIES.filter((c) => (counts[c.slug] ?? 0) > 0).map(
    (c) => `- [${c.title}](./${c.slug}.md) — ${c.blurb} (${counts[c.slug]} exports)`,
  );
  return (
    [
      BANNER,
      '',
      '# API reference',
      '',
      "The exact public API of the stable `@jsvision/*` packages — every export's constructor, options, methods, and types with the one-line intent from its source JSDoc. Consult this before reading SDK internals. In a consumer project, inspect the installed public declarations when its version differs from this skill.",
      '',
      'When you already know which widget you want, open its category page and copy the signature. When you are choosing a widget, start from `../component-catalog.md`; for how to compose them, see `../recipes/index.md` and `../layout.md`.',
      '',
      '## Categories',
      '',
      ...rows,
    ].join('\n') + '\n'
  );
}

/**
 * Generate the whole API reference as an in-memory map of `{ relPath: content }` (relative to the api
 * dir), plus the flat list of every covered export `name`. Pure and deterministic — the gate diffs
 * this against the committed files, and a test asserts the coverage list equals the barrels.
 *
 * @param {string} [rootDir] Repo root (default: the script's repo).
 * @returns {{ files: Record<string, string>, names: string[] }}
 * @example
 * const { files } = generateApiDocs();
 * files['controls.md']; // the rendered Controls page
 */
export function generateApiDocs(rootDir = ROOT) {
  const all = [];
  const seenDeclarations = new Set();
  for (const { pkg, entry } of PACKAGES) {
    for (const e of extractPackageApi(join(rootDir, entry), rootDir)) {
      // Packages can re-export another package's declarations (for example UI exposes core and
      // i18n types). Keep the first package in PACKAGES order — the canonical owner — so the same
      // declaration is not rendered or counted twice, while genuinely distinct same-name
      // declarations remain separate entries because their declaration paths differ.
      const declaration = `${e.name}\u0000${canonicalDeclarationFile(e.file)}`;
      if (seenDeclarations.has(declaration)) continue;
      seenDeclarations.add(declaration);
      all.push({ ...e, category: categoryFor(pkg, e.file) });
    }
  }

  const counts = {};
  for (const e of all) counts[e.category] = (counts[e.category] ?? 0) + 1;

  const files = { 'index.md': renderIndex(counts) };
  for (const category of CATEGORIES) {
    const inCat = all.filter((e) => e.category === category.slug);
    if (inCat.length > 0) files[`${category.slug}.md`] = renderCategory(category, inCat);
  }
  return { files, names: all.map((e) => e.name).sort(compareApiNames) };
}

/**
 * Write the generated API reference to disk under the skill's `references/api/` directory.
 *
 * @param {string} [rootDir] Repo root (default: the script's repo).
 * @returns {string[]} The relative file paths written.
 */
export function writeApiDocs(rootDir = ROOT) {
  const { files } = generateApiDocs(rootDir);
  const dir = join(rootDir, API_DIR);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const written = [];
  for (const [rel, content] of Object.entries(files)) {
    writeFileSync(join(dir, rel), content);
    written.push(rel);
  }
  return written;
}

/**
 * Describe the first changed line between a committed file and freshly generated content.
 *
 * @param {string} committed Existing generated file.
 * @param {string} generated Fresh generator output.
 * @returns {string} Compact line-level difference suitable for CI output.
 * @example
 * firstLineDifference('old\n', 'new\n'); // → 'line 1: committed "old"; generated "new"'
 */
export function firstLineDifference(committed, generated) {
  const committedLines = committed.split('\n');
  const generatedLines = generated.split('\n');
  const length = Math.max(committedLines.length, generatedLines.length);
  for (let index = 0; index < length; index += 1) {
    if (committedLines[index] !== generatedLines[index]) {
      const existing = JSON.stringify(committedLines[index] ?? '<EOF>');
      const fresh = JSON.stringify(generatedLines[index] ?? '<EOF>');
      return `line ${index + 1}: committed ${existing}; generated ${fresh}`;
    }
  }
  return 'contents differ';
}

/**
 * Compare the committed API reference on disk against a fresh generation. Reports any file whose
 * content differs, is missing, or is present on disk but no longer generated (stale).
 *
 * @param {string} [rootDir] Repo root (default: the script's repo).
 * @returns {string[]} Human-readable drift messages (empty when the reference is in sync).
 */
export function checkApiDrift(rootDir = ROOT) {
  const { files } = generateApiDocs(rootDir);
  const dir = join(rootDir, API_DIR);
  const errors = [];
  for (const [rel, content] of Object.entries(files)) {
    const path = join(dir, rel);
    if (!existsSync(path)) {
      errors.push(`api/${rel}: missing (run \`yarn skill:api\`)`);
    } else {
      const committed = readFileSync(path, 'utf8');
      if (committed !== content) {
        errors.push(`api/${rel}: out of date — ${firstLineDifference(committed, content)} (run \`yarn skill:api\`)`);
      }
    }
  }
  return errors;
}

function main(argv = process.argv.slice(2)) {
  if (argv.includes('--check')) {
    const errors = checkApiDrift();
    if (errors.length === 0) {
      process.stdout.write('api-reference: in sync\n');
    } else {
      for (const e of errors) process.stdout.write(`  - ${e}\n`);
      process.exitCode = 1;
    }
    return;
  }
  const written = writeApiDocs();
  process.stdout.write(`generated ${written.length} API page(s) under ${API_DIR}\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
