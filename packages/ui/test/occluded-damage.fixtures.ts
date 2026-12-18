/**
 * Shared deterministic fixtures for occluded-damage specification and implementation tests.
 */
import { expect } from 'vitest';
import { resolveCapabilities } from '@jsvision/core';
import type { CapabilityProfile, Logger, ScreenBuffer } from '@jsvision/core';
import { Group, View, createRenderRoot } from '../src/view/index.js';
import type { DrawContext, RenderRoot } from '../src/view/index.js';

export function makeCaps(colorDepth: 'truecolor' | 'mono'): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: {
      colorDepth,
      unicode: { utf8: true },
      glyphs: { boxDrawing: true, halfBlocks: true },
    },
  }).profile;
}

export const trueCaps = makeCaps('truecolor');
export const monoCaps = makeCaps('mono');

export class Block extends View {
  draws = 0;
  throwNow: boolean;
  partialMode: boolean;
  constructor(
    public ch: string,
    private readonly opts: { text?: string; partial?: boolean; throwNow?: boolean } = {},
  ) {
    super();
    this.partialMode = opts.partial ?? false;
    this.throwNow = opts.throwNow ?? false;
  }
  setPartial(): void {
    this.partialMode = true;
  }
  draw(ctx: DrawContext): void {
    this.draws += 1;
    if (this.throwNow) throw new Error('boom');
    if (this.partialMode) {
      ctx.fillRect(0, 0, 2, 1, this.ch, ctx.color('staticText'));
      return;
    }
    ctx.fill(this.ch, ctx.color('staticText'));
    if (this.opts.text !== undefined) ctx.text(0, 0, this.opts.text, ctx.color('staticText'));
  }
}

export class RevealBlock extends View {
  draws = 0;
  constructor(public ch: string) {
    super();
  }
  draw(ctx: DrawContext): void {
    this.draws += 1;
    ctx.fill(this.ch, ctx.color('staticText'));
    ctx.text(0, 0, ctx.revealAccelerators ? 'U' : 'N', ctx.color('staticText'));
  }
}

export class TransparentCatcher extends View {
  draws = 0;
  draw(): void {
    this.draws += 1;
  }
}

export class ThrowGroup extends Group {
  throwNow = false;
  draws = 0;
  override draw(ctx: DrawContext): void {
    this.draws += 1;
    if (this.throwNow) throw new Error('boom');
    ctx.fill('G', ctx.color('staticText'));
  }
}

export class WideGlyphView extends View {
  draws = 0;
  draw(ctx: DrawContext): void {
    this.draws += 1;
    ctx.fill(' ', ctx.color('window'));
    ctx.text(3, 0, '界', ctx.color('staticText'));
    ctx.text(7, 1, '界', ctx.color('staticText'));
  }
}

export class EdgeWriter extends View {
  draws = 0;
  active = false;
  draw(ctx: DrawContext): void {
    this.draws += 1;
    if (!this.active) return;
    ctx.text(0, 0, 'x', ctx.color('staticText'));
    ctx.text(3, 1, 'y', ctx.color('staticText'));
  }
}

export function place<T extends View>(view: T, x: number, y: number, width: number, height: number): T {
  view.setLayout({ position: 'absolute', rect: { x, y, width, height } });
  return view;
}

export function addAll(group: Group, ...views: View[]): void {
  for (const view of views) group.add(view);
}

export interface SnapshotCell {
  char: string;
  fg: string;
  bg: string;
  attrs: number;
  width: number;
}

export function snapshot(buf: ScreenBuffer): SnapshotCell[] {
  const out: SnapshotCell[] = [];
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      const cell = buf.get(x, y);
      if (cell !== undefined) {
        out.push({ char: cell.char, fg: cell.fg, bg: cell.bg, attrs: cell.attrs, width: cell.width });
      }
    }
  }
  return out;
}

export function desktopRoot(): Group {
  const root = new Group();
  root.background = 'desktop';
  return root;
}

export function mountPair<T extends { root: Group }>(
  size: { width: number; height: number },
  build: () => T,
  opts: { caps?: CapabilityProfile; logger?: Logger } = {},
): { partial: RenderRoot; oracle: RenderRoot; a: T; b: T } {
  const a = build();
  const b = build();
  const caps = opts.caps ?? trueCaps;
  const partial = createRenderRoot(size, { caps, schedule: () => {}, logger: opts.logger });
  const oracle = createRenderRoot(size, { caps, schedule: () => {}, logger: opts.logger });
  partial.mount(a.root);
  oracle.mount(b.root);
  partial.serialize();
  oracle.serialize();
  return { partial, oracle, a, b };
}

export function forceFull(rr: RenderRoot, view: View): void {
  view.invalidateLayout();
  rr.flush();
}

export function widePairViolations(buf: ScreenBuffer): string[] {
  const out: string[] = [];
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      const cell = buf.get(x, y);
      if (cell === undefined) continue;
      if (cell.width === 0) {
        const lead = buf.get(x - 1, y);
        if (x === 0 || lead?.width !== 2 || lead.char === '') {
          out.push(`${x},${y}: width-0 continuation without a wide lead`);
        }
      } else if (cell.width === 2) {
        const cont = buf.get(x + 1, y);
        if (cont === undefined || cont.width !== 0) {
          out.push(`${x},${y}: width-2 lead without a continuation`);
        }
      }
    }
  }
  return out;
}

export function expectParity(partial: RenderRoot, oracle: RenderRoot): void {
  expect(snapshot(partial.buffer())).toEqual(snapshot(oracle.buffer()));
  expect(widePairViolations(partial.buffer())).toEqual([]);
  expect(widePairViolations(oracle.buffer())).toEqual([]);
  expect(partial.serialize()).toBe(oracle.serialize());
}
