# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.8.0] - 2026-12-18

Added:
- Migrated monorepo to use pnpm 12, enhancing package management efficiency.

Changed:
- Updated package.json and tests to support the new pnpm workspace structure.
- Reorganized CI workflows and documentation to streamline the development process.

## [1.4.0] - 2026-07-31

Added:
- Introduced a new browser runtime course covering browser host lifecycle and bounded capability integration.

Changed:
- Updated BrowserHost disposal to manage its own terminal input and pending decoder timers.
- Revised the Guide curriculum for improved clarity and coherence.

Fixed:
- Addressed various issues in host and mount implementations to enhance stability and performance.

## [1.3.0] - 2026-07-28

Added:
- Mirror raw copy text through the browser Clipboard API.

Changed:
- Route Ctrl+Shift+C once through the canonical JSVision command path.
- Updated clipboard handling logic in host, index, and mount modules for consistency across browsers.

Fixed:
- Defined consistent host clipboard behavior with new tests for the clipboard functionality.

## [1.1.0] - 2026-07-23

Changed: Dropped `@xterm/xterm` optional peer dependency as it was not used in the codebase.  
Changed: Recorded `@jsvision/web` as an internal package in the project structure.

## [1.0.0] - 2026-07-22

Added  
- No entries.

Changed  
- Updated all layout writes in tests to use setLayout for consistency across test files.  
- Simplified the root README and refocused package READMEs to direct users to the documentation site.  
- Upgraded development/build dependencies, while excluding TypeScript to avoid compatibility issues.

Deprecated  
- No entries.

Removed  
- No entries.

Fixed  
- No entries.

Security  
- No entries.

## [0.2.0] - 2026-07-12

Changed:
- Upgraded all development and build dependencies while holding TypeScript at version 5.x to maintain compatibility with type-aware tools.

## [0.1.1] - 2026-07-12

Fixed:

- Added repository field to private packages for provenance to address the lockstep requirement.
