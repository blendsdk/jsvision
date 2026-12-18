import type { CodeEditorHostEffect } from './lsp/types.js';
import type { CodeEditorDocumentModel } from './document/model.js';
import {
  copyIdentity,
  type DocumentEditInput,
  type DocumentIdentity,
  type DocumentMutationResult,
  type DocumentSelectionInput,
  type EditOrigin,
} from './document/types.js';
import type { CodeEditorLspCoordinator } from './lsp/coordinator.js';
import type { CodeEditorLspStateSnapshot } from './lsp/types.js';
import {
  snapshotCodeEditorMutationInput,
  type CodeEditorDisposable,
  type CodeEditorMutationInput,
} from './integration.js';
import { offsetToPosition, positionToOffset } from './document/positions.js';
import type { LocalLanguageResult, SyntaxSpan } from './languages/contracts.js';
import { createDegradationState, type CodeEditorDegradationState } from './degradation.js';
import {
  createMutableSyntaxSpans,
  freezeSyntaxSpans,
  rebaseMutableSyntaxSpans,
  validateSyntaxSpans,
  type MutableSyntaxSpan,
  type SyntaxRebaseEdit,
} from './syntax-rebase.js';
import { utf8ByteLength } from './document/limits.js';
import { resolveCodeEditorLimits, type CodeEditorLimits, type CodeEditorLimitsInput } from './limits.js';
import {
  createObservabilityChannel,
  type CodeEditorObservabilityChannel,
  type CodeEditorObservabilityOptions,
} from './observability.js';
import {
  buildCollapsedHierarchy,
  collapsedHeadersContaining,
  type CollapsedFoldNode,
  type FoldableRegion,
  validateFoldableRegions,
} from './fold-regions.js';
import {
  codeEditorCompletionWordRange,
  normalizeCodeEditorCompletionItems,
  projectCodeEditorControllerPresentation,
  type CodeEditorCompletionItem,
  type CodeEditorCompletionPresentation,
  type CodeEditorControllerPresentation,
  type CodeEditorOverlayPresentation,
} from './presentation.js';
import {
  createDiagnosticOverlay,
  routeCodeEditorOverlayKey,
  synchronizeCodeEditorOverlay,
} from './controller-overlay.js';
import {
  CodeEditorDocumentLifecycle,
  type CodeEditorDocumentLifecycleHostEffect,
  type CodeEditorExternalChangeInput,
  type CodeEditorExternalChangeResult,
  type CodeEditorSaveFormattingOutcome,
} from './document-lifecycle.js';

const DEFAULT_HOST_EFFECT_TIMEOUT_MS = 5_000;
const MAXIMUM_HOST_EFFECT_TIMEOUT_MS = 30_000;
const MAXIMUM_CONCURRENT_HOST_EFFECTS = 8;
const EMPTY_PRESENTATION_SYNTAX: readonly SyntaxSpan[] = Object.freeze([]);

interface PresentationSyntaxSnapshot {
  readonly lineage: string;
  revision: number;
  readonly adapterId: string;
  readonly spans: MutableSyntaxSpan[];
}

const presentationSyntaxReaders = new WeakMap<CodeEditorController, () => readonly SyntaxSpan[]>();

/** Host-owned effects raised by keyboard commands that leave the editor boundary. */
export type CodeEditorControllerHostEffect = (CodeEditorHostEffect | CodeEditorDocumentLifecycleHostEffect) & {
  /** Present only for save effects; optional here to support generic host event inspection. */
  readonly formatting?: CodeEditorSaveFormattingOutcome;
};

/** Observable counters proving presentation-only work remains semantically inert. */
export interface CodeEditorControllerMetrics {
  readonly parserRuns: number;
  readonly lspRequests: number;
  readonly assistanceRequests: number;
}

/** Machine-readable state for host-provided status and accessible presentation. */
export interface CodeEditorControllerPublicState {
  readonly commandAvailability: Readonly<Record<string, boolean>>;
  readonly language: string;
  readonly serviceState: string;
  readonly line: number;
  readonly visualColumn: number;
  readonly selectionSize: number;
  readonly modified: boolean;
  readonly readOnly: boolean;
  readonly degradation: ReturnType<CodeEditorDegradationState['snapshot']>;
}

/** Metadata for one accepted mutation after every document invariant has been updated. */
export interface CodeEditorControllerMutationEvent {
  /** Source of the accepted atomic operation. */
  readonly origin: EditOrigin;
  /** Exact identity before the operation was applied. */
  readonly before: DocumentIdentity;
  /** Exact identity after the operation was applied. */
  readonly after: DocumentIdentity;
}

/** One coalesced controller change delivered to a terminal view. */
export type CodeEditorControllerEvent =
  | {
      /** Identifies a render-only state transition. */
      readonly kind: 'presentation';
      /** Latest immutable state for terminal projection. */
      readonly presentation: CodeEditorControllerPresentation;
    }
  | {
      /** Identifies one accepted source transaction. */
      readonly kind: 'document';
      /** Latest immutable state after the transaction. */
      readonly presentation: CodeEditorControllerPresentation;
      /** Exact transaction metadata delivered once to each live subscriber. */
      readonly mutation: CodeEditorControllerMutationEvent;
    };

/** Options for one document-scoped code-editor controller. */
export interface CreateCodeEditorControllerOptions {
  readonly document: CodeEditorDocumentModel;
  readonly host?: (effect: CodeEditorControllerHostEffect) => Promise<boolean>;
  /** Deadline for host-owned effects before the editor releases its serialized action queue. */
  readonly hostEffectTimeoutMs?: number;
  readonly lsp?: CodeEditorLspCoordinator;
  readonly languageResult?: LocalLanguageResult;
  readonly limits?: CodeEditorLimitsInput;
  readonly observability?: CodeEditorObservabilityOptions;
}

/**
 * Owns public editor state and funnels every source mutation through document transactions.
 *
 * @example
 * ```ts
 * const controller = new CodeEditorController({ document });
 * ```
 */
