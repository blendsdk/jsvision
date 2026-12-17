/**
 * The known-terminal capability table.
 *
 * Maps a recognised terminal to the capabilities it is known to support, filling
 * in fields the environment alone does not reveal. Lookup is keyed in strict
 * precedence order — `TERM_PROGRAM`, then `WT_SESSION` (Windows Terminal), then
 * the `TERM` family, then the VTE/Konsole version markers — and the first match
 * wins. An unknown terminal contributes nothing and falls through to the
 * environment and the conservative defaults.
 *
 * Values are conservative-but-known: probe-dependent nuances (emoji width, some
 * OSC notifications) stay at their conservative defaults here; emoji width can be
 * refined through an explicit capability override or caller `TextWidthPolicy` (no
 * live emoji-width probe is performed). `colorDepth` is intentionally omitted for
 * the `xterm` family so the env signal (`COLORTERM`/`TERM`) drives it; richer
 * terminals assert their known depth.
 * Keyboard booleans describe advertised support only; activation is the host option, and some
 * entries depend on terminal configuration/version (WezTerm default-off Kitty config, Windows
 * Terminal 1.25+, VS Code xterm.js 6.0+ for synchronized output, iTerm2 ~3.5+, Alacritty 0.13+).
 */
import type { CapabilityProfile, DeepPartial, MouseCaps } from './profile.js';

/** Mouse support common to every modern terminal in the table (shared, read-only). */
const FULL_MOUSE: MouseCaps = { sgr: true, drag: true, wheel: true };

