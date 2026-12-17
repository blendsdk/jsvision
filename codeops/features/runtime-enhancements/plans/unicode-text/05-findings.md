# Findings Ledger: unicode-text

## Review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 1 | MAJOR | core/render/buffer | fixed |
| RV-002 | 1 | MINOR | core/render/glyphs | fixed |

### Phase 1 review evidence

- Reviewer: `phase-reviewer` on phase diff against baseline tree `ac428d676196d38054477b07ae4840b2ccdfdff4`; 2 findings (1 MAJOR, 1 MINOR), no CRITICAL.
- RV-001 fix: `ScreenBuffer.box` writes border chrome as one cell per column (`writeChrome`) and `fillRect`
  tiles wide clusters inside the rectangle, clipping an odd trailing column to a space; covered by
  ambiguous-wide border/fill tests.
- RV-002 fix: `fallbackGlyph` scans every code point in a cell cluster before deciding non-UTF-8
  fallback; covered by the ASCII-base keycap fallback test.
- Re-review (scoped to the fix diff): both RV-001 and RV-002 resolved; no findings remain.
- File-size check: `packages/core/test/unicode-text.spec.test.ts` measured 364 test lines (signal 300);
  dispatched judge returned `split` with a width/screen-buffer seam. Per the spec-test rule it is not
  split during this plan and remains a follow-up mini-plan candidate.

## Phase 2 review findings

| Finding | Phase | Severity | Area | Ruling |
|---|---|---|---|---|
| RV-001 | 2 | MAJOR | ui/editor-width | fixed |
| RV-002 | 2 | MAJOR | ui/surface-version | fixed |
| RV-003 | 2 | MINOR | ui/label | fixed |
| RV-004 | 2 | MINOR | ui/calendar-metrics | fixed |
| RV-005 | 2 | MINOR | ui/table-example | fixed |
| RV-006 | 2 | MINOR | ui/tests | fixed |

### Phase 2 review evidence

- Reviewer: `phase-reviewer` on the phase diff against baseline tree `402b8fb955572133e2115760e1d20f226d9c2a60`;
  6 findings (2 MAJOR, 4 MINOR), no CRITICAL.
- RV-001 fix: editor width mode is synced from the draw context and threaded through caret/mouse
  geometry (`editor-width.ts`, `editor.ts`, `editor-draw.ts`, `editor-actions.ts`).
- RV-002 fix: `Surface.getDrawContext` chrome writers now bump the surface version after each
  delegated chrome write; covered by an impl test.
- RV-003 fix: `Label` positions hotkey runs by cumulative display widths under the active caps mode.
- RV-004 fix: `headerLine` JSDoc/contract states its four single-cell arrow chrome columns and active
  mode block accurately; Calendar draws arrows with chrome writes.
- RV-005 fix: `alignCell` example uses public `stringWidth` with a whole 2-column emoji cluster.
- RV-006 fix: ST-13 editor delegation moved into the UI spec; impl tests cover rendered ProgressBar
  blocks and composed ButtonGroup width-mode rendering.
- Necessary chrome hardening from strict ambiguous-width tables: single-cell chrome draws in
  ScrollBar, ListRows, TreeRows, MenuPopup, DropdownIcon, ColorSwatch, Splitter, Desktop pattern,
  SurfaceView cell copy, Cluster markers, ProgressBar/Button/Switch/Slider/TabStrip/Calendar/frame/
  GridRows use internal chrome writers so layouts remain aligned under `ambiguous-wide`.
- File-size check: render-root reduced to 676 lines by extracting `caps-equal.ts`; new UI spec/impl
  tests are 298/265 lines; no files remain at `assess` status.
- Re-review (scoped to the fix + chrome hardening diff): RV-001..RV-006 resolved; chrome hardening
  has no issues found.
