## Preflight Report: Keyboard Protocol & Capability Truth Plan — Iteration 2 (Final)

> **Status**: ✅ PREFLIGHT PASSED — all 8 findings resolved (0 critical, 5 major, 3 minor, 0 observations)
> **Iteration**: 2 (initial scan found PF-001..PF-008; delegated resolutions applied to the plan documents; re-scan verified all resolved with 0 new findings)
> **Artifact**: Implementation plan at `codeops/features/runtime-enhancements/plans/keyboard-protocol/` (9 documents; initial manifest hash `sha256:385ea2c2b89d548d9c48ce5edf6719c4ae8a6368db0f743cfef58922d54ed4e1`; final manifest content hash `sha256:580e93f34f0fb839ae45cd516995cdd6470b7a7c2914d0258c896f33b3febbba`, computed over sorted per-file SHA-256 lines excluding this report)
> **Iteration History**: Iteration 1 found 8 findings (PF-001..PF-008); all fixes applied to the plan documents; Iteration 2 re-scanned all 13 dimensions and verified no residual/new findings.
> **Audit Target**: All documents in `codeops/features/runtime-enhancements/plans/keyboard-protocol/` — `00-index.md`, `00-ambiguity-register.md`, `01-requirements.md`, `02-current-state.md`, `03-01-option-modes-restore.md`, `03-02-decoder-grammar.md`, `03-03-capability-truth.md`, `07-testing-strategy.md`, `99-execution-plan.md`
> **Context Documents**: `requirements/RD-03-keyboard-protocol-capability-truth.md`, `requirements/RD-02-unicode-grapheme-text.md`, `requirements/00-ambiguity-register.md`, `requirements/README.md`, root `AGENTS.md` (read to test claims; not audited as targets)
> **Codebase Grounded**: 40+ source/test/doc files examined, 50+ references verified against current HEAD `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` (0 unverifiable); upstream protocol/terminal-support facts verified against current vendor/spec documentation
> **Independence**: uniform-effort — inline 13-dimension scan grounded in current code, one independent blind challenger for the MAJOR batch (same model family); artifact authored earlier in commit `1ad0ddcb7`, not in this session
> **Scope Mode**: strict (no `--explore-scope`)
> **Auto-design**: Active — root invocation ID `preflight-keyboard-protocol-20261217-01`, policy version 1
> **Issue Capture**: Repo integration is off — `codeops/codeops.json` has no `repo` section (no issue candidate sections written; run `setup-repo` to enable issue capture and CI watching)
> **Auto-commit note**: `--auto-commit` is not a preflight option in the installed skill (it belongs to `exec-plan`); per the user objective it is treated as explicit authorization to apply the delegated plan resolutions, update the preflight report/roadmap, and commit the result.
> **Domain Lenses**: compiler-and-language (protocol decoder grammar, escape-sequence semantics, modifier/event filtering, error class, conformance/fuzz tests) applied; no persistent-schema/migration or network-domain lens selected.
> **Last Updated**: 2026-12-17

### Codebase Context Summary

**Tech Stack:** Node ≥22 ESM TypeScript monorepo; Yarn 1 workspaces; Turborepo; Vitest spec/impl split; ESLint + Prettier; VitePress docs; zero runtime dependencies.

**Architecture:** `@jsvision/core` owns the pure input decoder (`keys.ts`/`decoder.ts`/`events.ts`), host lifecycle/restore/modes, capability detection/profiles/table/probe, rendering; `@jsvision/ui` owns `Application`/`runApplication` option plumbing and the event loop. Generated API/skill references derive from public JSDoc and barrels.

**Key Files Examined:**
- Core input: `packages/core/src/engine/input/{keys,decoder,events}.ts`; `packages/core/test/{input-keyboard,input-function-keys,input-function-keys.impl,input-hardening,input-corpus,input-demux,input-responses.impl}.test.ts` and fixtures
- Core host: `packages/core/src/engine/host/{types,modes,host,restore,signals,diagnostics}.ts`; `packages/core/test/{host,host.impl,host-modes,host-lifecycle,host-security,host-doubles}.test.ts`
- Core capability: `packages/core/src/engine/capability/{table,query,responses,profile,index,detect,defaults}.ts`; `packages/core/test/{capability-detect.spec,capability-query.spec,capability-table.impl,capability-platform.spec,capability-hardening.spec,input-demux.spec}.test.ts`
- UI: `packages/ui/src/app/{application,run,index}.ts`, `packages/ui/src/index.ts`, UI run/host tests
- Docs/config: `packages/docs-site/guide/{keyboard-and-clipboard,terminal-capabilities}.md`, `packages/docs-site/test/{keyboard-and-clipboard-guide.spec,terminal-capabilities-guide.spec}.test.ts`, root/core/ui manifests, `AGENTS.md`
- RD-01 post-baseline changes: `host.ts` (387 lines, frozen `effectiveCaps`/`renderSerialized`), `run.ts` (215 lines, host-managed startup), `HostOptions`/`RenderRoot` seams

