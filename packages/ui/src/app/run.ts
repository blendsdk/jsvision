/**
 * `runApplication` — connects an assembled event loop to a real terminal and runs it.
 *
 * It starts a terminal host (raw mode + alternate screen), forwards input to the loop, forwards
 * resizes, paints every frame the loop produces, and runs until the `'quit'` command resolves the
 * exit code. The terminal is always restored on exit — normal, thrown, or signalled. Terminal
 * suspend/resume (Ctrl+Z) is handled by the host, which re-asserts modes and repaints; `run()` only
 * re-positions the cursor afterward. This backs {@link Application.run}.
 */
import { createHost, cursor, assertEssentials, detectTty, setClipboard } from '@jsvision/core';
import type { CapabilityProfile, KeyboardProtocolMode, Logger, RuntimeAdapter, ScreenBuffer } from '@jsvision/core';
import type { Point } from '../view/index.js';
import type { EventLoop } from '../event/index.js';
import { consumePaintBytes, enableHostFrameConsumption, peekPaintBytes } from '../view/render-root.js';
import { beginScreenSession, endScreenSession } from '../shared/warnings.js';
import { createSystemClipboardAdapter } from './system-clipboard.js';

/**
 * Encode a caret cell as a terminal sequence: show and move the cursor to the cell (converting the
 * 0-based cell to the terminal's 1-based row/column), or hide the cursor when there is no caret.
 *
 * @param cell The absolute 0-based caret cell, or `null` to hide the cursor.
 * @returns The terminal escape sequence to write.
 */
function caretSequence(cell: Point | null): string {
  return cell === null ? cursor.hide() : cursor.show() + cursor.to(cell.y + 1, cell.x + 1);
}

/** A shared cell holding the `run()` promise's resolver: `run()` fills it in, the quit sink calls it. */
export interface QuitState {
  /** The active `run()` promise's resolver while a run is in progress; `null` otherwise. */
  resolve: ((code: number) => void) | null;
}

/** Everything `runApplication` needs from the assembled application. */
export interface RunContext {
  /** The assembled event loop. */
  readonly loop: EventLoop;
  /** Terminal capability profile for the host's encoding and mode setup. */
  readonly caps: CapabilityProfile;
  /**
   * Opt-in enhanced keyboard protocol forwarded to the host. Defaults to `'off'` (no protocol
   * bytes). `'auto'` selects Kitty when `caps.keyboard.kittyFlags` is true, else xterm
   * `modifyOtherKeys` when `caps.keyboard.modifyOtherKeys` is true, else none; the selected
   * protocol is restored on stop, exit, signal, and suspend/resume paths.
   *
   * @example
   * import { createApplication } from '@jsvision/ui';
   *
   * const app = createApplication({ keyboardProtocol: 'auto' });
   */
  readonly keyboardProtocol?: KeyboardProtocolMode;
  /** OS boundary the host runs against; defaults to the real Node runtime. */
  readonly runtime?: RuntimeAdapter;
  /** Input stream; defaults to `process.stdin`. */
  readonly input?: NodeJS.ReadStream;
  /** Output stream; defaults to `process.stdout`. */
  readonly output?: NodeJS.WriteStream;
  /** Warn at startup if the terminal renders the ambiguous-width frame glyphs double-width. Default `true`. */
  readonly warnAmbiguousWidth?: boolean;
  /** Switch to ASCII-safe chrome if the startup probe finds those glyphs render double-width. Default `true`. */
  readonly adaptAmbiguousWidth?: boolean;
  /** Assert an interactive TTY before starting (default `true`). See {@link ApplicationOptions.requireTty}. */
  readonly requireTty?: boolean;
  /**
   * Enable the operating-system text clipboard when no custom clipboard callbacks are configured.
   * Defaults to `true`; pass `false` to retain app-local and OSC 52 behavior only.
   */
  readonly systemClipboard?: boolean;
  /**
   * The app's screen-safe logger, if it has one. Development warnings raised while the app owns the
   * terminal are mirrored into it as they happen, so a run with `JSVISION_LOG` set shows diagnostics
   * live rather than only at exit.
   */
  readonly logger?: Logger;
  /** The shared quit-resolver cell that the app's quit sink calls. */
  readonly quitState: QuitState;
}

/**
 * Run the application against a real (or injected) terminal until the `'quit'` command.
 *
 * @param ctx The assembled loop, OS boundary, streams, and quit-resolver cell.
 * @returns The exit code carried by the `'quit'` command (0 if none was given).
 */
