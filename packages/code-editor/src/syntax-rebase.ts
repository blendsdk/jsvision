import { HARD_CODE_EDITOR_LIMITS } from './limits.js';
import type { SyntaxCategory, SyntaxSpan } from './languages/contracts.js';
import { syntaxCategories } from './languages/contracts.js';

const EMPTY_SYNTAX: readonly SyntaxSpan[] = Object.freeze([]);
const SYNTAX_CATEGORY_SET = new Set<string>(syntaxCategories);
const validatedSyntaxArrays = new WeakSet<readonly SyntaxSpan[]>();
validatedSyntaxArrays.add(EMPTY_SYNTAX);

/** One replacement in the transaction's original UTF-16 document coordinates. */
export interface SyntaxRebaseEdit {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

/** Mutable presentation span stored only in controller-owned snapshots. */
export interface MutableSyntaxSpan {
  from: number;
  to: number;
  category: SyntaxCategory;
}

interface NormalizedSyntaxEdit {
  readonly from: number;
  readonly to: number;
  readonly delta: number;
}

/**
 * Validates untrusted syntax spans and returns a detached immutable copy.
 *
 * Spans must be ordered by start offset without overlaps, use safe UTF-16 bounds within the
 * document, and carry a known syntax category. Returns `undefined` when any span is invalid or
 * exceeds the configured collection limit so callers can reject the owning language result.
 *
 * @example
 * ```ts
 * const spans = validateSyntaxSpans(result.syntax, document.length, limits.decorations);
 * ```
 */
export function validateSyntaxSpans(
  value: unknown,
  documentLength: number,
  maximum: number,
): readonly SyntaxSpan[] | undefined {
  if (!Number.isSafeInteger(documentLength) || documentLength < 0 || !Number.isSafeInteger(maximum) || maximum < 0) {
    return undefined;
  }
  try {
    if (!Array.isArray(value) || value.length > maximum) return undefined;
    if (value.length === 0) return EMPTY_SYNTAX;
    const spans: SyntaxSpan[] = new Array(value.length);
    let previousEnd = 0;
    for (let index = 0; index < value.length; index += 1) {
      const item = ownData(value, String(index));
      if (typeof item !== 'object' || item === null) return undefined;
      const from = ownData(item, 'from');
      const to = ownData(item, 'to');
      const category = ownData(item, 'category');
      if (
        typeof from !== 'number' ||
        typeof to !== 'number' ||
        !Number.isSafeInteger(from) ||
        !Number.isSafeInteger(to) ||
        from < previousEnd ||
        from >= to ||
        to > documentLength ||
        typeof category !== 'string' ||
        !isSyntaxCategory(category)
      ) {
        return undefined;
      }
      spans[index] = Object.freeze({ from, to, category });
      previousEnd = to;
    }
    const frozen = Object.freeze(spans);
    validatedSyntaxArrays.add(frozen);
    return frozen;
  } catch {
    return undefined;
  }
}

/**
 * Copies validated presentation spans into mutable objects for controller-owned snapshots.
 *
 * @example
 * ```ts
 * const editable = createMutableSyntaxSpans(validatedSyntax);
 * ```
 */
export function createMutableSyntaxSpans(spans: readonly SyntaxSpan[]): MutableSyntaxSpan[] {
  return spans.map((span) => ({ from: span.from, to: span.to, category: span.category }));
}

/**
 * Returns a detached frozen copy of mutable presentation spans for public snapshot reads.
 *
 * @example
 * ```ts
 * const frozen = freezeSyntaxSpans(snapshot.spans);
 * ```
 */
export function freezeSyntaxSpans(spans: readonly MutableSyntaxSpan[]): readonly SyntaxSpan[] {
  if (spans.length === 0) return EMPTY_SYNTAX;
  return Object.freeze(spans.map((span) => Object.freeze({ from: span.from, to: span.to, category: span.category })));
}

/**
 * Rebases mutable presentation spans in place across ordered non-overlapping original-coordinate edits.
 *
 * Boundary and intersection semantics match `rebaseSyntaxSpans`; shifted objects are mutated and
 * removed objects are compacted away without allocating replacement span collections. Returns
 * `undefined` when the edit list or resulting bounds are invalid, in which case the caller should
 * discard the snapshot because it may have been partially mutated.
 *
 * @example
 * ```ts
 * const next = rebaseMutableSyntaxSpans(snapshot.spans, edits, documentLength + 1);
 * ```
 */
export function rebaseMutableSyntaxSpans(
  spans: MutableSyntaxSpan[],
  edits: readonly SyntaxRebaseEdit[],
  nextDocumentLength: number,
  maximum = HARD_CODE_EDITOR_LIMITS.decorations,
): MutableSyntaxSpan[] | undefined {
  if (
    !Array.isArray(spans) ||
    !Array.isArray(edits) ||
    spans.length > maximum ||
    !Number.isSafeInteger(maximum) ||
    maximum < 0 ||
    edits.length > HARD_CODE_EDITOR_LIMITS.editsPerTransaction ||
    !Number.isSafeInteger(nextDocumentLength) ||
    nextDocumentLength < 0
  ) {
    return undefined;
  }
  try {
    const normalizedEdits = validateEdits(edits);
    if (normalizedEdits === undefined) return undefined;
    return rebaseMutableCore(spans, normalizedEdits, nextDocumentLength);
  } catch {
    return undefined;
  }
}

/**
 * Rebase presentation syntax across ordered non-overlapping edits in original document offsets.
 *
 * Spans before an edit keep their coordinates, spans after it shift by the edit's UTF-16 length
 * delta, spans intersecting a replaced range or containing a strict-interior insertion are
 * removed, and boundary insertions keep the left span while shifting the right one. The sweep
 * runs in linear time over ordered spans plus edits and always returns frozen sorted
 * non-overlapping spans bounded by the next document length.
 *
 * @param spans - Validated ordered non-overlapping presentation spans.
 * @param edits - Atomic edits in original coordinates, ordered by start without overlaps.
 * @param nextDocumentLength - UTF-16 length of the document after all edits.
 * @param maximum - Maximum accepted span count; defaults to the hard decoration ceiling.
 *
 * @example
 * ```ts
 * const next = rebaseSyntaxSpans(spans, [{ from: 3, to: 3, text: 'x' }], documentLength + 1);
 * ```
 */
export function rebaseSyntaxSpans(
  spans: readonly SyntaxSpan[],
  edits: readonly SyntaxRebaseEdit[],
  nextDocumentLength: number,
  maximum = HARD_CODE_EDITOR_LIMITS.decorations,
): readonly SyntaxSpan[] {
  if (
    !Array.isArray(spans) ||
    !Array.isArray(edits) ||
    spans.length > maximum ||
    !Number.isSafeInteger(maximum) ||
    maximum < 0 ||
    edits.length > HARD_CODE_EDITOR_LIMITS.editsPerTransaction ||
    !Number.isSafeInteger(nextDocumentLength) ||
    nextDocumentLength < 0
  ) {
    return EMPTY_SYNTAX;
  }
  try {
    const normalizedEdits = validateEdits(edits);
    if (normalizedEdits === undefined) return EMPTY_SYNTAX;
    if (spans.length === 0) return EMPTY_SYNTAX;
    const mutable = validatedSyntaxArrays.has(spans) ? createMutableSyntaxSpans(spans) : validateIntoMutable(spans);
    if (mutable === undefined) return EMPTY_SYNTAX;
    const rebased = rebaseMutableCore(mutable, normalizedEdits, nextDocumentLength);
    if (rebased === undefined || rebased.length === 0) return EMPTY_SYNTAX;
    for (let index = 0; index < rebased.length; index += 1) {
      Object.freeze(rebased[index]);
    }
    const frozen: readonly SyntaxSpan[] = Object.freeze(rebased);
    validatedSyntaxArrays.add(frozen);
    return frozen;
  } catch {
    return EMPTY_SYNTAX;
  }
}

function validateIntoMutable(spans: readonly SyntaxSpan[]): MutableSyntaxSpan[] | undefined {
  const mutable: MutableSyntaxSpan[] = new Array(spans.length);
  let previousEnd = 0;
  for (let index = 0; index < spans.length; index += 1) {
    const span = ownData(spans, String(index));
    if (typeof span !== 'object' || span === null) return undefined;
    const from = ownData(span, 'from');
    const to = ownData(span, 'to');
    const category = ownData(span, 'category');
    if (
      typeof from !== 'number' ||
      typeof to !== 'number' ||
      !Number.isSafeInteger(from) ||
      !Number.isSafeInteger(to) ||
      from < previousEnd ||
      from < 0 ||
      from >= to ||
      typeof category !== 'string' ||
      !isSyntaxCategory(category)
    ) {
      return undefined;
    }
    previousEnd = to;
    mutable[index] = { from, to, category };
  }
  return mutable;
}

function rebaseMutableCore(
  spans: MutableSyntaxSpan[],
  normalizedEdits: readonly NormalizedSyntaxEdit[],
  nextDocumentLength: number,
): MutableSyntaxSpan[] | undefined {
  let editIndex = 0;
  let delta = 0;
  let outputLength = 0;
  const originalLength = spans.length;
  for (let index = 0; index < originalLength; index += 1) {
    const span = spans[index];
    if (span === undefined) return undefined;
    const from = span.from;
    const to = span.to;
    while (editIndex < normalizedEdits.length) {
      const beforeSpan = normalizedEdits[editIndex];
      if (beforeSpan === undefined || beforeSpan.to > from) break;
      delta += beforeSpan.delta;
      editIndex += 1;
    }
    const candidate = normalizedEdits[editIndex];
    if (candidate !== undefined && candidate.from < to) continue;
    const shiftedFrom = from + delta;
    const shiftedTo = to + delta;
    if (shiftedFrom < 0 || shiftedFrom >= shiftedTo || shiftedTo > nextDocumentLength) return undefined;
    span.from = shiftedFrom;
    span.to = shiftedTo;
    spans[outputLength] = span;
    outputLength += 1;
  }
  if (outputLength < spans.length) spans.length = outputLength;
  return spans;
}

function validateEdits(edits: readonly SyntaxRebaseEdit[]): readonly NormalizedSyntaxEdit[] | undefined {
  if (edits.length === 0) return EMPTY_SYNTAX_EDITS;
  const normalized: NormalizedSyntaxEdit[] = new Array(edits.length);
  let previousEnd = 0;
  for (let index = 0; index < edits.length; index += 1) {
    const edit = edits[index];
    if (typeof edit !== 'object' || edit === null) return undefined;
    const from = ownData(edit, 'from');
    const to = ownData(edit, 'to');
    const text = ownData(edit, 'text');
    if (
      typeof from !== 'number' ||
      typeof to !== 'number' ||
      !Number.isSafeInteger(from) ||
      !Number.isSafeInteger(to) ||
      from < previousEnd ||
      from < 0 ||
      to < from ||
      typeof text !== 'string'
    ) {
      return undefined;
    }
    previousEnd = to;
    normalized[index] = Object.freeze({
      from,
      to,
      delta: text.length - (to - from),
    });
  }
  return normalized;
}

const EMPTY_SYNTAX_EDITS: readonly NormalizedSyntaxEdit[] = Object.freeze([]);

function ownData(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

function isSyntaxCategory(value: string): value is SyntaxCategory {
  return SYNTAX_CATEGORY_SET.has(value);
}
