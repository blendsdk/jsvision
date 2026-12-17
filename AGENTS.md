<!-- CODEOPS-PROJECT:START -->

# Project guidance

- This is a Node 22+, ESM TypeScript monorepo managed with Yarn 1 workspaces and Turborepo.
- `develop` is the CodeOps integration branch; the remote repository's default branch is `master`.
- Conventional Commits are enforced through commitlint and the Husky commit-message hook.
- Never add a `Co-authored-by` trailer. Local hooks and CI reject all additional co-author
  attribution, including attribution to AI tools.
- Public SDK packages live under `packages/`; consumer-facing documentation lives in
  `packages/docs-site/`.
- Use `yarn verify:local` as the normal local gate; it checks only changed files for whitespace,
  formatting, and lint errors. Add the smallest relevant package-local `typecheck`, `test`, or
  `check:docs` command when behavior needs coverage. CI owns the authoritative full `yarn verify`
  gate; do not routinely run that complete gate locally unless the user explicitly requests it.
- `tools/jsvision-skill/` is the canonical agent-neutral JSVision skill. Its generated API pages
  under `tools/jsvision-skill/references/api/` are refreshed from the public package barrels with
  `node scripts/gen-skill-api.mjs`; never edit those pages by hand. Keep consumer skill scripts
  independent of this monorepo at runtime: resolve JSVision and development tools from the consumer
  project, validate paths, and never install dependencies without explicit authorization.
- CodeOps lifecycle artifacts and configuration live under `codeops/`.

<!-- CODEOPS-PROJECT:END -->

## Prime directive (NON-NEGOTIABLE)

> **Before the final `git push` that opens or updates a pull request, always run `yarn lint:fix`.**
> Auto-fix every lint and format violation on the branch locally, then stage and commit whatever it
> changes, so the PR lands green. CI must never be the first place a fixable lint/format error
> surfaces. No PR-bound push goes out until `yarn lint:fix` has run and the working tree is clean.

## Conventions

- **ESM-only**, zero runtime dependencies (pure-JS only; the `check:deps` guard enforces no native deps).
- **Foundation-first layering** with a single public entry point (`src/engine/index.ts`); every later
  module under `src/engine/**` is re-exported there. Target 200–500 lines per file.
- **NodeNext import specifiers** use the `.js` extension even for `.ts` sources (e.g.
  `from './version.js'`).
- **Tests in `test/` only** — do not colocate tests with source.
- Public/exported symbols carry JSDoc (purpose, params, returns, side effects).
- **Grounded options & recommendations** — filter out non-viable options (no strawmen), second-guess
  each, ground any code-modifying option in the real code, and lead with a recommendation and its
  reason; match ceremony to stakes.

## Git conventions

- Never add a `Co-authored-by` trailer. Repository hooks and CI reject all additional co-author
  attribution, including attribution to AI tools.
- **Commit scope:** the area touched — `scaffold`, `package`, `toolchain`, `packaging`, `tests`,
  `docs`, or the engine subsystem name.
- **Default branch:** `master` • **Integration branch:** `develop` • **Remote:** `origin` →
  `git@github.com:blendsdk/jsvision.git`.
