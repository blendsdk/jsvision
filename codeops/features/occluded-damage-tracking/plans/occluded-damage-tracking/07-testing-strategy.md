# Testing Strategy: Occluded Damage Tracking

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

### Coverage Goals

| Code type | Target |
|---|---|
| Renderer replay/mask logic | 90% |
| Shadow/cache/reveal integration | 85% |
| UI/loop glue and documentation | 60% |

- Test names state behavior: `should [expected behavior] when [condition]`.
- Use real `ScreenBuffer`, `serialize`, `RenderRoot`, `EventLoop`, and `createApplication` objects
  (no rendering mocks). Deterministic fixture views count draws and expose controlled content.
- E2E: N/A — headless `createRenderRoot`/`createApplication` integration covers the host seams
  without a terminal; no new E2E harness is built. *(AR-08)*

## Test Slices & Groups

> No test map is configured. The plan records a validated scoped `**Task verify**` command:
> `yarn workspace @jsvision/ui test` (2129 tests observed 2026-12-17 during authoring).

| Slice | Tier | Test Files | Sources | Depends On | Gate |
|---|---|---|---|---|---|
| occluded-damage-spec | task | `test/view.occluded-damage.spec.test.ts`, `test/view.occluded-damage-overlays.spec.test.ts`, `test/view.occluded-damage-boundaries.spec.test.ts` | `src/view/render-root.ts`, `src/view/compose.ts`, `src/view/draw-context.ts` | — | task |
| occluded-damage-impl | task | `test/view.occluded-damage.impl.test.ts` | `src/view/compose.ts`, `src/view/draw-context.ts`, `src/view/render-root.ts` | occluded-damage-spec | task |
| ui-release | release | full `packages/ui/test/**` + serial `yarn perf:check` + `yarn verify:local` | all touched packages | occluded-damage-impl | release |

## 🚨 Specification Test Cases (MANDATORY — NON-NEGOTIABLE)

> These cases derive exclusively from `01-requirements.md`, `03-01-occluded-damage.md`, and
> `00-ambiguity-register.md`. They are immutable oracles: if the implementation disagrees, fix the
> implementation, never the test. Test code uses plain-language traceability comments, never
> `ST-`/`AR-`/`Req` IDs or plan paths.

### Buffer parity and bounded work

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | Three overlapping windows/cells on `createRenderRoot`; invalidate a partly covered background content view; flush | Draw counts show the dirty view drawn once and only timeline items whose clip intersects its cached clip drawn; a non-overlapping sibling/window content view is not drawn; all buffer cells (`char`, `fg`, `bg`, `attrs`, `width`) and serialized bytes equal a forced full-compose oracle | R1.1, R1.2; AR-02, AR-05, AR-08 |
| ST-2 | Two overlapping sibling views both changed in one frame; invalidate back-then-front in one frame and front-then-back in another (fresh equivalent frames) | Both frames equal full-compose oracle (later sibling remains on top in overlap); dirty roots each draw once; z-order/invalidation order does not affect final cells/bytes | R1.1, R1.2; AR-02, AR-05, AR-07 |
| ST-3 | Dirty back view whose clip intersects only a later shadow-caster's L-shaped overhang (not its rect), plus a nested `castsShadow` child | Full-compose oracle parity for all cell fields/serialized bytes; shadow cells keep `shadow` role colors and preserved glyphs/widths; shadow-only intersection does not force full-tree compose (unrelated view not drawn) | R1.2, R1.3; AR-03, AR-04, AR-07 |
| ST-4 | `createApplication`/`EventLoop` shared overlay: transparent full-viewport popup catcher + shadow-casting popup frame (and a modal dialog case) over a dirty background window | Dirty background edit matches full-compose oracle; popup/modal content and shadow intact; background non-overlapping window content not drawn; an already-open overlay does not force a full recompose for a subsequent dirty background frame | R1.1–R1.3; AR-05, AR-07, AR-11 |
| ST-5 | Child clipped by a smaller ancestor (`clip` smaller than `bounds`) invalidated repeatedly while a later occluder overlaps its clipped edge | Only cached-clip region damage applies; later occluder pixels preserved; `originOf()` for all views unchanged across frames; cache clip/order not narrowed; buffer/bytes equal full-compose oracle | R1.2, R1.4; AR-03, AR-04, AR-13 |
| ST-6 | Front view draws width-2/ambiguous glyph and combining mark straddling dirty view clip edge, plus hostile ESC/OSC/C0 text; dirty view writes narrow glyph over a wide-glyph lead/continuation at both left and right clip edges so orphan repair crosses the boundary; run under truecolor and monochrome caps | Every cell field and serialized bytes equal full-compose oracle; no raw control sequence appears; wide lead/continuation pairs and boundary orphan repairs match; sanitized replacement stays intact | R1.2; AR-04, AR-12, AR-13 |
| ST-7 | Dirty view that changes from filling its whole clip to drawing only part of it (transparent/shrinking draw) over earlier background layers | Cells no longer written show the earlier intersecting layers' fresh output; all cell fields/serialized bytes equal full-compose oracle; unrelated views not drawn | R1.2; AR-02, AR-07 |
| ST-8 | Reveal accelerators on (whole-tree and modal-scoped) while a dirty background view overlaps later views; partial flush | Underlines on dirty and intersecting views match full-compose oracle; non-revealed/subtree-scoped rules match; no full recompose required for the overlap; fallback still full-composes on reveal toggle | R1.4, R1.5; AR-05, AR-11 |
| ST-9 | Reflow (`invalidateLayout`/resize), `setTheme`, `setRevealAccelerators`, `setCaps`, and visibility change on an overlapping tree | Each still triggers full recompose (all visible views draw; buffer/bytes match expected full frame); partial overlap fast path is not used for these triggers | R1.5; AR-02, AR-07 |
| ST-10 | `EventLoop`/`createApplication` with focused caret view under overlap and host-managed frame consumption helpers; edit background view through a real tick | Painted `onFrame` buffer matches full-compose oracle; caret absolute cell stays at persisted `originOf` + local caret; `peekPaintBytes`/`consumePaintBytes`/`serialize` sequencing and baseline commit behavior unchanged | R1.4; AR-11 |
| ST-11 | Dirty subtree whose `draw()` throws (including a throw during the initial/full compose or during replay) and a throwing later-painted occluder under overlap, followed by a non-throwing recovery frame | Error logged once per attempt; siblings/later items still render; failed view's subtree skipped in that replay; `originOf`/cache intact; cache/timeline/buffer resynchronize via full compose when the throwing view stops throwing; frames match full-compose oracle | R1.4; AR-03, AR-11, AR-14 |
| ST-12 | Bounded-work fixture with many non-overlapping windows plus open menu/dropdown popup over a covered background content view (updated value) | Background content draws once; only intersecting stack items draw; unrelated window content views have unchanged draw counts; buffer/bytes equal full-compose oracle; no full-tree compose | R1.1–R1.3, R1.6; AR-02, AR-05, AR-07 |

