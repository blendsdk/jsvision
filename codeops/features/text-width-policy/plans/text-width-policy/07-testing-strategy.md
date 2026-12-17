# Testing Strategy: Text Width Policy & Measurement Cache

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

### Coverage Goals

| Code type | Target |
|---|---|
| Core width policy / emoji rules / cache logic | 95% behavior coverage via focused spec + impl cases |
| UI propagation / controls / geometry | 85% representative consistency + existing suites |
| Docs/examples | JSDoc examples and updated docs-site contract checks pass |

- Test names state behavior: `should [expected behavior] when [condition]` or existing `ST-*: ...`
  style.
- Integration tests cover caps → layout → draw → buffer consistency and `RenderRoot.setCaps` changes.
- E2E: N/A — no new process/TTY lifecycle is introduced; headless `RenderRoot`/`Surface` render tests
  provide the end-to-end composition evidence with existing Vitest.

## Test Slices & Groups

N/A — no test map is configured; plans use validated focused task commands for implementation
checks, full package suites at phase gates, and `yarn verify:local` as the local gate. CI owns full
`yarn verify`.

## 🚨 Specification Test Cases (MANDATORY — NON-NEGOTIABLE)

> Derived from RD-01/plan specs/AR entries. Expectations are fixed before implementation; do not
> edit spec expectations to match implementation behavior. Only the explicitly listed
> requirements-superseded advisory-doc assertions may be deliberately updated.

### Core Policy & Width Rules

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `resolveTextWidthPolicy()` / `'ambiguous-wide'` / `{ widthMode, emoji }` / invalid/custom objects; `stringWidth` with `caps.unicode` | Default `{wcwidth, unknown}`; `'ambiguous-wide'` → `{ambiguous-wide, unknown}`; valid object fields kept; invalid omitted/invalid fields normalize to defaults; `caps.unicode` accepted structurally | RD-01 R1.1, R1.3; AR-02 |
| ST-2 | `stringWidth`/`graphemeWidth` for `😀`, `👨‍👩‍👧`, `👩🏽‍💻`, `❤️`, `🇳🇱`, `1\ufe0f\u20e3`, `界`, `¡`, `e\u0301`, `\u0301`, `\x1b` under `narrow`, `wide`, `unknown`, and ambiguous modes | Narrow: emoji clusters 1, CJK 2, ambiguous `wcwidth` 1 / `ambiguous-wide` 2, combining/controls 0; Wide/unknown: emoji clusters 2, other rules unchanged; default equals legacy result | RD-01 R1.2; AR-03 |
| ST-3 | `charWidth` with policy for emoji presentation/modifier/CJK/ambiguous/combining; default/legacy string args | Narrow emoji presentation/modifier code points 1; wide/unknown 2; CJK 2; ambiguous 1 or 2 by mode; zero/combining/controls 0; legacy string calls unchanged | RD-01 R1.1–R1.2; AR-02, AR-03 |
| ST-4 | `ScreenBuffer` with policy constructor, `setTextWidthPolicy`, `setWidthMode`, per-call `set`/`text` policy, `fillRect`/`box` titles, `clone`/`copyFrom`, narrow/wide/unknown | Narrow emoji occupies one width-1 cell; wide/unknown lead width 2 + continuation; `setWidthMode` preserves emoji policy; per-call overrides win; fill/title/chrome follow active policy; clone preserves policy; copyFrom leaves target policy; legacy calls unchanged | RD-01 R1.1, R1.6; AR-06 |
| ST-5 | Non-string text passed to `stringWidth`/`graphemeWidth`/`graphemeSegments`/boundaries/UI wrappers; invalid/custom policy objects; `caps` mutation; hostile lone surrogates/controls/overlong strings | Non-string throws `TypeError` before cache; invalid policy fields normalize without throw; policy mutation after call cannot change/poison results; cached/uncached widths match; hostile inputs never hang/NaN/throw unexpectedly | RD-01 R1.4–R1.6; AR-04, AR-05 |
| ST-6 | Repeated `stringWidth`/`graphemeSegments` calls for identical non-ASCII text (including via UI `stringWidth`/`Text.measure`); different policy values; ASCII and overlong strings | First call invokes shared `Intl.Segmenter`; subsequent calls of same text hit reuse (segmenter call count does not increase); different policy keys yield their own widths; ASCII fast path/overlong text behave correctly without unbounded retention | RD-01 R1.5, R1.8; AR-04, AR-09 |
| ST-7 | Fill cache with unique non-ASCII strings beyond entry bounds, then retest first string; alternate policies; deterministic LRU order; reset helpers | Cache size remains bounded at configured maxima; oldest entries evict deterministically; evicted strings segment again; policy variants do not collide; reset clears caches; all results equal uncached computation | RD-01 R1.5; AR-04 |

