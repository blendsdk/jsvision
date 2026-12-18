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

    ctx.fill(' ', ctx.color('window'));
    ctx.text(1, 0, 'Hyperlinks', text);
    ctx.text(1, 2, 'JSVision docs', { ...text, link: DOCS_URL });
    ctx.text(1, 3, 'API reference', { ...text, link: API_URL });
    ctx.text(1, 4, 'Unlinked span keeps the same layout.', text);

    const status = this.supported ? 'OSC 8 links: supported. Click a label.' : 'OSC 8 links: plain-text fallback.';
    ctx.text(1, 6, status, text);
    ctx.text(1, 7, 'URLs validated; layout stays identical.', text);
    ctx.text(1, 8, 'Try clicking a link in an OSC 8 terminal.', text);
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
