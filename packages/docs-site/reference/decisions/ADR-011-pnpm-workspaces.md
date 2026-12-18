# ADR-011: pnpm 12 workspaces replace Yarn 1

> **Date**: 2026-12-18
> **Status**: Accepted
> **Supersedes**: [ADR-007](ADR-007-monorepo-restructure.md)

## Context

The monorepo was originally set up with Yarn 1 workspaces and Turborepo (ADR-007). Yarn 1 is no
longer maintained, and its flat `node_modules` layout hides undeclared dependencies. The project
needs a maintained package manager with strict dependency resolution, a reproducible lockfile, and
explicit control over third-party install scripts while keeping the existing workspace package
boundaries, Turborepo task graph, and lockstep release flow.

## Options Considered

### Option A: Keep Yarn 1 workspaces

- **Pros**: No migration work.
- **Cons**: Unmaintained toolchain; hoisted `node_modules` allows missing dependency declarations to
  pass verification; no explicit dependency-build policy.

### Option B: pnpm 12 workspaces

- **Pros**: Maintained and Node 22+ compatible; strict symlinked `node_modules` exposes undeclared
  dependencies; `workspace:*` makes internal package resolution explicit and rewrites to exact
  versions when packing or publishing; `allowBuilds` requires an explicit decision for every
  dependency install script; same Turborepo and lockstep release workflow with pnpm publishing
  support.
- **Cons**: One-time migration of manifests, scripts, CI workflows, documentation, and tests;
  strict resolution may require declaring dependencies that hoisting previously hid.

## Decision

Use **pnpm 12.30.1**, pinned with the root `packageManager` field. Workspaces are declared in
`pnpm-workspace.yaml`; internal `@jsvision/*` dependencies use `workspace:*`; third-party install
scripts are denied unless explicitly allowed in `allowBuilds`. CI installs pnpm with
`pnpm/action-setup@v6` and runs `pnpm install --frozen-lockfile`. `pnpm-lock.yaml` replaces
`yarn.lock`, and no dual Yarn/pnpm support is maintained.

## Consequences

### Positive

- One maintained package manager across local development, CI, and releases.
- Strict resolution catches undeclared direct dependencies during development and verification.
- Explicit build-script approvals reduce supply-chain exposure.
- Internal workspace dependencies cannot silently resolve from the registry.

### Negative

- Contributors must install pnpm 12 and use pnpm commands.
- Historical ADR and changelog text may still mention Yarn as the tool of that time.

### Risks

- Publishing depends on pnpm correctly rewriting `workspace:*` specifiers during pack/publish; the
  packaging dry-run must keep confirming the exact published versions.
