# CLAUDE.md

Guidance for the documentation site repo (moved from the workspace-root CLAUDE.md).

## typr.github.io — documentation site

Docusaurus 3, deployed from `main` (PRs build but don't deploy; deploy happens post-merge).

```bash
npm start          # dev server, hot reload
npm run build       # what CI runs — run this before opening a PR
npm run typecheck
```

`onBrokenLinks` is `throw`: a dead internal link fails the build, and thus blocks merge and every
later deploy. Structure follows Diátaxis — don't mix genres on one page:

| Folder | Genre |
|---|---|
| `docs/intro.md`, `docs/tutorials/` | Tutorial |
| `docs/howto/` | How-to guide |
| `docs/reference/` | Reference |
| `docs/philosophy/`, `docs/concepts/` | Explanation |

`syntaxe.md` at the repo root is the authoritative syntax map (built by reading the parser
directly) — when it disagrees with a page under `docs/`, `syntaxe.md` is right. It's mirrored in
`typR/typr/syntaxe.md`; keep the two in sync when the language changes.

TypR code fences are tagged ` ```typr `, coloured at build time by Shiki from the compiler's
generated grammar (`syntaxes/typr.tmLanguage.json`, wired in `src/syntax/shiki.ts`) — a handful of
older blog posts still carry the legacy ` ```julia ` tag. That language tag is also what puts the
"open in playground" button on a block; ` ```typr noplayground ` opts a block out (fragments,
pseudo-code), ` ```typr autorun ` makes the playground run it on arrival, and
` ```typr compile_fail ` (borrowed from rustdoc) marks a block the compiler must *reject* — it
shows the reader a "This example does not compile" banner and inverts the CI oracle, so a
counter-example that silently starts compiling is reported. The wiring lives in
`src/playground/` and `src/theme/CodeBlock/`, and is documented in the playground's
`INTEGRATION.md`. Blocks **are** checked against the real compiler in CI: `npm run
check:examples` (`scripts/check-typr-blocks.mjs`) runs `typr check` on every block, and the
`examples` job in `deploy.yml` blocks the build if one fails. Of the 225 ` ```typr ` blocks, 178
pass, 2 are `compile_fail` counter-examples, and the other 45 carry `noplayground` (syntax
tables, multi-file `mod` projects, and documented forms the compiler cannot parse yet) — list
them with `npm run check:examples -- --noplayground`. Playground blocks are **self-contained**: when an
example needs definitions from an earlier block on the page, they are repeated in a leading
`# --- setup, ... ---` preamble, and the checker compiles each block in isolation. So verify any
new example with `typr check` before adding it, and mark it `noplayground` if it isn't a complete
program.

The keyword, type and operator inventories of `docs/reference/lexicon.md` and
`docs/reference/operators.md` are **generated**, not hand-written: `npm run syntax:reference`
(`scripts/gen-syntax-reference.mjs`) derives them from `syntaxes/typr.syntax.json`, the compiler's
syntax manifest, and rewrites the region between the `BEGIN GENERATED`/`END GENERATED` markers in
each page (in place, not as an imported MDX partial — `docusaurus-plugin-llms` reads the Markdown
source, so a JSX component would empty `llms-full.txt` of those tables). It runs on `prestart` and
`prebuild`; `npm run check:syntax` is the blocking CI gate. The manifest carries the lexemes but
not their meaning: the one-line glosses and the precedence ranks live in
`scripts/syntax-glossary.mjs`, and the generator closes the loop both ways — a manifest lexeme
with no gloss and a gloss with no lexeme both fail. So adding a keyword to the compiler without
documenting it breaks this site's build. `syntaxes/typr.syntax.json` is pushed here by the
compiler release's `grammar` job alongside `typr.tmLanguage.json`; refresh it by hand with
`typr syntax --json` (see `syntaxes/README.md`).

The site also publishes itself for LLMs (`docusaurus-plugin-llms`, configured in
`docusaurus.config.ts`): `npm run build` emits `llms.txt` (an index, one line per page),
`llms-full.txt` (the whole documentation as one Markdown file) and the Markdown source of every
page next to its HTML — `/docs/intro` ↔ `/docs/intro.md`, which is what the "Copy as Markdown"
button on each page fetches. These files exist only after a build, never under `npm start`. Two
consequences when editing content: the reading order comes from `sidebars.ts` (via
`src/llms/order.ts`, no second list to maintain), and a page's `description:` front matter is
the line that describes it in `llms.txt` — a new page without one gets its first paragraph, cut
at the first line break. The shared preamble of both files lives in `src/llms/preamble.md`.


## RFCs from the compiler

The compiler's RFCs (`we-data-ch/typr`, `rfcs/`) are not copied here. `rfcs/applied.json` records
which ones the site already reflects; `npm run rfcs:status` compares it with the compiler's
`rfcs/` (found at `../typr/rfcs`, or `--rfcs` / `$TYPR_RFCS`). Only released RFCs are applied: a
status other than `draft`/`superseded` and an `Implemented in:` version no newer than
`typr --version`. The `sync-rfcs` skill (`.claude/skills/sync-rfcs/SKILL.md`) does the update;
`rfcs/README.md` describes the registry.
