/**
 * The render root — what turns a view tree into terminal output.
 *
 * A `RenderRoot` owns the screen buffer, the viewport size, the theme, the terminal capabilities,
 * the draw-error logger, and the frame scheduler. It mounts a view tree, runs layout, composes the
 * tree into the buffer, and produces a damage diff (the minimal escape-sequence output) between the
 * new frame and the previous one.
 *
 * Full compose walks the tree: it draws each view through a clipped `DrawContext`, recurses into a
 * group's children back-to-front, records paint order, and isolates a throwing `draw()` — logging
 * it and skipping that subtree, so one crashing widget never blanks the whole screen. Dirty frames
 * replay only the paint operations intersecting the dirty regions through a cell-write mask, so
 * overlapping windows, shadows, and overlays stay z-ordered without recomposing unrelated views.
 * Reflow, theme, capability, reveal, and visibility changes still fall back to a full recompose.
 */
import { ScreenBuffer, serialize, defaultTheme, createLogger } from '@jsvision/core';
import type { Theme, CapabilityProfile, Logger, WidthMode } from '@jsvision/core';
import { createRoot, getOwner } from '../reactive/index.js';
import type { Size2D } from '../layout/index.js';
import { View } from './view.js';
import type { ViewHost } from './view.js';
import type { Point } from './geometry.js';
import { composeFull, replayDirtyFrame } from './compose.js';
import type { ComposeContext, PaintItem, RevealState } from './compose.js';
import { capsEqual } from './caps-equal.js';
import { reflow } from './reflow.js';
import type { RenderRootOptions } from './types.js';

/** Blank fill for a fresh buffer (terminal default colors, space glyph). */
const BLANK = { fg: 'default', bg: 'default' } as const;

/**
 * Mounts a view tree and renders it to a screen buffer. This is the seam a host (or the higher-level
 * app shell / event loop) wires the terminal to.
 *
 * Dirty frames replay only the paint operations intersecting the changed views' clip regions, in
 * z-order (including shadows and overlays above or below them), so a partly covered view repaints
 * without recomposing the whole tree. Layout, theme, capability, reveal, and visibility changes
 * still recompose the full tree, as does a frame that must restore a wide glyph pair across a
 * damage-region boundary.
 */
