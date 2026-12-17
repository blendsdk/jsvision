# Execution Evidence: OSC 8 Cell Hyperlinks (Issue #214)

## Delivered

- `@jsvision/core`: additive `Cell.link?: string` / `Style.link?: string`; public
  `sanitizeHyperlinkUrl()` with `http:`/`https:`/`mailto:` allowlist, control stripping,
  whitespace/control rejection, and WHATWG URL validation; `hyperlink()` uses the same boundary;
  `ScreenBuffer` applies/clears/shares/copies links across writes, orphans, wide cells, fills, box,
  shadow, fill-constructor, `copyFrom`, and `clone`; `serialize()` treats link changes as damage,
  coalesces same style/link runs, emits OSC 8 open/close only when `caps.osc.hyperlink8` is true,
  closes before resets/frame/sync end, re-sanitizes at emit, and keeps link-free bytes unchanged.
- `@jsvision/ui`: `DrawContext` propagates links through normal/masked writes, fill/box, and
  orphan repair; `Surface.at`/`resize` preserve/expose links and clear links on clipped wide halves;
  `SurfaceView.draw` forwards sanitized cell links; `DrawContext` JSDoc documents the link style
  contract with examples.
- Showcase: `foundations/hyperlinks` kitchen-sink story demonstrates linked spans, unclipped
  capability status, and plain-text fallback; registered in `stories/index.ts`; focused story spec
  covers metadata, linked cells, OSC 8 gating, width-layout/shared-row parity, and 54×12/48×12
  unclipped status/hints.
- Docs/generated: `guide/text-unicode-and-cells.md` (linked text cells section + public snippets),
  `guide/terminal-capabilities.md` (caps gating note), `guide/untrusted-text.md` (URL boundary),
  `CHANGELOG.md` Unreleased entry; regenerated `tools/jsvision-skill/references/api/` and
  docs-site API outputs.

## Specification-first evidence

- Core red phase: `osc8-hyperlinks.spec.test.ts` recorded 10 failed / 1 passed before
  implementation (link-free exact-byte baseline passed); green 11/11.
- UI red phase: `osc8-hyperlinks.spec.test.ts` recorded 5 failed / 5 before implementation; green
  5/5. Examples story spec red phase: 3 failed / 3; green 3/3.
- Implementation tests added after green: core `osc8-hyperlinks.impl.test.ts` 11 tests; UI
  `osc8-hyperlinks.impl.test.ts` 5 tests.

## Verification

| Check | Result |
|---|---|
| Core focused (OSC 8 spec/impl + baseline OSC/serialize/security/buffer) | 9 files / 75 tests passed |
| Core full unit suite | 135 files / 930 tests passed |
| UI focused (OSC 8 spec/impl + DrawContext/RenderRoot/Surface/SurfaceView) | 10 files / 73 tests passed |
| UI full unit suite | 366 files / 2185 tests passed |
| Examples hyperlinks story + kitchen-sink smoke | 2 files / 77 tests passed |
| Examples API reference/skill tests | 3 files / 13 tests passed |
| Docs-site focused guides (text/capability/untrusted) | 3 files / 51 tests passed |
| `packages/core` typecheck / `check:docs` | passed (0 banned refs, 0 missing @example) |
| `packages/ui` typecheck / `check:docs` | passed (0 banned refs, 0 missing @example) |
| `packages/examples` typecheck | passed |
| `yarn skill:api` / `yarn workspace @jsvision/docs-site docs:api` | completed; skill API surfaces refreshed |
| `yarn skill:check` | PASS — all integrity checks green |
| `yarn lint:fix` / `yarn verify:local` | passed; changed files clean on final review |
| CI authoritative `yarn verify` | owned by CI after push (not run locally) |

## Review and remediation

- Phase 1 independent correctness/security review: no critical/major; three minor findings fixed
  (constructor fill links, JSDoc wording, spec fixture utf8 correction recorded).
- Phase 2 independent correctness/security review: three major and three minor findings fixed —
  `SurfaceView.draw` link propagation, unclipped/responsive showcase story, stronger story parity
  oracle with unmount, Surface resize clipped-wide link clearing, dead DrawContext defaults, and
  accurate DrawContext JSDoc/examples. Runtime decision recorded as AR-10; findings table in
  `05-findings.md`.
- File-size check (`codeops_file_size.py changed`): all changed source/test files under thresholds
  (largest source `draw-context.ts` 637 lines < 700; new tests 161/151/73 lines < 300); no split
  verdict or registry row required.

## Acceptance criteria (issue #214)

| Criterion | Evidence |
|---|---|
| Views render linked spans via public API; unsupported terminals show plain text with identical layout | `Style.link`/`Cell.link` through ScreenBuffer/DrawContext/Surface/SurfaceView; specs ST-1–ST-12 + story fallback parity |
| URLs and text sanitized; no raw escape-sequence injection path | `sanitizeHyperlinkUrl` allowlist/control/whitespace validation; `hyperlink()`, buffer/DrawContext/Surface writes, and serializer emit-time re-validation; ST-1/ST-7/ST-11 |
| Link changes, removal, overlap/out-of-order, wide/emoji, sync, damage diffs serialize and close before frame end | Core/UI specs + impl tests; serializer per-run open/close before reset/frame/sync end; wide continuation/fallback coverage |
| Existing OSC/serialize specs green; new specs/impl tests cover capability gating and sanitization; focused checks + `yarn verify:local` pass | Full core/UI/example/docs results above; existing OSC/serialize/security suites included in core focused/full passes |
| Public JSDoc/examples, docs-site guidance, kitchen-sink/showcase coverage | Core/UI JSDoc examples, guide sections, CHANGELOG, generated surfaces, `foundations/hyperlinks` story + spec |
