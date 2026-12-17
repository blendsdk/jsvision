# Execution Plan: Width Mode Propagation (Issue #213)

> **Document**: 99-execution-plan.md
> **Parent**: [Index](00-index.md)
> **Last Updated**: 2026-12-17 16:13
> **Progress**: 12/12 tasks (100%)
> **CodeOps Artifact Schema**: 1

## Overview

Specification-first implementation of issue #213 across the UI mount seam, datagrid, and code-editor.

## Phase 1: Shared seam and datagrid width mode

> **Reasoning**: medium — cross-package geometry propagation using existing width helpers
> **Expected modification set**: `packages/ui/src/view/view.ts`, `render-root.ts`;
> `packages/datagrid/src/*`; datagrid tests

### Step 1.1: Specification tests

- [x] 1.1.1 `[spec-author]` Add `packages/datagrid/test/width-mode.spec.test.ts` covering ST-1/ST-2 for ✅ (completed: 2026-12-17 16:13)
  auto widths, header/body/footer alignment, custom clipping, and popup/personalize sizing under
  `wcwidth` and `ambiguous-wide`.
- [x] 1.1.2 Run focused datagrid specs and record expected red failures. ✅ (completed: 2026-12-17 16:13)

### Step 1.2: Implementation

- [x] 1.2.1 Add optional `ViewHost.widthMode?(): WidthMode` and implement it in `RenderRoot`. ✅ (completed: 2026-12-17 16:13)
- [x] 1.2.2 Sync grid width mode at mount/draw, make autoWidths/autoFit/declared widths mode-aware, ✅ (completed: 2026-12-17 16:13)
  and use `ctx.caps.unicode.widthMode` in datagrid cell/band/popup measurement and clipping.

### Step 1.3: Green, implementation tests, verification

- [x] 1.3.1 Turn datagrid specs green; add `packages/datagrid/test/width-mode.impl.test.ts` (mount sync, ✅ (completed: 2026-12-17 16:13)
  caps change, standalone default, frozen columns, popup provider); run datagrid typecheck/test/
  check:docs and `yarn verify:local`.

**Deliverable**: Datagrid geometry and rendering honor active width mode with wcwidth default.

**Verify**: `yarn verify:local`

## Phase 2: Code-editor width mode

> **Reasoning**: high — document geometry caches/checkpoints and projection/caret mapping
> **Expected modification set**: `packages/code-editor/src/document/*`,
> `packages/code-editor/src/ui/*`, `packages/code-editor/src/i18n/presentation.ts`, code-editor tests

### Step 2.1: Specification tests

- [x] 2.1.1 `[spec-author]` Add `packages/code-editor/src/document/width-mode.spec.test.ts` and ✅ (completed: 2026-12-17 16:13)
  `packages/code-editor/src/ui/width-mode.spec.test.ts` covering ST-4/ST-5/ST-6.
- [x] 2.1.2 Run focused code-editor specs and record expected red failures. ✅ (completed: 2026-12-17 16:13)

### Step 2.2: Implementation

- [x] 2.2.1 Make visual geometry/line extents/positions/model width-mode aware (`setWidthMode`, ✅ (completed: 2026-12-17 16:13)
  checkpoint keys, projection line widths) and sync document mode from `CodeEditor`/projection/mount.
- [x] 2.2.2 Thread active width mode through code-editor presentation (search/status/assistance/ ✅ (completed: 2026-12-17 16:13)
  diagnostic overlay/window status) while preserving default signatures.

### Step 2.3: Green, implementation tests, verification

- [x] 2.3.1 Turn code-editor specs green; add document/UI `width-mode.impl.test.ts` cases (cache ✅ (completed: 2026-12-17 16:13)
  keying, rebuild, replaceDocument, standalone defaults, hostile input); run code-editor typecheck/
  test/check:docs and `yarn verify:local`.

**Deliverable**: Code-editor geometry/projection/presentation honor active width mode with wcwidth
default.

**Verify**: `yarn verify:local`

## Phase 3: Documentation, generated surfaces, and final verification

- [x] 3.1.1 Update public JSDoc/examples, affected docs/CHANGELOG, and regenerate any API/skill ✅ (completed: 2026-12-17 16:13)
  surfaces required by new public methods/options; run `yarn check:docs`, focused docs checks, and
  `yarn verify:local`.
- [x] 3.1.2 Review final diff for compatibility/no dead code and mark issue #213 evidence complete. ✅ (completed: 2026-12-17 16:13)

**Deliverable**: Documented, verified issue #213 delivery.

**Verify**: `yarn verify:local`

## Success Criteria

1. All 12 tasks complete in specification-first order.
2. Datagrid and code-editor tests prove active width-mode measurement/rendering/interaction and
   existing wcwidth tests remain green.
3. New public APIs are documented and compatible; focused checks and `yarn verify:local` pass.
