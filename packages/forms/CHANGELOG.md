# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.8.0] - 2026-12-18

Changed:
- Migrated monorepo from Yarn 1 to pnpm 12, including updates to pnpm-workspace.yaml and explicit esbuild build approvals.
- Updated various CI/CD workflows and project documentation to align with new package management setup.
- Raised zod workspace dev ranges to ^4.6.6 to address vulnerabilities in transitive dependencies.
- Refreshed yarn.lock for updated dependency resolutions.

## [1.3.0] - 2026-07-28

Changed: Updated localization files for several languages to improve translation accuracy and consistency.  
Changed: Refactored the form-dialog.ts to enhance performance and maintainability.  
Changed: Modified the i18n catalog to include additional context for translations.  
Changed: Improved test coverage in form-dialog and i18n test files for better reliability.

## [1.0.0] - 2026-07-22

Added:
- New `formDialog(host, options): Promise<z.output<S> | null>` for creating modal dialogs.
- Introduced `Form.submitting()` accessor to signal submission state.
- Feature for opt-in per-field async validation with adjustable debounce time.
- Added styled text severity and input placeholder roles for enhanced UI presentation.
- Implemented `Form.load(loader): Promise<boolean>` for async loading with batch rebase.

Changed:
- Updated README and documentation to reflect new public structure, including licensing.
- Refined layout and positioning of the `formDialog` buttons for improved UX.

Fixed:
- Resolved issue of shadowing clicks in the `formDialog` button band by resizing it.
- Stopped flash of validation on cancel button click in `formDialog`.
- Clarified reset hint and rendered the `formDialog` body without zero-width collapse. 

Security:
- Added security test to ensure control-byte values do not leak into the screen buffer.

## [Unreleased]

Added:
 - Initial headless form/field store (`createForm`) with synchronous Zod validation:
   per-field and form-level accessors, dirty tracking, `reset`, and `submit`.
