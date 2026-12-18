# Task T-09: Adopt npm trusted publishing (OIDC) for releases

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 3/3 tasks (100%)
> **Last Updated**: 2026-12-18
> **Reasoning**: medium — release authentication change with per-package npm configuration

## Objective

Publish the public `@jsvision/*` packages with npm trusted publishing (OIDC) and automatic
provenance, removing the release workflow's dependency on the invalid long-lived `NPM_TOKEN`
secret.

## Tasks

- [x] T-09.1 Remove `NODE_AUTH_TOKEN` / `secrets.NPM_TOKEN` from `.github/workflows/release.yml`
  while keeping `id-token: write`, `package.json#repository`, and the lockstep `--provenance`
  publish path; switch the trigger from `pull_request_target` to `push` on `master` (npm rejects
  OIDC tokens from `pull_request_target`) and drop `setup-node` `registry-url` so no dummy
  `NODE_AUTH_TOKEN` `.npmrc` is written. ✅
- [x] T-09.2 Configure `npm trust github` for all seven published packages (repository
  `blendsdk/jsvision`, workflow `release.yml`, `--allow-publish`) and verify the next release
  publishes with provenance. ✅ (Release run 50346528741 succeeded; v1.8.0 published for core,
  i18n, ui, code-editor, datagrid, files, forms with SLSA provenance/v1 attestations; GitHub
  Release and tag v1.8.0 created; develop back-merged)
- [x] T-09.3 Set `publishWaitTimeout: 600000` in `pnpm-workspace.yaml` so future releases wait for
  npm registry availability (observed ~2 minute malware-scan propagation lag) before lockstep
  pushes the release tag and GitHub Release. ✅

**Verify**: `pnpm verify`; Release workflow publishes all seven packages with provenance.