**Key Observations:**
- `decodeSs3` supports only exact unparameterized `ESC O <final>`; `ESC O 1;2A` currently drops `ESC O 1` then leaks `;`, `2`, `A` as printable keys. Plan claimed existing modified SS3 coverage falsely.
- `decodeCsi` CSI-u branch parses only exact `KITTY_FUNCTION_KEYS` 57364..57375 with ≤2 semicolon params; colon subfields/xterm `27;mod;code~`/printable scalars drop. Existing immutable `input-function-keys.spec.test.ts:100-112` pins zero events for `CSI 99999u`, `CSI 57364:2u`, `CSI 57364;2;3u`.
- `capability-detect.spec.test.ts:180-188` ST-11 expects `reasons.keyboard === 'default'` for iTerm.app; adding an iTerm2 table keyboard field makes `detect.ts:117-135` mark `'table'`.
- `responses.ts` `RuntimeHint` only has `sync2026`; `ResponseMatch.kind` and `QueryResponse.kind` (`input/events.ts:98`) omit keyboard reply kinds; probe reply values were unbounded in the plan.
- `ModeOptions` is only `{ focus?: boolean }`; `RestoreContext` only threads focus; no resolved keyboard selection helper exists. Host original `caps` (not `effectiveCaps`) drives input decoding/mode setup/restore.
- Upstream evidence checked for capability table: WezTerm `enable_kitty_keyboard` defaults `false` (`https://wezterm.org/config/lua/config/enable_kitty_keyboard.html`) while modifyOtherKeys works via `CSI > 4 ; 2 m` since 20221119 (`https://wezterm.org/config/key-encoding.html`); Windows Terminal Kitty support in 1.25+ (`https://github.com/microsoft/terminal/pull/19817`); xterm.js DEC 2026 in 6.0+ (`https://github.com/xtermjs/xterm.js/pull/5453`); iTerm2 Kitty since ~3.5; Alacritty 0.13+; Ghostty `TERM=xterm-ghostty`/`TERM_PROGRAM=ghostty` and OSC/Kitty behavior documented by Ghostty. Kitty protocol grammar (`CSI key:alternates;mod:event;text u`, query/push/pop) verified against Kitty protocol docs; xterm modifyOtherKeys/XTQMODKEYS grammar verified against xterm ctlseqs.
- Current HEAD width-mode/emoji consumption: `UnicodeCaps.widthMode` only compared in `render-root.ts` and passed to explicit `charWidth`; `emoji` only compared in `capsEqual`; no width-model API exists; RD-02/unicode-text plan is not yet executed.

### Summary by Dimension

| # | Dimension | Findings | Highest Severity |
|---|-----------|----------|------------------|
| 1 | Ambiguities | 1 (PF-006) | 🟡 MINOR |
| 2 | Implicit Assumptions | 1 (PF-004) | 🟠 MAJOR |
| 3 | Logical Contradictions | 0 | — |
| 4 | Completeness Gaps | 0 (co-filed in PF-003/PF-005) | — |
| 5 | Dependency Issues | 1 (PF-005) | 🟠 MAJOR |
| 6 | Feasibility Concerns | 0 | — |
| 7 | Testability | 0 (co-filed in PF-001/PF-002) | — |
| 8 | Security Blind Spots | 1 (PF-007) | 🟡 MINOR |
| 9 | Edge Cases | 0 (co-filed in PF-003) | — |
| 10 | Scope Creep Indicators | 0 | — |
| 11 | Ordering & Sequencing | 0 (co-filed in PF-005) | — |
| 12 | Consistency | 0 | — |
| 13 | Codebase Alignment | 4 (PF-001, PF-002, PF-003, PF-008) | 🟠 MAJOR |

### Summary by Severity

| Severity | Count | Status |
|----------|-------|--------|
| 🔴 CRITICAL | 0 | — |
| 🟠 MAJOR | 5 | ✅ all resolved (delegated, plan updated, Iteration 2 verified) |
| 🟡 MINOR | 3 | ✅ all resolved (delegated, plan updated, Iteration 2 verified) |
| 🔵 OBSERVATION | 0 | — |

---

## Findings