export interface RenderRoot {
  /** Mount a view tree: wire its scopes, run the first layout, and compose the first frame. */
  mount(root: View): void;
  /**
   * Unmount the mounted tree: dispose its reactive scope — which recursively disposes every
   * descendant scope and runs their `onCleanup` — then drop the tree. Idempotent, and safe to call
   * with nothing mounted. A host that detaches a still-live tree (the browser `mountApp` teardown)
   * calls this so views release timers and subscriptions instead of leaking across a re-mount.
   */
  unmount(): void;
  /** Resize the viewport, triggering a full re-layout and recompose. */
  resize(size: Size2D): void;
  /**
   * Force a synchronous frame now, running any pending scheduled repaint immediately.
   *
   * With no pending work this is a no-op: it clears `lastFrame` to `''` and does not compose,
   * copy the baseline, or serialize. In host-managed mode any earlier unconsumed paint bytes from
   * the same paint remain available to the package-internal consumer.
   */
  flush(): void;
  /**
   * The last frame's damage-diff output (the escape sequences to apply); forces pending work to
   * flush first. Returns `''` after a no-op flush. Standalone mode already committed its baseline
   * during a dirty flush; host-managed mode commits only when returning non-empty bytes.
   */
  serialize(): string;
  /**
   * Update the terminal capability profile used for drawing and serialization.
   *
   * Compares profiles structurally: an equal profile is a no-op. A changed profile updates the
   * active caps, updates the screen buffer's width policy, marks a full recompose pending, and
   * invalidates the committed baseline so the next flush emits a full adapted frame. When
   * `unicode.widthMode` or `unicode.emoji` changes, the next flush also re-runs layout so
   * auto-sized bounds follow the new measurement policy; other capability changes stay
   * recompose-only. This is a state mark only; call `flush()` or `serialize()` to apply it.
   *
   * @param caps The new resolved capability profile.
   * @example
   * import { Group, createRenderRoot } from '@jsvision/ui';
   * import { resolveCapabilities } from '@jsvision/core';
   *
   * const caps = resolveCapabilities().profile;
   * const renderRoot = createRenderRoot({ width: 40, height: 10 }, { caps });
   * renderRoot.mount(new Group());
   * renderRoot.setCaps(caps);
   * renderRoot.flush();
   */
  setCaps(caps: CapabilityProfile): void;
  /**
   * Drop the committed previous-frame baseline so the next flush serializes a full frame for every
   * cell. It does not reflow, recompose, reallocate the reusable baseline buffer, or schedule work;
   * call `flush()` or `serialize()` to apply it.
   *
   * @example
   * import { Group, createRenderRoot } from '@jsvision/ui';
   * import { resolveCapabilities } from '@jsvision/core';
   *
   * const caps = resolveCapabilities().profile;
   * const renderRoot = createRenderRoot({ width: 40, height: 10 }, { caps });
   * renderRoot.mount(new Group());
   * renderRoot.resetFrame();
   * renderRoot.flush(); // full frame on the next paint
   */
  resetFrame(): void;
  /** The live composed screen buffer — for host integration and tests. */
  buffer(): ScreenBuffer;
  /**
   * The view's **absolute** top-left cell as of the last time it was composed, or `null` if it was
   * never composed (unmounted / not visible). The event loop uses this to translate a focused view's
   * `desiredCaret()` into an absolute terminal cell. An origin survives partial repaints — a view
   * unchanged this frame keeps its last origin — so the caret is never lost just because the focused
   * view was outside the changed region.
   *
   * @param view The view to locate (typically the focused leaf).
   * @returns The absolute origin `{ x, y }`, or `null` if never composed.
   */
  originOf(view: View): Point | null;
  /**
   * Reveal (or hide) the hotkey-accelerator overlay for the next frame. While `on`, every widget that
   * draws a `~X~` hotkey underlines its hot glyph. `scope` limits the reveal to a subtree (e.g. the
   * active modal dialog); `null`/omitted reveals the whole tree. A change forces one coalesced full
   * recompose on the next frame so the underlines appear/disappear together. Underlining does not
   * change any cell width, so geometry never shifts.
   *
   * @param on    Whether the overlay is revealed.
   * @param scope The subtree to limit the reveal to, or `null` for the whole tree.
   */
  setRevealAccelerators(on: boolean, scope?: View | null): void;
  /**
   * Replace the active theme and force one coalesced full recompose, so every view repaints with the
   * new colors on the next frame. A theme swap changes no geometry, so origins are preserved and the
   * caret is not lost. Under the event loop's no-op schedule this only marks the frame dirty — call it
   * through `EventLoop.setTheme` (or `flush()` directly) to actually push the frame.
   *
   * @param theme The theme to switch to.
   * @example
   * import { Group, createRenderRoot } from '@jsvision/ui';
   * import { resolveCapabilities, nordTheme } from '@jsvision/core';
   *
   * const caps = resolveCapabilities({ env: {}, platform: 'linux' }).profile;
   * const renderRoot = createRenderRoot({ width: 40, height: 10 }, { caps });
   * renderRoot.mount(new Group());
   *
   * renderRoot.setTheme(nordTheme);
   * renderRoot.flush(); // push the repainted frame
   */
  setTheme(theme: Theme): void;
}

/**
 * The dirty views with no dirty ancestor — an ancestor's subtree recompose already covers its
 * dirty descendants, so they are dropped to avoid redundant work.
 */
function topmostDirty(dirty: Set<View>): View[] {
  const out: View[] = [];
  for (const view of dirty) {
    let ancestor = view.parent;
    let covered = false;
    while (ancestor !== null) {
      if (dirty.has(ancestor)) {
        covered = true;
        break;
      }
      ancestor = ancestor.parent;
    }
    if (!covered) out.push(view);
  }
  return out;
}

/** Map public RenderRoot handles to their implementation for package-internal helpers. */
const rootImplementations = new WeakMap<RenderRoot, RenderRootImpl>();

