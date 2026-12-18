import { describe, expect, it, vi } from 'vitest';

import { createCodeEditorController } from './controller.js';
import { createDocumentModel } from './document/model.js';
import type { LocalLanguageResult, SyntaxCategory, SyntaxSpan } from './languages/contracts.js';
import { rebaseSyntaxSpans, validateSyntaxSpans, type SyntaxRebaseEdit } from './syntax-rebase.js';

function span(from: number, to: number, category: SyntaxCategory = 'keyword'): SyntaxSpan {
  return { from, to, category };
}

function edit(from: number, to: number, text: string): SyntaxRebaseEdit {
  return { from, to, text };
}

function languageResult(
  controller: ReturnType<typeof createCodeEditorController>,
  overrides: Partial<LocalLanguageResult> = {},
): LocalLanguageResult {
  return {
    identity: controller.document.identity,
    adapterId: 'typescript',
    generation: 1,
    state: 'ready',
    syntax: [],
    folds: [],
    brackets: [],
    ...overrides,
  };
}

function rebase(spans: readonly SyntaxSpan[], edits: readonly SyntaxRebaseEdit[], length = 10): readonly SyntaxSpan[] {
  const nextLength = length + edits.reduce((delta, item) => delta + item.text.length - (item.to - item.from), 0);
  return rebaseSyntaxSpans(spans, edits, nextLength);
}

describe('syntax span validation', () => {
  it('returns detached frozen spans and accepts ordered adjacent ranges', () => {
    const input = [
      { from: 0, to: 2, category: 'keyword' },
      { from: 2, to: 4, category: 'string' },
    ];
    const validated = validateSyntaxSpans(input, 5, 2);
    expect(validated).toEqual(input);
    expect(Object.isFrozen(validated)).toBe(true);
    expect(validated?.every((item) => Object.isFrozen(item))).toBe(true);
    (input[0] as { from: number }).from = 1;
    expect(validated?.[0]).toEqual({ from: 0, to: 2, category: 'keyword' });
    expect(validateSyntaxSpans([], 0, 0)).toEqual([]);
  });

  it('rejects malformed, unordered, overlapping, over-limit, and accessor-bearing input safely', () => {
    const getter = vi.fn(() => 0);
    const accessorSpan = Object.defineProperties({ to: 1, category: 'keyword' }, { from: { get: getter } });
    const inheritedSpan = Object.create({ from: 0, to: 1, category: 'keyword' }) as unknown;
    const accessorArray: unknown[] = [];
    Object.defineProperty(accessorArray, '0', { enumerable: true, get: getter });
    const cases: readonly unknown[] = [
      null,
      'syntax',
      {},
      [{ from: 0, to: 3, category: 'keyword' }],
      [{ from: -1, to: 1, category: 'keyword' }],
      [{ from: 1, to: 1, category: 'keyword' }],
      [{ from: 0, to: 1, category: 'unknown' }],
      [
        { from: 0, to: 2, category: 'keyword' },
        { from: 1, to: 3, category: 'keyword' },
      ],
      [
        { from: 2, to: 3, category: 'keyword' },
        { from: 0, to: 1, category: 'keyword' },
      ],
      [accessorSpan],
      [inheritedSpan],
      accessorArray,
    ];
    for (const candidate of cases) expect(validateSyntaxSpans(candidate, 2, 10)).toBeUndefined();
    expect(validateSyntaxSpans([span(0, 1), span(1, 2)], 5, 1)).toBeUndefined();
    expect(validateSyntaxSpans([span(0, 1)], 5, 0)).toBeUndefined();
    expect(validateSyntaxSpans([], 5, -1)).toBeUndefined();
    expect(validateSyntaxSpans([], -1, 10)).toBeUndefined();
    expect(getter).not.toHaveBeenCalled();
  });
});