### PF-001: CSI-u grammar conflicts with immutable `input-function-keys.spec.test.ts` and omits exact colon/text validation 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Test Impact) / 7 Testability / 1 Ambiguities
**Location:** `00-ambiguity-register.md` AR-04; `03-02-decoder-grammar.md` Proposed Changes/Implementation Details/Error Handling/Testing; `07-testing-strategy.md` Overview/ST-4/ST-5/Checklist; `99-execution-plan.md` Phase 1
**Codebase Evidence:**
- `packages/core/test/input-function-keys.spec.test.ts:100-112` (immutable oracle) asserts zero events for `\x1b[99999u`, `\x1b[57364:2u`, `\x1b[57364;2;3u` (plus invalid modifiers/F13/Linux forms).
- Current `keys.ts:239-251` accepts only exact `KITTY_FUNCTION_KEYS` with semicolon params; `99999` decimal is U+1869F, a valid printable Unicode scalar outside PUA, so RD-03 R3.3's "valid printable Unicode scalar values" makes it a printable key event. The existing oracle cannot remain unchanged.
- Kitty protocol grammar is `CSI unicode-key:shifted-key:base-layout-key ; modifiers:event-type ; text-as-codepoints u` (text field colon-separated codepoints); plan only said "require decimal fields within safe integer bounds" and "drop unsupported colon/extra shapes", leaving acceptance/drop ambiguous for colon alternates/text.
**The Problem:** Implementing the plan as written breaks the immutable oracle or forces an out-of-spec narrow decoder; undefined colon/text validation also creates hostile-input/drop ambiguity (control codepoint alternate/text forms such as `57364:2u`/`57364;2;3u`).
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Define exact validation: first key field decimal/safe; alternate fields colon-separated printable scalars validated/ignored; text colon-separated decimal printable scalars validated/ignored (flag 1 only); reject empty/non-decimal/overflow/control/PUA-out-of-range; preserve `57364:2u`/`57364;2;3u` drops as invalid control alternate/text; explicitly amend only the `input-function-keys.spec.test.ts` `99999u` case to printable U+1869F and add printable-scalar spec cases | Satisfies RD-03 while keeping all other existing expectations; exact hostile-input rules | Requires one recorded requirements-driven spec-oracle amendment |
| B | Restrict printable CSI-u to BMP/<=65535 or drop unknown numeric codes | Keeps old `99999u` oracle | Violates RD-03 valid printable scalar/astral behavior; arbitrary hard limit |
| C | Keep grammar vague and fix later | No plan edit | Implementation/test drift; spec conflict unresolved |

**Recommendation:** Option A — pin validation rules and make the single `99999u` oracle amendment explicit.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Protocol-grammar parsing/testing detail within RD-03 R3.3/R3.4; the product behavior is already approved
- **Objective:** Produce an exact, secure CSI-u grammar that satisfies RD-03 and preserves every non-superseded oracle
- **Decision:** Option A — strict decimal/safe fields; validated colon alternates + colon-separated printable text scalars parsed/ignored for flag 1; preserve `57364:2u`/`57364;2;3u` drops via control validation; explicitly amend `99999u` to printable U+1869F; add spec/impl cases
- **Evidence:** `input-function-keys.spec.test.ts:100-112`; `keys.ts:239-251`; Kitty protocol grammar/flag docs; RD-03 R3.3/R3.4
- **Rejected alternatives:** B (violates RD-03 printable scalar requirement); C (ambiguity/spec conflict)
- **Strongest counterargument:** Some may read "immutable spec" as forbidding any spec edit; rebuttal: RD-03 explicitly changes the byte-to-key contract for valid printable scalars, so keeping the old `99999u` expectation is impossible; it is recorded as a requirements-driven oracle amendment, not implementation-driven expectation fitting
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed; recommended exact colon/text validation and single explicit oracle amendment)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** RD-03 drops printable Unicode scalar CSI-u support, or Kitty text/alternate fields must affect emitted events (flags 4/16 become in scope)
- **Applied:** Updated AR-04/AR-06, 00-index, 01, 02-current-state, 03-02, 07, 99 Phase 1

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-002: Adding iTerm2 `keyboard.kittyFlags` breaks immutable `capability-detect.spec.test.ts` ST-11 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Test Impact)
**Location:** `00-ambiguity-register.md` AR-05/AR-06; `03-03-capability-truth.md` table additions/testing; `07-testing-strategy.md` ST-7/Checklist; `99-execution-plan.md` Phase 3 expected modification set/tasks
**Codebase Evidence:** `packages/core/test/capability-detect.spec.test.ts:180-188` resolves `env: { COLORTERM: 'truecolor', TERM_PROGRAM: 'iTerm.app' }` and asserts `reasons.keyboard === 'default'` ("no layer touches keyboard"). `table.ts:24-34` iTerm.app entry has no keyboard; adding `keyboard: { kittyFlags: true }` makes `detect.ts:117-135` resolve keyboard from `'table'`, so ST-11 fails. Plan expected mod set omitted this spec.
**The Problem:** Plan says existing suites stay green while its required iTerm2 table entry changes the reason trace asserted by an immutable spec.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Explicitly amend `capability-detect.spec.test.ts` ST-11 to expect `reasons.keyboard === 'table'` (comment iTerm2 supplies Kitty support) and add keyboard reason assertions | Truthful reason trace; satisfies RD-03 R3.6; keeps other assertions | One requirements-driven spec expectation update |
| B | Omit iTerm2 keyboard field to keep reason `'default'` | Avoids spec edit | Violates RD-03 R3.6 explicit iTerm2 kittyFlags requirement |
| C | Change reason semantics to ignore table keyboard | No field change | Breaks documented per-field reason model and other tests |

