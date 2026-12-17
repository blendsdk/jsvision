/**
 * Story: cell hyperlinks (OSC 8) — linked spans drawn through `DrawContext` styles.
 *
 * The view writes each linked label with `Style.link`; the serializer emits OSC 8 only under
 * `caps.osc.hyperlink8` and otherwise keeps the same layout as plain text. The visible status line
 * reflects the active terminal capability so the fallback is honest.
 *
 * The `.js` extension in import specifiers is required by NodeNext ESM resolution.
 */
import { Group, View } from '@jsvision/ui';
import type { DrawContext } from '@jsvision/ui';
import { at } from '../story.js';
import type { Story, StoryContext } from '../story.js';

const DOCS_URL = 'https://example.com/jsvision-docs';
const API_URL = 'https://example.com/jsvision-api';

/** Custom view that paints linked and unlinked spans with a capability-aware status echo. */
class HyperlinksDemo extends View {
  constructor(private readonly supported: boolean) {
    super();
  }

  draw(ctx: DrawContext): void {
    const text = ctx.color('staticText');
    const w = ctx.size.width;
    const h = ctx.size.height;

    ctx.fill(' ', ctx.color('window'));
    ctx.text(1, 0, 'Hyperlinks', text);
    ctx.text(1, 2, 'JSVision docs', { ...text, link: DOCS_URL });
    ctx.text(1, 3, 'API reference', { ...text, link: API_URL });
    ctx.text(1, 4, 'Unlinked span keeps the same cell layout.', text);

    const status = this.supported
      ? 'OSC 8 links: supported — click a linked label.'
      : 'OSC 8 links: plain-text fallback — terminal unsupported.';
    ctx.text(1, Math.max(6, h - 3), status.slice(0, Math.max(0, w - 2)), text);
    ctx.text(
      1,
      Math.max(7, h - 2),
      'URLs are validated at the write boundary; unsupported terminals keep identical layout.'.slice(
        0,
        Math.max(0, w - 2),
      ),
      text,
    );
    ctx.text(1, Math.max(8, h - 1), 'Hover or click links in OSC 8-capable terminals.', text);
  }
}

export const hyperlinksStory: Story = {
  id: 'foundations/hyperlinks',
  category: 'Foundations',
  title: 'Hyperlinks',
  blurb: 'Linked text spans in cells with OSC 8 serialization and safe plain-text fallback.',
  build(ctx: StoryContext) {
    const g = new Group();
    g.add(at(new HyperlinksDemo(ctx.caps.osc.hyperlink8), 0, 0, ctx.width, ctx.height));
    return g;
  },
};
