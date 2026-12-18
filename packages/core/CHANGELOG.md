# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.8.0] - 2026-12-18

## Changed
- Migrated the monorepo from Yarn 1 to pnpm 12, including updates to workspace links and lock files.
- Refreshed API references for various components in the documentation and updated the capability model.

## Added
- Introduced a new text width policy and bounded measurement caches, enhancing emoji width handling.
- Added keyboard probes with evidence-backed documentation for various terminal types.
- Implemented a new cell link metadata feature and gated OSC 8 serialization.

## Fixed
- Sanitized applied constructor fill links for ScreenBuffer to ensure accurate rendering.
- Addressed various Phase 1 review findings, improving the robustness of deep-freezing profiles and style caches.

## Security
- Added safe URL sanitation in hyperlink functionalities to prevent potential security vulnerabilities.

## [1.3.0] - 2026-07-28

## Added
- Enable native clipboard by default with a lazy ordered system clipboard adapter for `Application.run`.

## Changed
- Preserve explicit opt-out, custom host callbacks, and teardown finality for clipboard handling.

## Fixed
- Hardened bounded paste handling to preserve exact source prefixes for malformed UTF-16 input and reject oversized custom caps before allocation.
- Skipped wall-clock performance tests to retain deterministic formatter-cache coverage without large timing workloads.

## Test
- Defined bounded empty paste contract to specify UTF-8 byte-safe public paste bounding and ensure editable selections and history are preserved during empty paste events.

## [1.2.1] - 2026-07-23

Added:
  - Implemented a cross-platform serial performance gate for core, UI, and datagrid.

Changed:
  - Made CI and Turbo timing runs informational while preserving explicit skips.

Fixed:
  - Isolated performance budgets from parallel verification for improved accuracy.

## [1.2.0] - 2026-07-23

Added:
- Decode portable function-key sequences, recognizing CSI final, Linux-console, and Kitty F1-F12 encodings.
- Validate raw parameter grammar and family-specific modifier boundaries.
- Extend keyboard corpus with CSI, Linux-console, and Kitty fixtures for improved coverage.

Changed:
- Added immutable F1-F12 terminal encoding oracles and enhanced split-boundary coverage in tests.
- Updated test fixtures for input corpus to align with new function-key decoding.

Fixed:
- Hardened handling of malformed inputs and exhaustive split-point identification.

## [1.0.0] - 2026-07-22

### Changed
- Let `roleOverrides` patch a single field, aligning with documentation claims.
- Restore README versioning section and allow shipped CHANGELOG in packaging spec.
  
### Fixed
- Stop an explicit undefined `roleOverride` from erasing a generated value.
- Gate `render()` until `start()` completes to prevent premature rendering.
- Release stdin on `stop()` to ensure the process exits after quit.
  
### Added
- Add `splitter` and `splitterDragging` theme roles for enhanced SplitView component.
- Include optional `ctrl`, `alt`, and `shift` modifiers on `MouseEvent`.
- Add `accelerator` and `menuAccelerator` theme aliases to the color role vocabulary.

### Deprecated
- Mark regular `roleOverrides` as deprecated in favor of surgical patching with single roles/fields.

### Removed
- Remove the deprecated `brightWhite` key from PALETTE JSDoc examples.

## [Unreleased]

### Added
- New theme role `gridInvalid` — a solid band marking a data-grid cell whose edit failed validation,
  distinct from the `gridDirty` pending-commit marker. It is additive: every existing theme keeps its
  roles, generated themes derive it from the `danger` seed (`rolesFromAliases`), and `defaultTheme` /
  `monochromeTheme` pin it directly. Themes serialized before this release parse unchanged; a
  hand-built `Theme` literal must add the one new role.
- `MouseEvent` now carries optional `ctrl`/`alt`/`shift` modifier flags, decoded from the SGR button
  byte (the same bits already surfaced on `WheelEvent`). Button/motion events now report held
  modifiers, letting a handler distinguish e.g. a plain click from a Ctrl+click. The fields are
  optional and backward-compatible: existing `type: 'mouse'` literals keep compiling, and a synthetic
  event that omits them reads as an unmodified press.

## [0.2.0] - 2026-07-12

### Fixed
- Released stdin on stop() to ensure the process exits properly after quit.

### Changed
- Upgraded all dependencies except TypeScript to maintain compatibility with the current type-aware toolchain.