**Recommendation:** Option A — amend ST-11 with recorded rationale.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Test-oracle maintenance for an RD-03-mandated capability field; no new behavior
- **Objective:** Keep reason trace/test aligned with the required iTerm2 table entry without weakening detection semantics
- **Decision:** Option A — update ST-11 expectation to `'table'` and add keyboard cap/reason assertions in new spec
- **Evidence:** `capability-detect.spec.test.ts:180-188`; `table.ts:24-34`; `detect.ts:117-135`; RD-03 R3.6
- **Rejected alternatives:** B (violates RD-03); C (breaks reason model)
- **Strongest counterargument:** iTerm2 Kitty support is version-dependent (~3.5+), so a static claim can overpromise older builds; still RD-03 R3.6 mandates the field, and the plan now adds version caveats/live probe refinement
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** RD-03 removes the iTerm2 kittyFlags table requirement or reason trace semantics change
- **Applied:** Updated AR-06, 01 preconditions, 02-current-state, 03-03 testing/table, 07 overview/ST-7, 99 Phase 3

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-003: Plan claims existing modified SS3 coverage, but parameterized SS3 leaks trailing printable keys 🟠 MAJOR

**Dimension:** 13 Codebase Alignment (Stale Assumption) / 8 Security Blind Spots / 9 Edge Cases
**Location:** `03-02-decoder-grammar.md` Architecture/Proposed Changes; `01-requirements.md` decisions; `02-current-state.md`; `07-testing-strategy.md` ST-5; `00-ambiguity-register.md` AR-04/AR-07
**Codebase Evidence:** `packages/core/src/engine/input/keys.ts:170-186` `decodeSs3` expects exact `ESC O <final>` (3 bytes); for `ESC O 1;2A`, it drops `ESC O 1` (unknown final `'1'`) then decoder continues at `;`, `2`, `A`, emitting three printable key events. No modified SS3 form exists; only unmodified SS3 cursor/f1–f4 are supported (`input-keyboard.spec.test.ts:41-43`, `input-keyboard.impl.test.ts:84-89`). Existing modified arrows use `CSI 1;mod A` (`keys.ts:275-278`).
**The Problem:** Plan claimed "existing modified arrow/navigation CSI/SS3 forms remain coverage" — false for SS3 — and provided no whole-drop rule/test for parameterized SS3, leaving a terminal-input decoder leak path open.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Narrow claim to existing unparameterized SS3 + modified CSI arrow/nav forms; add explicit rule to consume/drop whole parameterized/malformed SS3 through its final without emitting any keys; add split-chunk/hostile tests; keep modified SS3 decoding out of scope | Fixes real leak/security issue with minimal scope; honest coverage wording | Does not enable modified SS3 decoding (not required by Kitty/xterm scope) |
| B | Implement parameterized modified SS3 decoding | Supports potential legacy terminals | Adds unrequired protocol surface/complexity; not in RD-03 wanted list |
| C | Leave current behavior | No change | Keeps trailing-key leak and false plan claim |

**Recommendation:** Option A — whole-sequence safe drop and corrected scope wording.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Decoder drop/resync hardening within RD-03 R3.4 security scope; no new product capability
- **Objective:** Ensure all malformed/unsupported SS3 inputs are consumed safely without key leakage and plan claims match code
- **Decision:** Option A — parameterized/malformed SS3 consumed through final and dropped whole (incomplete carries); modified SS3 decoding explicitly out of scope; update wording/tests
- **Evidence:** `keys.ts:170-186`; `input-keyboard.spec/impl` SS3 lines; RD-03 R3.4
- **Rejected alternatives:** B (scope creep beyond RD-03); C (leak/false claim)
- **Strongest counterargument:** RD-03 R3.3's wording could be read as requiring modified SS3 decoding; however the decoder never had it, Kitty/xterm scope uses CSI forms, and the security-correct minimal fix is safe whole-drop with explicit exclusion
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed; leak demonstrated)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** A real terminal/support requirement requires decoding parameterized SS3 modified keys or RD scope expands to it
- **Applied:** Updated AR-04/AR-07, 01 decisions, 02 current-state/gaps/risks, 03-02 proposed/details/error/testing, 07 ST-5/security/impl, 99 Phase 1

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-004: Terminal support table additions lack evidence/version/config caveats; WezTerm static `kittyFlags` overclaims default behavior 🟠 MAJOR