/** Known capabilities for terminals identified by `TERM_PROGRAM`. */
const BY_TERM_PROGRAM: Readonly<Record<string, DeepPartial<CapabilityProfile>>> = {
  // iTerm2 — full modern feature set incl. synchronized output and Kitty keyboard (~3.5+; older
  // builds ignore the sequences and safely decode legacy keys).
  'iTerm.app': {
    colorDepth: 'truecolor',
    mouse: FULL_MOUSE,
    keyboard: { kittyFlags: true },
    osc: { hyperlink8: true, clipboard52: true, title: true, notify9: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  },
  // Apple Terminal — known to NOT support truecolor (caps at 256).
  Apple_Terminal: {
    colorDepth: '256',
    mouse: FULL_MOUSE,
    osc: { title: true },
    altScreen: true,
    bracketedPaste: true,
  },
  // VS Code integrated terminal (xterm.js): synchronized output requires xterm.js 6.0+; older
  // builds ignore the markers safely. No Kitty keyboard claim for xterm.js.
  vscode: {
    colorDepth: 'truecolor',
    mouse: FULL_MOUSE,
    osc: { hyperlink8: true, title: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  },
  // WezTerm — static hints advertise Kitty keyboard and modifyOtherKeys (since 20221119), but Kitty
  // requires enable_kitty_keyboard=true (default off). Default config ignores Kitty pushes and
  // decodes legacy keys; auto still prefers Kitty, so callers may override kittyFlags to false to
  // select modifyOtherKeys. The live probe only adds positive hints when the terminal replies.
  WezTerm: {
    colorDepth: 'truecolor',
    mouse: FULL_MOUSE,
    keyboard: { kittyFlags: true, modifyOtherKeys: true },
    osc: { hyperlink8: true, clipboard52: true, title: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  },
  // Ghostty — Kitty keyboard, synchronized output, and OSC 8/52/title/9/777.
  ghostty: {
    colorDepth: 'truecolor',
    mouse: FULL_MOUSE,
    keyboard: { kittyFlags: true },
    osc: { hyperlink8: true, clipboard52: true, title: true, notify9: true, notify777: true },
    sync2026: true,
    altScreen: true,
    bracketedPaste: true,
  },
};

/** Known capabilities for terminals identified by a `TERM` family/prefix. */
const BY_TERM_PREFIX: ReadonlyArray<{
  prefix: string;
  caps: DeepPartial<CapabilityProfile>;
}> = [
  // Kitty — native keyboard protocol + synchronized output.
  {
    prefix: 'xterm-kitty',
    caps: {
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      keyboard: { kittyFlags: true },
      osc: { hyperlink8: true, clipboard52: true, title: true },
      sync2026: true,
      altScreen: true,
      bracketedPaste: true,
    },
  },
  // Ghostty — use the xterm-ghostty prefix before the generic xterm family.
  {
    prefix: 'xterm-ghostty',
    caps: {
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      keyboard: { kittyFlags: true },
      osc: { hyperlink8: true, clipboard52: true, title: true, notify9: true, notify777: true },
      sync2026: true,
      altScreen: true,
      bracketedPaste: true,
    },
  },
  // Alacritty — Kitty keyboard protocol since 0.13; older builds ignore it safely.
  {
    prefix: 'alacritty',
    caps: {
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      keyboard: { kittyFlags: true },
      osc: { clipboard52: true, title: true },
      altScreen: true,
      bracketedPaste: true,
    },
  },
  // foot — synchronized output + hyperlinks.
  {
    prefix: 'foot',
    caps: {
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      osc: { hyperlink8: true, title: true },
      sync2026: true,
      altScreen: true,
      bracketedPaste: true,
    },
  },
  // GNU screen — multiplexer; conservative caps only.
  { prefix: 'screen', caps: { multiplexer: true, altScreen: true } },
  // tmux — multiplexer; conservative caps only.
  { prefix: 'tmux', caps: { multiplexer: true, altScreen: true } },
  // xterm family — colorDepth left to the env signal; modifyOtherKeys known.
  {
    prefix: 'xterm',
    caps: {
      mouse: FULL_MOUSE,
      keyboard: { modifyOtherKeys: true },
      osc: { title: true },
      altScreen: true,
      bracketedPaste: true,
    },
  },
];

/** GNOME Terminal / other VTE-based terminals, identified by `VTE_VERSION`. */
const VTE_CAPS: DeepPartial<CapabilityProfile> = {
  colorDepth: 'truecolor',
  mouse: FULL_MOUSE,
  osc: { hyperlink8: true, title: true },
  altScreen: true,
  bracketedPaste: true,
};

/** KDE Konsole, identified by `KONSOLE_VERSION`. */
const KONSOLE_CAPS: DeepPartial<CapabilityProfile> = {
  colorDepth: 'truecolor',
  mouse: FULL_MOUSE,
  osc: { hyperlink8: true, title: true },
  altScreen: true,
  bracketedPaste: true,
};

/**
 * Look up the known capabilities for the terminal described by `env`.
 *
 * Precedence (first match wins): `TERM_PROGRAM` → `WT_SESSION` → `TERM` family
 * → `VTE_VERSION` → `KONSOLE_VERSION`. An unrecognised terminal returns an empty
 * partial (contributes nothing).
 *
 * @param env The environment to inspect (never mutated or logged).
 * @returns A capability partial for the matched terminal, or `{}` if none.
 */
export function lookupTable(env: NodeJS.ProcessEnv): DeepPartial<CapabilityProfile> {
  const termProgram = env.TERM_PROGRAM;
  if (termProgram !== undefined && termProgram in BY_TERM_PROGRAM) {
    return BY_TERM_PROGRAM[termProgram];
  }

  // Windows Terminal advertises itself only via WT_SESSION. Windows has no POSIX
  // UTF-8 locale (`LC_*`/`LANG`), so the environment layer never flags Unicode
  // there; Windows Terminal is fully UTF-8 capable, so its entry asserts Unicode +
  // box-drawing/half-block glyphs itself — otherwise box drawing degrades to ASCII.
  if (env.WT_SESSION !== undefined) {
    // Kitty keyboard support landed in Windows Terminal 1.25+ and synchronized output is available
    // in current builds; WT_SESSION carries no version, so older builds ignore these markers safely.
    return {
      colorDepth: 'truecolor',
      mouse: FULL_MOUSE,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
      osc: { hyperlink8: true, title: true },
      keyboard: { kittyFlags: true },
      sync2026: true,
      altScreen: true,
      bracketedPaste: true,
    };
  }

  const term = env.TERM;
  if (term !== undefined) {
    for (const entry of BY_TERM_PREFIX) {
      if (term.startsWith(entry.prefix)) {
        return entry.caps;
      }
    }
  }

  if (env.VTE_VERSION !== undefined) {
    return VTE_CAPS;
  }
  if (env.KONSOLE_VERSION !== undefined) {
    return KONSOLE_CAPS;
  }

  return {};
}
