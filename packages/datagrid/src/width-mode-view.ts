import type { WidthMode } from '@jsvision/core';
import { Group, signal, stringWidth } from '@jsvision/ui';
import type { DrawContext } from '@jsvision/ui';

/**
 * Shared view base that tracks the active Unicode width mode from the render host and draw context.
 * Grid containers extend this so their measurement helpers use the same mode as the rendered cells.
 */
export class WidthModeGroup extends Group {
  private readonly widthModeSignal = signal<WidthMode>('wcwidth');

  /**
   * Active Unicode width-resolution mode used for measurement.
   *
   * @returns The active width mode (`'wcwidth'` or `'ambiguous-wide'`).
   * @example
   * import { WidthModeGroup } from './width-mode-view.js';
   * const grid = new WidthModeGroup();
   * grid.widthMode; // 'wcwidth'
   */
  get widthMode(): WidthMode {
    return this.widthModeSignal();
  }

  /** Measure text with the active width mode unless a specific mode is supplied. */
  protected measureText(text: string, widthMode: WidthMode = this.widthModeSignal()): number {
    return stringWidth(text, widthMode);
  }

  /** Sync the active width mode from the render host before the first layout runs. */
  override mount(host: Parameters<Group['mount']>[0], parentScope: Parameters<Group['mount']>[1]): void {
    const active = host?.widthMode?.();
    if (active !== undefined && active !== this.widthModeSignal()) this.widthModeSignal.set(active);
    super.mount(host, parentScope);
  }

  /** Keep measurement aligned with the draw context's capabilities on every frame. */
  override draw(ctx: DrawContext): void {
    const active = ctx.caps.unicode.widthMode;
    if (active !== this.widthModeSignal()) this.widthModeSignal.set(active);
    super.draw(ctx);
  }
}