describe('syntax span rebasing', () => {
  it.each([
    ['insert at document start', [span(2, 5)], [edit(0, 0, 'ab')], [span(4, 7)]],
    ['insert at span end boundary', [span(0, 3)], [edit(3, 3, 'x')], [span(0, 3)]],
    ['insert at span start boundary', [span(3, 6)], [edit(3, 3, 'xy')], [span(5, 8)]],
    ['insert strictly inside span', [span(0, 10)], [edit(4, 4, 'x')], []],
    ['delete before span', [span(5, 8)], [edit(1, 3, '')], [span(3, 6)]],
    ['delete after span', [span(0, 3)], [edit(5, 7, '')], [span(0, 3)]],
    ['delete covering span', [span(2, 4)], [edit(1, 5, '')], []],
    ['replacement inside span', [span(0, 10)], [edit(2, 5, 'abc')], []],
    ['replacement before span positive delta', [span(5, 8)], [edit(0, 2, 'abcd')], [span(7, 10)]],
    ['replacement before span negative delta', [span(5, 8)], [edit(0, 4, 'x')], [span(2, 5)]],
    ['replacement before span zero delta', [span(5, 8)], [edit(0, 2, 'zz')], [span(5, 8)]],
    ['replacement ends at span start', [span(5, 8)], [edit(2, 5, 'abcd')], [span(6, 9)]],
    ['replacement starts at span end', [span(0, 3)], [edit(3, 5, 'x')], [span(0, 3)]],
    [
      'edit across multiple categories keeps non-intersecting tail',
      [span(0, 2, 'keyword'), span(2, 4, 'string'), span(4, 6, 'number')],
      [edit(1, 4, 'x')],
      [span(2, 4, 'number')],
    ],
  ])('handles %s', (_label, spans, edits, expected) => {
    const result = rebase(spans, edits);
    expect(result).toEqual(expected);
    expect(Object.isFrozen(result)).toBe(true);
    expect(result.every((item) => Object.isFrozen(item))).toBe(true);
  });

  it('applies multiple edits in original coordinates and retains sorted output', () => {
    const spans = [span(0, 3, 'keyword'), span(4, 7, 'string'), span(10, 13, 'number'), span(14, 15, 'type')];
    const edits = [edit(1, 2, 'ABC'), edit(5, 6, ''), edit(13, 13, 'ZZ')];
    expect(rebase(spans, edits, 15)).toEqual([span(11, 14, 'number'), span(17, 18, 'type')]);
  });

  it('uses UTF-16 code-unit offsets for surrogate pairs, combining marks, wide glyphs, and ASCII', () => {
    const spans = [
      span(0, 1, 'keyword'),
      span(1, 3, 'string'),
      span(3, 5, 'variable'),
      span(5, 6, 'type'),
      span(6, 7, 'number'),
    ];
    expect(rebaseSyntaxSpans(spans, [edit(3, 3, '😀')], 9)).toEqual([
      span(0, 1, 'keyword'),
      span(1, 3, 'string'),
      span(5, 7, 'variable'),
      span(7, 8, 'type'),
      span(8, 9, 'number'),
    ]);
    expect(rebaseSyntaxSpans(spans, [edit(3, 5, '')], 5)).toEqual([
      span(0, 1, 'keyword'),
      span(1, 3, 'string'),
      span(3, 4, 'type'),
      span(4, 5, 'number'),
    ]);
    expect(rebaseSyntaxSpans([span(0, 1)], [edit(0, 0, '界')], 2)).toEqual([span(1, 2)]);
    expect(rebaseSyntaxSpans([span(0, 1)], [edit(1, 1, 'e\u0301')], 3)).toEqual([span(0, 1)]);
  });

  it('returns frozen empty output for invalid, unordered, or excessive edits and spans', () => {
    const getter = vi.fn(() => 0);
    const accessorEdit = Object.defineProperties({ to: 1, text: 'x' }, { from: { get: getter } });
    expect(rebaseSyntaxSpans([span(0, 1)], [accessorEdit as SyntaxRebaseEdit], 2)).toEqual([]);
    expect(rebaseSyntaxSpans([span(0, 1)], [edit(2, 3, ''), edit(0, 1, '')], 5)).toEqual([]);
    expect(rebaseSyntaxSpans([span(0, 2), span(1, 3)], [], 5)).toEqual([]);
    expect(rebaseSyntaxSpans([span(0, 1)], [], 0)).toEqual([]);
    expect(rebaseSyntaxSpans([span(0, 1)], [], 1, 0)).toEqual([]);
    expect(
      rebaseSyntaxSpans(
        [span(0, 1)],
        Array.from({ length: 5_001 }, () => edit(0, 0, '')),
        1,
      ),
    ).toEqual([]);
    expect(rebaseSyntaxSpans([span(0, 1)], [], 1, 100_001)).toEqual([span(0, 1)]);
    expect(getter).not.toHaveBeenCalled();
  });
});

