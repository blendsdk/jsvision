# Task T-09: Adopt npm trusted publishing (OIDC) for releases

> **Type**: Task (lightweight) · **Feature**: _maintenance · **CodeOps Artifact Schema**: 1
> **Progress**: 1/2 tasks (50%) — trusted publishers configured for all seven packages; retrying release via master-push trigger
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
- [ ] T-09.2 Configure `npm trust github` for all seven published packages (repository
  `blendsdk/jsvision`, workflow `release.yml`, `--allow-publish`) and verify the next release
  publishes with provenance.

**Verify**: Release workflow publishes all seven packages with provenance and no NPM_TOKEN.
