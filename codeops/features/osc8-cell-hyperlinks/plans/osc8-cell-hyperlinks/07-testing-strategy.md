# Testing Strategy: OSC 8 Cell Hyperlinks

> **Document**: 07-testing-strategy.md
> **Parent**: [Index](00-index.md)
> **CodeOps Artifact Schema**: 1

## Testing Overview

### Coverage Goals

| Code type | Target |
|---|---|
| Core URL validation / buffer writes / serializer transitions | 95% behavior coverage via focused spec + impl cases |
| UI DrawContext / masked replay / Surface / RenderRoot | 90% representative behavior via spec + impl cases |
| Showcase story | Registration, metadata, linked cells, capability gating, layout parity |
| Docs/generated | Focused docs-site guide tests and generated surface checks pass |

- Test names state behavior clearly; new specification tests use `ST-N` labels matching this
  document. Expectations derive from `01-requirements.md`, `03-01`/`03-02`, and the AR entries.
- Integration tests cover caps → DrawContext/RenderRoot → ScreenBuffer → serialize and Surface
  operations.
- E2E: N/A — no new process/TTY lifecycle; headless RenderRoot/Surface/story tests are the
  end-to-end composition evidence.

## Test Slices & Groups

N/A — no test map is configured; plans use validated focused task commands for implementation checks,
full package suites at phase gates, and `yarn verify:local` as the local gate. CI owns full `yarn verify`.

## 🚨 Specification Test Cases (MANDATORY — NON-NEGOTIABLE)

> Derived from issue #214 requirements, component specs, and AR entries. Expectations are fixed
> before implementation; never edit spec expectations to match implementation behavior.

### Core URL, Buffer & Serializer

| # | Input / Scenario | Expected Output / Behavior | Source |
|---|---|---|---|
| ST-1 | `sanitizeHyperlinkUrl` with valid `http:`, `https:`, `mailto:` URLs (outer spaces, case, query/fragment), invalid/non-string/empty inputs, whitespace/tab/newline, hostile ESC/BEL/C0/C1 attempts, `javascript:`/`file:`/relative/malformed URLs | Valid URLs return the cleaned original string; non-strings/empty/invalid/whitespace/control/unsupported-scheme/malformed values return `undefined`; `hyperlink()` with valid URL + `caps.osc.hyperlink8` wraps sanitized text in OSC 8 open/close; invalid URL or unsupported caps returns sanitized plain text | R1.2, R1.3, R1.7; AR-03 |
| ST-2 | `ScreenBuffer.set/text/fillRect/box` with `Style.link`; plain rewrite over linked cell; invalid link style; `rows()`/`get()` metadata | Valid links are sanitized and stored on written cells; invalid links store `undefined` and paint plain text; plain writes/blank/orphan repairs clear prior link; `shadow` changes colors only and preserves link; writing a wide glyph stores the same link on lead (`width:2`) and continuation (`width:0`) cells | R1.1, R1.5; AR-02, AR-05 |
| ST-3 | `ScreenBuffer.clone`, `copyFrom`, and `Surface.at`/`resize` after linked writes | Clone/copyFrom reproduce links cell-for-cell; `Surface.at` exposes frozen link metadata; `Surface.resize` preserves retained links and clears dropped areas; clear/plain fill removes links | R1.5; AR-05 |
| ST-4 | `serialize()` full paint and damage diff for cells without links | Output bytes are identical to the pre-feature serializer behavior (run merging, cursor moves, SGR, resets, sync wrapping), and never contain OSC 8 open/close sequences | R1.4; AR-04 |
| ST-5 | `serialize()` linked run with `caps.osc.hyperlink8` true vs false; adjacent same-link same-style cells; style change within same link; adjacent different links; link removal; overlap/out-of-order link spans across a diff | Supported: linked run emits one OSC 8 open before SGR, coalesced glyphs, one OSC 8 close before `SGR_RESET`; style/link/unchanged boundaries close and reopen correctly; link-only changes/removals are damage and emit transitions; out-of-order/overlapping spans serialize correctly; unsupported: no OSC 8 sequences and plain text with identical cursor/glyph layout | R1.3, R1.4; AR-04 |
| ST-6 | Linked wide/emoji glyph, wide continuation-only link change, and frame with links ending at last row/cell with `sync2026` on/off | Wide/emoji linked runs open/close around the whole glyph/pad; changed continuation re-emits lead with continuation style/link and closes link; every link is closed before `SGR_RESET`, before `SYNC_END` when enabled, and before output ends; sync markers remain outermost | R1.3, R1.4; AR-04 |
| ST-7 | Hostile `link` values injected through `Style.link`, including raw ESC/BEL/OSC terminators; direct cell mutation via `get()` to invalid/raw link; `hyperlink()` text path with hostile text | No raw escape-sequence injection occurs: text and URLs are sanitized/validated at write and serializer defensively drops/normalizes invalid links; hostile input output equals safe equivalent or plain text; no extra OSC sequence opens | R1.2; AR-03, AR-04 |
| ST-8 | `DrawContext` linked text/fill/box/clipping and masked dirty replay: draw linked span, repaint overlapping/adjacent plain and linked cells; clear link on orphan repair; `RenderRoot` mount/flush with linked view and `setCaps` toggle of `caps.osc.hyperlink8` | Linked cells receive sanitized link in unmasked and masked writes; plain masked writes clear link; orphan repairs clear link; clipped/wide spans preserve layout and link on kept cells; serialized output emits OSC 8 only when caps support it, including after dirty replay/repaint and caps changes | R1.1, R1.3, R1.5; AR-02, AR-04, AR-05 |

