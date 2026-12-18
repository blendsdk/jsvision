/**
 * Immutable oracle for the Terminal capabilities & portability course contract.
 *
 * The course owns capability evidence and runtime adaptation. Theme authorship and general
 * accessible interaction remain with their prerequisite courses.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { parseGuideCatalog } from '../src/guides/guide-catalog.mjs';

const guidePath = fileURLToPath(new URL('../guide/terminal-capabilities.md', import.meta.url));
const catalogPath = fileURLToPath(new URL('../guides.json', import.meta.url));
const source = existsSync(guidePath) ? readFileSync(guidePath, 'utf8') : '';
const catalog = parseGuideCatalog(readFileSync(catalogPath, 'utf8'));
const guide = catalog.entries.find((candidate) => candidate.id === 'terminal-capabilities');
const RESOLUTION_ID = 'guides/capability-resolution';
const FALLBACK_ID = 'guides/portable-fallbacks';
const labIds = [RESOLUTION_ID, FALLBACK_ID] as const;

function snippets(): string[] {
  return [...source.matchAll(/```(?:ts|typescript)\n([\s\S]*?)```/gu)].map((match) => match[1] ?? '');
}

describe('Terminal capabilities & portability course contract', () => {
  test('should publish the completed catalog course with two outcome-shaped laboratories', () => {
    expect(source).not.toBe('');
    expect(guide).toMatchObject({
      title: 'Terminal capabilities & portability',
      group: 'Operating a real app',
      page: '/guide/terminal-capabilities',
      profile: 'course',
      stage: 'complete',
      sidebarOrder: 5,
      prerequisites: ['theming-and-colour-depth', 'crash-safety'],
      learningOutcomes: [
        'Explain capability detection, profiles, queries, overrides, and degradations.',
        'Adapt applications honestly across SSH, tmux, Windows, browser, color, mouse, and glyph differences.',
      ],
      requiredLiveExamples: 2,
      liveExampleException: null,
      examples: [...labIds],
    });
    expect(source).toContain('](/guide/theming-and-colour-depth)');
    expect(source).toContain('](/guide/crash-safety)');
    for (const id of labIds) expect(source).toContain(`<PlayExample id="${id}"`);
  });

  test('should state the learner contract and follow the complete question-led course backbone', () => {
    const sections = [
      '## Who is this course for?',
      '## What is the capability mental model?',
      '## How do I get the first useful profile?',
      '## Laboratory: explain a capability resolution',
      '## What is inside a capability profile?',
      '## How does synchronous detection work?',
      '## When should I run live terminal queries?',
      '## When is an explicit override honest?',
      '## How do essential failures differ from degradations?',
      '## Laboratory: adapt through portable fallbacks',
      '## How do SSH and multiplexers change the evidence?',
      '## What is different on Windows and in a browser?',
      '## How do colour, mouse, Unicode, and glyph fallbacks compose?',
      '## How do I preserve behavior at reduced geometry?',
      '## How do I compose capabilities with hosts and rendering?',
      '## What belongs in advanced capability handling?',
      '## How do I diagnose capability failures?',
      '## What are the best practices?',
      '## What should I practice next?',
    ];
    let previous = -1;
    for (const section of sections) {
      const index = source.indexOf(section);
      expect(index, `missing or misplaced ${section}`).toBeGreaterThan(previous);
      previous = index;
    }
    expect(source).toMatch(/^description:\s*.+(?:detect|profile).+(?:query|override).+(?:fallback|portab)/imu);
    expect(source).toMatch(/\bbuild\b[\s\S]*\bexplain\b[\s\S]*\bdiagnos(?:e|is)\b[\s\S]*\bverify\b/iu);
  });

  test('should teach profiles and reasons as immutable evidence rather than ambient guesses', () => {
    expect(source).toMatch(/CapabilityProfile[\s\S]{0,450}(?:colorDepth|mouse|unicode|osc|glyphs|platform)/u);
    expect(source).toMatch(
      /CapabilityResolution[\s\S]{0,350}(?:profile|reasons)[\s\S]{0,250}(?:immutable|frozen|readonly)/iu,
    );
    expect(source).toMatch(/(?:override|runtime|env|table|default)[\s\S]{0,450}(?:reason|layer|decided)/iu);
    expect(source).toMatch(/(?:nested|group)[\s\S]{0,300}(?:reason|top-level)[\s\S]{0,250}(?:mouse|unicode|glyph)/iu);
    expect(source).toMatch(
      /dumpCaps\([\s\S]{0,350}(?:one-line|reason|layer)[\s\S]{0,250}(?:safe|no input|secret-free)/iu,
    );
    expect(source).toMatch(/(?:never|do not)[\s\S]{0,300}(?:mutate|assign)[\s\S]{0,250}(?:profile|capabilities)/iu);
  });

  test('should distinguish synchronous environment detection from optional live queries', () => {
    expect(source).toMatch(
      /resolveCapabilities\([\s\S]{0,400}(?:synchronous|environment|table)[\s\S]{0,250}(?:cache|cached)/iu,
    );
    expect(source).toMatch(
      /(?:env|platform|override)[\s\S]{0,350}(?:inject|hermetic|deterministic)[\s\S]{0,250}(?:test|fixture)/iu,
    );
    expect(source).toMatch(
      /resolveCapabilitiesAsync\([\s\S]{0,400}(?:query|runtime|probe)[\s\S]{0,250}(?:fresh|not cached)/iu,
    );
    expect(source).toMatch(/createTerminalQuery\([\s\S]{0,350}(?:raw mode|flowing|close|cleanup)/iu);
    expect(source).toMatch(/(?:timeout|silent|garbage|too much)[\s\S]{0,400}(?:fallback|never rejects|environment)/iu);
    expect(source).toMatch(
      /passthrough[\s\S]{0,350}(?:typed|keystroke|input bytes)[\s\S]{0,250}(?:decoder|first|order)/iu,
    );
  });

  test('should teach precedence and overrides without turning tests into production claims', () => {
    expect(source).toMatch(/(?:override)[\s\S]{0,300}(?:wins|highest|deep-merge)[\s\S]{0,250}(?:reason|override)/iu);
    expect(source).toMatch(/NO_COLOR[\s\S]{0,300}(?:forced|wins|outranks)[\s\S]{0,250}(?:runtime|query|probe)/iu);
    expect(source).toMatch(/(?:FORCE_COLOR|COLORTERM|TERM)[\s\S]{0,450}(?:env|table|soft|forced)/iu);
    expect(source).toMatch(/(?:screenshot|test|known host)[\s\S]{0,350}(?:valid|honest)[\s\S]{0,250}override/iu);
    expect(source).toMatch(
      /(?:do not|never|avoid)[\s\S]{0,350}(?:force|override)[\s\S]{0,250}(?:unsupported|wish|assume)/iu,
    );
    expect(source).toMatch(
      /(?:override)[\s\S]{0,350}(?:does not|cannot)[\s\S]{0,250}(?:add|change)[\s\S]{0,200}(?:terminal|host) support/iu,
    );
  });

  test('should separate terminal essentials from independent degradation decisions', () => {
    expect(source).toMatch(/(?:interactive TTY)[\s\S]{0,350}(?:essential|hard requirement)/iu);
    expect(source).toMatch(/evaluateEssentials\([\s\S]{0,350}(?:met|missing|degradations)/iu);
    expect(source).toMatch(/(?:no mouse|mouse unavailable)[\s\S]{0,250}keyboard-only/iu);
    expect(source).toMatch(/(?:mono|no colou?r)[\s\S]{0,250}monochrome/iu);
    expect(source).toMatch(/(?:no alternate screen|altScreen)[\s\S]{0,250}inline/iu);
    expect(source).toMatch(
      /(?:degradation|fallback)[\s\S]{0,300}(?:not|does not)[\s\S]{0,200}(?:failed startup|refuse to start|fatal)/iu,
    );
    expect(source).toMatch(
      /(?:unknown|uncertain)[\s\S]{0,350}(?:conservative|fallback|measure)[\s\S]{0,250}(?:not unsupported|not false|do not claim)/iu,
    );
  });

  test('should explain SSH and tmux as boundaries that narrow what evidence proves', () => {
    expect(source).toMatch(/SSH[\s\S]{0,400}(?:remote|server)[\s\S]{0,250}(?:TERM|COLORTERM|locale|environment)/iu);
    expect(source).toMatch(
      /SSH[\s\S]{0,400}(?:does not|cannot)[\s\S]{0,250}(?:identify|prove|guarantee)[\s\S]{0,200}(?:local terminal|feature)/iu,
    );
    expect(source).toMatch(/(?:tmux|screen)[\s\S]{0,350}multiplexer[\s\S]{0,250}(?:TERM|TMUX)/iu);
    expect(source).toMatch(/multiplexer[\s\S]{0,350}(?:flag|true)[\s\S]{0,250}(?:policy|passthrough|conservative)/iu);
    expect(source).toMatch(
      /(?:tmux|multiplexer)[\s\S]{0,350}(?:not|does not)[\s\S]{0,250}(?:prove|guarantee)[\s\S]{0,200}(?:OSC|colour|color|keyboard)/iu,
    );
    expect(source).toMatch(
      /(?:query|probe)[\s\S]{0,350}(?:through|inside)[\s\S]{0,250}(?:SSH|tmux|remote)[\s\S]{0,250}(?:actual path|current session)/iu,
    );
  });

  test('should explain platform and browser profiles without pretending they are equivalent', () => {
    expect(source).toMatch(
      /Windows[\s\S]{0,400}(?:modern-console|baseline|win32)[\s\S]{0,250}(?:truecolor|Unicode|mouse|alternate)/iu,
    );
    expect(source).toMatch(/Windows[\s\S]{0,350}(?:default reason|reason.*default)[\s\S]{0,250}(?:rich|baseline)/iu);
    expect(source).toMatch(
      /buildBrowserCaps\([\s\S]{0,400}(?:injected|known host|xterm)[\s\S]{0,250}(?:truecolor|UTF-8|mouse)/iu,
    );
    expect(source).toMatch(
      /browser[\s\S]{0,400}(?:does not|not)[\s\S]{0,250}(?:process\.env|native query|TTY signal)/iu,
    );
    expect(source).toMatch(
      /(?:browser lab|documentation terminal)[\s\S]{0,400}(?:simulate|fixture|profile)[\s\S]{0,250}(?:not proof|does not prove|bounded evidence)/iu,
    );
    expect(source).toMatch(/(?:host|runtime)[\s\S]{0,350}(?:owns|supplies)[\s\S]{0,250}(?:capability profile|facts)/iu);
  });

  test('should adapt rendered output and interaction to color, mouse, Unicode, and glyph facts', () => {
    expect(source).toMatch(/colorDepth[\s\S]{0,350}(?:truecolor|256|16|mono)[\s\S]{0,250}(?:downsample|serialize)/iu);
    expect(source).toMatch(
      /(?:mouse\.sgr|mouse)[\s\S]{0,300}(?:keyboard|command)[\s\S]{0,250}(?:fallback|always|still)/iu,
    );
    expect(source).toMatch(/unicode[\s\S]{0,350}(?:utf8|widthMode|emoji)[\s\S]{0,250}(?:unknown|wide|narrow)/iu);
    expect(source).toMatch(/fallbackGlyph\([\s\S]{0,350}(?:box|block|arrow)[\s\S]{0,250}ASCII/iu);
    expect(source).toMatch(/degradeCapsFully\([\s\S]{0,300}(?:ASCII|boxDrawing|halfBlocks|ambiguousWide)/iu);
    expect(source).toMatch(
      /(?:rendered frame|buffer|cell evidence)[\s\S]{0,400}(?:profile|fallback)[\s\S]{0,250}(?:assert|verify|observe)/iu,
    );
  });

  test('should integrate reduced geometry, cleanup, diagnosis, and evidence scope', () => {
    expect(source).toMatch(
      /(?:reduced|narrow)[\s\S]{0,350}(?:geometry|viewport)[\s\S]{0,250}(?:reflow|wrap|clip|priority)/iu,
    );
    expect(source).toMatch(
      /(?:keyboard|command)[\s\S]{0,350}(?:reachable|available)[\s\S]{0,250}(?:no mouse|narrow)/iu,
    );
    expect(source).toMatch(/(?:close|cleanup|dispose)[\s\S]{0,350}(?:query|listener|timer|host)/iu);
    expect(source).toMatch(
      /(?:symptom|failure)[\s\S]{0,350}(?:wrong color|missing mouse|garbled glyph|clipping|lost input)[\s\S]{0,350}(?:reason|evidence)/iu,
    );
    expect(source).toMatch(
      /(?:observed|measured|fixture|simulated)[\s\S]{0,350}(?:scope|environment|host)[\s\S]{0,250}(?:not guarantee|not universal|bounded)/iu,
    );
    expect(source).toMatch(
      /(?:security|diagnostic)[\s\S]{0,350}(?:redact|secret|path|environment)[\s\S]{0,250}(?:dumpCaps|safe)/iu,
    );
  });

  test('should document bounded keyboard/sync probing, terminal caveats, and Unicode truth', () => {
    expect(source).toMatch(/CSI \? u[\s\S]{0,400}CSI \? 4 m/);
    expect(source).toMatch(/0[–-]65535[\s\S]{0,350}0[–-]3/);
    expect(source).toMatch(/`0` means the protocol is supported but currently off/i);
    expect(source).toMatch(/65535[\s\S]{0,250}(?:no hint|never create|passthrough|unavailable)/i);
    expect(source).toMatch(/synchronous[\s\S]{0,300}(?:Application\.run|createApplication|default)/i);
    expect(source).toMatch(/Application\.run\(\)[\s\S]{0,120}asynchronous/i);
    expect(source).not.toMatch(/never start a probe automatically/i);
    expect(source).toMatch(/WezTerm[\s\S]{0,300}enable_kitty_keyboard/);
    expect(source).toMatch(/WezTerm[\s\S]{0,500}auto[\s\S]{0,250}prefers Kitty/i);
    expect(source).toMatch(/kittyFlags: false[\s\S]{0,200}modifyOtherKeys/i);
    expect(source).toMatch(/Windows Terminal[\s\S]{0,200}1\.25/);
    expect(source).toMatch(/(?:VS Code|xterm\.js)[\s\S]{0,200}6\.0/);
    expect(source).toMatch(/iTerm2[\s\S]{0,200}3\.5/);
    expect(source).toMatch(/Alacritty[\s\S]{0,200}0\.13/);
    expect(source).toMatch(/widthMode[\s\S]{0,300}(?:consumed|measurement|layout|render)/i);
    expect(source).toMatch(/emoji[\s\S]{0,300}(?:TextWidthPolicy|narrow|wide|unknown)/i);
    expect(source).toMatch(/no live emoji-width probe/i);
    expect(source).toMatch(/unknown[\s\S]{0,300}(?:wide-compatible|fallback)/i);
    expect(source).not.toMatch(/width models/i);
  });

  test('should preserve prerequisite ownership and keep snippets concise and public', () => {
    expect(source).not.toMatch(
      /^## How do I (?:create a theme|choose semantic roles|design keyboard-complete interaction)/imu,
    );
    expect(source).toMatch(/(?:theme authoring|palette|contrast)[\s\S]{0,300}\]\/guide\/theming-and-colour-depth\)/iu);
    expect(source).toMatch(/(?:keyboard completeness|focus|non-color)[\s\S]{0,300}\]\/guide\/accessibility\)/iu);
    const code = snippets();
    expect(code.length).toBeGreaterThanOrEqual(10);
    for (const snippet of code) {
      expect(snippet.split('\n').filter((line) => line.trim() !== '').length).toBeLessThanOrEqual(28);
      expect(snippet).not.toMatch(/(?:demoApp|Template1Dialog|defineExample|packages\/(?:core|ui|web)\/src)/u);
      for (const imported of snippet.matchAll(/\bfrom\s+['"]([^'"]+)['"]/gu)) {
        expect(['@jsvision/core', '@jsvision/ui', '@jsvision/web']).toContain(imported[1]);
      }
    }
    const joined = code.join('\n');
    for (const api of [
      'resolveCapabilities',
      'resolveCapabilitiesAsync',
      'createTerminalQuery',
      'dumpCaps',
      'evaluateEssentials',
      'buildBrowserCaps',
      'fallbackGlyph',
      'degradeCapsFully',
    ]) {
      expect(joined).toMatch(new RegExp(`\\b${api}\\b`, 'u'));
    }
    expect(source).toMatch(/symptom[\s\S]{0,300}cause[\s\S]{0,300}(?:correction|fix)[\s\S]{0,300}evidence/iu);
    expect(source).toMatch(
      /(?:exercise|experiment)[\s\S]{0,1500}(?:query|override|SSH|tmux|Windows|browser|ASCII|mouse)/iu,
    );
    expect(source).toContain('](/api/core/functions/resolveCapabilities)');
    expect(source).toContain('](/api/core/functions/resolveCapabilitiesAsync)');
    expect(source).toContain('private `@jsvision/web` docs runtime');
    expect(source).not.toContain('](/api/web/functions/buildBrowserCaps)');
  });
});
