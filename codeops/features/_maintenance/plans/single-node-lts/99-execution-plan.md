# Task T-06: Pin all CI workflows to single Node 24 LTS

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 3/3 tasks (100%)
> **Last Updated**: 2026-12-18
> **Reasoning**: low — small CI configuration change with one workflow-contract spec update

## Objective

Run every CI workflow on a single LTS Node version, Node 24, and reduce the cross-platform
build/test matrix from 6 cells (3 OSes × 2 Node versions) to 3 cells (3 OSes × Node 24).

**Smallest viable design:** Keep the existing OS matrix and workflow structure, remove the Node
axis from the build-test matrix with a fixed `node-version: 24`, and set every other workflow Node
pin (CI release preflight, docs validate/production/preview, release) to 24. Keep the informational
bench condition tied to the Linux cell only.

## Confirmed decisions

- Node 24 is the target: it is the current Maintenance LTS (supported through April 2028), was
  already part of the tested matrix, and matches the local Node 24 environment. Node 26 is the
  current Active/Latest LTS but is not adopted here.
- All workflows are aligned to Node 24, not only the build-test matrix.
- Package `engines.node` (`>=22`) and consumer docs stay unchanged; CI simply stops testing Node 22.
- This change lands separately before the pnpm migration.

## Tasks

- [x] T-06.1 Update `ST-11` in `packages/core/test/toolchain.spec.test.ts` to require the 3-OS
  matrix on Node 24 only (no `matrix.node`, no Node 22 workflow pin) and confirm the focused test
  fails. ✅ (red: 1 failed | 4 passed)
- [x] T-06.2 Update `.github/workflows/ci.yml`, `.github/workflows/docs.yml`, and
  `.github/workflows/release.yml` to use Node 24 everywhere and make the bench condition depend
  only on the Ubuntu cell. ✅
- [x] T-06.3 Run the focused toolchain test, formatting/lint checks for changed files, and record
  evidence; update this plan and the roadmap status. ✅ (toolchain spec 5/5; core typecheck green;
  `verify:local` green on 6 changed files; commit-attribution green)

**Verify**: `yarn verify`
