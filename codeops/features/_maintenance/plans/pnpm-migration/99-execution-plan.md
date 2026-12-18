# Task T-07: Migrate the monorepo toolchain from Yarn 1 to pnpm 12

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 11/11 tasks (100%)
> **Last Updated**: 2026-12-18
> **Reasoning**: high — cross-cutting package manager migration across manifests, scripts, CI, docs, tests, and generated artifacts
> **Depends on**: T-06 (single Node 24 LTS CI baseline)

## Objective

Replace Yarn 1 as the repository package manager with pnpm 12.30.1 across every live surface:
workspace manifests and lockfile, root/package scripts, helper scripts, CI and release workflows,
documentation, skill references, generated outputs, and command-contract tests. Keep historical
records (CHANGELOG files, archived CodeOps artifacts, accepted ADR bodies, and recorded benchmark
evidence) untouched.

**Smallest viable design:** Pin `pnpm@12.30.1` via `packageManager`, declare the workspace and
explicit dependency-build allowlist in `pnpm-workspace.yaml`, switch internal `@jsvision/*`
dependencies to `workspace:*`, replace yarn commands with pnpm equivalents, and use
`pnpm/action-setup@v6` in workflows. No dependency upgrades and no new package are introduced.

## Confirmed decisions

- Target pnpm **12.30.1** (current npm `latest`; Node 22+ compatible).
- Internal `@jsvision/*` dependencies use `workspace:*`; pnpm publish/pack rewrites them to exact
  versions.
- Keep strict dependency builds enabled; allow only verified-required scripts in `allowBuilds`
  (starting with `esbuild`), never `dangerouslyAllowAllBuilds`.
- Update live files; keep historical CHANGELOGs, archived CodeOps artifacts, accepted ADR bodies,
  and recorded benchmark evidence. Add ADR-011 for the switch.
- CI baseline is T-06's 3 OSes × Node 24 matrix.

## Scope analysis

- Packages (11): `core`, `ui`, `i18n`, `files`, `forms`, `datagrid`, `code-editor`, `web`,
  `docs-site`, `examples`, `theme-designer`. Nine manifests have internal dependencies to convert
  to `workspace:*`; `code-editor` and `docs-site` have embedded yarn scripts; `examples`,
  `theme-designer`, and package READMEs/source comments contain yarn demo commands.
- Root tooling: `package.json` (packageManager, workspaces, 12 embedded yarn scripts, missing root
  `tsx` devDependency for `render:app`), `yarn.lock` → `pnpm-lock.yaml`, `.husky/commit-msg`.
- Helper scripts: `scripts/gate.mjs`, `scripts/check-performance.mjs` spawn yarn; `scripts/gen-skill-api.mjs`,
  `scripts/check-skill.mjs`, `scripts/sync-package-versions.mjs`, `scripts/render-app.mjs` carry
  yarn text.
- CI: `.github/workflows/ci.yml`, `docs.yml`, `release.yml` use yarn setup/commands and npm
  audit/pack steps that break with `workspace:*`.
- Docs/tests: AGENTS.md, README, docs/acceptance-gate.md, JSDOC-CLEANUP-PLAN.md,
  `codeops/kitchen-sink-gate.md`, tools/jsvision-skill references/tests, docs-site live pages,
  scripts, scripts tests, and command-asserting tests across core/examples/i18n/docs-site/web/
  theme-designer.

## Tasks

- [x] T-07.1 Create `packages/examples/test/pnpm-toolchain.spec.test.ts` with the new toolchain
  contract and live-surface no-yarn guard (explicit historical allowlist), and update every existing
  command-asserting test to its pnpm expectation. Run focused tests red. ✅ (7/7 new spec tests failed red)
- [x] T-07.2 Update root `package.json` (pnpm pin, remove workspaces, pnpm scripts, root `tsx`) and
  add `pnpm-workspace.yaml` with `packages` and explicit `allowBuilds`. ✅ (also root devDeps `@jsvision/ui`, `@types/node` for repo tools/examples)
- [x] T-07.3 Convert internal `@jsvision/*` specs to `workspace:*` across the nine package
  manifests and update `code-editor`/`docs-site` scripts. ✅
- [x] T-07.4 Import/convert the lockfile to `pnpm-lock.yaml`, remove `yarn.lock`, perform a clean
  pnpm install, and resolve strict-node_modules or dependency-build failures with minimal explicit
  declarations. ✅ (`pnpm import`; only `esbuild` built via `allowBuilds`; added missing direct deps in forms, examples, docs-site, web, and root)
- [x] T-07.5 Update `scripts/gate.mjs`, `scripts/check-performance.mjs`, skill API generator,
  comments, and `.husky/commit-msg`; validate `ncu` workspace compatibility. ✅ (focused gate/perf tests green)
- [x] T-07.6 Update `.github/workflows/ci.yml`, `docs.yml`, and `release.yml` to pnpm setup,
  frozen install, pnpm commands, pnpm audit, and pnpm pack dry-run. ✅
- [x] T-07.7 Update live documentation and demo hints: AGENTS.md, README, docs/acceptance-gate.md,
  JSDOC-CLEANUP-PLAN.md, kitchen-sink gate, tools/jsvision-skill references, docs-site live pages/
  scripts/README/comments, package READMEs/comments, and examples demo output. ✅
- [x] T-07.8 Regenerate derived outputs (`pnpm skill:api`, `pnpm docs:api`); add ADR-011 and update
  the decision log index. ✅
- [x] T-07.9 Run focused spec tests green, `pnpm typecheck`, `pnpm verify`, `pnpm docs:build`,
  `pnpm docs:check`, packaging dry-run, and audit where network is available. ✅ (full `pnpm verify`
  exit 0: turbo 19/19 tasks + wall-clock perf check green; docs-site 146 unit files / 1800 tests +
  2 dom files / 12 tests; docs-site build green and docs:check 21/21; audit clean; pack dry-runs
  rewrite `workspace:*` to exact `1.7.1`; `ncu:check` lists workspaces)
- [x] T-07.10 Confirm the live-surface no-yarn guard passes with only historical allowlisted files
  remaining, and inspect final diff for unintended dependency/version changes. ✅ (guard 7/7; remaining
  yarn text is limited to CHANGELOGs, codeops history, ADR history, and recorded benchmark evidence;
  `zod` remains 4.6.7 as before)
- [x] T-07.11 Record evidence and complete the T-07 plan/roadmap entries. ✅

**Verify**: `pnpm verify`
