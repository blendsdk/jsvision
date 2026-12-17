/** Immutable oracle for the completed Keyboard & clipboard course contract. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { parseGuideCatalog } from '../src/guides/guide-catalog.mjs';

const guidePath = fileURLToPath(new URL('../guide/keyboard-and-clipboard.md', import.meta.url));
const catalogPath = fileURLToPath(new URL('../guides.json', import.meta.url));
const source = readFileSync(guidePath, 'utf8');
const catalog = parseGuideCatalog(readFileSync(catalogPath, 'utf8'));
const guide = catalog.entries.find((candidate) => candidate.id === 'keyboard-and-clipboard');
const labId = 'guides/clipboard-boundary';
function snippets(markdown: string): string[] {
  return [...markdown.matchAll(/```(?:ts|typescript)\n([\s\S]*?)```/g)].map((match) => match[1] ?? '');
}
function expectCourseText(pattern: RegExp, purpose: string): void {
  expect(source, purpose).toMatch(pattern);
}

describe('Keyboard & clipboard guide course contract', () => {
  test('keeps the confirmed course profile, prerequisite, outcomes, and one-lab target', () => {
    expect(guide).toBeDefined();
    expect(guide?.profile).toBe('course');
    expect(['upgrade', 'complete']).toContain(guide?.stage);
    expect(guide?.prerequisites).toEqual(['events-commands-and-keymaps']);
    expect(guide?.learningOutcomes).toEqual([
      'Use the default editing and selection chords consistently.',
      'Choose native, browser, or custom clipboard adapters and explain their authorization boundaries.',
    ]);
    expect(guide?.requiredLiveExamples).toBe(1);
    expect(guide?.liveExampleException).toBeNull();
    expect(guide?.examples).toEqual([labId]);
  });
  test('states audience, assumed knowledge, motivating problem, and observable capabilities', () => {
    expectCourseText(/^description:\s*.+(?:selection|clipboard).+$/m, 'search-friendly frontmatter');
    expectCourseText(/^# Keyboard (?:and|&) clipboard$/m, 'course title');
    expectCourseText(/^## (?:Who this course is for|Course introduction)$/m, 'course introduction');
    expectCourseText(/\/guide\/events-commands-and-keymaps/i, 'Events, commands and keymaps prerequisite');
    expectCourseText(
      /(?:assume|already know|comfortable with)[\s\S]{0,500}(?:command|keymap|event route)/i,
      'assumed knowledge',
    );
    expectCourseText(
      /(?:editor|form|application)[\s\S]{0,500}(?:browser|terminal|host)[\s\S]{0,350}clipboard/i,
      'motivating cross-host problem',
    );
    expectCourseText(
      /\buse\b[\s\S]{0,300}\bchoose\b[\s\S]{0,350}\bexplain\b[\s\S]{0,350}\bdiagnos/i,
      'use, choose, explain, and diagnose capabilities',
    );
    expectCourseText(/\bverif(?:y|ication)\b/i, 'verification capability');
  });
  test('uses the full beginner-to-production course backbone in dependency order', () => {
    const sections = [
      /^## Mental model$/m,
      /^## (?:Your )?first useful result$/m,
      /^## Default selection and clipboard chords$/m,
      /^## The canonical clipboard pipeline$/m,
      /^## Choose a host boundary$/m,
      /^## Composition and integration$/m,
      /^## Advanced behavior$/m,
      /^## Failure modes and diagnosis$/m,
      /^## Best practices$/m,
      /^## Practice and next steps$/m,
    ];

    let previous = -1;
    for (const section of sections) {
      const index = source.search(section);
      expect(index, `missing or misplaced ${section}`).toBeGreaterThan(previous);
      previous = index;
    }

    const primaryLab = source.indexOf(`<PlayExample id="${labId}"`);
    expect(primaryLab).toBeGreaterThan(source.search(sections[2]!));
    expect(primaryLab).toBeLessThan(source.search(sections[4]!));
  });
  test('teaches modern, classic, selection, host-owned, and conflicting chords accurately', () => {
    for (const chord of ['Ctrl+A', 'Ctrl+C', 'Ctrl+Shift+C', 'Ctrl+X', 'Ctrl+V']) {
      expect(source).toContain(chord);
    }
    expectCourseText(/Ctrl\+A[\s\S]{0,180}select all/i, 'modern select-all');
    expectCourseText(/Ctrl\+C[\s\S]{0,180}copy/i, 'modern copy');
    expectCourseText(/Ctrl\+X[\s\S]{0,180}cut/i, 'modern cut');
    expectCourseText(/Ctrl\+V[\s\S]{0,180}paste/i, 'modern paste');
    expectCourseText(/Ctrl\+(?:Ins|Insert)[\s\S]{0,180}copy/i, 'classic copy');
    expectCourseText(/Shift\+(?:Ins|Insert)[\s\S]{0,180}paste/i, 'classic paste');
    expectCourseText(/Shift\+(?:Del|Delete)[\s\S]{0,180}cut/i, 'classic cut');
    expectCourseText(/Shift\+(?:arrow|Left|Right|Home|End)[\s\S]{0,300}(?:extend|selection)/i, 'keyboard selection');
    expectCourseText(/mouse drag[\s\S]{0,250}(?:extend|selection)/i, 'mouse selection');
    expectCourseText(
      /(?:host|terminal)[\s\S]{0,300}Ctrl\+Shift\+(?:C|V)[\s\S]{0,400}(?:reserve|own|gesture)/i,
      'host-owned shifted chords',
    );
    expectCourseText(
      /(?:application|user|app) keymap[\s\S]{0,400}(?:win|override|precedence)[\s\S]{0,300}(?:clipboard|default)/i,
      'application conflict precedence',
    );
    expectCourseText(
      /clipboardKeys[\s\S]{0,350}(?:modern|classic|both|none)[\s\S]{0,250}(?:default|both)/i,
      'binding-set choice',
    );
  });
  test('establishes one canonical app-local value and canonical-first copy semantics', () => {
    expectCourseText(
      /canonical[\s\S]{0,300}app-local[\s\S]{0,450}(?:single|one|source of truth)/i,
      'canonical ownership',
    );
    expectCourseText(
      /(?:copy|cut)[\s\S]{0,450}(?:commit|update)[\s\S]{0,250}canonical[\s\S]{0,350}(?:before|then)[\s\S]{0,250}host/i,
      'canonical-first write',
    );
    expectCourseText(
      /host[\s\S]{0,250}(?:fail|denied|unavailable)[\s\S]{0,450}(?:never|does not)[\s\S]{0,250}(?:roll back|break)[\s\S]{0,200}(?:local|canonical)/i,
      'host failure isolation',
    );
    expectCourseText(
      /(?:paste event|external paste)[\s\S]{0,350}(?:adopt|update|becomes)[\s\S]{0,300}canonical/i,
      'external paste adoption',
    );
    expectCourseText(/exact[\s\S]{0,250}(?:Unicode|line endings|raw text)/i, 'exact canonical text');
  });
  test('draws correct native terminal, browser, OSC 52, and custom adapter boundaries', () => {
    expectCourseText(
      /Application\.run\(\)[\s\S]{0,400}(?:system|native|operating-system)[\s\S]{0,250}(?:default|lazy)/i,
      'automatic native adapter',
    );
    expectCourseText(/systemClipboard:\s*false[\s\S]{0,300}(?:opt out|disable|app-local)/i, 'native opt-out');
    expectCourseText(
      /browser[\s\S]{0,350}outbound-only[\s\S]{0,400}(?:never reads|no native reader|writeText)/i,
      'outbound-only browser',
    );
    expectCourseText(
      /browser[\s\S]{0,400}(?:user gesture|focus|secure context|permission)[\s\S]{0,350}(?:deny|reject|unavailable)/i,
      'browser authorization',
    );
    expectCourseText(
      /OSC 52[\s\S]{0,400}capability[\s-]?gated[\s\S]{0,350}(?:write|outbound)[\s\S]{0,250}(?:no|not)[\s\S]{0,150}read/i,
      'OSC 52 boundary',
    );
    expectCourseText(
      /readClipboardText[\s\S]{0,250}writeClipboardText[\s\S]{0,450}(?:custom|adapter|callback)/i,
      'custom adapter seams',
    );
    expectCourseText(
      /custom adapter[\s\S]{0,450}(?:host|application)[\s\S]{0,250}(?:authorize|policy|permission)/i,
      'custom authorization owner',
    );
  });
  test('separates direct bracketed paste from native reads and preserves truncation evidence', () => {
    expectCourseText(
      /bracketed paste[\s\S]{0,450}(?:direct|decoded)[\s\S]{0,300}(?:never|does not)[\s\S]{0,180}(?:reader|readClipboardText)/i,
      'bracketed-paste route',
    );
    expectCourseText(
      /bracketed paste[\s\S]{0,500}truncat(?:ed|ion)[\s\S]{0,300}(?:retain|preserve|metadata)/i,
      'decoder truncation metadata',
    );
    expectCourseText(
      /1 MiB[\s\S]{0,450}(?:UTF-8|byte)[\s\S]{0,350}(?:code point|split)[\s\S]{0,250}truncat/i,
      'bounded native text',
    );
    expectCourseText(/(?:untrusted|sanitize|control)[\s\S]{0,500}(?:paste|display text)/i, 'untrusted paste boundary');
  });
  test('teaches explicit authorization states without normalizing implicit visitor access', () => {
    expectCourseText(
      /(?:authorized|allowed)[\s\S]{0,250}(?:denied|rejected)[\s\S]{0,250}unavailable/i,
      'three host states',
    );
    expectCourseText(
      /(?:visitor|browser)[\s\S]{0,400}clipboard[\s\S]{0,350}(?:never|must not|no implicit)/i,
      'no implicit visitor clipboard',
    );
    expectCourseText(
      /(?:denied|unavailable)[\s\S]{0,400}(?:canonical|app-local)[\s\S]{0,300}(?:fallback|continues|usable)/i,
      'denial fallback',
    );
    expectCourseText(
      /(?:authorize|permission)[\s\S]{0,450}(?:before|prior to)[\s\S]{0,250}(?:read|write|adapter)/i,
      'authorization before effect',
    );
  });
  test('covers async ordering, stale results, focus, modal, lifecycle, and cleanup', () => {
    expectCourseText(
      /(?:one at a time|serial|FIFO)[\s\S]{0,350}(?:gesture|read)[\s\S]{0,250}order/i,
      'native read ordering',
    );
    expectCourseText(
      /(?:does not await|non-blocking|does not block)[\s\S]{0,350}(?:input|render)/i,
      'non-blocking dispatch',
    );
    expectCourseText(
      /(?:stale|discard)[\s\S]{0,450}(?:focus|modal)[\s\S]{0,350}(?:unmount|remount|dispose|stop)/i,
      'stale-result guards',
    );
    expectCourseText(
      /(?:acquire|configure|install)[\s\S]{0,500}(?:dispose|cleanup|stop|remove)/i,
      'acquisition and cleanup',
    );
    expectCourseText(
      /(?:hung|pending)[\s\S]{0,350}(?:operation|adapter)[\s\S]{0,350}(?:later|queue|order)/i,
      'hung adapter consequence',
    );
  });
  test('requires bounded, payload-free, redacted diagnostics and safe fallback behavior', () => {
    expectCourseText(/(?:payload-free|content-free)[\s\S]{0,300}(?:warn|diagnostic)/i, 'payload-free warning');
    expectCourseText(
      /(?:clipboard payload|clipboard text|host error detail)[\s\S]{0,350}(?:never|must not|redact)[\s\S]{0,200}(?:log|diagnostic)/i,
      'diagnostic redaction',
    );
    expectCourseText(/read fail[\s\S]{0,450}(?:canonical|app-local)[\s\S]{0,250}fallback/i, 'read failure fallback');
    expectCourseText(/empty read[\s\S]{0,350}(?:clear|empty)[\s\S]{0,300}(?:no-op|editing)/i, 'empty read behavior');
  });
  test('uses accurate concept-sized snippets from supported public entry points', () => {
    const code = snippets(source);
    const combined = code.join('\n');
    const imports = [...combined.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);

    expect(code.length).toBeGreaterThanOrEqual(7);
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.every((path) => ['@jsvision/core', '@jsvision/ui', '@jsvision/web'].includes(path))).toBe(true);
    expect(combined).not.toMatch(/packages\/(?:core|ui|web)\/src|@jsvision\/ui\/src|\.\.\/src\//);
    expect(code.some((snippet) => /clipboardKeys/.test(snippet))).toBe(true);
    expect(code.some((snippet) => /systemClipboard:\s*false/.test(snippet))).toBe(true);
    expect(code.some((snippet) => /writeClipboardText/.test(snippet))).toBe(true);
    expect(code.some((snippet) => /readClipboardText/.test(snippet))).toBe(true);
    expect(code.some((snippet) => /setClipboard/.test(snippet))).toBe(true);
    expect(code.some((snippet) => /onCleanup|\.dispose\(/.test(snippet))).toBe(true);
  });
  test('places the focused lab beside its objective and does not reuse the generic editor demo', () => {
    expect(source).toContain(`<PlayExample id="${labId}"`);
    expect(source).not.toContain('<PlayExample id="apps/editor"');
    expectCourseText(
      /clipboard-boundary[\s\S]{0,600}(?:authorized|success)[\s\S]{0,250}(?:denied|denial)[\s\S]{0,250}(?:unavailable|fallback)/i,
      'lab authorization objective',
    );
    expectCourseText(
      /clipboard-boundary[\s\S]{0,900}(?:virtual|deterministic)[\s\S]{0,300}(?:host|adapter)/i,
      'virtual host framing',
    );
  });
  test('teaches opt-in keyboard protocol activation, support vs activation, and restore', () => {
    const protocolIndex = source.indexOf('keyboardProtocol');
    const protocolBlock = source.slice(protocolIndex, protocolIndex + 1200);
    expectCourseText(/keyboardProtocol/, 'keyboardProtocol option');
    expect(protocolBlock).toMatch(/(?:'off'|`off`)/);
    expect(protocolBlock).toMatch(/(?:'auto'|`auto`)/);
    expectCourseText(
      /(?:support|advertised)[\s\S]{0,350}(?:not|versus|vs\.?)[\s\S]{0,250}(?:activation|enabled)/i,
      'support vs activation',
    );
    expectCourseText(/restor(?:e|es|ed|ation)[\s\S]{0,350}(?:stop|exit|signal|suspend)/i, 'restore paths');
    expectCourseText(/WezTerm[\s\S]{0,300}enable_kitty_keyboard/, 'WezTerm config caveat');
    expectCourseText(/(?:unknown runtime|unknown option)[\s\S]{0,250}(?:fail safe|no protocol)/i, 'unknown fail-safe');
  });
  test('includes diagnosis, best practices, practice, and ownership-aware related links', () => {
    expectCourseText(
      /symptom[\s\S]{0,250}cause[\s\S]{0,250}(?:correction|fix)[\s\S]{0,250}evidence/i,
      'diagnosis table',
    );
    expectCourseText(
      /(?:copy|paste)[\s\S]{0,500}(?:denied|unavailable)[\s\S]{0,300}(?:canonical|fallback)/i,
      'host denial diagnosis',
    );
    expectCourseText(
      /paste[\s\S]{0,450}(?:wrong field|old focus|stale)[\s\S]{0,350}(?:discard|focus)/i,
      'stale paste diagnosis',
    );
    expectCourseText(/(?:truncated|1 MiB)[\s\S]{0,400}(?:indicator|metadata|evidence)/i, 'truncation diagnosis');
    expectCourseText(/(?:exercise|experiment)[\s\S]{0,900}(?:modern|classic|selection)/i, 'chord practice');
    expectCourseText(/(?:exercise|experiment)[\s\S]{0,900}(?:denied|unavailable|adapter)/i, 'authorization practice');
    expectCourseText(/(?:exercise|experiment)[\s\S]{0,900}(?:stale|focus|pending)/i, 'async practice');

    for (const link of [
      '/guide/events-commands-and-keymaps',
      '/guide/running-in-the-browser',
      '/components/controls/input',
      '/components/code-editor/editing-navigation-clipboard',
      '/api/ui/interfaces/EventLoop',
    ]) {
      expect(source).toContain(link);
    }
  });
});