**Dimension:** 2 Implicit Assumptions / 13 Codebase Alignment (Capability truth)
**Location:** `00-ambiguity-register.md` AR-05; `03-03-capability-truth.md` Proposed Changes/Error Handling; `07-testing-strategy.md` ST-7/ST-8; `99-execution-plan.md` Phase 3 task 3.2.1
**Codebase Evidence/External Documentation:**
- WezTerm docs (`https://wezterm.org/config/lua/config/enable_kitty_keyboard.html`): `enable_kitty_keyboard = false` by default; sequence requests are honored only when set `true`. `https://wezterm.org/config/key-encoding.html`: modifyOtherKeys support since 20221119 and works when receiving `CSI > 4 ; 2 m`.
- Windows Terminal Kitty support landed in 1.25+ (`https://github.com/microsoft/terminal/pull/19817`); `WT_SESSION` env has no version discriminator.
- xterm.js synchronized output (DEC 2026) landed in 6.0 (`https://github.com/xtermjs/xterm.js/pull/5453`, release 6.0.0); `TERM_PROGRAM=vscode` has no version discriminator.
- iTerm2 Kitty support since ~3.5; Alacritty 0.13+; Ghostty sets `TERM=xterm-ghostty`/`TERM_PROGRAM=ghostty` and documents Kitty/OSC/mode 2026 support.
- Current `table.ts:44-110` has no source citations and lacks iTerm2 keyboard; plan said "only documented verified entries" without evidence URLs/caveats.
**The Problem:** Static env-table entries cannot condition on config/version; claiming WezTerm Kitty support unconditionally while default config ignores pushes misleads users (`auto` pushes Kitty that default WezTerm ignores while modifyOtherKeys would work), and WT/VS Code older builds also differ. Without citations/caveats the capability-truth goal is not met.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Keep RD-required table fields, add a verified-support evidence table (URLs/versions/caveats) in plan/docs, and document support-vs-activation/defaults precisely: WezTerm requires `enable_kitty_keyboard=true` (default off; fallback legacy; live probe detects actual reply; modifyOtherKeys works), WT 1.25+/VS Code xterm.js 6.0+ caveats, iTerm2 3.5+/Alacritty 0.13+; tests pin fields/caveats | Truthful docs while satisfying RD-03 R3.6/AR-12; actionable user guidance; auditable evidence | Static profile still cannot encode per-user config/version; caveat docs/live probe are the bounded solution |
| B | Drop WezTerm/WT/VS Code version-dependent static fields despite RD R3.6 | Avoids static overclaim | Contradicts governing RD-03 requirement; auto would not select protocol on capable builds without probe/override |
| C | Keep plan uncited/uncaveated | Fewest edits | Violates capability truth goal; misleading defaults/older builds |

**Recommendation:** Option A — evidence-backed caveats plus truthful docs/tests while retaining RD-required fields.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Documentation/evidence and test detail for RD-03-mandated capability fields; no change to approved table field set or activation precedence
- **Objective:** Make terminal support claims auditable and truthful about configuration/version limits without contradicting RD-03 R3.6
- **Decision:** Option A — add evidence/caveat table (WezTerm default-off config, WT 1.25+, VS Code xterm.js 6.0+, iTerm2/Alacritty minimums) in plan/docs and tests; document static support vs activation/live probe/legacy fallback
- **Evidence:** Upstream docs/PRs cited above; `table.ts` structure; RD-03 R3.6/R3.7; AR-12 auto precedence
- **Rejected alternatives:** B (contradicts RD-03 R3.6); C (untruthful/uncited)
- **Strongest counterargument:** Truthful caveats do not change `auto` on default WezTerm (Kitty push ignored; modifyOtherKeys available); however RD-03 fixes the table fields/precedence, so caveats + live probe/override guidance are the compliant fix within plan scope
- **Confidence:** Med-High — depends on docs accurately reflecting terminal config/version behavior
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A, medium-high confidence; noted auto/WezTerm caveat)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** RD-03 changes auto selection to prefer modifyOtherKeys/probe for config-dependent terminals, or a terminal removes/adds support
- **Applied:** Updated AR-05, 00-index, 01, 02-current-state, 03-03 evidence table/details/error/testing, 07 ST-7/ST-8, 99 Phase 3 task 3.2.1

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-005: Phase 3 docs overclaim RD-02 behavior before unicode-text exists and cite nonexistent "width models"; dependency not declared 🟠 MAJOR