export class CodeEditorController {
  public readonly document: CodeEditorDocumentModel;
  public readonly limits: CodeEditorLimits;
  public readonly degradation: CodeEditorDegradationState;
  public readonly observations: CodeEditorObservabilityChannel;
  readonly #host: (effect: CodeEditorControllerHostEffect) => Promise<boolean>;
  readonly #hostEffectTimeoutMs: number;
  readonly #lsp: CodeEditorLspCoordinator | undefined;
  readonly #lifecycle: CodeEditorDocumentLifecycle;
  #languageResult: LocalLanguageResult | undefined;
  #presentationSyntax: PresentationSyntaxSnapshot | undefined;
  #presentationSyntaxView: readonly SyntaxSpan[] | undefined;
  #foldableRegions: readonly FoldableRegion[] = Object.freeze([]);
  #foldableRegionLines: readonly { readonly from: number; readonly to: number }[] = Object.freeze([]);
  #foldableByKey: ReadonlyMap<string, FoldableRegion> = new Map();
  #foldableByLine: ReadonlyMap<number, FoldableRegion> = new Map();
  #collapsedFoldKeys: ReadonlySet<string> = new Set();
  #collapsedRegionLines: readonly { readonly from: number; readonly to: number }[] = Object.freeze([]);
  #collapsedRoots: readonly CollapsedFoldNode[] = Object.freeze([]);
  #reconciliationSourceRevision: number | undefined;
  #reconciliationTargetRevision: number | undefined;
  #invalidatedFoldKeys: ReadonlySet<string> = new Set();
  #parserRuns = 0;
  #lspRequests = 0;
  #assistanceRequests = 0;
  #disposed = false;
  #presentation: CodeEditorControllerPresentation;
  #manualCompletion: CodeEditorCompletionPresentation | undefined;
  #overlay: CodeEditorOverlayPresentation | undefined;
  #diagnosticIndex = -1;
  #lastProtocolSelectionHead: number;
  readonly #listeners = new Set<(event: CodeEditorControllerEvent) => void>();
  readonly #pendingDocumentEvents: Extract<CodeEditorControllerEvent, { readonly kind: 'document' }>[] = [];
  #pendingPresentationEvent: Extract<CodeEditorControllerEvent, { readonly kind: 'presentation' }> | undefined;
  #notificationScheduled = false;
  #pendingRecipients: readonly ((event: CodeEditorControllerEvent) => void)[] = Object.freeze([]);
  #notificationGeneration = 0;
  readonly #lspStateSubscription: CodeEditorDisposable | undefined;
  readonly #lspMutationBinding: CodeEditorDisposable | undefined;
  readonly #pendingHostOperations = new Map<number, () => void>();
  #nextHostOperationId = 1;

