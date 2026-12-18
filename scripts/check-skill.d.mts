// Hand-written declarations for check-skill.mjs.
//
// TypeScript test files import this plain ESM script directly (no build step), so it needs a
// companion .d.mts to resolve under NodeNext. Only the surface the tests actually import is
// declared here — types are transcribed from the implementation's own JSDoc, not invented.

/** Denylisted `@jsvision/ui` class exports that need not appear in the component catalog. */
export declare const CATALOG_DENYLIST: string[];

/** Recipe/authoring pages and the source module region each embeds. */
export declare const DRIFT_PAIRS: readonly { readonly md: string; readonly module: string }[];

/** Check every `@jsvision/ui` widget class is documented in the catalog, and vice versa. */
export declare function checkBarrelCoverage(
  classNames: string[],
  catalogText: string,
  denylist: string[],
  additionalClassNames?: string[],
): string[];

/** Check that a markdown page's embedded `ts` block matches its source region verbatim. */
export declare function checkDrift(mdContent: string, regionText: string): string[];

/** Check that a gotchas page documents exactly the required number of footguns. */
export declare function checkGotchas(content: string, required: number): string[];

/** Check that every relative markdown link under `dir` resolves on disk. */
export declare function checkLinksInDir(dir: string): string[];

/** Count the numbered footgun headings in a gotchas page. */
export declare function countGotchas(content: string): number;

/** Extract the `// #region example` body from a source module. */
export declare function extractRegion(src: string): string | null;

/** Extract the sorted class value exports of the `@jsvision/ui` barrel. */
export declare function extractUiClassExports(): string[];

/** Run every integrity check against the canonical skill tree. */
export declare function runAllChecks(): { ok: boolean; errors: string[] };