**Dimension:** 5 Dependency Issues / 11 Ordering & Sequencing / 13 Codebase Alignment
**Location:** `01-requirements.md` Scope/Dependencies; `03-03-capability-truth.md` Capability/docs truth; `02-current-state.md` Dependencies/Risks; `99-execution-plan.md` Phase 3; `00-index.md` Key Decisions
**Codebase Evidence:** `packages/core/src/engine/capability/profile.ts:36-39` has no field JSDoc; grep shows `widthMode` only compared in `render-root.ts:302` and passed to explicit `charWidth` calls; `emoji` only compared in `capsEqual`; no renderer consumes `widthMode`/`emoji` and no "width models" API exists. RD-02/unicode-text plan is a separate unexecuted plan; keyboard plan only declared a soft relationship.
**The Problem:** If keyboard-plan Phase 3 runs before unicode-text (or independently), JSDoc/guides would claim widthMode consumption/emoji cluster width and a nonexistent override mechanism, violating capability truth.
**Options:**

| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Declare unicode-text/RD-02 plan as a precondition/order gate for Phase 3 truth-doc tasks; document actual post-RD-02 behavior (widthMode consumed by RD-02; emoji advisory not consumed; remove width-model override wording); tests/checks verify after RD-02 | Truthful docs at execution time; clear ordering | Phase 3 waits for RD-02 plan completion |
| B | Keep soft dependency and use conditional/future wording | Plan can run standalone | Docs become vague/conditional and risk contradicting shipped API |
| C | Ignore dependency | Smallest edit | Ships false docs/nonexistent concept |

**Recommendation:** Option A — explicit prerequisite/gate and truthful actual-behavior wording.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Plan sequencing/documentation truth within authorized scope; no new product behavior
- **Objective:** Prevent shipping false capability documentation and make the cross-plan ordering explicit
- **Decision:** Option A — add unicode-text/RD-02 precondition to Phase 3 and docs; describe widthMode consumption only once shipped; emoji advisory not consumed; remove width-model override wording; add tests/checks
- **Evidence:** `profile.ts:36-39`; grep results for widthMode/emoji/no width model API; RD-03 R3.7; RD-02 plan status
- **Rejected alternatives:** B (vague/conditional); C (false docs)
- **Strongest counterargument:** Roadmap order already runs unicode-text before keyboard-protocol, making dependency implicit; explicit precondition/gate is still needed for standalone execution and truthfulness
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MAJOR confirmed)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** unicode-text plan is abandoned/deferred or RD-02 removes widthMode propagation; emoji field becomes consumed by renderer
- **Applied:** Updated 00-index, 01 preconditions/decisions/acceptance, 02 current-state/dependencies/risks, 03-03 overview/proposed/error/testing, 07 ST-8/checklist, 99 Phase 3/preconditions/dependencies

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-006: Internal protocol/response-kind contracts were underspecified 🟡 MINOR

**Dimension:** 1 Ambiguities
**Location:** `03-01-option-modes-restore.md` Implementation Details; `03-03-capability-truth.md` Implementation Details; `00-ambiguity-register.md` AR-03/AR-05; `99-execution-plan.md` Phase 2/3
**Codebase Evidence:** `modes.ts:20-23` `ModeOptions` currently `{ focus?: boolean }`; `restore.ts:21-30` `RestoreContext` only focus; plan said "ModeOptions accepts resolved selection (or host computes once)" without exact name/type/helper export. `responses.ts:22-30` `ResponseMatch.kind` and `input/events.ts:98` `QueryResponse.kind` admit only existing four kinds; plan didn't name extension kinds or require updating events.ts.
**The Problem:** Implementers/tests could choose different field names/kinds, breaking strict-inverse tests and public `QueryResponse.kind` typing/docs.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Pin `ResolvedKeyboardProtocol = 'kitty' \| 'modifyOtherKeys' \| null`; `ModeOptions.keyboardProtocol?`/`RestoreContext.keyboardProtocol?`; `resolveKeyboardProtocol` exported only from `host/modes.ts` (not barrel); add `'kitty-flags' \| 'xtqmodkeys'` to both response/query kind unions | Deterministic internal/public types; clear tests/docs | Small API/type additions |
| B | Leave names/kind values to implementation | No plan edit | Type/test drift risk |

**Recommendation:** Option A — pin exact internal contracts and query kinds.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Internal interface naming/type extension within authorized host/capability work
- **Objective:** Make host mode threading and query demux contracts precise and compile/test verifiable
- **Decision:** Option A — exact `ResolvedKeyboardProtocol`, `ModeOptions`/`RestoreContext` fields, modes-only helper export, named `kitty-flags`/`xtqmodkeys` kinds in both unions with tests/docs
- **Evidence:** `modes.ts:20-23`, `restore.ts:21-30`, `responses.ts:22-30`, `events.ts:98`
- **Rejected alternatives:** B (drift risk)
- **Strongest counterargument:** Names are easy to adjust during implementation; however `QueryResponse.kind` is public and strict-inverse/restore tests depend on a precise internal option shape
- **Confidence:** High
- **Hardening:** Independent blind challenger — **Challenger: converged** (Option A; MINOR confirmed)
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** Public `QueryResponse.kind` is replaced by opaque classification or ModeOptions becomes a public host API
- **Applied:** Updated AR-03/AR-05/AR-06, 01 decisions, 02-current-state relevant files, 03-01/03-03 implementation details/testing, 07 ST cases/impl, 99 Phase 2/3 tasks

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-007: Probe reply value bounds and `0` semantics were unspecified (untrusted reply overclaim/overflow risk) 🟡 MINOR

