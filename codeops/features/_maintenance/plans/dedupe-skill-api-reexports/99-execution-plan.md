# Task T-05: Deduplicate cross-package re-exports in the skill API reference

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 4/4 tasks (100%)
> **Reasoning**: medium — generator change with real output surface and coverage tests

## Objective

Stop the generated skill API reference (`tools/jsvision-skill/references/api/*.md`) from rendering
the same declaration twice when a package re-exports it from another package. For example,
`KeyboardProtocolMode` currently appears twice in `core-essentials.md` because both `@jsvision/core`
and `@jsvision/ui` expose it, and the per-category export counts include both copies.

**Smallest viable design:** In `generateApiDocs()`, normalize compiled declaration paths back to
their source identity (`packages/<pkg>/dist/<path>.d.ts` → `packages/<pkg>/src/<path>.ts`) and skip
a later package export when the same `(name, canonical declaration file)` was already emitted from
an earlier package in `PACKAGES` order. The canonical package is first, so the surviving entry is
the source declaration. Keep genuinely distinct same-name declarations (for example `setClipboard`
in core and web, `stringWidth` in core and ui, `VERSION` in core and ui) so no documented surface
is lost.

Regenerate the tracked skill API pages with `yarn skill:api`, add the dedupe regression spec before
the generator change, and cover canonical-path behavior with an implementation fixture test. Update
the Unreleased CHANGELOG only if the project records generator fixes there.

## Tasks

- [x] T-05.1 Write a red regression spec for re-export dedupe: each re-exported declaration appears
  once, index category counts equal rendered section counts, and distinct same-name declarations
  remain documented.
- [x] T-05.2 Implement canonical declaration-path identity in `scripts/gen-skill-api.mjs`, add impl
  fixture coverage for same-file re-exports vs distinct same-name declarations, and regenerate the
  committed API pages with `yarn skill:api`.
- [x] T-05.3 Update `CHANGELOG.md` Unreleased notes for the generated skill API fix.
- [x] T-05.4 Run `packages/examples` focused tests, `yarn skill:check`, `yarn check:docs`, and
  `yarn verify:local`.

**Verify**: `yarn workspace @jsvision/examples test && yarn skill:check && yarn verify:local`

## Execution notes

- Red spec: `api-reference-reexports.spec.test.ts` failed on the duplicate `KeyboardProtocolMode`
  entry and the 50 repeated names before implementation; the index-count invariant already held.
- Implementation: `canonicalDeclarationFile()` maps `packages/<pkg>/dist/<path>.d.ts` back to
  `packages/<pkg>/src/<path>.ts`; `generateApiDocs()` keeps the first `(name, canonical file)` in
  `PACKAGES` order and preserves distinct same-name declarations (three remaining name repeats:
  `VERSION`, `setClipboard`, `stringWidth`).
- Impl fixture test verifies same-file re-exports dedupe while distinct same-name declarations on
  different pages remain. Generated output changed in `core-essentials.md` (223 → 178 exports),
  `datagrid.md` (118 → 116), and `index.md` counts.
- Verification: `@jsvision/examples` 53 files / 400 tests passed (API specs 13/13); `skill:check`,
  `check:docs`, and `yarn verify:local` passed.
