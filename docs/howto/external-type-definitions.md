---
description: "Resolve, pin, cache and vendor external Type Definitions for R packages with typr types, and understand tier and version degradation."
---

# Use external Type Definitions

An external Type Definition (`.ty` files plus a `typr-def.toml` manifest) describes the
API of an R package so TypR can type-check calls into it. Definitions are fetched once,
verified by content digest, cached outside the project, and referenced by `typr.lock`.
They never make a build fail by themselves: when a definition cannot be used confidently,
TypR degrades to untyped calls instead of breaking the build.

External Type Definitions require TypR 0.6.0 or later.

## Add a definition

```bash
typr types add shiny github:owner/typr-shiny
```

The first argument is the R package the definition describes; the second is the definition
repository (`github:owner/repo[@rev]`, optionally with a `/subdir`). Omit the repository to
use an explicit `typr.toml [types]` pin, or to ask the registry for a candidate when one is
available.

`typr use <package>` is the project-oriented command: it adds the R dependency and resolves
a definition into `typr.lock` when one is available.

Then inspect what is resolved:

```bash
typr types list
```

`typr types update [PACKAGE]` re-fetches and re-pins one entry (or all of them);
`typr types vendor` archives the cached definitions under `ty/vendor/<pkg>/`.

:::note[vendor does not feed the build]
`typr types vendor` copies the definitions already in the global cache to
`ty/vendor/<pkg>/` for archival. `check`/`build` still read `typr.lock` and the global
cache, not `ty/vendor/` (decision 0019). Vendoring alone does not make a build independent
of the cache in 0.6.2.
:::

## Configure trust and pins

In `typr.toml`:

```toml
[types]
trust = "T2"
shiny = "github:owner/typr-shiny"
```

- `trust` is the confidence floor: `T1` is paranoid (only T1 entries are used with their
  declared signatures), `T2` is the default, and `T3` also trusts generated definitions.
  An entry whose tier is below the floor degrades to a variadic `Any` function.
- A bare key pins a package to a definition repository. `typr types add` writes the exact
  revision and digest into `typr.lock`; the pin in `typr.toml` is the project-level intent,
  the lock is the resolved, verified entry.

Commit `typr.toml` and `typr.lock`. The global cache
(`~/.cache/typr/types/<pkg>/<digest>/`, or the platform cache directory) is machine state
and is not committed.

## Version floors and ceilings

A manifest can declare the R package range it was written against:

```toml
[package]
name = "shiny"
since = "1.11.0"
until = "2.0.0"   # optional; only when a break is known
```

At load time TypR compares the version observed when the definition was resolved
(`r_version_seen` in `typr.lock`, or a fresh introspection when available) with `since` and
`until`:

- within the range: the entry's declared signature is used (if the tier meets `trust`);
- below `since` or above `until`: TypR warns and degrades that definition's entries to `Any`
  — the build still succeeds.

If no version was ever observed, the version check is skipped.

## What degrades, and what you see

| Situation | Result |
| --- | --- |
| Entry tier below the project `trust` | Entry becomes a variadic `Any` function; warning |
| Version below `since` or above `until` | Definition entries degrade to `Any`; warning |
| Cache missing or unreadable | Definition skipped for that run; names stay untyped; warning |
| Cached content digest differs from `typr.lock` | Definition skipped for that run; warning |
| Pinned repository unreachable, but a valid cached copy exists | The cached copy is used; no network dependency |
| Unreachable repository and no usable cache | Definition skipped for that run; names stay untyped; warning |

Degradation never fails `check`/`build` by itself. One limitation to be aware of: when a
definition as a whole cannot be loaded (missing or stale cache, unreadable manifest, digest
mismatch), its names are not in scope for that run, and calling one produces an ordinary
"not defined in this scope" type error. Entry-level degradation (tier below `trust`, or a
version outside `since`/`until`) keeps the names, as variadic `Any` functions, so those calls
type-check. This is stricter than the RFC's "never a hard error" wording for names of a
whole definition that could not be loaded; it is tracked as a known gap.

## Capabilities and R shims

A definition can ship executable R (`R/` shims or raw `extern` blocks). The manifest must
declare it:

```toml
[capabilities]
r_shims = false
extern_raw = false
```

- Undeclared R in a fetched definition is rejected at fetch time.
- Declared `r_shims`/`extern_raw` pass with a warning that the code will run in your process.
  The interactive confirmation/`--allow-r` flow described by RFC 0031 is not implemented yet;
  declared capabilities currently pass with a warning.

## Troubleshooting

- **"not in the local cache" or "no longer matches typr.lock"**: run `typr types update
  <pkg>` (or `typr types add` again with the same repository) to refresh the cache and the
  lock. If you are offline, use a valid cached copy; vendoring is an archive and does not
  replace the cache for the build in 0.6.2.
- **A call is untyped or unknown**: check `typr types list` for the package and its tier. If
  the tier is below your `trust`, either lower `trust` (only if you trust the definition) or
  use a higher-tier definition. If the definition is missing from the cache, refresh it.
- **Version degradation**: check the manifest's `since`/`until` and `r_version_seen` in
  `typr.lock`. A definition written for an older R package will degrade; regenerate it or
  pin a compatible definition.

## See also

- [Type Definition manifest reference](../reference/type-definition-manifest.md)
- [Manage R dependencies with uvr](manage-r-dependencies.md)
- [RFC 0031: External type definitions](https://github.com/we-data-ch/typr/blob/develop/rfcs/0031-external-type-definitions.md)