### UI, Surface & Showcase

| # | Test Case | Source |
|---|---|---|
| ST-9 — UI `DrawContext` and `RenderRoot` linked spans | Covered by UI spec file cases mirroring ST-8: normal/masked/clip/wide writes, orphan clear, dirty replay, caps gating, link changes damage. | R1.1, R1.3–R1.5; AR-02, AR-04, AR-05 |
| ST-10 — `Surface` link lifecycle | `Surface.set`/getDrawContext link writes, `at()` frozen copy, `resize` preservation, `clear` removal, version bumps on link-affecting writes. | R1.5; AR-05 |
| ST-11 — Hostile UI link path | Hostile style.link through DrawContext/Surface never injects escape bytes; invalid degrades to plain painted text. | R1.2; AR-03, AR-05 |
| ST-12 — Kitchen-sink hyperlinks story | Story `foundations/hyperlinks` is registered with unique metadata, paints non-empty text and linked cells for its spans, serializes with OSC 8 under supported caps and without OSC 8 under unsupported caps, keeps identical cell-width layout and shared content rows while its status row truthfully reflects caps, and stays unclipped at realistic/narrow sizes (54×12, 48×12). | R1.6; AR-06, AR-10 |
| ST-13 — Docs-site guide contract | Guide snippets remain valid/public and focused guide tests pass with the new cell-link section and capability note; generated surfaces check green. | R1.6; AR-08 |

## Test Categories

### Specification Tests (from ST-cases above)

| Test File | ST Cases Covered | Component |
|---|---|---|
| `packages/core/test/osc8-hyperlinks.spec.test.ts` | ST-1–ST-7 | Core URL validation, buffer, serializer |
| `packages/ui/test/osc8-hyperlinks.spec.test.ts` | ST-8–ST-11 (UI/DrawContext/RenderRoot/Surface portions) | UI pipeline |
| `packages/examples/test/hyperlinks-story.spec.test.ts` | ST-12 | Kitchen-sink showcase |
| Existing guide/doc contract tests | ST-13 (and existing ST coverage) | Docs-site |

### Implementation Tests (edge cases, internals)

| Test File | Description | Priority |
|---|---|---|
| `packages/core/test/osc8-hyperlinks.impl.test.ts` | Serializer transition internals, wide continuation-only link change, link-free byte parity fixtures, direct cell mutation defense, link clearing/orphan/blank, clone/copyFrom, hostile/multiline URLs, extra buffer/serializer edges | High |
| `packages/ui/test/osc8-hyperlinks.impl.test.ts` | Masked replay link write/clear/orphan edges, RenderRoot caps toggle/damage/frame-end closure, Surface resize/at/clear/version edges, hostile DrawContext/Surface inputs | High |

### Integration Tests

| Test | Components | Description |
|---|---|---|
| Caps→DrawContext→RenderRoot→serialize | Core caps + UI view + RenderRoot + serializer | Mount linked custom view; verify linked cell metadata, OSC 8 gating, dirty repaint and caps toggle behavior |
| Surface lifecycle | Surface + DrawContext + core buffer | Linked writes, resize/clear, frozen reads, repaint version behavior |
| Showcase story | Kitchen-sink story + RenderRoot | Mount story headlessly under supported/unsupported caps; verify painted/linked content and serialization gating |

### End-to-End Tests

| Scenario | Steps | Expected Result |
|---|---|---|
| N/A | — | No new process/TTY lifecycle; headless render-root/story tests cover the composition path |

## Test Data

### Fixtures Needed

- Deterministic caps via `resolveCapabilities({ env: {}, platform: 'linux', override: { osc: { hyperlink8: true/false }, sync2026: true/false, unicode: {...} } }).profile`.
- Valid URLs: `https://example.com/docs?q=1#top`, `http://example.com`, `mailto:dev@example.com`.
- Invalid/hostile URLs: `''`, `'   '`, `'javascript:alert(1)'`, `'file:///etc/passwd'`, `'/relative'`,
  `'https://example.com/a b'`, `'https://example.com/\x1b]8;;x\x07'`, `'https://example.com/\t'`,
  non-string runtime object/number, malformed `https://`.
- Wide/emoji text: `'界'`, `'😀'`, `'👩‍💻'`, mixed ASCII/CJK; styles with attrs/colors/link;
  previous/current buffer pairs for link add/change/remove/overlap/out-of-order diffs.
- Samples for docs/story: fixed labels and stable URLs; deterministic selection only (no network).

### Mock Requirements

Prefer real `ScreenBuffer`, `DrawContext`, `RenderRoot`, `Surface`, and built-in `URL`. No mocks are
required; capability profiles are passed deterministically through `resolveCapabilities` overrides.

## Verification Checklist

- [ ] All specification test cases (ST-1–ST-13) defined with concrete input/output pairs
- [ ] Every ST case traces to a requirement, spec doc, or AR entry
- [ ] Specification tests written BEFORE implementation
- [ ] Specification tests verified to FAIL before implementation (red phase)
- [ ] All specification tests pass after implementation (green phase)
- [ ] Implementation tests written for edge cases and internals
- [ ] All unit/integration tests pass and no regressions in existing tests
- [ ] Full package suites at phase gates, focused docs checks, generated surfaces, and `yarn verify:local` pass
- [ ] Showcase story registered and smoke test passes; `06-execution-evidence.md` updated