- **Pre-push lint (NON-NEGOTIABLE).** Run `yarn lint:fix` before the final `git push` that creates or
  updates a PR, then commit any files it changed. This applies auto-fixable lint/format issues locally
  so the PR does not break CI. See the [Prime directive](#prime-directive-non-negotiable) above.

## Documentation for users & AI agents (NON-NEGOTIABLE)

> Every JSDoc comment on a public or exported symbol is written for the people and agents that
> **use** this framework — never for its maintainers. The doc a consumer (or an AI agent) reads on
> hover **is** the API contract. **Decode-the-code archaeology, plan/requirement IDs, and internal
> process notes never appear in shipped code.** Canonical worklist + guard: `JSDOC-CLEANUP-PLAN.md`.

- **Audience.** Public JSDoc explains, to someone who has never seen the source, _what a symbol is,
  what it does, how to use it, and what to watch out for_. AI agents feed directly on these docs and
  their `@example`s — treat every example as executable spec: realistic, correct, copy-pasteable.

- **BANNED in all shipped code (`packages/*/src`), in JSDoc _and_ code comments:**
  - CodeOps process IDs — `RD-`, `PA-`, `AR-`, `PF-`, `HR-`, `GATE-`, `AC-`, `ST-`, `ADR-`, `DEF-`,
    `FR-`, `RT-`, `PL-`, and any `codeops/…`, `plans/…`, `requirements/…` path. These reference files
    that are being removed; a reference to a deleted file is worse than no reference.
  - Turbo Vision / C++ provenance — `t*.cpp`/`*.h` citations, `getColor(N)` palette-chain
    archaeology, "faithful to `TButton::draw`" notes. Fidelity is a **build-time** discipline (see
    the TV porting guideline below), not a shipped-code artifact; the SDK will diverge from TV over
    time and these notes will only mislead.
  - This is a **semantic rewrite, not a delete**: keep the _behavior_ an ID annotated ("enabled by
    default"), drop the _code_ ("(PA-3)").

- **REQUIRED on every public / exported symbol** (anything re-exported from a package `index.ts`):
  1. A lead sentence stating what it is / does, in plain language.
  2. The behaviors, constraints, and gotchas a caller must know (ordering rules, reactive-vs-
     imperative seams, footguns such as a missing `measure()` collapsing a view to `{0,0}`).
  3. `@param` / `@returns` for every parameter and return value.
  4. An **`@example`** with real, copy-pasteable usage. Examples are for AI consumption first — make
     them correct enough to paste and run.

- **Code comments — comment _why_, not _what_, and proactively explain anything above a junior
  developer's level.** Non-obvious algorithms, invariants, subtle ordering/lifecycle dependencies,
  and "why it is done this way" decisions get a short comment so a junior can follow the code.
  Trivial lines get nothing. No maintainer traceability — a note useful only to a maintainer belongs
  in the commit message, not the code.

- **Enforcement.** `scripts/check-jsdoc.mjs` (wired into `yarn verify` + CI) fails on any banned
  reference and on any public export missing an `@example`. Guard-first: it is the objective
  done-criterion for the cleanup and the regression gate afterward. The build is not green while it
  fails.

- **Scope.** Shipped source only (`packages/*/src`). Out of scope: this `AGENTS.md`, `codeops/`, and
  test files (their own conventions). Example/demo code (`packages/examples/`) follows the spirit —
  it is already user-facing and is itself agent-training material.

- **Plan-flow enforcement (make-plan / exec-plan).** A component is NOT `[x]` done until its public
  JSDoc carries an `@example`, its above-junior logic is commented, and `check-jsdoc.mjs` passes for
  its files.

## Turbo Vision fidelity (porting guideline)

> When you port a component that **already exists** in Borland Turbo Vision, decode the original
> first and match its geometry, glyphs, sizing, layout, hit-zones, and colors — don't reimagine a
> shape TV already defined. This is a **build-time discipline for faithful ports only**. It is _not_
> a shipped-code contract: per the documentation directive above, **no TV/C++ provenance is recorded
> in JSDoc or code comments.** New components, and any deliberate divergence from TV, carry no
> fidelity obligation. Detailed checklist: [`codeops/tv-fidelity-gate.md`](codeops/tv-fidelity-gate.md).

- **Source of truth (for the decode, at porting time):** the original Turbo Vision (magiblot/tvision)
  checked out at `/home/gevik/workdir/github/tvision` — `source/tvision/t*.cpp` (drawing/sizing),
  `source/tvision/tvtext1.cpp` (the `frameChars`/glyph tables + `cpAppColor`), `include/tvision/*.h`
  - `include/tvision/app.h`/`dialogs.h` (geometry + the `cpX` palette definitions).

- **DECODE BEFORE (when porting an existing TV component).** Open the original class (e.g.
  `TMenuBox`, `TFrame`, `TButton`, `TInputLine`, `TScrollBar`, `TWindow`, `TDialog`) and decode:
  1. Its `draw()` + sizing (`getRect`/`sizeLimits`/`getItemRect`) — the exact column math, frame/gutter
     insets, padding, fill characters, `markers`/`shadows`/`specialChars`, and hit-zones.
  2. **Every color via the full `getColor(N)` palette chain** — resolve `N` through the view's local
     palette (`cpButton`/`cpInputLine`/…) → owner palette (`cpGrayDialog`/…) → `cpAppColor` → the
     attribute byte `0xHL` (high nibble = bg, low nibble = fg). Color indirection — not glyphs — is
     where fidelity silently breaks (a `TButton` shadow shipped wrong once because `getColor(8)` was
     guessed as "darkGray/black" instead of decoded to `0x70` black-on-lightGray).
  3. Watch for **mode-gated features** the color path enables/disables — e.g. `showMarkers` (the
     `[ ]` brackets) is monochrome-only; on a color palette a `TButton` has **no** brackets.
     Convert CP437 byte glyphs to Unicode (mind East-Asian ambiguous width — prefer unambiguous-narrow
     code points).

- **DIFF AFTER.** Re-open the same `.cpp` and **diff the rendered output against the decode**, cell by
  cell: glyphs, column math, hit-zones, and every resolved color. If they disagree, the code is wrong
  — fix it against the source. **The decode is a working step, not shipped-code content** — it is not
  written into JSDoc or code comments (per the documentation directive above). If an audit trail is
  wanted, put the decode in the commit message.

- **The C++ source outranks a spec test (TV-derived components only).** A `*.spec.test.ts` can encode
  a _mis-decode_ (a button oracle once asserted phantom `[ ]` brackets). So for a TV-derived
  component, if a spec oracle disagrees with a faithful C++ decode, **the spec test is the defect**:
  fix it against the source (a deliberate, narrow exception to "spec tests are immutable", scoped to
  fidelity oracles).

- **No invention for ports.** If the original is unclear or a detail isn't covered, surface it and
  ask — never substitute your own design for theirs. This governs **drawing/geometry/color** for
  components TV actually had; behavior the original couldn't have (truecolor, reactive binding, async
  modality) freely extends TV, and entirely new components have no TV counterpart to match.

- **Deliberately non-faithful components (geometry may diverge from TV — do NOT "restore fidelity").**
  As a recorded decision (see `codeops/_archive/layout-dsl-adoption/requirements/RD-01`), these
  dialogs are laid out with the layout DSL (flex composition), not TV's hand-computed cell geometry.
  Their **behavior** matches TV (input, focus/tab order, validation, colors, return values); only
  their child **positions** may differ, and that difference is intentional:
  `messageBox` / `confirm` / `inputBox`, editor `findDialog` / `replaceDialog` / `confirmBox`,
  `errorBox`, `FileDialog`, `ChDirDialog`, `formDialog`. Do not "port back" their rects to match TV.

## Kitchen-sink showcase (NON-NEGOTIABLE)

> Every user-facing component and capability MUST ship with a live demo ("story") in the
> **kitchen-sink showcase** (`packages/examples/kitchen-sink/`, run
> `yarn workspace @jsvision/examples demo:kitchen`) — a Storybook-for-TUI that is our live selling
> point. **A component is not "done" until its story exists and passes the headless smoke test.** As
> we implement, the showcase grows with us. Canonical gate + plan checklist:
> [`codeops/kitchen-sink-gate.md`](codeops/kitchen-sink-gate.md).

- **The story contract (extensibility).** Adding a component to the showcase = add ONE
  `kitchen-sink/stories/<x>.story.ts` exporting a `Story` (`{ id, category, title, blurb, rd?,
build(ctx) }`) + one line in `stories/index.ts`. `build(ctx)` returns a `Group` of
  absolutely-positioned children within `ctx.width × ctx.height`; the shell owns all chrome
  (menu / status / grey canvas / navigation). A story never touches the desktop or host.
- **UX is a feature — it is the selling point.** Each story gets a one-line blurb, the live
  component, a visible bound-state echo where relevant, and interaction hints. Keep it polished: no
  clipped text, faithful TV colors, and both keyboard + mouse working.
- **Smoke test is mandatory.** Every story must pass `test/kitchen-sink.smoke.spec.test.ts` (mounts
  headlessly, paints something, unique id, required metadata) — the mechanical "the story exists and
  renders" check, no TTY needed.
- **Dogfooding / Navigator seam.** Navigation is menu-driven today (existing TV primitives, zero
  throwaway); when `ListView`/`ScrollBar` upgrade the navigator to a persistent sidebar built from
  the very component it demos, only `kitchen-sink/shell.ts` changes; stories stay untouched.
- **Plan-flow enforcement (make-plan / exec-plan).** For every user-facing component:
  - **make-plan** MUST add a story task to `99-execution-plan.md`: `[ ] Kitchen-sink story for <X>
(+ smoke test)`.
  - **exec-plan** MUST NOT mark the component `[x]` until its story is registered and the smoke test
    passes.
- **Scope.** Every _visual_ component MUST get a story; non-visual capabilities (reactivity,
  capability detection, color downsampling) get one when it is meaningful to show.

## Special rules

- **Spec-first task ordering** (CodeOps): spec tests → red → implement → green → impl tests → verify.
  A `*.spec.test.ts` is an immutable oracle — if it fails after implementation, fix the code, not
  the test.
- `npm audit` is **not** wired into `verify` (it runs in CI and is locally runnable) so audit
  advisories don't block local typecheck/test loops.
- Prettier is scoped to code: `codeops/` is in `.prettierignore` (CodeOps process docs, not code).

## Prime directive: docs-site `template1` (NON-NEGOTIABLE)

When a request says to create or update a docs-site example **“based on `template1`”**, use the
following live-example structure:

1. Build a complete docs application with `demoApp(ctx, { themeMenu: true })`; do not return a bare
   component for the generic stage-window wrapper. Keep `demoApp`'s default **Classic theme**.
2. Put the example inside the shared docs-site `Template1Dialog` from
   `packages/docs-site/src/template1-dialog.ts`, add it to `app.desktop`, and register the example
   with `kind: 'app'` in `packages/docs-site/examples/index.ts`.
3. Construct the `Template1Dialog` with `width` and `height` but no positioned `rect`, so JSVision
   auto-centers it. Size it tightly around the content: by default it must not fill the desktop, and
   the patterned desktop must remain visibly exposed on every side at the standard 80×24 viewport.
   Every template1 dialog is resizable and maximizable, but `startMaximized` must remain `false`
   unless the user explicitly approves maximized startup for that individual example after manual
   review. The complete Data Grid example family is explicitly approved to start maximized.
4. Inset the dialog's content by one cell on every side, in addition to the frame's own inset, so
   controls and text never touch the inside edge of the border. Supply responsive layout behavior
   that preserves this inset and uses the additional room without clipping after resize, maximize,
   and restore. Set `preserveChildHeights: true` for primitive galleries whose direct content
   children all have deliberately authored row heights. For mixed workspaces, pass a predicate that
   preserves labels, buttons, inputs, status text, and instructions while allowing the principal
   grid, editor, list, tree, terminal, canvas, or other workspace pane to grow vertically.
5. Use the theme-controlled `dialog` surface without a custom background. Under the Classic theme,
   the dialog background must match the application's menu-bar background.
6. Keep the showcase alive after opening. `Template1Dialog` is non-closable by default; use a
   separate intentionally closable nested dialog when closing and reopening is part of the
   component demonstration.
7. Make the example a polished interactive showcase, not a minimal smoke sample. Present the
   component's meaningful visual and behavioral states together, exercise reactive behavior where
   applicable, include visible action feedback, mark usable Alt-hotkeys, and provide concise keyboard
   and mouse instructions without clipping.
8. Update the component page's `<PlayExample>` title and blurb to describe the actual interaction.
   Add focused specification coverage that renders the real example and verifies its centered
   compact state, resize/maximize/restore behavior, responsive unclipped content, Classic surface,
   and component-specific states and interactions. When maximized startup is explicitly approved,
   also verify that exact startup state.

The Button Lab in `packages/docs-site/examples/controls/button.ts` remains the canonical content and
interaction reference while existing examples migrate to the shared shell. `Template1Dialog` is the
canonical window-behavior implementation; do not duplicate its resize, maximize, restore, minimum
size, or startup-mode logic in an individual example.

## Prime directive: docs-site `component-page-template1` (NON-NEGOTIABLE)

When a request says to create or update a docs-site component page **“based on
`component-page-template1`”**, produce a complete teaching page modeled on
`packages/docs-site/components/controls/button.md`. The page must teach developers how and when to
use the component; it must not be only a brief description wrapped around a demo or a duplicate of
the generated API reference.

### Required page backbone

Use the following order unless the component has a concrete usability reason to move a section:

1. **Frontmatter and title** — provide an accurate title and a search-friendly description that
   identifies the component, its primary purpose, and its most important behavior.
2. **Overview** — explain what the component is, when to use it, its main capabilities, its state or
   data model, and the most important user-visible behavior. A reader should understand the
   component before seeing code.
3. **Quick usage** — show the normal construction path in one small TypeScript snippet. Include only
   the imports and setup needed to communicate that path.
4. **Primary live example** — provide one polished flagship showcase near the top of the page. Build
   every newly created live example with the docs-site `template1` directive unless the request
   explicitly overrides its shell.
5. **Props or public configuration** — document the constructor shape, option types, defaults,
   reactive getters or signals, and important interactions between options. Use a table when the
   API is naturally tabular. Cover the practical public surface without reproducing the generated
   API reference.
6. **Sizing & layout** — explain natural or measured size, minimum usable dimensions, terminal-cell
   behavior, parent/container requirements, padding, clipping, wrapping, scrolling, and resize
   behavior wherever they apply.
7. **Component-specific sections** — add the sections required to teach the component's actual
   capabilities. Do not force irrelevant generic headings.
8. **Best practices** — give concrete recommendations, common mistakes, preferred helpers, and
   composition guidance. Explain the consequence of ignoring each important recommendation.
9. **Theming** — name the exact theme roles used by the component and map them to visual states or
   regions. Use a compact table when several roles are involved, and call out contrast or fallback
   requirements when relevant.
10. **Related** — link only to genuinely related components or guides, followed by the generated API
    reference.

### Component-specific sections and live examples

Choose component-specific sections from the component's real behavior. Relevant subjects may
include keyboard and mouse interaction, commands and events, reactive state, selection and
navigation, validation, data modeling, columns and sorting, editing, clipboard behavior, scrolling,
virtualization, async work, lifecycle, accessibility, internationalization, performance, host
authorization, security boundaries, or composition with other controls.

A component-specific section may contain **multiple live examples**, and complex components are
expected to use several when that improves teaching:

- Place each live example beside the prose for the behavior it demonstrates; do not collect every
  demo at the top when later sections need focused interaction.
- Give every example a single, explicit learning objective and a unique registry ID. Several
  examples in one section are appropriate when they cover distinct states, workflows, scales, or
  interaction modes.
- Do not create multiple examples that merely repeat the same capability with different sample
  data. Combine closely related states into one lab when comparison is the lesson.
- Make every new example a polished `template1` application: Classic theme, app shell, centered
  padded dialog, visible desktop margin, usable hotkeys, concise instructions, and focused
  specification coverage.
- Update each `<PlayExample>` title and blurb so the reader knows exactly what to try and what the
  example proves.

For a large component, keep the main page complete at the everyday-use level and link to focused
guides for genuinely deep subjects. Do not make readers leave the component page to discover its
basic construction, configuration, sizing, interaction model, or theming.

### Code-snippet standard

Code snippets are explanatory, not miniature applications:

- Demonstrate one concept at a time and show only its essence. Do not add an app shell, unrelated
  controls, sample infrastructure, or defensive plumbing that does not help explain the section.
- Keep imports minimal and use the public package entry point. Names, types, option defaults, helper
  behavior, and control flow must remain accurate even when surrounding application setup is
  intentionally omitted.
- Prefer a short, concrete example over prose-shaped pseudocode. Comments should explain the
  non-obvious reason for a line, not narrate the syntax.
- Split unrelated concepts into separate snippets near the prose that explains them. Do not build
  one accumulating kitchen-sink snippet that readers must mentally dismantle.
- Do not paste the live-example module into the page. The interactive example and the teaching
  snippet serve different purposes.

### Accuracy and completion gate

Before writing, inspect the component's public source, exports, tests, theme roles, existing docs,
and related helpers. Never infer or invent props, defaults, events, commands, keyboard behavior,
layout limits, performance claims, or theme roles.

A page based on `component-page-template1` is complete only when:

- every required backbone section is present or its omission is explicitly justified by the
  component's actual behavior;
- every meaningful public behavior is either taught on the page or linked to a focused guide;
- examples and snippets use current public APIs and do not contradict source or tests;
- all live examples are registered, render without clipping at the standard 80×24 viewport, and
  have focused specification coverage for their stated learning objectives;
- the page links to the generated API reference instead of duplicating its exhaustive signatures;
  and
- focused docs checks and `yarn verify:local` pass locally, with CI responsible for the repository's
  full `yarn verify` gate.

The Button page in `packages/docs-site/components/controls/button.md` is the canonical structural
reference. Preserve its concise, concept-focused teaching style while allowing richer components
such as data grids and code editors to add multiple specialized sections and multiple live examples
within each section.

## Prime directive: docs-site `guide-course-template1` (NON-NEGOTIABLE)

When a request says to create, upgrade, or complete a docs-site Guide course, use this directive.
Guide pages teach developers how to think and work in JSVision from beginner level through advanced,
production-aware use. They are not expanded API summaries, collections of disconnected recipes, or
thin prose around a demo.

`packages/docs-site/guides.json` is the curriculum source of truth. Before changing a Guide page,
inspect its catalog entry, prerequisites, profile, learning outcomes, target live-example count, and
stage. Keep the catalog, Guide sidebar, page, example registry, and tests synchronized. A planned
entry belongs in the learner-facing curriculum but must not enter the visible sidebar until a real
page exists. Never create a placeholder page merely to make a navigation link resolve.

### Documentation boundaries

- **Guide** owns framework mental models, cross-cutting concepts, complete workflows, and application
  architecture.
- **Components** owns individual widgets and the specialist Data Grid and Code Editor courses. Guide
  pages link to those hubs and may teach cross-cutting workflows that use them, but must not duplicate
  their capability chapters.
- **API** owns exhaustive signatures and symbol lookup.
- **Reference** owns architecture evidence, ADRs, generated compatibility data, benchmark evidence,
  security posture, stability policy, and other trust material. A Guide explains how to act on that
  evidence and links to its source.

### Learning contract

Before authoring prose or examples:

1. Read the catalog entry and every prerequisite course it names.
2. Inspect the relevant public source, package exports, public types, defaults, tests, theme roles,
   warnings, existing component pages, specialist hubs, and agent-neutral JSVision skill references.
3. Turn every catalog learning outcome into concrete lessons and observable evidence.
4. State the assumed starting knowledge and what the reader will be able to build, explain, diagnose,
   and verify after the course.
5. Define the course's beginner, intermediate, and advanced boundary. Do not hide required everyday
   behavior in an “advanced” section or defer it entirely to API reference.
6. Identify adjacent courses and remove duplicated teaching. Link to the owning course and give only
   the context needed for the current lesson.

Each major section must answer a learner question. Progress from mental model → smallest useful
example → composition → realistic workflow → advanced behavior → failure recovery → production
judgment. Introduce terminology before using it and explain why a technique is chosen, not only what
to type.

### Course backbone

Use this order unless the subject has a concrete teaching reason to vary it:

1. **Frontmatter and title** — a search-friendly description naming the concept, primary tasks, and
   important behavior.
2. **Course introduction** — audience, prerequisites, final capabilities, and a motivating real-world
   problem.
3. **Mental model** — the smallest accurate conceptual model, including ownership, data flow,
   lifecycle, geometry, or event sequence where relevant.
4. **First useful result** — one minimal public-API snippet that produces a meaningful outcome.
5. **Primary live laboratory** — a polished example near the first complete workflow.
6. **Core lessons** — concept-focused sections that build capability in dependency order.
7. **Composition and integration** — how the subject interacts with layout, reactivity, focus,
   commands, async work, theming, hosts, or packages where relevant.
8. **Advanced behavior** — lifecycle, scaling, customization, authorization, performance, or
   host-specific behavior grounded in the real implementation.
9. **Failure modes and diagnosis** — symptoms, causes, corrections, and the evidence that
   distinguishes similar failures.
10. **Best practices** — specific recommendations with consequences and decision boundaries.
11. **Practice and next steps** — exercises or experiments, related courses, specialist hubs, and
    generated API links.

Use tables for comparisons, state/command mappings, defaults, failure diagnosis, and decision
boundaries. Use a small diagram only when it clarifies a graph, lifecycle, hierarchy, or event flow
better than prose.

Orientation and integration profiles may be shorter, but they still require an explicit audience,
task-oriented flow, accurate snippets, failure guidance, and next steps. Do not inflate installation,
tool integration, native process restoration, or deployment pages with fake interactive demos.

### Code-snippet standard

Snippets are teaching artifacts, not miniature applications:

- Demonstrate one concept at a time with the smallest accurate public API.
- Import only from supported public package entry points. Never teach internal paths.
- Keep setup that matters to the lesson and omit shell, sample-data, or defensive plumbing that does
  not.
- Use real names, defaults, return types, ownership, async behavior, and control flow verified against
  current source and tests. Never use prose-shaped pseudocode in a TypeScript fence.
- Put snippets beside the lesson they explain. Split unrelated ideas instead of accumulating a
  kitchen-sink block.
- Comments explain a non-obvious reason, invariant, security boundary, or cleanup obligation; they do
  not narrate syntax.
- Show broken code only when the failure is the lesson. Mark it clearly, explain the observable
  symptom, and follow it immediately with the correction.
- Never paste a live-example module into Markdown. The lab proves behavior; the snippet isolates the
  idea.
- Do not assign to readonly layout state or bypass lifecycle APIs. Use current helpers such as
  `row`, `col`, `at`, `setLayout`, public command APIs, and owned reactive scopes.

### Live-example standard

Every course uses at least the `requiredLiveExamples` declared in `guides.json`. A zero target
requires a specific `liveExampleException` explaining why an embedded terminal would be misleading;
replace it with an authentic artifact such as a test module, generated matrix, log trace, or deployment
configuration.

For each live laboratory:

- Give it one explicit learning objective and a unique `guides/...` registry ID.
- Place it beside the concept it proves, with a title and blurb that tell the reader what to try and
  what to observe.
- Build every new lab with the docs-site `template1` directive: complete `demoApp` shell, Classic
  theme, centered compact `Template1Dialog`, inset content, visible desktop margin, responsive
  resize/maximize/restore, non-closable main lesson, usable hotkeys, concise instructions, and visible
  action feedback.
- Present meaningful states together when comparison is the lesson. Split labs when interactions,
  workflows, or scaling modes have different learning objectives.
- Use deterministic bounded fixtures. Browser labs must use virtual or explicitly authorized host
  seams and never visitor files, clipboard, network, or other privileged capabilities implicitly.
- Keep the lab alive after opening and make every documented action reachable by keyboard. Add mouse
  interaction when it materially teaches the concept.
- Reuse an existing component or specialist example only when its interaction and framing exactly
  prove the Guide outcome. Update its teaching blurb or build a focused Guide lab otherwise.

### Failure, security, accessibility, and production teaching

Every full course must identify relevant failure modes. Cover invalid input, lifecycle cleanup,
focus loss, clipping, capability degradation, cancellation, stale async work, unsafe text, and host
authorization when the subject crosses those boundaries.

- Never claim terminal, browser, clipboard, filesystem, network, accessibility, performance, or
  security behavior without source or generated evidence.
- Treat keyboard reachability, visible focus, non-color cues, reduced geometry, monochrome, and
  ASCII-safe fallbacks as design requirements, not a final accessibility paragraph.
- Sanitize untrusted display text at the documented boundary, redact sensitive diagnostics, and
  avoid examples that normalize unsafe raw terminal output.
- Label benchmark and compatibility results with their evidence scope. Do not present informational
  measurements as guarantees.
- Show acquisition and cleanup together for timers, subscriptions, modal work, host resources, and
  reactive owners.

### Accuracy and completion gate

A Guide course is complete only when:

- every catalog learning outcome is taught and covered by a specification assertion;
- prerequisites and cross-links resolve, and the page neither duplicates nor contradicts its owning
  component, specialist, API, or Reference material;
- snippets compile where practical and every API, default, event, command, key, lifecycle,
  capability, theme role, and failure claim agrees with source and tests;
- the page contains the required course backbone or records a concrete profile-specific reason for an
  omission;
- every declared live example is registered as `kind: 'app'`, smoke-renders, remains unclipped at the
  standard 80×24 viewport, and has focused specification coverage for compact centering, Classic
  surface, interaction outcomes, resize, maximize, restore, cleanup, and relevant accessibility or
  security behavior;
- failure modes, best practices, exercises/experiments, related courses, specialist hubs, and API
  links are present where relevant;
- `guides.json`, the learner-facing curriculum, and the generated sidebar agree;
- focused docs typecheck/tests, `yarn docs:build`, and `yarn verify:local` pass locally, with CI
  responsible for the repository's full `yarn verify` gate;
  and
- the catalog stage changes to `complete` only in the same verified change that satisfies every
  completion condition.

The completed Layout and Reactive state courses are structural pilots, not unquestionable content
oracles. Re-audit them against this directive when the full curriculum plan reaches their phase.