/** Concrete render root. Implements `ViewHost` so views can schedule repaint/reflow through it. */
class RenderRootImpl implements RenderRoot, ViewHost {
  private current: ScreenBuffer;
  private viewport: Size2D;
  private theme: Theme; // mutable so setTheme can hot-swap it (a swap forces one full recompose)
  private caps: CapabilityProfile;
  private readonly logger: Logger;
  private readonly scheduler: (flush: () => void) => void;
  private readonly healFocusSeam?: (group: View) => void;

  private rootView: View | null = null;
  private disposeRoot: (() => void) | null = null;
  private needsReflow = false;
  private pendingRecompose = false;
  private fullFramePending = false;
  private baselineInvalid = true;
  private previousFrame: ScreenBuffer | null = null;
  private hostManaged = false;
  private pendingPaintBytes = '';
  private scheduled = false;
  private lastFrame = '';
  private readonly dirty = new Set<View>();
  private readonly cache = new Map<View, ComposeContext>();
  private readonly timeline: PaintItem[] = [];
  /** Whether cache/timeline/buffer are synchronized (no draw threw since a clean full compose). */
  private timelineComplete = false;
  /** Accelerator-overlay reveal flag (mutable, unlike `caps`) — a change forces a full recompose. */
  private revealAccelerators = false;
  /** The dispatch-scope subtree reveal is clamped to (a modal), or `null` for the whole tree. */
  private revealScope: View | null = null;

  constructor(size: Size2D, opts: RenderRootOptions) {
    this.viewport = size;
    this.caps = opts.caps;
    this.theme = opts.theme ?? defaultTheme;
    this.logger = opts.logger ?? createLogger();
    this.scheduler = opts.schedule ?? ((flush): void => queueMicrotask(flush));
    this.healFocusSeam = opts.healFocus;
    this.current = new ScreenBuffer(size.width, size.height, BLANK, this.caps.unicode);
    rootImplementations.set(this, this);
  }

  /** @internal ViewHost — re-home focus after a group lost its focused child. */
  healFocus(group: View): void {
    this.healFocusSeam?.(group);
  }

  mount(root: View): void {
    this.disposeRoot?.(); // safe to re-mount: dispose any previously-mounted tree first
    this.rootView = root;
    createRoot((dispose) => {
      this.disposeRoot = dispose;
      root.mount(this, getOwner()); // view scopes nest under this root scope; `this` is the host
    });
    this.needsReflow = true;
    this.baselineInvalid = true;
    this.flush(); // first layout + full compose
  }

  unmount(): void {
    // Disposing the root scope cascades through every descendant view scope, firing their onCleanup.
    this.disposeRoot?.();
    this.disposeRoot = null;
    this.rootView = null;
    this.baselineInvalid = true;
    this.pendingPaintBytes = '';
  }

  resize(size: Size2D): void {
    this.viewport = size;
    this.current = new ScreenBuffer(size.width, size.height, BLANK, this.caps.unicode);
    this.needsReflow = true;
    this.baselineInvalid = true;
    this.scheduleFlush();
  }

  /** @internal ViewHost — mark a view for repaint and schedule a coalesced frame. */
  markRepaint(view: View): void {
    // A repaint that coincides with a visibility change needs the layout path, not a partial repaint:
    // layout omits hidden views, and a full compose repaints the region that was revealed or vacated.
    // The compose cache tells us the last state — a view in it was visible last frame — so a change is
    // `visible XOR cached`. Escalate to a relayout so a bare `invalidate()` is correct either way.
    const wasVisible = this.cache.has(view);
    if (view.state.visible !== wasVisible) {
      this.markRelayout();
      return;
    }
    this.dirty.add(view);
    this.scheduleFlush();
  }

  /** @internal ViewHost — active Unicode width mode from the resolved capabilities. */
  widthMode(): WidthMode {
    return this.caps.unicode.widthMode;
  }

  /** @see RenderRoot.setRevealAccelerators */
  setRevealAccelerators(on: boolean, scope: View | null = null): void {
    if (this.revealAccelerators === on && this.revealScope === scope) return; // no change → no work
    this.revealAccelerators = on;
    this.revealScope = scope;
    this.markRelayout(); // one coalesced full recompose paints/clears every underline together
  }