**Dimension:** 8 Security Blind Spots / 9 Edge Cases / 7 Testability
**Location:** `03-03-capability-truth.md` Proposed Changes/Implementation Details/Error Handling/Testing; `07-testing-strategy.md` ST-6/Security; `00-ambiguity-register.md` AR-05
**Codebase Evidence:** `responses.ts` currently matches DECRPM value `0` as no sync hint and any non-zero as supported; plan added `CSI ? <flags> u` and `CSI > 4 ; <value> m` without value bounds or explanation. XTQMODKEYS uses `65535` for unavailable resources in xterm; `0` can mean supported but currently disabled; unbounded decimal flags/value could overflow/misstate capability support.
**The Problem:** Malicious/malformed replies with huge values or `65535`/unsupported values could set keyboard capability hints falsely or overflow parsing, and tests could misinterpret `0` as unsupported (bad auto selection) or supported for `65535`.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Bound Kitty flags to 0..65535 (0 = supported/current flags off) and XTQMODKEYS value to 0..3 (0 = supported/currently off; 65535/unavailable/out-of-range/malformed not matched); tests for bounds/overflow and query kinds | Secure/total parser; correct support semantics | Slightly stricter matcher than generic decimal |
| B | Accept any decimal digits | Simple | Overflow/65535 false hints; undefined 0 semantics |
| C | Reject all 0 values | Avoids off-state confusion | Wrongly treats supported-but-disabled terminal as unsupported; auto won't enable protocol |

**Recommendation:** Option A — bounded values with documented `0` support semantics and rejects.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Untrusted-response validation and tests inside RD-03 R3.5 security scope
- **Objective:** Total, bounded probe reply parsing with truthful support detection
- **Decision:** Option A — Kitty flags 0..65535 (0 supported/off) → kittyFlags true; XTQMODKEYS 0..3 (0 supported/off) → modifyOtherKeys true; 65535/out-of-range/overflow/malformed → no hint/passthrough; tests for bounds/kinds
- **Evidence:** Kitty protocol query reply; xterm XTQMODKEYS docs/control-codes evidence; `responses.ts` existing exact grammar; RD-03 R3.5 security
- **Rejected alternatives:** B (unsafe/overflow); C (wrong support semantics)
- **Strongest counterargument:** Some xterm resources report 65535 as unavailable sentinel; treating it as unsupported avoids false hints, while valid current levels 0–3 remain supported
- **Confidence:** High
- **Hardening:** Independent blind challenger identified the missing bound issue; accepted and verified
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** A terminal legitimately reports values outside 0..3 for modifyOtherKeys or flags outside 16-bit range with documented semantics
- **Applied:** Updated AR-05, 03-03 proposed/details/error/testing, 07 ST-6/security, 99 Phase 3 tasks

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

### PF-008: Current-state baseline/line counts and host changes are stale after RD-01 🟡 MINOR

**Dimension:** 13 Codebase Alignment (Stale Assumptions)
**Location:** `02-current-state.md` Baseline/Existing Implementation/Relevant Files/File-size verdicts/Gaps/Risks; `00-ambiguity-register.md` AR-08; `99-execution-plan.md` Phase 1/2 expected modification sets
**Codebase Evidence:** Baseline was `72fe7c55a`; current HEAD `7eb3dbbac` includes RD-01 changes: `host.ts` 387 lines with frozen `effectiveCaps`/`renderSerialized`, `run.ts` 215 with host-managed startup, `HostOptions`/run option attachments, `RenderRoot.setCaps`; plan listed host.ts 349/run.ts 184 and omitted these seams. Also `input-function-keys.spec.test.ts` now 134 lines and SS3 parameterized leak behavior wasn't noted; `ResponseMatch`/`QueryResponse.kind` omission wasn't noted.
**The Problem:** Stale current-state data can mislead implementers about existing lifecycle behavior, file sizes, and tests; baseline refresh is required for codebase-grounded execution.
**Options:**
| Option | Description | Pros | Cons |
|---|---|---|---|
| A | Rebaseline current-state to HEAD, refresh line counts/file-size verdicts, document RD-01 host/run seams and working-input caps rule, note existing SS3/oracle/query-kind gaps | Accurate recon; no file-size blocker (all touched files <700) | Small docs churn |
| B | Leave baseline historical | Minimal edit | Stale assumptions and missed RD-01 interactions |

