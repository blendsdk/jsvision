import type {
  CodeEditorController,
  CodeEditorDocumentModel,
  LanguageAdapter,
  LanguageScheduler,
  LocalLanguageResult,
} from '@jsvision/code-editor';

/** Controls one showcase document's scheduled exact language analysis. */
export interface CodeEditorDemoLanguageAnalysis {
  /** Runs one analysis with compatible incremental reuse and installs current exact results. */
  analyze(): Promise<void>;
  /** Drops retained incremental parser state after a document replacement or language change. */
  reset(): void;
}

/**
 * Coordinates one showcase document's sequential language analysis.
 *
 * The retained previous result is passed to the scheduler only while its lineage and adapter match
 * the active document; provisional presentation syntax is never passed back as parser state.
 */
export function createCodeEditorDemoLanguageAnalysis(options: {
  readonly scheduler: LanguageScheduler;
  readonly document: CodeEditorDocumentModel;
  readonly controller: CodeEditorController;
  readonly adapter: () => LanguageAdapter | undefined;
  readonly invalidate: () => void;
  readonly isDisposed: () => boolean;
}): CodeEditorDemoLanguageAnalysis {
  let previous: LocalLanguageResult | undefined;

  const reset = (): void => {
    previous = undefined;
  };

  const analyze = (): Promise<void> => {
    const adapter = options.adapter();
    if (adapter === undefined) {
      reset();
      if (options.isDisposed()) return Promise.resolve();
      options.controller.setLanguageResult(undefined);
      options.invalidate();
      return Promise.resolve();
    }
    const { document, controller } = options;
    const compatiblePrevious =
      previous !== undefined &&
      previous.adapterId === adapter.id &&
      previous.identity.lineage === document.identity.lineage
        ? previous
        : undefined;
    return options.scheduler.analyze(adapter, document.text, document.identity, compatiblePrevious).then((result) => {
      if (options.isDisposed()) return;
      controller.setLanguageResult(result);
      const applied = controller.languageResult;
      const accepted =
        result.state === 'ready' &&
        applied !== undefined &&
        applied.identity.lineage === result.identity.lineage &&
        Number(applied.identity.revision) === Number(result.identity.revision) &&
        applied.adapterId === result.adapterId;
      previous =
        result.state === 'degraded' || result.identity.lineage !== document.identity.lineage
          ? undefined
          : accepted
            ? result
            : previous;
      options.invalidate();
    });
  };

  return { analyze, reset };
}
