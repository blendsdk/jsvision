import { describe, expect, it } from 'vitest';

import { enforceCodeEditorPerformanceBudgets, reportCodeEditorPerformance } from '../test/performance-policy.js';
import { createCodeEditorController } from './controller.js';
import { createDocumentModel } from './document/model.js';
import type { SyntaxSpan } from './languages/contracts.js';
import { rebaseSyntaxSpans, validateSyntaxSpans, type SyntaxRebaseEdit } from './syntax-rebase.js';

function p95(samples: number[]): number {
  return samples.sort((left, right) => left - right)[Math.floor(samples.length * 0.95)] ?? Number.POSITIVE_INFINITY;
}

function buildSpans(count: number): readonly SyntaxSpan[] {
  return Object.freeze(
    Array.from({ length: count }, (_, index) =>
      Object.freeze({ from: index * 2, to: index * 2 + 1, category: index % 2 === 0 ? 'keyword' : 'variable' }),
    ),
  );
}

function buildEdits(count: number): readonly SyntaxRebaseEdit[] {
  return Array.from({ length: count }, (_, index) => ({
    from: index * 20,
    to: index * 20,
    text: 'x',
  }));
}

describe('syntax rebase performance', () => {
  it('validates a near-ceiling exact syntax collection within a bounded install cost', () => {
    const spans = buildSpans(100_000);
    for (let index = 0; index < 3; index += 1) validateSyntaxSpans(spans, 200_000, 100_000);
    const samples = Array.from({ length: 8 }, () => {
      const startedAt = performance.now();
      const result = validateSyntaxSpans(spans, 200_000, 100_000);
      const elapsed = performance.now() - startedAt;
      expect(result).toHaveLength(100_000);
      return elapsed;
    });
    const measuredP95 = p95(samples);
    if (enforceCodeEditorPerformanceBudgets()) expect(measuredP95).toBeLessThanOrEqual(120);
    else reportCodeEditorPerformance('100k-span validation p95', measuredP95, 120);
  });

  it('rebases near the hard ceiling of 100,000 spans and 5,000 edits within a linear bound', () => {
    const spans = buildSpans(100_000);
    const edits = buildEdits(5_000);
    const nextLength = 200_000 + edits.length;
    const startedAt = performance.now();
    const result = rebaseSyntaxSpans(spans, edits, nextLength, 100_000);
    const elapsed = performance.now() - startedAt;
    expect(result.length).toBeGreaterThan(90_000);
    expect(result.length).toBeLessThanOrEqual(100_000);
    expect(result.every((item, index) => index === 0 || item.from >= (result[index - 1]?.to ?? 0))).toBe(true);
    if (enforceCodeEditorPerformanceBudgets()) expect(elapsed).toBeLessThanOrEqual(250);
    else reportCodeEditorPerformance('100k-span 5k-edit rebase', elapsed, 250);
  });

  it('keeps repeated single-character edits over a large syntax collection within a frame budget', () => {
    const spanCount = 10_000;
    const textLength = spanCount * 2 + 1;
    const document = createDocumentModel({ text: 'a'.repeat(textLength), languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult({
      identity: document.identity,
      adapterId: 'typescript',
      generation: 1,
      state: 'ready',
      syntax: buildSpans(spanCount),
      folds: [],
      brackets: [],
    });
    const measure = (): number => {
      const startedAt = performance.now();
      expect(
        controller.applyMutation({
          edits: [{ range: { from: 0, to: 0 }, text: 'x' }],
          origin: 'typing',
        }).accepted,
      ).toBe(true);
      return performance.now() - startedAt;
    };
    for (let index = 0; index < 5; index += 1) measure();
    const samples = Array.from({ length: 15 }, measure);
    const measuredP95 = p95(samples);
    expect(controller.presentationSyntax.length).toBeGreaterThanOrEqual(spanCount);
    expect(controller.metrics.parserRuns).toBe(1);
    expect(controller.languageResult).toBeUndefined();
    if (enforceCodeEditorPerformanceBudgets()) expect(measuredP95).toBeLessThanOrEqual(16);
    else reportCodeEditorPerformance('single-character edit rebase p95', measuredP95, 16);
  });

  it('keeps a repeated single-character edit at the start of a 100,000-span document within a frame budget', () => {
    const spanCount = 100_000;
    const document = createDocumentModel({ text: 'a'.repeat(spanCount * 2 + 1), languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult({
      identity: document.identity,
      adapterId: 'typescript',
      generation: 1,
      state: 'ready',
      syntax: buildSpans(spanCount),
      folds: [],
      brackets: [],
    });
    const measure = (): number => {
      const startedAt = performance.now();
      expect(
        controller.applyMutation({
          edits: [{ range: { from: 0, to: 0 }, text: 'x' }],
          origin: 'typing',
        }).accepted,
      ).toBe(true);
      return performance.now() - startedAt;
    };
    for (let index = 0; index < 5; index += 1) measure();
    const measuredP95 = p95(Array.from({ length: 15 }, measure));
    expect(controller.presentationSyntax).toHaveLength(spanCount);
    expect(controller.metrics.parserRuns).toBe(1);
    if (enforceCodeEditorPerformanceBudgets()) expect(measuredP95).toBeLessThanOrEqual(16);
    else reportCodeEditorPerformance('100k-span start edit p95', measuredP95, 16);
  });

  it('keeps one replaced presentation snapshot and leaves parser and renderer counters stable', () => {
    const spanCount = 2_000;
    const document = createDocumentModel({ text: 'a'.repeat(4_001), languageId: 'typescript' });
    const controller = createCodeEditorController({ document });
    controller.setLanguageResult({
      identity: document.identity,
      adapterId: 'typescript',
      generation: 1,
      state: 'ready',
      syntax: buildSpans(spanCount),
      folds: [],
      brackets: [],
    });
    const counts = controller.metrics;
    for (let index = 0; index < 50; index += 1) {
      expect(
        controller.applyMutation({
          edits: [{ range: { from: 0, to: 0 }, text: 'x' }],
          origin: 'typing',
        }).accepted,
      ).toBe(true);
      expect(controller.presentationSyntax.length).toBe(spanCount);
      expect(Object.isFrozen(controller.presentationSyntax)).toBe(true);
    }
    expect(controller.metrics).toEqual(counts);
    expect(document.text.length).toBe(4_051);
    controller.dispose();
    expect(controller.presentationSyntax).toEqual([]);
  });
});
