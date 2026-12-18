/**
 * `demo:kitchen` — the jsvision **kitchen-sink showcase**: one live, interactive app that demos every
 * component, grown alongside the implementation (a Storybook-for-TUI). Run it in a real terminal:
 *
 *   pnpm --filter @jsvision/examples run demo:kitchen
 *
 * Navigate with the menu bar (F10 / Alt-letter → a category → a story), the clickable status hints,
 * or Ctrl+→ / Ctrl+← to cycle stories; F1 returns to the welcome catalog; Alt-X exits. Each story is
 * one `*.story.ts` in `stories/` (see `story.ts` + `codeops/kitchen-sink-gate.md` for the contract).
 *
 * Dev-only example — not part of the published package. Imported by name (`@jsvision/ui`), exactly as
 * a consumer would. The `.js` extension in import specifiers is required by NodeNext ESM resolution.
 */
import { resolveCapabilities } from '@jsvision/core';
import { createShowcase } from './shell.js';

/** Compose and run the showcase until `quit`; returns the exit code. */
async function main(): Promise<number> {
  if (process.stdout.isTTY !== true) {
    process.stdout.write(
      'demo:kitchen needs a real interactive terminal (TTY).\n' +
        'Run it directly:  pnpm --filter @jsvision/examples run demo:kitchen\n',
    );
    return 0;
  }

  // Auto-detect, forcing only SGR mouse + UTF-8. Box-drawing / half-block glyphs are now derived
  // from the detected UTF-8 locale (HR-07/PA-9), so a run in a non-UTF-8 locale renders the honest
  // ASCII fallback rather than a forced glyph set.
  const caps = resolveCapabilities({
    override: {
      mouse: { sgr: true, drag: true, wheel: true },
      unicode: { utf8: true },
    },
  }).profile;

  return createShowcase(caps).run();
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exit(1);
  });