export async function runApplication(ctx: RunContext): Promise<number> {
  // The stream the host and run() both write to; run() writes cursor and clipboard sequences to it
  // right after each frame. Resolved the same way the host resolves its default.
  const output = ctx.output ?? process.stdout;
  // The last caret cell the loop reported. After a suspend/resume the host repaints the last frame but
  // does not re-report the caret, so run() re-applies this to re-position the cursor.
  let lastCaret: Point | null = null;

  // Fail fast on an unusable terminal before installing runtime callbacks or reserving the quit
  // resolver. A failed launch must leave the assembled event loop exactly as it was.
  if (ctx.requireTty ?? true) {
    assertEssentials(ctx.caps, { isTTY: detectTty({ input: ctx.input, output: ctx.output }) });
  }

  const renderRoot = ctx.loop.renderRoot;
  const host = createHost({
    caps: ctx.caps,
    keyboardProtocol: ctx.keyboardProtocol,
    runtime: ctx.runtime,
    input: ctx.input,
    output: ctx.output,
    // Zero-config policy: on a real TTY, warn once at startup if the terminal
    // renders our ambiguous-width chrome glyphs double-width (alignment shift).
    // Default on; a headless/test harness can pass `false` to skip the probe.
    warnAmbiguousWidth: ctx.warnAmbiguousWidth ?? true,
    // Zero-config policy: on a real TTY, a wide-rendering terminal automatically
    // gets aligned ASCII chrome. Default on; mirrors warnAmbiguousWidth.
    adaptAmbiguousWidth: ctx.adaptAmbiguousWidth ?? true,
    onInput: (event) => ctx.loop.dispatch(event),
    onResize: (event) => {
      // Reflow to the new size. The loop's resize handler keeps the overlay full-screen and re-anchors
      // the menu and maximized windows, so real and headless resizes take the same path.
      ctx.loop.resize({ width: event.columns, height: event.rows });
    },
    onSuspend: () => {
      // Nothing to do — the host handles the terminal restore on suspend.
    },
    onResume: () => {
      // The host has already re-asserted modes and repainted; re-position the cursor, which the
      // repaint does not restore.
      output.write(caretSequence(lastCaret));
    },
  });

  // Paint every frame the loop produces. The frame is held and painted together with the caret
  // sequence the loop reports immediately afterward, so the screen update and the cursor move go out
  // as one write — splitting them lets the terminal briefly show the cursor parked at the last
  // updated cell, which flickers while typing.
  let started = false;
  let pendingFrame: ScreenBuffer | null = null;
  let pendingBytes = '';
  ctx.loop.onFrame = (buffer) => {
    // Startup and pre-start deferred paints are ignored as host consumption until the first paint.
    if (!started) return;
    const bytes = peekPaintBytes(renderRoot);
    if (bytes === '') {
      pendingFrame = null;
      pendingBytes = '';
      return;
    }
    pendingFrame = buffer;
    pendingBytes = bytes;
  };
  // Fired right after each frame: paint the held frame together with the caret sequence in one write,
  // then commit the consumed baseline. A caret-only report writes just the sequence.
  ctx.loop.onCaret = (cell) => {
    if (!started) return;
    lastCaret = cell;
    if (pendingFrame !== null) {
      const frame = pendingFrame;
      const bytes = pendingBytes;
      pendingFrame = null;
      pendingBytes = '';
      host.renderSerialized(frame, bytes, caretSequence(cell));
      consumePaintBytes(renderRoot);
    } else {
      output.write(caretSequence(cell));
    }
  };
  let systemClipboardAdapter: ReturnType<typeof createSystemClipboardAdapter> | undefined;
  if (
    ctx.systemClipboard !== false &&
    ctx.loop.writeClipboardText === undefined &&
    ctx.loop.readClipboardText === undefined
  ) {
    systemClipboardAdapter = createSystemClipboardAdapter();
    ctx.loop.writeClipboardText = systemClipboardAdapter.writeClipboardText;
    ctx.loop.readClipboardText = systemClipboardAdapter.readClipboardText;
  }
  if (ctx.loop.writeClipboardText === undefined) {
    ctx.loop.writeClipboardText = (text) => {
      const sequence = setClipboard(text, ctx.caps);
      if (sequence !== '') output.write(sequence);
    };
  }

  // Resolved by the app's quit sink (through the shared quitState cell) when the 'quit' command fires.
  const quitPromise = new Promise<number>((resolve) => {
    ctx.quitState.resolve = resolve;
  });

  // From here on the renderer owns the terminal, so a development warning raised during layout,
  // focus, or dispatch must not be written anywhere — it is withheld until the restore below. The
  // app's logger, being screen-safe by construction, additionally sees each one as it happens.
  const log = ctx.logger;
  beginScreenSession(log === undefined ? undefined : (line) => log.warn('devwarn', line));
  try {
    await host.start(); // enter raw mode + the alternate screen
    // Pre-start paints stay in standalone diff mode and are ignored by the gated callbacks; enable
    // host-managed baseline consumption only now so the startup paint owns the first full frame.
    enableHostFrameConsumption(renderRoot);
    // Sync post-probe effective caps, reset the baseline, and write one full first frame before
    // activating normal frame/caret delivery.
    renderRoot.setCaps(host.effectiveCaps);
    renderRoot.resetFrame();
    renderRoot.flush();
    const firstBytes = peekPaintBytes(renderRoot);
    host.renderSerialized(renderRoot.buffer(), firstBytes);
    consumePaintBytes(renderRoot);
    started = true;
    ctx.loop.refreshCaret(); // position the initial cursor (the first paint is not a loop tick)
    return await quitPromise;
  } finally {
    // Invalidate asynchronous clipboard work before terminal restoration yields. A slow host stop
    // must never leave a window where late host callbacks can still adopt, route, warn, or repaint.
    started = false;
    pendingFrame = null;
    pendingBytes = '';
    systemClipboardAdapter?.stop();
    ctx.loop.stop();
    await host.stop(); // always restore the terminal — on normal exit, a throw, or a signal
    // The terminal is restored, so the withheld warnings can now safely reach stderr. Done before
    // the loop teardown below so a diagnostic survives even if teardown itself throws.
    endScreenSession();
    // The loop was stopped before restoration began, so detaching these references cannot race a
    // native clipboard continuation or deferred painter.
    ctx.loop.onFrame = undefined;
    ctx.loop.onCaret = undefined;
    ctx.loop.writeClipboardText = undefined;
    ctx.loop.readClipboardText = undefined;
    ctx.quitState.resolve = null;
  }
}