## Test Categories

### Specification Tests (from ST-cases above)

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/ui/test/view.occluded-damage.spec.test.ts` | ST-1, ST-2, ST-3, ST-5, ST-6, ST-7, ST-9 | Timeline replay, parity, bounded work, masks |
| `packages/ui/test/view.occluded-damage-overlays.spec.test.ts` | ST-4, ST-8, ST-10, ST-11, ST-12 | Overlays/modals, reveal, loop/caret/host integration, errors |
| `packages/ui/test/view.occluded-damage-boundaries.spec.test.ts` | ST-1, ST-6 | Wide-pair boundary restoration, crossing-owner bounded replay, disjoint-mask cell-work bound |

### Implementation Tests (edge cases, internals)

| Test File | Description | Priority |
|---|---|---|
| `packages/ui/test/view.occluded-damage.impl.test.ts` | Internal edges: paint timeline view/shadow order and cached order/clip; union masks across multiple dirty roots; masked cell writes with wide pairs/orphan repair/combining marks at mask edges (including writes outside the mask repairing masked neighbors); clip-relative fill tiling phase; exact shadow L footprint/clip; failed-ancestor skip; timeline-incomplete full-compose recovery; zero-clip dirty root still draws once; cache/timeline not mutated by partial replay; reentrant invalidation queues next frame; hostile text parity; all cells/serialized bytes vs full compose | High |

### Integration Tests

| Test | Components | Description |
|---|---|---|
| ST-4 / ST-10 / ST-12 | `createApplication`, `EventLoop`, `RenderRoot`, overlay/popup, Dialog, Input caret | End-to-end frame parity, caret/origin, host-managed bytes, bounded draws with real app tree |

### End-to-End Tests

N/A — headless app/loop integration is the highest available host seam; no terminal process harness
is needed for this rendering change.

## Test Data

### Fixtures Needed

- Shared deterministic fixtures in `packages/ui/test/occluded-damage.fixtures.ts` (block and reveal
  views, transparent catcher, throwing group, mount-pair/oracle, snapshot/parity helpers) plus
  per-test variants for partial-fill/shrinking, wide/hostile text, and throwing views.
- Truecolor and monochrome capability profiles from `resolveCapabilities` with explicit env/platform.
- Full-compose oracle helper: an equivalent mounted tree whose dirty frame is forced through
  `invalidateLayout()`/`setTheme` so both paths produce a full recompose; compare every cell field
  (`char`, `fg`, `bg`, `attrs`, `width`) and serialized bytes.
- Optional draw counters on content views for bounded-work assertions and non-intersecting view
  checks.

### Mock Requirements

- No rendering/state mocks. Use real `View`/`Group`/`Window`/`Dialog`/`Popup`/`Input` and
  `createRenderRoot`/`createEventLoop`/`createApplication`; only existing `FakeRuntimeAdapter`/
  `CaptureStream`/`FakeInput` host doubles from `app-shell.fixtures.ts` for app-run cases if needed.

## Verification Checklist

- [ ] All specification test cases (ST-*) defined with concrete input/output pairs
- [ ] Every ST case traces to a requirement, spec doc, or AR entry
- [ ] Specification tests written BEFORE implementation
- [ ] Specification tests verified to FAIL before implementation (red phase)
- [ ] All specification tests pass after implementation (green phase)
- [ ] Implementation tests written for edge cases and internals
- [ ] All unit / integration tests pass; existing suites remain green
- [ ] Security/wide-cell parity tests compare all cell fields + serialized bytes
- [ ] Serial `yarn perf:check` green; before/after multi-window measurements recorded in evidence

## Verification Commands

- Focused task verify: `yarn workspace @jsvision/ui test` (validated; 2129 tests observed at
  authoring 2026-12-17).
- Package checks: `yarn workspace @jsvision/ui typecheck`, `yarn workspace @jsvision/ui check:docs`.
- Performance: `yarn perf:check` (serial local run; existing budgets unchanged).
- Local gate: `yarn verify:local`; CI owns authoritative `yarn verify`.