  /** @see RenderRoot.setTheme */
  setTheme(theme: Theme): void {
    this.theme = theme;
    // A theme swap changes a compose input (colors) but no geometry, so a relayout is a harmless
    // deterministic no-op on positions; it drives the same single full recompose the accelerator
    // overlay already relies on.
    this.markRelayout();
  }

  /** @see RenderRoot.setCaps */
  setCaps(caps: CapabilityProfile): void {
    if (capsEqual(this.caps, caps)) return;
    const widthModeChanged = this.caps.unicode.widthMode !== caps.unicode.widthMode;
    const emojiChanged = this.caps.unicode.emoji !== caps.unicode.emoji;
    this.caps = caps;
    this.current.setTextWidthPolicy(caps.unicode);
    this.pendingRecompose = true;
    this.baselineInvalid = true;
    if (widthModeChanged || emojiChanged) this.needsReflow = true;
  }

  /** @see RenderRoot.resetFrame */
  resetFrame(): void {
    this.baselineInvalid = true;
    this.fullFramePending = true;
  }

  /** @internal ViewHost — schedule a re-layout + recompose. */
  markRelayout(): void {
    this.needsReflow = true;
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.scheduled) return; // coalesce — at most one frame per tick
    this.scheduled = true;
    this.scheduler(() => this.flush());
  }

  /** Whether a synchronous flush has composition or full-frame work queued. */
  private hasPendingWork(): boolean {
    return this.needsReflow || this.pendingRecompose || this.fullFramePending || this.dirty.size > 0;
  }

  /** Copy the current frame into the reusable committed baseline buffer. */
  private commitBaseline(): void {
    if (
      this.previousFrame === null ||
      this.previousFrame.width !== this.current.width ||
      this.previousFrame.height !== this.current.height
    ) {
      this.previousFrame = new ScreenBuffer(this.current.width, this.current.height, BLANK, this.caps.unicode);
    }
    this.previousFrame.copyFrom(this.current);
    this.baselineInvalid = false;
  }

  /** Package-internal: switch to host-managed baseline consumption and invalidate the baseline. */
  enableHostFrameConsumption(): void {
    this.hostManaged = true;
    this.baselineInvalid = true;
    this.pendingPaintBytes = '';
  }

  /**
   * Package-internal: latest unconsumed dirty-flush paint output without flushing or committing.
   * A dirty flush replaces the pending output with its serialized string (which may be `''`); only
   * a no-op flush preserves previously pending bytes.
   */
  peekPaintBytes(): string {
    return this.pendingPaintBytes;
  }

  /** Package-internal: commit and clear the pending paint bytes after a host-accepted write. */
  consumePaintBytes(): string {
    const bytes = this.pendingPaintBytes;
    if (bytes === '') return '';
    this.commitBaseline();
    this.pendingPaintBytes = '';
    return bytes;
  }

  flush(): void {
    this.scheduled = false;
    if (this.rootView === null || !this.hasPendingWork()) {
      this.lastFrame = '';
      return;
    }

    // Snapshot and CLEAR the pending-work flags BEFORE doing the work. Layout fires `onMount`
    // callbacks — a common site for `bind()` — and an `onMount(() => group.add(child))` sets the
    // reflow/dirty flags mid-frame. Clearing first means that new work lands in the now-empty sets and
    // schedules the NEXT frame, instead of being wiped by a trailing reset and lost forever.
    const wasReflow = this.needsReflow;
    const wasRecompose = this.pendingRecompose;
    this.needsReflow = false;
    this.pendingRecompose = false;
    this.fullFramePending = false;
    const dirtyViews = topmostDirty(this.dirty);
    this.dirty.clear();

    if (wasReflow) {
      // Layout changed, so every view's cached position may be stale → recompose the whole tree.
      reflow(this.rootView, this.viewport, {
        widthMode: this.caps.unicode.widthMode,
        emoji: this.caps.unicode.emoji,
      });
      this.fullCompose();
    } else if (wasRecompose) {
      this.fullCompose();
    } else if (dirtyViews.length > 0) {
      const reveal: RevealState = { on: this.revealAccelerators, scope: this.revealScope };
      if (!this.timelineComplete) {
        this.fullCompose();
      } else {
        const result = replayDirtyFrame(
          this.current,
          dirtyViews,
          this.cache,
          this.timeline,
          this.theme,
          this.caps,
          reveal,
          this.logger,
        );
        if (result === 'inconsistent' || result === 'boundary-crossing') {
          this.fullCompose();
        } else if (result === 'draw-failed' || result === 'geometry-changed') {
          this.timelineComplete = false;
        }
      }
    }
    const previous = this.baselineInvalid || this.previousFrame === null ? null : this.previousFrame;
    const out = serialize(this.current, previous, { caps: this.caps });
    this.lastFrame = out;
    if (this.hostManaged) {
      this.pendingPaintBytes = out;
    } else {
      this.commitBaseline();
    }
  }

  /** Compose the whole tree from the root in z-order, refreshing the cache and paint timeline. */
  private fullCompose(): void {
    if (this.rootView === null) return;
    this.timelineComplete = composeFull(
      this.rootView,
      this.current,
      this.theme,
      this.caps,
      { on: this.revealAccelerators, scope: this.revealScope },
      this.logger,
      this.cache,
      this.timeline,
    );
  }

  serialize(): string {
    if (this.scheduled || this.hasPendingWork()) this.flush(); // force pending work
    const out = this.lastFrame;
    if (this.hostManaged && out !== '' && this.pendingPaintBytes !== '') {
      this.commitBaseline();
      this.pendingPaintBytes = '';
    }
    return out;
  }

  buffer(): ScreenBuffer {
    return this.current;
  }

  /** @see RenderRoot.originOf */
  originOf(view: View): Point | null {
    const ctx = this.cache.get(view);
    return ctx === undefined ? null : { x: ctx.origin.x, y: ctx.origin.y };
  }
}

