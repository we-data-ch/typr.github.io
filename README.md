# TypR documentation website

This website is built with [Docusaurus](https://docusaurus.io/). It documents
TypR, a typed superset of R, and publishes an
[example gallery](https://we-data-ch.github.io/typr.github.io/gallery) whose
snippets are machine-checked against the released compiler.

## Installation

```bash
npm install
```

## Local development

```bash
npm start
```

This starts a local development server. Most changes are reflected live
without restarting the server.

## Build

```bash
npm run build
```

This generates static content into the `build` directory, which can be served
by any static hosting service.

## Deployment

Deployment to GitHub Pages runs on every push to `main` (see
`.github/workflows/deploy.yml`); there is nothing to run by hand.

## Example gallery

The gallery examples live in `static/examples/`: one `manifest.json` plus one
self-contained snippet per example in `src/<id>.typr`. Three scripts keep
them honest, all part of CI:

```bash
npm run check:examples            # typr check on every snippet and doc block
node scripts/validate-manifest.mjs
node scripts/gen-gallery-images.mjs   # --check for a non-mutating pass
```

`typr check` writes `std.ty` and `context.json` in the working directory;
delete those artifacts before committing. See CONTRIBUTING.md for the full
workflow.
