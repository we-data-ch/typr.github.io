# RFC registry

The RFCs live in the compiler repository, `we-data-ch/typr`, under `rfcs/`. This
folder does not copy them. It records which ones the documentation already
reflects, so an agent can bring the site up to date without re-reading every RFC.

- `applied.json` is the registry: one entry per RFC applied to the site.
- `npm run rfcs:status` compares the compiler's `rfcs/` with the registry and
  says what is left to do (`scripts/rfc-status.mjs`).
- The `sync-rfcs` skill (`.claude/skills/sync-rfcs/SKILL.md`) does the work:
  ask an agent to "update the site from the RFCs".

## Entry format

```json
{
  "slug": "extend-changes-vector-length",
  "title": "Make `extend` change the vector length in its type",
  "status": "accepted",
  "implemented_in": "0.8.0",
  "source_hash": "sha256:…",
  "pages": ["docs/reference/stdlib.md", "syntaxe.md"],
  "applied": "2026-12-20",
  "note": ""
}
```

The key is the slug: the file name without its `NNNN-` prefix and `.md`. The
number changes when a draft (`0000-`) is accepted; the slug does not.
`source_hash` is the SHA-256 of the RFC file as it was applied: when the file
changes, the RFC shows up as `changed` and gets reviewed again.

## Which RFCs are applied

Only the ones that are released in a compiler the site can build against: a
status other than `draft` or `superseded`, and an `Implemented in:` version no
newer than `typr --version`. Every ` ```typr ` block on the site is compiled by
CI, so documenting a feature before it ships breaks the build. Drafts and
unreleased RFCs are listed as `pending` and left alone.