/**
 * Create a render root over a `size`-cell buffer, ready to mount and render a view tree.
 *
 * @param size The viewport size in cells.
 * @param opts Required `caps` (the terminal capability profile) plus optional `theme`, `schedule`,
 *   and `logger` — see {@link RenderRootOptions}.
 * @returns A {@link RenderRoot}; call `mount(root)` then read `serialize()`/`buffer()`.
 * @example
 * import { Group, View, createRenderRoot } from '@jsvision/ui';
 * import { resolveCapabilities } from '@jsvision/core';
 *
 * const caps = resolveCapabilities({ env: {}, platform: 'linux' }).profile;
 * const root = new Group();
 * root.background = 'desktop';
 * // ...root.add(...) your widgets...
 *
 * const render = createRenderRoot({ width: 80, height: 24 }, { caps });
 * render.mount(root);       // lays out + composes the first frame
 * const bytes = render.serialize(); // the escape sequences to write to the terminal
 */
export function createRenderRoot(size: Size2D, opts: RenderRootOptions): RenderRoot {
  return new RenderRootImpl(size, opts);
}

/**
 * Package-internal: enable host-managed baseline consumption on a render root.
 *
 * Called by `runApplication` after `host.start()` resolves and before the startup paint so the
 * environment loop's multi-flush paints serialize against the last host-consumed frame.
 *
 * @param root The render root to manage.
 */
export function enableHostFrameConsumption(root: RenderRoot): void {
  rootImplementations.get(root)?.enableHostFrameConsumption();
}

/**
 * Package-internal: read the latest unconsumed dirty-flush paint output without flushing or
 * committing. A dirty flush replaces the pending output with its serialized string (including
 * `''`); a no-op flush preserves earlier pending bytes.
 *
 * @param root The managed render root.
 * @returns The pending frame bytes, or `''` when none exist.
 */
export function peekPaintBytes(root: RenderRoot): string {
  return rootImplementations.get(root)?.peekPaintBytes() ?? '';
}

/**
 * Package-internal: commit and clear pending paint bytes after the host accepted the write.
 *
 * @param root The managed render root.
 * @returns The committed frame bytes, or `''` when nothing was pending.
 */
export function consumePaintBytes(root: RenderRoot): string {
  return rootImplementations.get(root)?.consumePaintBytes() ?? '';
}