  public constructor(options: CreateCodeEditorControllerOptions) {
    this.document = options.document;
    this.#host = options.host ?? (async () => false);
    this.#hostEffectTimeoutMs = hostEffectTimeout(options.hostEffectTimeoutMs);
    this.#lsp = options.lsp;
    if (this.#lsp !== undefined && this.#lsp.document !== this.document) {
      throw new TypeError('The language-service coordinator belongs to another document.');
    }
    this.#languageResult = undefined;
    this.#presentationSyntax = undefined;
    this.#presentationSyntaxView = undefined;
    presentationSyntaxReaders.set(this, () => this.#readPresentationSyntaxForProjection());
    this.#lastProtocolSelectionHead = Number(this.document.selection.head);
    const inheritedDocumentBytes = this.document.maximumDocumentBytes;
    this.limits = resolveCodeEditorLimits(options.limits);
    this.document.configureSafetyLimits({
      maxDocumentBytes: this.limits.documentBytes,
      maxDocumentLines: this.limits.documentLines,
      maxHistoryEntries: this.limits.historyEntries,
      maxHistoryBytes: this.limits.historyBytes,
      maxEditsPerTransaction: this.limits.editsPerTransaction,
      maxReplacementBytes: this.limits.replacementBytes,
    });
    this.#lsp?.configureLimits({
      completionItems: this.limits.completionItems,
      diagnostics: this.limits.diagnostics,
      edits: this.limits.editsPerTransaction,
      replacementCharacters: this.limits.replacementBytes,
      contentCharacters: Math.min(this.limits.protocolMessageBytes, 65_536),
    });
    this.degradation = createDegradationState({
      onChange: () => this.#degradationChanged(),
    });
    this.observations = createObservabilityChannel(options.observability);
    this.#lifecycle = new CodeEditorDocumentLifecycle({
      document: this.document,
      lsp: this.#lsp,
      maximumDocumentBytes: Math.min(this.limits.documentBytes, inheritedDocumentBytes),
      host: (effect) => this.#invokeHost(effect),
      reload: (text) => this.#reloadExternalText(text),
      hostFailed: () => this.#recordHostFailure(),
    });
    this.#presentation = projectCodeEditorControllerPresentation(this.#lsp?.state);
    if (this.#lsp !== undefined) this.#synchronizeLanguageServiceDegradation(this.#lsp.state);
    let mutationBinding: CodeEditorDisposable | undefined;
    let stateSubscription: CodeEditorDisposable | undefined;
    try {
      mutationBinding = this.#lsp?.bindMutationSink({
        document: this.document,
        apply: (input) => this.applyMutation(input),
      });
      stateSubscription = this.#lsp?.subscribeState((state) => this.#receiveLspState(state));
      if (options.languageResult !== undefined) this.setLanguageResult(options.languageResult);
    } catch (error) {
      stateSubscription?.dispose();
      mutationBinding?.dispose();
      throw error;
    }
    this.#lspMutationBinding = mutationBinding;
    this.#lspStateSubscription = stateSubscription;
  }

  /** Returns a current immutable observability snapshot. */
  public get metrics(): CodeEditorControllerMetrics {
    return Object.freeze({
      parserRuns: this.#parserRuns,
      lspRequests: this.#lspRequests,
      assistanceRequests: this.#assistanceRequests,
    });
  }

  /** Returns the immutable assistance and service snapshot consumed by terminal views. */
  public get presentation(): CodeEditorControllerPresentation {
    return this.#presentation;
  }

  /**
   * Subscribes to coalesced presentation and accepted-document changes.
   *
   * Notifications normally run in a microtask. Accepted mutations retain their order, while a
   * presentation update in the same logical operation is folded into the final mutation event.
   * A hostile synchronous burst is drained at a fixed ceiling instead of growing without bound.
   *
   * @param listener - Callback invoked for each accepted mutation and coalesced presentation update.
   * @returns An idempotent handle that stops future callbacks.
   *
   * @throws {RangeError} When the bounded listener capacity has been reached.
   *
   * @example
   * ```ts
   * const subscription = controller.subscribe(() => render());
   * subscription.dispose();
   * ```
   */
  public subscribe(listener: (event: CodeEditorControllerEvent) => void): CodeEditorDisposable {
    if (typeof listener !== 'function') throw new TypeError('The controller listener must be a function.');
    if (this.#listeners.size >= 16) throw new RangeError('The controller listener limit was reached.');
    this.#listeners.add(listener);
    let active = true;
    return Object.freeze({
      dispose: () => {
        if (!active) return;
        active = false;
        this.#listeners.delete(listener);
      },
    });
  }

  /** Returns current content-free state for status and accessibility adapters. */
  public get publicState(): CodeEditorControllerPublicState {
    const position = offsetToPosition(this.document.snapshot, Number(this.document.selection.head));
    return Object.freeze({
      commandAvailability: Object.freeze({
        edit: !this.document.readOnly,
        search: true,
        fold: true,
        assist: true,
        hover: this.#lsp?.commandAvailability.hover ?? false,
        symbols: this.#lsp?.commandAvailability.documentSymbols ?? false,
        navigate: true,
        format: !this.document.readOnly,
        save: true,
        close: true,
      }),
      language: this.document.languageId,
      serviceState: this.#lsp?.serviceState ?? 'plain',
      line: Number(position.line) + 1,
      visualColumn: Number(position.character) + 1,
      selectionSize: Math.abs(Number(this.document.selection.head) - Number(this.document.selection.anchor)),
      modified: this.document.modified,
      readOnly: this.document.readOnly,
      degradation: this.degradation.snapshot(),
    });
  }

  /** Returns content-free counters for controller-owned retained resources. */
  public get retainedState(): {
    readonly historyBytes: number;
    readonly folds: number;
    readonly diagnostics: number;
    readonly completions: number;
    readonly symbols: number;
    readonly requests: number;
    readonly telemetryEvents: number;
  } {
    const protocol = this.#lsp?.retainedState;
    return Object.freeze({
      historyBytes: this.document.retainedHistoryBytes,
      folds: this.folds.length,
      diagnostics: protocol?.diagnostics ?? 0,
      completions: protocol?.completions ?? 0,
      symbols: protocol?.symbols ?? 0,
      requests: protocol?.pendingRequests ?? 0,
      telemetryEvents: this.observations.snapshot().retainedEvents.length,
    });
  }

  /** Current validated local syntax/structure result, if available. */
  public get languageResult(): LocalLanguageResult | undefined {
    const result = this.#languageResult;
    if (result === undefined) return undefined;
    const identity = this.document.identity;
    return result.identity.lineage === identity.lineage &&
      Number(result.identity.revision) === Number(identity.revision)
      ? result
      : undefined;
  }

  /**
   * Returns the revision-current syntax spans used for presentation.
   *
   * The controller rebases unaffected spans across accepted edits while exact analysis is stale and
   * replaces them when fresh exact results arrive. Spans are never used as scheduler parser input;
   * exact data remains available through `languageResult`. Stale lineage/revision snapshots and
   * cleared or disposed state return an empty frozen list.
   *
   * @returns Frozen sorted non-overlapping syntax spans for the current document revision.
   *
   * @example
   * ```ts
   * const syntaxSpans = controller.presentationSyntax;
   * ```
   */
  public get presentationSyntax(): readonly SyntaxSpan[] {
    const snapshot = this.#presentationSnapshot();
    if (snapshot === undefined) return EMPTY_PRESENTATION_SYNTAX;
    this.#presentationSyntaxView ??= freezeSyntaxSpans(snapshot.spans);
    return this.#presentationSyntaxView;
  }

  /** Current validated multi-line structural regions, expressed as inclusive logical lines. */
  public get foldableRegions(): readonly { readonly from: number; readonly to: number }[] {
    return this.languageResult === undefined ? Object.freeze([]) : this.#foldableRegionLines;
  }

  /**
   * Current collapsed structural regions.
   *
   * Stale language results never hide source: when the document revision advances, this getter
   * returns an empty list until matching fresh analysis is installed.
   */
  public get folds(): readonly { readonly from: number; readonly to: number }[] {
    if (this.languageResult === undefined) return Object.freeze([]);
    return this.#collapsedRegionLines;
  }

  /**
   * Compatibility assignment for the original writable fold collection.
   *
   * Only ranges that exactly match current parser-validated structures are accepted. New code
   * should use the explicit fold commands so selection relocation and intent remain clear.
   */
  public set folds(regions: readonly { readonly from: number; readonly to: number }[]) {
    if (!Array.isArray(regions) || this.languageResult === undefined) return;
    const keys = new Set<string>();
    for (const value of regions.slice(0, this.limits.folds)) {
      const region = this.#foldableByLine.get(value.from);
      if (
        region !== undefined &&
        Number.isSafeInteger(value.from) &&
        Number.isSafeInteger(value.to) &&
        region.to === value.to
      )
        keys.add(region.key);
    }
    this.#relocateSelectionForCollapse(
      [...keys].flatMap((key) => {
        const region = this.#foldableByKey.get(key);
        return region === undefined ? [] : [region];
      }),
    );
    this.#collapsedFoldKeys = keys;
    this.#refreshCollapsedRegionLines();
  }

  /**
   * Replaces local exact analysis and revision-current syntax presentation when it matches the
   * active document identity.
   *
   * Exact folds and brackets are installed only for the current revision. Syntax is validated
   * before installation; malformed results, stale revisions, and foreign lineages are ignored
   * without replacing existing presentation. A degraded exact result keeps same-adapter
   * provisional syntax while clearing unrelated adapter spans. Passing `undefined` clears both
   * exact and presentation state.
   *
   * Fold ranges are treated as hostile adapter output even though the TypeScript contract is
   * typed. Invalid, crossing, duplicate, single-line, and over-limit ranges are removed before any
   * presentation consumer can hide source.
   *
   * @param result - Exact local language result to install, or `undefined` to clear language state.
   */
  public setLanguageResult(result: LocalLanguageResult | undefined): void {
    if (this.#disposed) return;
    if (result === undefined) {
      this.#clearLanguageResultState();
      this.#parserRuns += 1;
      this.degradation.recover('parser');
      this.#queuePresentationEvent();
      return;
    }
    const identity = this.document.identity;
    if (
      result.identity.lineage !== identity.lineage ||
      Number(result.identity.revision) !== Number(identity.revision)
    ) {
      return;
    }
    if (result.state !== 'ready' && result.state !== 'degraded') return;
    const syntax = validateSyntaxSpans(result.syntax, this.document.snapshot.length, this.limits.decorations);
    if (syntax === undefined) return;
    const regions = validateFoldableRegions(this.document, result.folds, this.limits.folds, result.adapterId);
    const priorRevision = Number(this.#languageResult?.identity.revision ?? result.identity.revision);
    const incomingRevision = Number(result.identity.revision);
    const canPreserve =
      priorRevision === incomingRevision ||
      (this.#reconciliationSourceRevision === priorRevision && this.#reconciliationTargetRevision === incomingRevision);
    const survivingKeys = new Set(
      regions
        .filter(
          (region) =>
            canPreserve && this.#collapsedFoldKeys.has(region.key) && !this.#invalidatedFoldKeys.has(region.key),
        )
        .map((region) => region.key),
    );
    this.#foldableRegions = regions;
    this.#foldableRegionLines = Object.freeze(regions.map(({ from, to }) => Object.freeze({ from, to })));
    this.#foldableByKey = new Map(regions.map((region) => [region.key, region]));
    this.#foldableByLine = new Map(regions.map((region) => [region.from, region]));
    this.#collapsedFoldKeys = survivingKeys;
    this.#refreshCollapsedRegionLines();
    this.#languageResult = Object.freeze({
      ...result,
      syntax,
      folds: Object.freeze(regions.map((region) => Object.freeze({ from: region.sourceFrom, to: region.sourceTo }))),
    });
    if (result.state === 'ready') {
      this.#presentationSyntax = {
        lineage: identity.lineage,
        revision: incomingRevision,
        adapterId: result.adapterId,
        spans: createMutableSyntaxSpans(syntax),
      };
      this.#presentationSyntaxView = undefined;
    } else {
      const snapshot = this.#presentationSyntax;
      if (
        snapshot !== undefined &&
        (snapshot.lineage !== identity.lineage ||
          snapshot.revision !== incomingRevision ||
          snapshot.adapterId !== result.adapterId)
      ) {
        this.#clearPresentationSyntax();
      }
    }
    this.#reconciliationSourceRevision = undefined;
    this.#reconciliationTargetRevision = undefined;
    this.#invalidatedFoldKeys = new Set();
    this.#parserRuns += 1;
    if (result.state === 'degraded') {
      this.degradation.fail('parser');
      this.observations.record({ kind: 'degradation', degradedTransitions: 1 });
    } else {
      this.degradation.recover('parser');
    }
    this.#queuePresentationEvent();
  }

  /** Maps sanitized LSP diagnostics into document-offset presentation spans. */
  public get diagnostics(): readonly {
    readonly from: number;
    readonly to: number;
    readonly severity: 'error' | 'warning' | 'information' | 'hint';
  }[] {
    const result: { from: number; to: number; severity: 'error' | 'warning' | 'information' | 'hint' }[] = [];
    for (const diagnostic of this.#lsp?.presentation.diagnostics.items ?? []) {
      try {
        result.push({
          from: Number(positionToOffset(this.document.snapshot, diagnostic.range.start)),
          to: Number(positionToOffset(this.document.snapshot, diagnostic.range.end)),
          severity: diagnostic.severity,
        });
      } catch {
        // A stale presentation is omitted instead of contaminating current geometry.
      }
    }
    return Object.freeze(result);
  }

  /** Maps current snippet placeholders into document-offset presentation spans. */
  public get snippets(): readonly { readonly from: number; readonly to: number; readonly active: boolean }[] {
    const snippet = this.#lsp?.snippet;
    if (snippet === undefined) return Object.freeze([]);
    return Object.freeze(
      [...snippet.ranges].map(([number, range]) =>
        Object.freeze({ from: range[0], to: range[1], active: number === snippet.activePlaceholder }),
      ),
    );
  }

  /** Applies one text replacement at the current selection. */
  public replaceSelection(text: string): boolean {
    if (this.#disposed || utf8ByteLength(text) > this.limits.replacementBytes) return false;
    const from = Math.min(Number(this.document.selection.anchor), Number(this.document.selection.head));
    const to = Math.max(Number(this.document.selection.anchor), Number(this.document.selection.head));
    return this.applyDocumentEdits([{ range: { from, to }, text }], {
      anchor: from + text.length,
      head: from + text.length,
    });
  }

  /**
   * Applies one origin-aware transaction and publishes exactly one accepted document event.
   *
   * Rejected, stale, overlapping, read-only, and over-limit requests remain semantically inert and
   * do not notify parsers, protocol synchronization, or terminal views.
   *
   * @param input - Untrusted mutation request to snapshot, validate, and apply atomically.
   * @returns The accepted result or a typed reason for an inert rejection.
   *
   * @example
   * ```ts
   * controller.applyMutation({
   *   edits: [{ range: { from: 0, to: 0 }, text: 'const ' }],
   *   origin: 'external',
   * });
   * ```
   */
  public applyMutation(input: CodeEditorMutationInput): DocumentMutationResult {
    if (this.#disposed) {
      return Object.freeze({ accepted: false, reason: 'invalid-edit' });
    }
    const normalized = snapshotCodeEditorMutationInput(input, this.limits.editsPerTransaction);
    if (normalized === undefined) return Object.freeze({ accepted: false, reason: 'invalid-edit' });
    const before = copyIdentity(this.document.identity);
    const touched = this.#touchedFoldKeys(normalized.edits);
    let result: DocumentMutationResult;
    try {
      result = this.document.apply(
        this.document.createTransaction({
          ...(normalized.base === undefined ? {} : { base: normalized.base }),
          edits: normalized.edits,
          ...(normalized.selection === undefined ? {} : { selection: normalized.selection }),
          origin: normalized.origin,
        }),
      );
    } catch {
      return Object.freeze({ accepted: false, reason: 'invalid-edit' });
    }
    if (!result.accepted) return result;
    this.#rebasePresentationSyntax(before, normalized.edits);
    this.#languageResult = undefined;
    if (this.#reconciliationTargetRevision !== undefined) {
      this.#invalidatedFoldKeys = new Set(this.#collapsedFoldKeys);
    } else {
      this.#reconciliationSourceRevision = Number(before.revision);
      this.#invalidatedFoldKeys = touched;
    }
    this.#reconciliationTargetRevision = Number(this.document.identity.revision);
    const mutation = Object.freeze({
      origin: normalized.origin,
      before,
      after: copyIdentity(this.document.identity),
    });
    this.#manualCompletion = undefined;
    this.#overlay = undefined;
    this.#diagnosticIndex = -1;
    if (this.#lsp === undefined) this.#refreshPresentation(undefined);
    else this.#lsp.documentChanged();
    this.#queueEvent(Object.freeze({ kind: 'document', presentation: this.#presentation, mutation }));
    void this.#lsp?.synchronize().catch(() => {
      this.degradation.fail('languageService');
      this.observations.record({ kind: 'degradation', degradedTransitions: 1 });
    });
    return result;
  }

  /**
   * Applies a validated editor transaction while recording which collapsed structures it touches.
   *
   * This shared mutation boundary lets fresh parser analysis preserve a fold after one unrelated
   * edit while conservatively expanding touched or ambiguously shifted structures.
   *
   * @param edits - Replacement list to apply as one typing transaction.
   * @param selection - Selection installed after successful application.
   * @returns `true` only when the complete transaction is accepted.
   */
  public applyDocumentEdits(edits: readonly DocumentEditInput[], selection: DocumentSelectionInput): boolean {
    return this.applyMutation({ edits, selection, origin: 'typing' }).accepted;
  }

  /** Sends a bounded, typed editor action to the embedding host. */
  public async hostAction(kind: 'navigate' | 'save' | 'close'): Promise<boolean> {
    if (this.#disposed) return false;
    if (kind === 'save') return this.save();
    if (kind === 'close') return this.requestClose();
    const originUri = this.document.uri ?? 'untitled:///document';
    const common = {
      originUri,
      originRevision: Number(this.document.identity.revision),
      sessionGeneration: 0,
    };
    if (this.#lsp !== undefined) {
      this.#lspRequests += 1;
      this.#lsp.requestDefinition(toProtocolPosition(this.document));
    }
    return this.#invokeHost({
      kind,
      ...common,
      targetUri: originUri,
      range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
      focus: true,
    });
  }

  /** Saves one exact current revision through the host-owned persistence boundary. */
  public save(): Promise<boolean> {
    if (this.#disposed) return Promise.resolve(false);
    return this.#lifecycle.save();
  }

  /** Requests host confirmation to close the current clean or modified document. */
  public requestClose(): Promise<boolean> {
    if (this.#disposed) return Promise.resolve(false);
    return this.#lifecycle.requestClose();
  }

  /** Resolves an already-detected external change using one explicit host decision. */
  public resolveExternalChange(input: CodeEditorExternalChangeInput): Promise<CodeEditorExternalChangeResult> {
    if (this.#disposed) return Promise.resolve('rejected');
    return this.#lifecycle.resolveExternalChange(input);
  }

  /** Requests completion through the optional document-scoped LSP coordinator. */
  public requestAssistance(): void {
    if (this.#disposed) return;
    this.#assistanceRequests += 1;
    if (this.#lsp !== undefined) {
      this.#lspRequests += 1;
      this.#lsp.requestCompletion(toProtocolPosition(this.document));
    }
  }

  /**
   * Requests completion or signature help after one accepted trigger-character insertion.
   *
   * Call this only after the document has accepted the typed character. The coordinator orders
   * the request behind the corresponding document synchronization.
   *
   * @param character - The single inserted character to compare with negotiated trigger sets.
   *
   * @example
   * ```ts
   * if (editor.insertText('.')) controller.triggerAssistance('.');
   * ```
   */
  public triggerAssistance(character: string): void {
    if (this.#disposed || this.#lsp === undefined || typeof character !== 'string') return;
    const position = toProtocolPosition(this.document);
    const completion = this.#lsp.triggerCompletion(character, position);
    const signature = this.#lsp.triggerSignature(character, position);
    if (completion.requestId !== 0) this.#lspRequests += 1;
    if (signature.requestId !== 0) this.#lspRequests += 1;
  }

  /**
   * Requests hover information for the current caret through the optional language service.
   *
   * @example
   * ```ts
   * controller.requestHover();
   * ```
   */
  public requestHover(): void {
    if (this.#disposed || this.#lsp === undefined || !this.#lsp.commandAvailability.hover) return;
    this.#lspRequests += 1;
    this.#lsp.requestHover(toProtocolPosition(this.document), {
      width: this.limits.popupWidth,
      height: this.limits.popupHeight,
    });
  }

  /**
   * Requests a bounded document-symbol chooser through the optional language service.
   *
   * @example
   * ```ts
   * controller.requestDocumentSymbols();
   * ```
   */
  public requestDocumentSymbols(): void {
    if (this.#disposed || this.#lsp === undefined || !this.#lsp.commandAvailability.documentSymbols) return;
    this.#lspRequests += 1;
    this.#lsp.requestDocumentSymbols();
  }

  /**
   * Requests definition navigation at the current caret.
   *
   * @returns `true` when a language-service request was issued.
   *
   * @example
   * ```ts
   * if (!controller.requestDefinition()) await controller.hostAction('navigate');
   * ```
   */
  public requestDefinition(): boolean {
    if (this.#disposed || this.#lsp === undefined || !this.#lsp.commandAvailability.definition) return false;
    this.#lspRequests += 1;
    this.#lsp.requestDefinition(toProtocolPosition(this.document));
    return true;
  }

  /**
   * Opens one bounded manual completion list in the controller-owned assistance model.
   *
   * @param items - Host candidates to sanitize, detach, and retain within configured limits.
   * @returns `true` when the list is safe, including a safe empty list.
   *
   * @example
   * ```ts
   * controller.openCompletion([{ label: 'console', insertText: 'console' }]);
   * ```
   */
  public openCompletion(items: readonly CodeEditorCompletionItem[]): boolean {
    if (this.#disposed) return false;
    const normalized = normalizeCodeEditorCompletionItems(
      items,
      this.limits.completionItems,
      this.limits.popupWidth,
      this.document.text.length,
    );
    if (normalized === undefined) return false;
    this.#manualCompletion = Object.freeze({
      source: 'manual',
      items: normalized,
      selected: 0,
      lineage: this.document.identity.lineage,
      revision: Number(this.document.identity.revision),
    });
    this.#refreshPresentation(this.#lsp?.state);
    return true;
  }

  /** Dismisses completion and other transient assistance without changing the document. */
  public dismissAssistance(): void {
    if (this.#disposed) return;
    if (this.#manualCompletion !== undefined) {
      this.#manualCompletion = undefined;
      this.#refreshPresentation(this.#lsp?.state);
      return;
    }
    if (this.#lsp?.presentation.completion !== undefined) {
      this.#lsp.handleKey({ key: 'Escape' });
    }
  }

  /**
   * Routes assistance navigation before editor commands and text insertion.
   *
   * Manual and protocol completion share selection, acceptance, dismissal, and stale-revision
   * behavior even though the coordinator retains protocol-specific edit validation.
   *
   * @param key - Canonical terminal key routed by the active editor.
   * @returns The interaction owner that consumed the key, or `unhandled`.
   */
  public routeAssistanceKey(key: {
    readonly key: string;
    readonly text?: string;
    readonly shift?: boolean;
  }): 'completion' | 'snippet' | 'dismissal' | 'editor' | 'unhandled' {
    const completion = this.#manualCompletion;
    if (completion === undefined && this.#lsp?.presentation.completion !== undefined) {
      return this.#lsp.handleKey(key);
    }
    if (completion === undefined && this.#overlay !== undefined) return this.#routeOverlayKey(key);
    if (completion === undefined) return this.#lsp?.handleKey(key) ?? 'unhandled';
    if (key.key === 'Escape') {
      this.dismissAssistance();
      return 'completion';
    }
    if (key.key === 'ArrowDown' || key.key === 'PageDown' || key.key === 'ArrowUp' || key.key === 'PageUp') {
      const delta = key.key === 'ArrowDown' ? 1 : key.key === 'PageDown' ? 5 : key.key === 'ArrowUp' ? -1 : -5;
      this.#manualCompletion = Object.freeze({
        ...completion,
        selected: Math.max(0, Math.min(completion.items.length - 1, completion.selected + delta)),
      });
      this.#refreshPresentation(this.#lsp?.state);
      return 'completion';
    }
    if (key.key === 'Enter' || key.key === 'Tab') {
      this.#acceptManualCompletion(completion);
      return 'completion';
    }
    return 'unhandled';
  }

  /**
   * Requests range formatting for a selection, or whole-document formatting without one.
   *
   * Read-only documents and unavailable coordinators are left unchanged.
   *
   * @example
   * ```ts
   * controller.requestFormatting();
   * ```
   */
  public requestFormatting(): void {
    if (this.#disposed || this.document.readOnly) return;
    if (this.#lsp !== undefined) {
      this.#lspRequests += 1;
      const selection = this.document.selection;
      const from = Math.min(Number(selection.anchor), Number(selection.head));
      const to = Math.max(Number(selection.anchor), Number(selection.head));
      if (from !== to && this.#lsp.commandAvailability.rangeFormatting) {
        this.#lsp.formatRange({
          start: toProtocolPositionAt(this.document, from),
          end: toProtocolPositionAt(this.document, to),
        });
      } else if (from === to && this.#lsp.commandAvailability.documentFormatting) {
        this.#lsp.formatDocument();
      }
    }
  }

  /**
   * Dismisses caret-context overlays after a local selection or caret change.
   *
   * @example
   * ```ts
   * document.setSelection({ anchor: 4, head: 4 });
   * controller.caretChanged();
   * ```
   */
  public caretChanged(): void {
    if (this.#disposed) return;
    this.#overlay = undefined;
    this.#diagnosticIndex = -1;
    if (this.#lsp === undefined) this.#refreshPresentation(undefined);
    else this.#lsp.caretChanged();
  }

  /**
   * Moves to the next or previous diagnostic and opens its sanitized detail row.
   *
   * @param direction - `1` selects the next diagnostic; `-1` selects the previous one.
   * @returns `true` when a diagnostic was available.
   *
   * @example
   * ```ts
   * controller.navigateDiagnostic(1);
   * ```
   */
  public navigateDiagnostic(direction: -1 | 1): boolean {
    const diagnostics = this.#lsp?.presentation.diagnostics.items ?? [];
    if (this.#disposed || diagnostics.length === 0) return false;
    this.#diagnosticIndex =
      this.#diagnosticIndex < 0
        ? direction > 0
          ? 0
          : diagnostics.length - 1
        : (this.#diagnosticIndex + direction + diagnostics.length) % diagnostics.length;
    const diagnostic = diagnostics[this.#diagnosticIndex];
    if (diagnostic === undefined) return false;
    const from = Number(positionToOffset(this.document.snapshot, diagnostic.range.start));
    this.revealOffset(from);
    this.document.setSelection({ anchor: from, head: from });
    this.#overlay = createDiagnosticOverlay(diagnostic.severity, diagnostic.message, this.limits.popupWidth);
    this.#refreshPresentation(this.#lsp?.state);
    return true;
  }

  /**
   * Returns to the latest bounded same-document navigation origin.
   *
   * @returns `true` when a previous location was restored.
   *
   * @example
   * ```ts
   * if (controller.navigateBack()) {
   *   // The document caret now points at the previous local location.
   * }
   * ```
   */
  public navigateBack(): boolean {
    if (this.#disposed) return false;
    const moved = this.#lsp?.navigateBack() ?? false;
    if (moved) this.#refreshPresentation(this.#lsp?.state);
    return moved;
  }

  /** Collapses the structural region starting at the active line, when one exists. */
  public fold(): void {
    if (this.#disposed) return;
    const line = Number(offsetToPosition(this.document.snapshot, Number(this.document.selection.head)).line);
    this.foldLine(line);
  }

  /** Expands the collapsed structural region starting at the active line. */
  public unfold(): void {
    if (this.#disposed) return;
    const line = Number(offsetToPosition(this.document.snapshot, Number(this.document.selection.head)).line);
    this.unfoldLine(line);
  }

  /** Collapses every currently validated structural region. */
  public foldAll(): void {
    if (this.#disposed || this.languageResult === undefined) return;
    this.#relocateSelectionForCollapse(this.#foldableRegions);
    this.#collapsedFoldKeys = new Set(this.#foldableRegions.map((region) => region.key));
    this.#refreshCollapsedRegionLines();
  }

  /** Expands every collapsed structural region. */
  public unfoldAll(): void {
    if (this.#disposed) return;
    this.#collapsedFoldKeys = new Set();
    this.#collapsedRegionLines = Object.freeze([]);
    this.#collapsedRoots = Object.freeze([]);
  }

  /** Toggles the structural region at the active line. */
  public toggleFold(): void {
    if (this.#disposed) return;
    const line = Number(offsetToPosition(this.document.snapshot, Number(this.document.selection.head)).line);
    this.toggleFoldLine(line);
  }

  /** Collapses a validated structural region by its logical header line. */
  public foldLine(line: number): void {
    const region = this.#foldableByLine.get(line);
    if (region === undefined || this.languageResult === undefined || this.#collapsedFoldKeys.has(region.key)) return;
    this.#relocateSelectionForCollapse([region]);
    this.#collapsedFoldKeys = new Set([...this.#collapsedFoldKeys, region.key]);
    this.#refreshCollapsedRegionLines();
  }

  /** Expands a collapsed structural region by its logical header line. */
  public unfoldLine(line: number): void {
    const region = this.#foldableByLine.get(line);
    if (region === undefined || !this.#collapsedFoldKeys.has(region.key)) return;
    const next = new Set(this.#collapsedFoldKeys);
    next.delete(region.key);
    this.#collapsedFoldKeys = next;
    this.#refreshCollapsedRegionLines();
  }

  /** Toggles a structural region by its logical header line. */
  public toggleFoldLine(line: number): void {
    const region = this.#foldableByLine.get(line);
    if (region === undefined) return;
    if (this.#collapsedFoldKeys.has(region.key)) this.unfoldLine(line);
    else this.foldLine(line);
  }

  /**
   * Expands a collapsed structure when an editor action targets one of its hidden lines.
   *
   * @returns `true` when a fold was expanded.
   */
  public revealOffset(offset: number): boolean {
    const snapshot = this.document.snapshot;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > snapshot.length) return false;
    // Document-end navigation is common and already has an exact terminal line. Avoid asking the
    // text index to rediscover that line in very large documents before the fold index is queried.
    const line = offset === snapshot.length ? snapshot.lineCount - 1 : Number(offsetToPosition(snapshot, offset).line);
    const headers = collapsedHeadersContaining(this.#collapsedRoots, line);
    if (headers.length === 0) return false;
    const next = new Set(this.#collapsedFoldKeys);
    for (const header of headers) {
      const region = this.#foldableByLine.get(header);
      if (region !== undefined) next.delete(region.key);
    }
    this.#collapsedFoldKeys = next;
    this.#refreshCollapsedRegionLines();
    return true;
  }

  #acceptManualCompletion(completion: CodeEditorCompletionPresentation): void {
    const item = completion.items[completion.selected];
    const identity = this.document.identity;
    this.#manualCompletion = undefined;
    if (
      item === undefined ||
      completion.lineage !== identity.lineage ||
      completion.revision !== Number(identity.revision)
    ) {
      this.#refreshPresentation(this.#lsp?.state);
      return;
    }
    const selection = this.document.selection;
    const defaultRange = codeEditorCompletionWordRange(this.document.text, Number(selection.head));
    const from = item.from ?? defaultRange.from;
    const to = item.to ?? defaultRange.to;
    const text = item.insertText ?? item.label;
    this.applyMutation({
      base: identity,
      edits: [{ range: { from, to }, text }],
      selection: { anchor: from + text.length, head: from + text.length },
      origin: 'completion',
    });
    this.#refreshPresentation(this.#lsp?.state);
  }

  #receiveLspState(state: CodeEditorLspStateSnapshot): void {
    if (this.#disposed) return;
    this.#synchronizeLanguageServiceDegradation(state);
    const selectionHead = Number(this.document.selection.head);
    if (selectionHead !== this.#lastProtocolSelectionHead) {
      this.#lastProtocolSelectionHead = selectionHead;
      this.revealOffset(selectionHead);
    }
    if (state.presentation.completion !== undefined) this.#manualCompletion = undefined;
    if (this.#overlay?.kind === 'diagnostic') {
      this.#overlay = undefined;
      this.#diagnosticIndex = -1;
    }
    this.#refreshPresentation(state);
  }

  /** Mirrors coordinator lifecycle into the shared accessible degradation vocabulary. */
  #synchronizeLanguageServiceDegradation(state: CodeEditorLspStateSnapshot): void {
    if (state.serviceState === 'ready') {
      this.degradation.recover('languageService');
      return;
    }
    if (state.serviceState === 'connecting') {
      this.degradation.pending('languageService', { reason: 'operation' });
      return;
    }
    if (state.serviceState === 'degraded') {
      this.degradation.fail('languageService');
      return;
    }
    this.degradation.suspend('languageService', { reason: 'unavailable' });
  }

  #refreshPresentation(state: CodeEditorLspStateSnapshot | undefined): void {
    this.#synchronizeOverlay(state);
    this.#presentation = projectCodeEditorControllerPresentation(state, this.#manualCompletion, this.#overlay);
    this.#queuePresentationEvent();
  }

  #queuePresentationEvent(): void {
    this.#queueEvent(Object.freeze({ kind: 'presentation', presentation: this.#presentation }));
  }

  #presentationSnapshot(): PresentationSyntaxSnapshot | undefined {
    const snapshot = this.#presentationSyntax;
    if (snapshot === undefined) return undefined;
    const identity = this.document.identity;
    if (snapshot.lineage !== identity.lineage || snapshot.revision !== Number(identity.revision)) {
      this.#clearPresentationSyntax();
      return undefined;
    }
    return snapshot;
  }

  #readPresentationSyntaxForProjection(): readonly SyntaxSpan[] {
    return this.#presentationSnapshot()?.spans ?? EMPTY_PRESENTATION_SYNTAX;
  }

  #clearPresentationSyntax(): void {
    this.#presentationSyntax = undefined;
    this.#presentationSyntaxView = undefined;
  }

  #clearLanguageResultState(): void {
    this.#languageResult = undefined;
    this.#clearPresentationSyntax();
    this.#foldableRegions = Object.freeze([]);
    this.#foldableRegionLines = Object.freeze([]);
    this.#foldableByKey = new Map();
    this.#foldableByLine = new Map();
    this.#collapsedFoldKeys = new Set();
    this.#collapsedRegionLines = Object.freeze([]);
    this.#collapsedRoots = Object.freeze([]);
    this.#reconciliationSourceRevision = undefined;
    this.#reconciliationTargetRevision = undefined;
    this.#invalidatedFoldKeys = new Set();
  }

  #rebasePresentationSyntax(before: DocumentIdentity, edits: readonly DocumentEditInput[]): void {
    const snapshot = this.#presentationSyntax;
    if (snapshot === undefined) return;
    if (snapshot.lineage !== before.lineage || snapshot.revision !== Number(before.revision)) {
      this.#clearPresentationSyntax();
      return;
    }
    const spans = rebaseMutableSyntaxSpans(
      snapshot.spans,
      orderedSyntaxEdits(edits),
      this.document.snapshot.length,
      this.limits.decorations,
    );
    if (spans === undefined) {
      this.#clearPresentationSyntax();
      return;
    }
    snapshot.revision = Number(this.document.identity.revision);
    this.#presentationSyntaxView = undefined;
  }

  #synchronizeOverlay(state: CodeEditorLspStateSnapshot | undefined): void {
    this.#overlay = synchronizeCodeEditorOverlay(state, this.#overlay, this.limits);
  }

  #routeOverlayKey(key: { readonly key: string; readonly shift?: boolean }): 'completion' | 'dismissal' | 'unhandled' {
    const result = routeCodeEditorOverlayKey(this.#overlay, key);
    this.#overlay = result.overlay;
    if (result.action?.kind === 'choose-navigation') {
      void this.#lsp?.chooseNavigationTarget(result.action.index);
    } else if (result.action?.kind === 'choose-symbol') {
      this.#lsp?.chooseDocumentSymbol(result.action.index);
    }
    if (result.action !== undefined) {
      this.#lsp?.dismissTransientAssistance();
    } else if (result.owner === 'completion') {
      this.#refreshPresentation(this.#lsp?.state);
    }
    return result.owner;
  }

  #queueEvent(event: CodeEditorControllerEvent): void {
    if (this.#disposed) return;
    if (event.kind === 'document') {
      if (this.#pendingDocumentEvents.length >= 4_096) this.#flushEvents();
      this.#pendingPresentationEvent = undefined;
      this.#pendingDocumentEvents.push(event);
    } else if (this.#pendingDocumentEvents.length > 0) {
      const lastIndex = this.#pendingDocumentEvents.length - 1;
      const last = this.#pendingDocumentEvents[lastIndex];
      if (last !== undefined) {
        this.#pendingDocumentEvents[lastIndex] = Object.freeze({ ...last, presentation: event.presentation });
      }
    } else {
      this.#pendingPresentationEvent = event;
    }
    if (this.#notificationScheduled) return;
    this.#notificationScheduled = true;
    this.#pendingRecipients = Object.freeze([...this.#listeners]);
    const generation = ++this.#notificationGeneration;
    queueMicrotask(() => {
      if (this.#disposed || generation !== this.#notificationGeneration) return;
      this.#flushEvents();
    });
  }

  #flushEvents(): void {
    if (this.#disposed) return;
    const events: readonly CodeEditorControllerEvent[] =
      this.#pendingDocumentEvents.length > 0
        ? Object.freeze(this.#pendingDocumentEvents.splice(0))
        : this.#pendingPresentationEvent === undefined
          ? Object.freeze([])
          : Object.freeze([this.#pendingPresentationEvent]);
    const recipients = this.#pendingRecipients;
    this.#pendingPresentationEvent = undefined;
    this.#pendingRecipients = Object.freeze([]);
    this.#notificationScheduled = false;
    this.#notificationGeneration += 1;
    for (const event of events) {
      for (const listener of recipients) {
        if (!this.#listeners.has(listener) || this.#disposed) continue;
        try {
          listener(event);
        } catch {
          this.degradation.fail('hostCallback');
        }
      }
    }
  }

  /**
   * Settles one host effect within the configured deadline and suppresses late completion.
   *
   * Host callbacks cannot be forcibly cancelled through the compatibility signature. Detaching
   * their eventual result still guarantees that one stalled integration cannot freeze later
   * keyboard actions.
   */
  #invokeHost(effect: CodeEditorControllerHostEffect): Promise<boolean> {
    if (this.#disposed || this.#pendingHostOperations.size >= MAXIMUM_CONCURRENT_HOST_EFFECTS) {
      if (!this.#disposed) this.#recordHostFailure();
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const operationId = this.#nextHostOperationId;
      this.#nextHostOperationId += 1;
      let settled = false;
      const finish = (accepted: boolean, failed: boolean): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.#pendingHostOperations.delete(operationId);
        if (failed) this.#recordHostFailure();
        resolve(accepted);
      };
      const timer = setTimeout(() => finish(false, true), this.#hostEffectTimeoutMs);
      this.#pendingHostOperations.set(operationId, () => finish(false, false));
      try {
        void Promise.resolve(this.#host(effect)).then(
          (accepted) => finish(accepted === true, false),
          () => finish(false, true),
        );
      } catch {
        finish(false, true);
      }
    });
  }

  /** Records one isolated host integration failure. */
  #recordHostFailure(): void {
    this.degradation.fail('hostCallback');
    this.observations.record({ kind: 'degradation', degradedTransitions: 1 });
  }

  #reloadExternalText(text: string): Promise<boolean> {
    if (this.#disposed) return Promise.resolve(false);
    const before = copyIdentity(this.document.identity);
    try {
      this.document.replaceDocument({
        text,
        ...(this.document.uri === undefined ? {} : { uri: this.document.uri }),
        languageId: this.document.languageId,
        readOnly: this.document.readOnly,
        tabSize: this.document.tabSize,
        limits: {
          maxDocumentBytes: this.limits.documentBytes,
          maxDocumentLines: this.limits.documentLines,
          maxHistoryEntries: this.limits.historyEntries,
          maxHistoryBytes: this.limits.historyBytes,
          maxEditsPerTransaction: this.limits.editsPerTransaction,
          maxReplacementBytes: this.limits.replacementBytes,
        },
      });
    } catch {
      return Promise.resolve(false);
    }
    this.#clearLanguageResultState();
    this.#manualCompletion = undefined;
    this.#overlay = undefined;
    this.#diagnosticIndex = -1;
    this.#lastProtocolSelectionHead = Number(this.document.selection.head);
    this.#lsp?.documentChanged();
    const mutation = Object.freeze({
      origin: 'external' as const,
      before,
      after: copyIdentity(this.document.identity),
    });
    this.#queueEvent(Object.freeze({ kind: 'document', presentation: this.#presentation, mutation }));
    void this.#lsp?.resynchronize().catch(() => {
      this.degradation.fail('languageService');
    });
    return Promise.resolve(true);
  }

  /** Releases controller-owned presentation, callback, and protocol resources. */
  public dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const cancel of [...this.#pendingHostOperations.values()]) cancel();
    this.#pendingHostOperations.clear();
    this.#notificationGeneration += 1;
    this.#pendingDocumentEvents.splice(0);
    this.#pendingPresentationEvent = undefined;
    this.#pendingRecipients = Object.freeze([]);
    this.#notificationScheduled = false;
    this.#listeners.clear();
    this.#lspStateSubscription?.dispose();
    this.#lspMutationBinding?.dispose();
    this.#manualCompletion = undefined;
    this.#overlay = undefined;
    this.#diagnosticIndex = -1;
    this.#presentation = projectCodeEditorControllerPresentation(undefined);
    this.#clearLanguageResultState();
    presentationSyntaxReaders.delete(this);
    this.document.releaseRetainedResources();
    this.degradation.dispose();
    this.observations.dispose();
    void this.#lsp?.close().catch(() => undefined);
  }

  /** Publishes content-free optional-subsystem changes through the existing coalesced view seam. */
  #degradationChanged(): void {
    if (this.#disposed || this.#presentation === undefined) return;
    this.#queuePresentationEvent();
  }

  #relocateSelectionForCollapse(regions: readonly FoldableRegion[]): void {
    const anchor = Number(this.document.selection.anchor);
    const head = Number(this.document.selection.head);
    for (const region of regions) {
      const hiddenFrom = Number(this.document.snapshot.line(region.from + 1).from);
      const hiddenTo = Number(this.document.snapshot.line(region.to).to);
      const selectionFrom = Math.min(anchor, head);
      const selectionTo = Math.max(anchor, head);
      if (selectionTo < hiddenFrom || selectionFrom > hiddenTo) continue;
      const header = Number(this.document.snapshot.line(region.from).from);
      this.document.setSelection({ anchor: header, head: header });
      return;
    }
  }

  #refreshCollapsedRegionLines(): void {
    const collapsed: { readonly from: number; readonly to: number }[] = [];
    for (const key of this.#collapsedFoldKeys) {
      const region = this.#foldableByKey.get(key);
      if (region !== undefined) collapsed.push(Object.freeze({ from: region.from, to: region.to }));
    }
    this.#collapsedRegionLines = Object.freeze(
      collapsed.sort((left, right) => left.from - right.from || right.to - left.to),
    );
    this.#collapsedRoots = buildCollapsedHierarchy(this.#collapsedRegionLines);
  }

  #touchedFoldKeys(edits: readonly DocumentEditInput[]): ReadonlySet<string> {
    const touched = new Set<string>();
    for (const region of this.#foldableRegions) {
      for (const edit of edits) {
        const from = Math.min(edit.range.from, edit.range.to);
        const to = Math.max(edit.range.from, edit.range.to);
        const insertionInside = from === to && from >= region.sourceFrom && from <= region.sourceTo;
        const replacementIntersects = from < region.sourceTo && to > region.sourceFrom;
        if (insertionInside || replacementIntersects) {
          touched.add(region.key);
          break;
        }
      }
    }
    return touched;
  }
}

/** Resolves the optional host-effect deadline against a conservative compatibility ceiling. */
function hostEffectTimeout(value: number | undefined): number {
  const resolved = value ?? DEFAULT_HOST_EFFECT_TIMEOUT_MS;
  if (!Number.isSafeInteger(resolved) || resolved < 1 || resolved > MAXIMUM_HOST_EFFECT_TIMEOUT_MS) {
    throw new RangeError(`Host effect timeout must be an integer from 1 through ${MAXIMUM_HOST_EFFECT_TIMEOUT_MS}.`);
  }
  return resolved;
}

function toProtocolPosition(document: CodeEditorDocumentModel): { readonly line: number; readonly character: number } {
  return toProtocolPositionAt(document, Number(document.selection.head));
}

function toProtocolPositionAt(
  document: CodeEditorDocumentModel,
  offset: number,
): { readonly line: number; readonly character: number } {
  const position = offsetToPosition(document.snapshot, offset);
  return { line: Number(position.line), character: Number(position.character) };
}

function orderedSyntaxEdits(edits: readonly DocumentEditInput[]): readonly SyntaxRebaseEdit[] {
  const ordered: SyntaxRebaseEdit[] = [];
  let sorted = true;
  let previousFrom = -1;
  for (const edit of edits) {
    const from = edit.range.from;
    if (from < previousFrom) sorted = false;
    previousFrom = from;
    ordered.push({ from, to: edit.range.to, text: edit.text });
  }
  return sorted ? ordered : ordered.sort((left, right) => left.from - right.from);
}

/**
 * Reads revision-current presentation spans for package-internal terminal projection.
 *
 * The returned array is controller-owned and must be treated as read-only; the public
 * `presentationSyntax` getter returns a detached frozen view for host inspection.
 *
 * @example
 * ```ts
 * const syntax = readCodeEditorPresentationSyntax(controller);
 * ```
 */
export function readCodeEditorPresentationSyntax(controller: CodeEditorController): readonly SyntaxSpan[] {
  return presentationSyntaxReaders.get(controller)?.() ?? EMPTY_PRESENTATION_SYNTAX;
}

/**
 * Creates a controller shared by direct and window-hosted code editor views.
 *
 * @example
 * ```ts
 * const controller = createCodeEditorController({ document });
 * ```
 */
export function createCodeEditorController(options: CreateCodeEditorControllerOptions): CodeEditorController {
  return new CodeEditorController(options);
}
