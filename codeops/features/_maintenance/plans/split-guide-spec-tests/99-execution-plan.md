# Task T-04: Split the oversized guide spec test files

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 3/3 tasks (100%)
> **Reasoning**: low — test-only move along existing describe boundaries with no production change

## Objective

Split `packages/docs-site/test/keyboard-and-clipboard-guide.spec.test.ts` (660 lines) and
`packages/docs-site/test/terminal-capabilities-guide.spec.test.ts` (590 lines) into focused
`*.spec.test.ts` files below the test-file size signal while preserving every assertion and the
same total test count (27 + 27 = 54 focused spec tests).

**Smallest viable design:** Split each oracle along its three existing `describe` boundaries into a
course-contract file, a public-behavior file, and a laboratory-contract file. Move the tests
verbatim and keep each helper local to the file that uses it; do not add a shared test-support
module unless duplication becomes material. No production code or guide markdown changes.

The user requested this follow-up split explicitly; the split is a requirements-driven file
organization change, and the moved assertions remain the immutable oracle content.

## Tasks

- [x] T-04.1 Split `keyboard-and-clipboard-guide.spec.test.ts` into contract, behavior, and lab
  spec files; move tests verbatim and trim each file's imports/helpers to what it uses.
- [x] T-04.2 Split `terminal-capabilities-guide.spec.test.ts` into contract, behavior, and
  laboratories spec files; move tests verbatim and trim each file's imports/helpers to what it
  uses.
- [x] T-04.3 Run the focused 54 guide spec tests and docs-site typecheck, check changed-file
  lint/format, and run `yarn verify:local`.

**Verify**: `yarn workspace @jsvision/docs-site typecheck && cd packages/docs-site && corepack yarn vitest run --project unit test/keyboard-and-clipboard-guide*.spec.test.ts test/terminal-capabilities-guide*.spec.test.ts`

## Execution notes

- Replaced `keyboard-and-clipboard-guide.spec.test.ts` (660 lines) with
  `keyboard-and-clipboard-guide-contract.spec.test.ts` (284), `...-behavior.spec.test.ts` (191), and
  `...-lab.spec.test.ts` (184).
- Replaced `terminal-capabilities-guide.spec.test.ts` (590 lines) with
  `terminal-capabilities-guide-contract.spec.test.ts` (259), `...-behavior.spec.test.ts` (129), and
  `...-labs.spec.test.ts` (218).
- Tests moved verbatim along the existing describe boundaries; helper functions are local to the
  file that uses them and no production source changed. Focused run: 6 files / 54 tests passed;
  docs-site typecheck and `yarn verify:local` passed.
