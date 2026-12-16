---
name: sync-rfcs
description: Bring the documentation site up to date with the TypR compiler's RFCs (we-data-ch/typr, rfcs/). Use when asked to update, sync or check the site against the RFCs, to document a released RFC, or when an RFC changed after it was documented.
---

# Sync the site with the compiler's RFCs

The RFCs live in the compiler repo (`we-data-ch/typr`, `rfcs/`), never in this
one. `rfcs/applied.json` records which of them the site already reflects. Read
`rfcs/README.md` once if the registry format is unclear.

## 1. Find the RFCs and see what is left

The script looks for the RFCs in `../typr/rfcs` (the usual workspace layout),
then in `$TYPR_RFCS`. If neither exists, clone the compiler next to the site, or
somewhere else and pass `--rfcs`:

```bash
git clone --depth 1 https://github.com/we-data-ch/typr ../typr
```

Then:

```bash
npm run rfcs:status            # human summary
npm run rfcs:status -- --json  # same data, with source_hash for each RFC
```

Act only on `new`, `changed`, `superseded` and `orphan`. Leave `pending` alone:
drafts and unreleased RFCs are not documented, because CI compiles every
` ```typr ` block with the real binary. If an RFC you were asked about is
`pending`, say why (the script gives the reason) and stop there for that RFC.

If `typr --version` is older than the latest release, the eligible set is too
small: say so instead of guessing.

## 2. Apply one RFC at a time

For each RFC to process, read only what the site needs:

- `Summary` and `Guide-level explanation`;
- in `Reference-level explanation`: `Syntax`, `Typing rules`, `Emitted R`,
  `Error messages`.

Skip motivation, alternatives, drawbacks and the implementation checklist. Do
not copy the RFC into the site.

Then write the brief for yourself before touching a page:

```text
Source: rfcs/NNNN-slug.md (§ …); status/version: …
Delta: … (before → after, as a user sees it)
Docs: … (pages to change)
Example/error: … (only if behaviour changes)
```

If the RFC is ambiguous on something the site must state, ask instead of
inventing a rule.

Per state:

- **new**: the feature is released. First check whether the site already covers
  it (search `docs/`, `syntaxe.md`). If it does and is correct, only record it
  (step 4, with `"note": "already documented"`). Otherwise update the pages.
- **changed**: diff what the RFC says now against what the pages listed in its
  registry entry say. The change may be header-only (a status or version); then
  just refresh the entry.
- **superseded**: find what the site says about it (`pages` in the entry), and
  remove or correct it according to the RFC that replaces it.
- **orphan**: the file was removed or renamed. Look for an RFC with a close slug;
  if it is a rename, move the entry to the new slug. Otherwise ask.

## 3. Edit the site by its own rules

`CLAUDE.md` of this repo governs. In short:

- `syntaxe.md` is the authoritative syntax map: update it for any syntax or
  semantic change. It is mirrored in the compiler repo (`typr/syntaxe.md`); tell
  the user the mirror needs the same change, do not edit the other repo.
- Respect Diátaxis: reference facts in `docs/reference/`, tasks in
  `docs/howto/`, explanations in `docs/concepts/` or `docs/philosophy/`,
  tutorials in `docs/tutorials/`. Do not mix genres on one page.
- Never hand-edit the generated regions of `docs/reference/lexicon.md` and
  `docs/reference/operators.md` (between `BEGIN GENERATED` / `END GENERATED`).
- Every ` ```typr ` block is self-contained and must compile. Check each new
  example with `typr check` before adding it. A counter-example the compiler
  must reject is ` ```typr compile_fail `; a fragment is ` ```typr noplayground `.
- A new page needs a `description:` front matter line and an entry in
  `sidebars.ts`.

## 4. Record it

Add or update the RFC's entry in `rfcs/applied.json`, with the values from
`npm run rfcs:status -- --json`:

```json
{
  "slug": "…",
  "title": "…",
  "status": "…",
  "implemented_in": "…",
  "source_hash": "sha256:…",
  "pages": ["…"],
  "applied": "YYYY-MM-DD",
  "note": ""
}
```

`pages` lists every file you changed for this RFC (or that already covered it):
it is what the next `changed` or `superseded` pass starts from. Keep the array
sorted by slug.

## 5. Verify

```bash
npm run check:examples
npm run check:syntax
npm run build
npm run rfcs:status      # the processed RFCs now show as up-to-date
```

Report: RFCs applied, pages changed, RFCs left `pending` and why, and anything
for the compiler repo (the `syntaxe.md` mirror). Do not commit, push or open a
PR unless asked.