describe('controller presentation syntax lifecycle', () => {
  it('rebases unsorted multi-edit transactions in original coordinates', () => {
    const document = createDocumentModel({ text: 'abcdefghijklmno', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(
      languageResult(controller, {
        syntax: [span(0, 3), span(5, 8, 'string'), span(14, 15, 'number')],
      }),
    );
    expect(
      controller.applyMutation({
        edits: [
          { range: { from: 14, to: 14 }, text: 'ZZ' },
          { range: { from: 1, to: 2 }, text: 'ABC' },
        ],
        origin: 'typing',
      }).accepted,
    ).toBe(true);
    expect(document.text).toBe('aABCcdefghijklmnZZo');
    expect(controller.presentationSyntax).toEqual([span(7, 10, 'string'), span(18, 19, 'number')]);
  });

  it('clears presentation syntax when document transactions bypass the controller', () => {
    const document = createDocumentModel({ text: 'abc', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(languageResult(controller, { syntax: [span(0, 3)] }));
    const bypass = document.apply(
      document.createTransaction({
        edits: [{ range: { from: 3, to: 3 }, text: 'd' }],
        origin: 'typing',
      }),
    );
    expect(bypass).toEqual({ accepted: true });
    expect(controller.presentationSyntax).toEqual([]);
    expect(controller.replaceSelection('x')).toBe(true);
    expect(controller.presentationSyntax).toEqual([]);
  });

  it('rejects hostile exact results without invoking accessors or changing counters', () => {
    const document = createDocumentModel({ text: 'abc', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(languageResult(controller, { syntax: [span(0, 2)] }));
    expect(
      controller.applyMutation({ edits: [{ range: { from: 2, to: 2 }, text: 'd' }], origin: 'typing' }).accepted,
    ).toBe(true);
    const presentation = controller.presentationSyntax;
    const metrics = controller.metrics;
    const getter = vi.fn(() => 0);
    const hostileAccessor = [
      Object.defineProperties(
        { to: 1, category: 'keyword' },
        {
          from: { get: getter },
        },
      ),
    ];
    const hostileInherited = [Object.create({ from: 0, to: 1, category: 'keyword' })];
    controller.setLanguageResult(languageResult(controller, { syntax: hostileAccessor as never }));
    controller.setLanguageResult(languageResult(controller, { syntax: hostileInherited as never }));
    expect(getter).not.toHaveBeenCalled();
    expect(controller.presentationSyntax).toBe(presentation);
    expect(controller.languageResult).toBeUndefined();
    expect(controller.metrics).toEqual(metrics);
    const tooManyEdits = Array.from({ length: 5_001 }, () => ({
      range: { from: 0, to: 0 },
      text: 'x',
    }));
    expect(controller.applyMutation({ edits: tooManyEdits, origin: 'typing' })).toEqual({
      accepted: false,
      reason: 'invalid-edit',
    });
    expect(controller.presentationSyntax).toBe(presentation);
    expect(controller.metrics).toEqual(metrics);
  });

  it('keeps degraded same-adapter spans, clears other adapters, and clears on disposal', () => {
    const document = createDocumentModel({ text: 'const value = 1;', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult(languageResult(controller, { syntax: [span(0, 5)] }));
    expect(
      controller.applyMutation({ edits: [{ range: { from: 0, to: 0 }, text: ' ' }], origin: 'typing' }).accepted,
    ).toBe(true);
    const rebased = [span(1, 6)];
    controller.setLanguageResult(languageResult(controller, { state: 'degraded', failure: 'failed' }));
    expect(controller.presentationSyntax).toEqual(rebased);
    controller.setLanguageResult(
      languageResult(controller, { adapterId: 'postgresql', state: 'degraded', failure: 'failed' }),
    );
    expect(controller.presentationSyntax).toEqual([]);
    controller.setLanguageResult(languageResult(controller, { syntax: [span(1, 6)] }));
    controller.dispose();
    expect(controller.presentationSyntax).toEqual([]);
  });

  it('queues coalesced presentation events after accepted exact results and clears', async () => {
    const document = createDocumentModel({ text: 'const value = 1;', languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.setLanguageResult(languageResult(controller, { syntax: [span(0, 5)] }));
    await Promise.resolve();
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ kind: 'presentation' }));
    listener.mockClear();
    controller.setLanguageResult(undefined);
    await Promise.resolve();
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.metrics).toEqual({ parserRuns: 2, lspRequests: 0, assistanceRequests: 0 });
  });
});
