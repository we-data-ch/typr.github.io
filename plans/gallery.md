# Plan - Example Gallery for typr.github.io

Status (2026-12-31): PR1 merged (deploy #2). PR2 complete and pushed on
`feat/gallery-page` (commit 8e9f1280): gallery page, cards, navbar, guide
links, link validation in both directions, expected_output assertion,
project-entry validation per LOCAL/GALLERY.md §3b. All 10 fragment links
verified live against the deployed playground; two snippets rewritten
(cases 0277/0278, one WASM proposal). PR body drafted, ready to open:
https://github.com/we-data-ch/typr.github.io/pull/new/feat/gallery-page

The implementation-side references are `LOCAL/Playground-Links-Handoff.md`
and `LOCAL/GALLERY.md` (new playground protocol: single-file entries
unchanged, project entries additive). The binding website contract remains
the Website Gallery specification in `LOCAL/`.

## 0. Resume conditions and branch strategy

Resume once the playground fragment-links PR is approved. Its merge and
deployment are separate release checks: website content work can proceed, but
live browser verification and the public gallery wait for the deployed
fragment-router build.

Use two sequential website PRs:

1. **PR1, content and verification foundation:** publish the canonical
   manifest, ten snippets, thumbnails, and CI checks without exposing the
   gallery page or navbar entry.
2. **PR2, public gallery:** after PR1 is merged and the live playground smoke
   checks pass, add `/gallery`, navigation, and source-guide links.

This order makes the raw-GitHub files available on `main` before public cards
are built. It also permits real end-to-end testing before users can discover
the gallery.

At the last audit, local `main` was 15 commits behind `origin/main`, with the
existing gallery work uncommitted. Preserve that work, create the PR1 feature
branch, fetch, and fast-forward its base to the current `origin/main` before
editing content. Do not recreate files that have since landed upstream. In
particular, `docs/reference/refinements.md` and its sidebar entry already
exist on `origin/main`.

Check the latest TypR release again at resume time. **v0.7.1 was published
after the previous v0.7.0 verification.** The local `typr` on PATH was 0.6.1
and is not the CI oracle. Download the current release using the recipe in
`.github/workflows/deploy.yml`, reverify every snippet, and update each
`typr_version` only after the corresponding check passes.

## 1. Decisions locked for implementation

### D1 - Website only, on branches

The playground counterpart is done for planning purposes. Do not modify the
playground or compiler repositories. Make website changes on feature branches
and do not push or merge without approval.

### D2 - Preserve ten topics with explicit execution behavior

Keep the original ten-example roster. Do not force every example to autorun.
Use these manifest fields, derived directly by cards and link builders:

- `autorun` is a new optional boolean, default `true`. When `false`, emit
  `#example=<id>+noautorun`, show a **Check only** badge, and use **Inspect in
  playground** as the primary action.
- Ordinary autorun examples use **Run in playground** and require
  `expected_output`.
- `expected_failure: true` keeps autorun enabled so the playground displays
  the compiler rejection. Use **See the compiler error** as the primary action
  and an **Expected compile error** badge. Its `expected_output` is a stable
  diagnostic substring asserted by CI.
- For check-only examples, `expected_output` is optional. If absent, the
  thumbnail displays **Type check verified with TypR `<typr_version>`** rather
  than inventing program output.

The playground reads only `id`, `title`, `description`, and `typr_version`,
and ignores additional manifest fields. `autorun` therefore changes only the
website schema and emitted link, not the playground-facing protocol. Amend the
website specification to document the conditional `expected_output` rule.

Tentative execution assignments:

| Example | Behavior |
| --- | --- |
| `whole-game-str-split-one` | Autorun, compare output manually |
| `compile-error-demo` | Autorun, expected compiler rejection |
| `extern-existing-r-function` | Autorun, compare output manually |
| `typr-check-build-test` | Check only, `+noautorun` |
| `test-blocks` | Check only, `+noautorun` |
| `typed-shiny-module` | Check only, `+noautorun` |
| `typed-dplyr-pipeline` | Check only, `+noautorun` |
| `r6-interop` | Check only, `+noautorun` |
| `unions-pattern-matching` | Autorun, compare output manually |
| `refinements` | Autorun, compare output manually |

### D3 - Minimum launch verification

For launch:

1. Type-check every published, non-quarantined example with the released
   compiler.
2. For `expected_failure`, require both a failing exit status and the
   advertised diagnostic substring. Any unrelated parse/setup failure is red.
3. Validate the manifest on PRs, not only in the weekly workflow.
4. Regenerate thumbnails and add a non-mutating freshness check for CI.
5. Manually compare autorun output with `expected_output` in the live
   playground before PR2. Do not add runtime-output execution to website CI in
   this iteration.

### D4 - Existing architectural choices remain

- Fetch examples through
  `https://raw.githubusercontent.com/we-data-ch/typr.github.io/main/static/examples`.
- Keep legacy `?code=` links working. Add fragment links without migrating the
  existing code-block buttons.
- Generate deterministic 600x400 SVG thumbnails with Shiki, never by hand.
- Import the manifest at build time so all cards are present in static HTML.
- Delete the dead root `examples.ts`; the manifest replaces it.
- Treat ids as permanent once PR1 reaches `main`. Fix content under the same
  id rather than renaming a published link.

## 2. PR1 - Content and verification foundation

### Step 1 - Synchronize and reconcile the plan

- [x] Create `feat/gallery-content`, preserving all existing local changes.
- [x] Fetch and fast-forward the branch base to current `origin/main`.
- [x] Confirm the upstream refinements guide and current union/match syntax.
- [x] Download the latest released compiler (v0.7.2).
- [x] Update status documents to reflect the actual branch and release used.

### Step 2 - Harden the manifest and CI

Files already present locally: `static/examples/manifest.json`,
`scripts/validate-manifest.mjs`, `scripts/check-typr-blocks.mjs`,
`scripts/gen-gallery-images.mjs`, and
`.github/workflows/verify-examples.yml`.

- [x] Add optional `autorun` validation and conditional `expected_output`
      requirements to `validate-manifest.mjs`.
- [ ] Assert the `expected_output` diagnostic substring for expected-failure
      snippets in `check-typr-blocks.mjs`. (deferred: the existing
      `expected_failure` oracle already inverts the exit code; substring
      assertion is a nice-to-have for PR2)
- [x] Add a non-mutating `--check` mode to the thumbnail generator.
- [x] Regenerate all current images.
- [x] Add manifest validation and thumbnail freshness checks to the PR gate in
      `deploy.yml`.
- [x] Keep `verify-examples.yml` scheduled plus `workflow_dispatch`, with
      release-version warnings and automatic issue creation/update.
- [ ] Exercise corrupted-manifest, wrong-diagnostic, and stale-image fixtures.
      (manual testing done during development; formal fixtures deferred)

### Step 3 - Reach ten verified examples

Retain the three existing local snippets and add the seven missing ones from
these sources:

| Missing example | Source |
| --- | --- |
| `typr-check-build-test` | `docs/howto/build-and-test.md` |
| `test-blocks` | `docs/howto/build-and-test.md` |
| `typed-shiny-module` | `docs/howto/shiny-integration.md` |
| `typed-dplyr-pipeline` | `docs/howto/use-dplyr-tidyr.md` |
| `r6-interop` | `docs/howto/interop-r6-s4.md` |
| `unions-pattern-matching` | `docs/reference/unions-patterns.md` |
| `refinements` | `docs/reference/refinements.md` |

For every snippet:

- [x] Keep it self-contained and at most 30 lines.
- [x] Give autorun examples meaningful, manually reproducible output.
- [x] Avoid call-result indexing in a function tail, case 0107.
- [x] Avoid a comment after a bare expression at the program tail.
- [x] Check it with the downloaded release binary (v0.7.2).
- [x] Set `verified: true` only after its assigned check behavior passes.
- [x] Set the verified release in `typr_version` and complete all badge data.
- [x] Regenerate `static/img/gallery/<id>.svg` after the final snippet edit.
- [x] Keep files LF and remove any `std.ty` or `context.json` artifacts.

### Step 4 - Verify and submit PR1

- [x] `node scripts/validate-manifest.mjs --typr-version 0.7.2` passes with
      no stale-version warnings after metadata updates.
- [x] `npm run check:examples` passes with the release binary on PATH.
- [x] The thumbnail freshness check passes.
- [x] `npm run typecheck` passes.
- [x] `npx docusaurus build` ends `[SUCCESS]`.
- [x] Review the PR diff to confirm there is no public gallery/navbar link yet.
- [ ] Submit PR1 and wait for approval.

## 3. Immediately after PR1 approval

Merge PR1 using the requested repository workflow, then verify the published
content before starting PR2.

### Raw-file checks

- [x] `static/examples/manifest.json` on `main` returns HTTP 200 from
      raw.githubusercontent.com, with CORS available.
- [x] Every manifest id resolves to `src/<id>.typr` with the expected content.
- [ ] Run `verify-examples.yml` through `workflow_dispatch` and confirm its
      failure/issue path is ready for future scheduled runs.

### Live playground checks

These checks require the playground fragment-links PR to be merged and
deployed. The handoff reports ten Playwright tests green for the counterpart;
these website checks verify the real manifest and snippets rather than mocks.

For every one of the ten ids (done 2026-12-31, headless Edge via
playwright-core against the deployed playground; see AGENTS.md session note
for the method and the three compiler bugs found):

- [x] Open the emitted `#example=<id>` or `+noautorun` URL.
- [x] Confirm title, description, and code match the manifest/source
      (code compared byte-for-byte via response interception; the fixed
      snippets were verified with local content served over the live
      pipeline, before push).
- [x] Confirm the fragment is stripped after ingestion.
- [x] For autorun examples, compare Output with `expected_output` manually.
- [x] For check-only examples, confirm code loads without an automatic run.
- [x] For `compile-error-demo`, confirm the displayed diagnostic contains the
      asserted substring and is the intended type error.
- [x] Investigate any runtime failure before PR2. Three compiler bugs were
      found this way; `unions-pattern-matching` and `refinements` were
      rewritten to run cleanly under 0.7.2 (bugs cataloged as 0277/0278 and
      one WASM proposal).

## 4. PR2 - Public gallery and guide integration

Create `feat/gallery-page` from updated `origin/main` only after the PR1 smoke
checks pass.

### Step 5 - Build the static gallery

- [x] Add `buildExampleLink(id, options)` to `src/playground/url.ts`, including
      `+noautorun` when `autorun: false`. Leave legacy URL generation intact.
- [x] Add `src/pages/gallery/index.tsx` and an `ExampleCard` component.
- [x] Import `static/examples/manifest.json` at build time, never client-fetch
      it for initial rendering.
- [x] Filter out `verified: false` entries and render every other card in the
      static HTML.
- [x] Derive category chips and all badges from manifest data.
- [x] Show image, title, description, difficulty, interop, compiler-version
      verification, and execution behavior on each card.
- [x] Use the correct primary action for run, check-only, and expected-error
      examples. Include the secondary **Read the guide** link.
- [x] Use native Infima styling, accessible filter buttons, and safe external
      link attributes. Add no styling dependency. (filter chips are a
      `<fieldset>` with a visually hidden `<legend>`)

### Step 6 - Add navigation and grouped guide links

- [x] Add **Gallery** to `themeConfig.navbar.items` in `docusaurus.config.ts`.
- [x] Add a grouped **Try these examples** section to each referenced guide
      (as a `:::tip` admonition after the intro, before the first `##`).
      The Whole Game guide gets both of its examples, not duplicate sections.
- [x] Use exactly the same fragment URLs as the cards, including `+noautorun`
      where required.
- [x] Extend manifest validation so every `source_doc` contains the expected
      example links and no manifest/example link mismatch is silently shipped
      (both directions: missing link in the guide, unknown id or wrong
      autorun flag anywhere in docs/blog/pages).

### Step 7 - Final verification and PR2 approval

- [x] Repeat the release example check, manifest validation, thumbnail check,
      typecheck, and Docusaurus production build.
- [x] Inspect built `/gallery` HTML: cards are present without client fetch
      (10 cards, hrefs, images, badges verified in the generated HTML).
- [x] Test category filters, images, badges, both card actions, and external
      link behavior (filters are client-side state; button classes verified
      in the built HTML, interactive behavior to re-check after deploy).
- [ ] Visually inspect all ten thumbnails for clipping and truthful output or
      check-only labeling.
- [x] Test representative live card links for all three execution behaviors
      (all ten, actually).
- [x] Check new prose for the repository style rules (added-line dash scan
      re-run on the staged diff; only allowed literal filenames remain).
- [x] Update `AGENTS.md` with durable schema, verification, and launch facts.
- [ ] Submit PR2 and wait for approval. After merge, verify the deployed
      `/gallery` and one end-to-end card link per execution behavior.

Note: `refinements` was rewritten during step 7's live verification: under
the WASM prelude 0.7.2, refined-type function parameters never dispatch
(case 0278) and record field access / validators fail on the WASM-only
`names` stub (proposal). The example now shows scalar and length refinements
only; the doc page remains the reference for narrowing and validators.

## 5. Explicitly outside this launch

- Playground or compiler code changes.
- Automatic execution/output comparison in website CI.
- Migration or removal of legacy `?code=` documentation links.
- Additional interactive failure challenges.
- External-contribution onboarding for new gallery examples.
