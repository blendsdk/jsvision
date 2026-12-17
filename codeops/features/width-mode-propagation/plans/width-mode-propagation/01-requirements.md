# Requirements: Width Mode Propagation (Issue #213)

> **Document**: 01-requirements.md
> **Parent**: [Index](00-index.md)
> **Source**: [GitHub issue #213](https://github.com/blendsdk/jsvision/issues/213) — the owning issue
> **CodeOps Artifact Schema**: 1

## Scope

Implement issue #213: propagate the active Unicode width mode (`caps.unicode.widthMode`) through
`@jsvision/datagrid` and `@jsvision/code-editor` so layout/geometry/rendering/interaction agree with
the core/UI grapheme model.

### In scope

- **R1.1 — Datagrid geometry and rendering.** Headers, bodies, footers, quick-filter band,
  auto-width/autoFit/resolved column widths, resize/partition geometry, filter/value-list and
  personalize popups, and custom cell clipping use the active width mode. Grid receives active mode
  automatically from the render root/caps; standalone components default to `wcwidth`.
- **R1.2 — Code-editor geometry and rendering.** Document line extents/positions/checkpoints,
  projection/cell widths, caret/hit-test/mouse column mapping, line-number gutters, search/status/
  assistance presentation, and `CodeEditorWindow` status use the active width mode. Document model
  provides an optional initial mode and additive `setWidthMode`; CodeEditor/projection sync from
  caps. Public document helpers accept optional trailing width-mode parameters.
- **R1.3 — Compatibility.** Existing public signatures/callers continue working with `wcwidth`
  defaults; no new runtime dependencies; existing `wcwidth` snapshots/tests remain green.
- **R1.4 — Documentation/tests.** Public additive methods/options carry complete JSDoc/examples;
  affected docs/changelog notes updated; focused spec/impl tests added.

### Out of scope

New renderer/layout architecture, unrelated packages, default-mode changes, selection/editing
semantic changes, and new dependencies. *(AR-06)*

## Acceptance Criteria

1. Datagrid auto-widths/autoFit/headers/rows/footers/popups and custom cell clipping measure ambiguous
   characters as width 2 under `ambiguous-wide` and width 1 under `wcwidth`, with no cell clipping or
   column misalignment.
2. Code-editor document/projection/presentation geometry measures ambiguous characters under the
   active mode; caret, selection, mouse mapping, line numbers, status/search/assistance rows agree
   with rendered cells; switching mode updates geometry without a text revision.
3. Existing `wcwidth` behavior and public APIs remain compatible; new public API carries JSDoc with
   examples.
4. New spec tests are red before implementation and green after; implementation tests cover edges;
   focused package typecheck/tests/check:docs and `yarn verify:local` pass.