**Recommendation:** Option A — refresh current-state and add the noted evidence.
**Resolution (Delegated — auto-design):**
- **Authority:** AI — delegated by `--auto-design`
- **Eligibility:** Planning recon accuracy inside authorized plan
- **Objective:** Keep plan grounded in current HEAD and capture RD-01 host/run context
- **Decision:** Option A — rebaseline to `7eb3dbbac...`, refresh lines/files/risks/SS3/oracle/query-kind notes, refreshed AR-08 baseline sizes
- **Evidence:** `git rev-parse HEAD`; `wc -l` current files; `host.ts:242-255` original caps mode setup; `host/types.ts:118-149`; `run.ts:89-115`
- **Rejected alternatives:** B (stale)
- **Strongest counterargument:** Line counts are detail, but RD-01 changed host startup/caps and run context plumbing that this plan touches; factual refresh prevents missed integration details
- **Confidence:** High
- **Hardening:** In-context layers; no separate challenger required for MINOR
- **Policy version:** 1
- **Root invocation ID:** `preflight-keyboard-protocol-20261217-01`
- **Reopen triggers:** Additional host/run changes land before execution or file sizes cross 700 lines
- **Applied:** Updated 02-current-state baseline/What Exists/Relevant Files/File-size verdicts/Gaps/Dependencies/Risks, 00-ambiguity AR-08, 03-01 original-caps note

**User Decision:** Resolved — delegated resolution applied; verified Iteration 2.

---

## Resolution Ledger

| Finding | Severity | Decision | Fix status |
|---|---|---|---|
| PF-001 | 🟠 MAJOR | Exact CSI-u colon/text/printable-scalar validation; preserve `57364:2u`/`57364;2;3u` drops; amend only `99999u` oracle to printable U+1869F | ✅ Resolved — applied & Iteration 2 verified |
| PF-002 | 🟠 MAJOR | Amend `capability-detect.spec.test.ts` ST-11 iTerm `reasons.keyboard` to `'table'`; add reason assertions | ✅ Resolved — applied & Iteration 2 verified |
| PF-003 | 🟠 MAJOR | Narrow SS3 claim to existing unparameterized forms; consume/drop parameterized SS3 whole without leaked keys; tests | ✅ Resolved — applied & Iteration 2 verified |
| PF-004 | 🟠 MAJOR | Add verified upstream evidence/version/config caveats table (WezTerm default off, WT 1.25+, VS Code xterm.js 6.0+, iTerm2/Alacritty); docs/tests; keep RD fields | ✅ Resolved — applied & Iteration 2 verified |
| PF-005 | 🟠 MAJOR | Declare unicode-text/RD-02 prerequisite for Phase 3 truth docs; describe shipped behavior; remove nonexistent width-model claim | ✅ Resolved — applied & Iteration 2 verified |
| PF-006 | 🟡 MINOR | Pin `ResolvedKeyboardProtocol`, `ModeOptions`/`RestoreContext` fields, modes-only helper export, `'kitty-flags'`/`'xtqmodkeys'` kinds in both unions | ✅ Resolved — applied & Iteration 2 verified |
| PF-007 | 🟡 MINOR | Bound Kitty flags 0–65535 and XTQMODKEYS 0–3; value 0 supported/off; reject 65535/unavailable/out-of-range/overflow; tests | ✅ Resolved — applied & Iteration 2 verified |
| PF-008 | 🟡 MINOR | Rebaseline current-state to HEAD `7eb3dbbac`; refresh line counts, RD-01 seams, SS3/oracle/query-kind gaps and files | ✅ Resolved — applied & Iteration 2 verified |

**Pass tier:** ✅ PREFLIGHT PASSED — all 8 findings resolved (0 critical, 5 major, 3 minor, 0 observations); Iteration 2 found 0 new findings. Roadmap synchronized: `keyboard-protocol` advanced to `Plan Preflighted` (🔬).

### Iteration 2 Verification

- Re-read all nine plan documents after edits; verified each finding's required change is present and no prior contradiction remains (grep/diff checks for stale baseline hashes/line counts, removed "modified CSI/SS3"/"width models", updated oracle-amendment and evidence/caveat text).
- Re-checked codebase/upstream grounding against HEAD `7eb3dbbacfb6f40bcf239cfa754d2fba46b1238a` and cited Kitty/xterm/WezTerm/Windows Terminal/xterm.js/iTerm2/Alacritty/Ghostty sources.
- Deliberate two-oracle amendment and RD-02 prerequisite/documentation truth fixes are recorded in plan and report; no remaining critical/major finding. Document verification: `git diff --check` clean; `yarn verify:local` run before commit (CI owns authoritative `yarn verify`).
