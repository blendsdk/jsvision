---
title: Code Editor languages and syntax
description: Select built-in plain, JavaScript, TypeScript, and PostgreSQL adapters; schedule syntax work; preserve line endings; and fall back safely for invalid source.
---

# Languages and syntax

Language adapters add local syntax, comments, brackets, folding, and editing metadata without
changing document ownership. JSVision ships plain text, JavaScript, TypeScript, and PostgreSQL
adapters; applications can select by explicit language ID or their own filename policy.

## Focused usage

```ts
import { LanguageRegistry } from '@jsvision/code-editor';
import { typescriptLanguageAdapter } from '@jsvision/code-editor/languages/typescript';

const languages = new LanguageRegistry([typescriptLanguageAdapter]);
const adapter = languages.resolve({ filename: 'main.ts' });
```

## Built-in language gallery

Use explicit IDs when the host already knows the language. Filename detection belongs in the host
or registry selection path; keep the chosen ID visible so users understand which adapter is active.

<PlayExample id="code-editor/language-gallery"
  title="Language adapter gallery"
  blurb="Cycle a bounded document through plain text, JavaScript, TypeScript, and PostgreSQL while the active language remains visible."
/>

## Syntax fallback

Incomplete and temporarily invalid source is normal during editing. Preserve the text and fall back
to safe plain projection when an adapter cannot produce a usable result; never discard the user's
document merely because syntax analysis failed.

<PlayExample id="code-editor/syntax-fallback"
  title="Graceful syntax fallback"
  blurb="Run incomplete TypeScript through a deliberately failing scheduled adapter and observe its real degraded result before a non-destructive plain fallback."
/>

## Invisibles, line endings, and i18n

Line endings are document metadata, not translated presentation. Invisible-character inspection
must describe control text safely, while UI labels come from the injected `I18n` catalog. Import an
explicit Code Editor locale and let the application catalog override editor messages last.

```ts
import { codeEditorNl } from '@jsvision/code-editor/locales/nl';
import { createI18n } from '@jsvision/i18n';

const i18n = createI18n({ locale: 'nl', catalogs: [codeEditorNl] });
```

<PlayExample id="code-editor/invisibles-line-endings"
  title="Invisible text and line endings"
  blurb="Inspect tabs, trailing spaces, and CRLF metadata through visible markers without changing the source model."
/>

## Scheduling analysis and syntax continuity

The controller keeps exact local language results separate from revision-current presentation
syntax. `languageResult` remains exact-revision-only and is the only input for folds, bracket pairs,
and incremental parser state. After an accepted edit, the controller linearly rebases unaffected
presentation syntax across the edit so terminal cells keep their colors while analysis is pending;
source, caret, and selection repaint immediately. `presentationSyntax` exposes a frozen snapshot for
inspection, while stale, foreign, degraded, cleared, replaced, disposed, and out-of-band history
states never retain unrelated syntax. Folds and bracket pairs disappear immediately when their exact
result becomes stale.

Schedule analysis from `onDocumentChange`, retain the previous exact result only for the same
document lineage and adapter, and pass it to `LanguageScheduler.analyze()` for incremental parser
reuse. Never pass provisional presentation spans as parser state.

```ts
import {
  createLanguageScheduler,
  type CodeEditorController,
  type CodeEditorDocumentModel,
  type LanguageAdapter,
} from '@jsvision/code-editor';

const scheduler = createLanguageScheduler();
let previousExactResult: Awaited<ReturnType<typeof scheduler.analyze>> | undefined;

export function analyzeDocument(
  adapter: LanguageAdapter,
  document: CodeEditorDocumentModel,
  controller: CodeEditorController,
  invalidate: () => void,
): void {
  const previous =
    previousExactResult !== undefined &&
    previousExactResult.adapterId === adapter.id &&
    previousExactResult.identity.lineage === document.identity.lineage
      ? previousExactResult
      : undefined;
  void scheduler.analyze(adapter, document.text, document.identity, previous).then((result) => {
    if (result.identity.lineage !== document.identity.lineage) return;
    controller.setLanguageResult(result);
    if (controller.languageResult?.identity.revision === result.identity.revision) previousExactResult = result;
    invalidate();
  });
}
```

## Limits and practices

- Keep parser work revision-aware; discard stale results rather than applying them to newer text.
- Bound scheduled analysis and preserve a plain fallback for missing or failed adapters.
- Never translate source, filenames, language IDs, command tokens, or protocol payloads.
- Sanitize only presentation; the model must retain the exact source bytes it owns.

## Related

- [Folding](/components/code-editor/folding) — consume language and structural ranges.
- [Language intelligence](/components/code-editor/language-intelligence) — add protocol-backed
  services beyond local syntax.
- [`LanguageRegistry` API](/api/code-editor/classes/LanguageRegistry) — generated registry surface.
