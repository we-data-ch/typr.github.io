# Plan - Playground fragment ingestion (`#example=` / `#code=`)

> **Status: IMPLEMENTATION COMPLETE.** Commit `2ec8815` on
> `feat/fragment-links` implements P1-P5, and
> `LOCAL/Playground-Links-Handoff.md` reports ten Playwright tests green. The
> remaining release dependency is approval, merge, and deployment of that PR,
> followed by the live website checks in `plans/gallery.md`. No further
> playground work belongs to the website gallery implementation.
>
> The original handoff plan remains below as a completion record. The binding
> contract is the Playground specification in the playground repository's
> `LOCAL/` directory. The implementation-side reference is now
> `LOCAL/Playground-Links-Handoff.md` in this repository.

## 1. Context

The playground is a TypeScript/JavaScript frontend hosting the TypR compiler compiled to
WASM; fully client-side, no server execution. Today the docs site links into it with
**query params**: `?code=<base64url>` plus `run=1`, `theme`, `view=graph`, `focus=<BlockKey>`
(no compression). The docs' `src/playground/url.ts` builds those links and declares the
playground repo's `src/lib/share.ts` the format authority.

The new spec (Agent Spec — Playground.md, tasks P1–P5) adds a **URL-fragment protocol**
for the upcoming example gallery on the docs site: `#example=<id>` (fetch the snippet from
the docs repo) and `#code=<base64url(gzip(utf8(code)))>` (share links), with `+autorun` /
`+noautorun` flags (default autorun ON).

## 2. Cross-repo decisions (binding, keep in sync with the website plan)

1. **Backward compatibility is non-negotiable.** P1–P5 are added *without* removing the
   legacy `?code=` / `run` / `theme` / `view` / `focus` query-param handling: live docs
   buttons depend on it. If both a `?code=` query and a fragment (`#code=` / `#example=`)
   are present, the fragment wins and a console warning is logged. Retiring the legacy
   protocol is a separate, coordinated deprecation (v2), not part of this plan.
2. **CORS resolution — `EXAMPLES_BASE` changes to**
   `https://raw.githubusercontent.com/we-data-ch/typr.github.io/main/static/examples`.
   GitHub Pages emits no `Access-Control-Allow-Origin`; raw.githubusercontent.com does
   (`*`), is always fresh (no CDN cache to purge), needs no new infrastructure, and keeps
   the website repo the single source of truth. The spec's §2.2 must be edited in lockstep
   (both repos' copies) — this is the flagged cross-repo change the spec requires.
3. **Sequencing.** The playground ships P1+P2 (fragment router + example loader) *before*
   the website's `/gallery` page goes live; P1+P2 deployment is the launch gate there.

## 3. Tasks (from the spec; acceptance criteria live there)

- [x] **P1 — Fragment router.** Parse `location.hash` at startup and on every `hashchange`;
      route `#example=` / `#code=`; strip `+autorun` / `+noautorun`; after ingestion call
      `history.replaceState(null, "", location.pathname)`. Unknown/missing payload → clean
      error state, never a blank screen.
- [x] **P2 — Example loader.** Fetch `${EXAMPLES_BASE}/manifest.json` and
      `${EXAMPLES_BASE}/src/<id>.typr` (plain text); rely only on fields `id`, `title`,
      `description`, `typr_version`. Unknown id → "Unknown example <id>" + empty editor;
      fetch failure → "Could not load example (network/CORS)" + empty editor. Show
      title/description banner while loaded.
- [x] **P3 — Codec + Share button.** gzip via `CompressionStream` + base64url (strip `=`,
      map `+`→`-`, `/`→`_`); decode is the exact mirror via `DecompressionStream`, falling
      back to plain base64url (feature-detect `CompressionStream`); reject decoded payloads
      > 64 KB with a friendly error. Share button copies the full URL via
      `navigator.clipboard.writeText` with legacy fallback.
- [x] **P4 — Autorun.** On successful ingestion with autorun on, trigger `typr check` +
      execution once the WASM runtime is ready (queue if still booting); measure and log
      time-to-first-output.
- [x] **P5 — Tests.** Playwright: (a) `#example=<valid>` loads and runs; (b) unknown id
      shows the error state; (c) `#code=` round-trip; (d) corrupt payload shows a friendly
      error. Plus one regression case: legacy `?code=...&run=1` links still work.
      `npm test` green in CI.
- [x] **Spec lockstep edit.** Apply decision 2 to `Agent Spec — Playground.md` §2.2 in this
      repo's copy *and* the website repo's copy.

## 4. Verification

- All P1–P5 acceptance criteria from the spec, including the 50-input codec round-trip
  property test (empty, 1 char, 10 KB unicode, code containing `#` and emoji).
- Legacy regression: links produced today by the docs' `src/playground/url.ts`
  (`?code=&run=1&theme=&view=graph&focus=`) behave exactly as before.
- Pressing Back after an `#example=` load returns to a hash-less playground (P1 acceptance).
- Performance budget: link click to first output ≤ 5 s on a standard laptop; if WASM boot
  dominates, show a "loading example…" skeleton rather than touching the compiler.

## 5. Deployment note

After the playground PR is deployed, run the live checks in `plans/gallery.md`
section 3. The public `/gallery` page remains gated on those checks passing
with the real website manifest, not only the playground's mocked contract
tests.