### UI Propagation & Rendering

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-8 | UI `stringWidth`/`glyphWidth`/`clipCellText`/`wrapText` with narrow/wide/unknown policy objects and legacy width-mode strings | Narrow emoji label widths shrink by 1 cell per emoji presentation cluster; `wrapText('😀😀', 2, { emoji:'narrow' })` keeps both clusters on one line; clipping keeps whole clusters; legacy/default results unchanged | RD-01 R1.4, R1.6; AR-05, AR-06 |
| ST-9 | `layout()` / `measure(available, context)` with `{ widthMode, emoji:'narrow' }` and existing `{ widthMode }`; `Text`, `Button`, `Switch`, `StatusItem`, `Calendar`, `measureButtonGroup` | Context passes emoji to measure callbacks; narrow auto-width bounds shrink for emoji labels while CJK/ambiguous rules remain; missing emoji defaults to unknown/wide-compatible; existing width-mode contexts still work | RD-01 R1.4, R1.6; AR-05, AR-07 |
| ST-10 | `DrawContext`/`RenderRoot`/`Surface` rendering emoji text, wraps, box titles, clips, fills under narrow/wide/unknown caps | Under narrow caps emoji clusters store one width-1 cell and next cell is not a continuation; wide/unknown store lead+continuation; box titles/wrap/clipping follow policy without splitting clusters; Surface and per-call caps overrides agree; legacy width-mode tests remain green | RD-01 R1.3–R1.6; AR-03, AR-05, AR-06 |
| ST-11 | `RenderRoot.setCaps` switching `emoji` narrow↔wide/unknown, widthMode, and unrelated caps; flush | Emoji change updates existing buffer policy immediately, schedules nothing, marks pending reflow, and next `flush()` reflows auto-sized bounds/renders new widths; widthMode change still reflows; unrelated caps change stays recompose-only without reflow | RD-01 R1.4; AR-05, AR-07 |
| ST-12 | Representative controls/geometry (`Button`, `Text`, `Label`, `Switch`, `StatusItem`, `ProgressBar`, `GroupBox`, `Window` frame, `messageBox` geometry, `Calendar`, `DataGrid`/`GridRows`/`GridHeader`, `Input`, UI editor `formatLine`/`charPos`/`lineMove`) under narrow/wide/unknown and legacy modes | Measure, draw, clipping, caret/mouse/scroll, row/column geometry, and tab/frame chrome agree with the active policy; no clipping/misalignment; existing wcwidth behavior remains compatible | RD-01 R1.4, R1.6; AR-07, AR-10 |

## Test Categories

### Specification Tests (from ST-cases above)

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/text-width-policy.spec.test.ts` | ST-1–ST-5, full core policy/emoji/ScreenBuffer/validation | Core policy/buffer |
| `packages/ui/test/text-width-policy.spec.test.ts` | ST-6 (UI wrapper), ST-8–ST-9, ST-11 | UI measure/layout/reflow |
| `packages/ui/test/text-width-policy-render.spec.test.ts` | ST-10, ST-12 | UI draw/render/controls/geometry |

### Implementation Tests (edge cases, internals)

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/text-width-policy.impl.test.ts` | ST-6–ST-7 cache reuse/segmenter counting, LRU bounds/eviction, overlong/ASCII bypass, policy mutation safety, reset helpers, hostile strings/parity | High |
| `packages/ui/test/text-width-policy.impl.test.ts` | UI cache reuse, `setCaps` edges/non-scheduling, calendar/grid policy cache keys, Input/editor narrow caret/mouse/scroll edges, Surface resize/clone policy, hostile inputs | High |

### Integration Tests

| Test | Components | Description |
|---|---|---|
| Caps→layout→draw parity | Core policy + `RenderRoot` + `Text`/`Button`/`GroupBox` | Mount auto-sized views with narrow/wide caps; verify bounds and buffer cells agree |
| Representative view sweep | `DataGrid`/`Calendar`/`Input`/`Surface` | Narrow emoji policy keeps geometry and drawn cells aligned; legacy profile unchanged |

### End-to-End Tests

| Scenario | Steps | Expected Result |
|---|---|---|
| N/A | — | No new process/TTY lifecycle; headless render-root tests cover the composition path |

## Test Data

### Fixtures Needed

- Representative clusters: `😀`, `👨‍👩‍👧`, `👩🏽‍💻`, `❤️` (`U+2764 U+FE0F`), `🇳🇱`,
  `1\ufe0f\u20e3`, `界`, `¡`, `e\u0301`, `\u0301`, `\x1b`, lone surrogate `\ud83d`.
- Deterministic capability profiles via `resolveCapabilities({ env:{}, platform:'linux', override:{...} })`
  with `unicode.emoji` narrow/wide/unknown and widthMode variants.
- Policy objects (valid, partial, invalid runtime shapes, mutable object for mutation test) and
  cache-bound fixtures (unique strings generated deterministically).

### Mock Requirements

Prefer real objects/`Intl.Segmenter`; cache-reuse tests may spy on
`Intl.Segmenter.prototype.segment` (a true built-in seam) to count segmentation calls. Use
internal reset helpers in `beforeEach` so cache tests are deterministic.

## Verification Checklist

- [ ] All specification test cases (ST-1–ST-12) defined with concrete input/output pairs
- [ ] Every ST case traces to a requirement, spec doc, or AR entry
- [ ] Specification tests written BEFORE implementation
- [ ] Specification tests verified to FAIL before implementation (red phase)
- [ ] All specification tests pass after implementation (green phase)
- [ ] Implementation tests written for edge cases and internals
- [ ] All focused/full package tests pass and no regressions in existing tests
- [ ] Before/after benchmark recorded in `06-execution-evidence.md`; serial `yarn perf:check` green
- [ ] Superseded advisory docs/oracle assertions updated deliberately with docs; generated
      API/skill surfaces refreshed; focused docs checks + `yarn verify:local` green
