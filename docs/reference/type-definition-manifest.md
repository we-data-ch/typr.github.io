---
description: "Reference for the typr-def.toml manifest, #! metadata keys, tiers, trust, lock entries and content digests used by external Type Definitions."
---

# Type Definition manifest reference

An external Type Definition is a Git repository containing:

```text
typr-def.toml          # manifest (required)
ty/*.ty                # declarations (required, one or more files)
R/shims.R              # optional, only when capabilities.r_shims = true
tests/smoke.ty         # optional
```

The manifest is `typr-def.toml` — not the consuming project's `typr.toml`.

## typr-def.toml

```toml
format_version = 1                  # required; the current version is 1

[package]
name = "shiny"                      # required: R package name
since = "1.11.0"                    # required: floor for the R package version
# until = "2.0.0"                   # optional: ceiling, only when a break is known

[definition]
version = "0.3.0"                   # required: semver of the definition itself
tier = "T2"                         # required: default tier for entries without #! tier

[provider]
type = "community"                  # official | community | generated | local
repository = "github:alice/typr-shiny"

[capabilities]
r_shims = false                     # ships an R/ shim directory?
extern_raw = false                  # uses extern ... r#"..."# blocks?
```

| Field | Meaning |
| --- | --- |
| `format_version` | Manifest schema version. An unrecognized value refuses the definition; it is never guessed. |
| `[package] name` | R package the definition describes. |
| `[package] since` | Minimum R package version (floor). |
| `[package] until` | Maximum R package version (ceiling), only for a known break. |
| `[definition] version` | Semver of the definition, independent of the R package version. |
| `[definition] tier` | Default tier (`T1`/`T2`/`T3`) for entries without a `#! tier`. |
| `[provider] type` | Provenance: `official`, `community`, `generated` or `local`. |
| `[provider] repository` | Where the definition came from (`github:owner/repo[@rev][/subdir]`). |
| `[capabilities] r_shims` | Whether the definition ships executable R in `R/`. Default `false`. |
| `[capabilities] extern_raw` | Whether it uses raw `extern` R blocks. Default `false`. |

## Tiers and trust

Tiers record confidence, not provenance (decision 0015); `[provider] type` records provenance.
The compiler only compares a tier with the project's `trust`; the meaning of each tier is
defined by the definition/registry.

- `T1` — highest confidence.
- `T2` — default confidence.
- `T3` — generated/low-confidence definitions; trusted only when the project's `trust`
  allows it.

At load time, an entry whose tier is at or above the project `trust` is loaded with its
declared signature. An entry below it degrades to a variadic `Any` function. The default
project trust is `T2` when `typr.toml` has no `[types] trust`; `T1` is paranoid and `T3`
also trusts generated code. See [Use external Type Definitions](../howto/external-type-definitions.md).

## `#!` metadata in .ty files

Definitions are ordinary TypR files. A metadata block immediately before a declaration
attaches to that declaration:

```typr
#! pkg: shiny
#! tier: T2
#! since: 1.11.0
#! ret: UI object, opaque on the TypR side
#! example: fluidPage(titlePanel("hello"))
@fluidPage: (Any) -> Foreign<Any>;
```

| Key | Meaning |
| --- | --- |
| `pkg` | Package name (documentation/provenance). |
| `tier` | Entry tier; overrides `[definition] tier` for this entry. |
| `since` / `until` | Per-entry version metadata, with the same meaning as the manifest. |
| `param name: description` | Parameter documentation; repeat once per parameter. |
| `ret` | Return documentation. |
| `coercion` / `note` | Coercion/note documentation. |
| `example` | Example; repeat for several. |
| `seealso` | Comma-separated related names. |
| `targets` | Target list parsed by the stdlib metadata reader; not required for definitions. |

Unknown `#!` keys are ignored, so definitions can carry forward-compatible metadata.

## typr.lock entries

`typr.lock` records the exact, verified resolution:

```toml
[[definition]]
package = "shiny"
repository = "github:owner/typr-shiny"
version = "0.3.0"
rev = "<commit>"
digest = "sha256:<hex>"
tier = "T2"
r_version_seen = "1.11.0"   # optional; R package version observed at add/update time
```

| Field | Meaning |
| --- | --- |
| `package` | R package the definition describes. |
| `repository` | Definition repository, optionally with a revision or subdir. |
| `version` | Version of the definition itself (`[definition] version`). |
| `rev` | Commit the definition was fetched at. |
| `digest` | Content digest of the cached definition. |
| `tier` | Tier of the definition (default for entries without `#! tier`). |
| `r_version_seen` | R package version observed when the definition was resolved; when absent, the `since`/`until` check is skipped. |

Commit `typr.lock`. The global cache (`~/.cache/typr/types/<pkg>/<digest>/`, or the platform
cache directory) is machine state and is not committed.

## Content digest and cache layout

The digest is SHA-256 over every tracked file in the definition, in sorted relative-path
order. For each file the hash input is: the POSIX relative path, a NUL byte, the file length
as a little-endian `u64`, then the raw file bytes. The cache layout is:

```text
<cache-dir>/typr/types/<pkg>/<digest-without-sha256-prefix>/
  typr-def.toml
  ty/...
```

`check`/`build`/`run` re-verify the cached copy against `typr.lock`'s digest before loading
it. A missing, unreadable or digest-mismatched cache skips the definition for that run with
a warning; it does not fail the build by itself. `typr types vendor` copies the cached
definition to `ty/vendor/<pkg>/` for archival, but the build still reads the cache (decision
0019).

## Capabilities

`[capabilities]` is a fetch-time gate, not a documentation field:

- A definition that ships `R/` shims or raw `extern ... r#"..."#` blocks but leaves the
  corresponding flag `false` is rejected when it is fetched.
- A definition that declares `true` passes with a warning that executable R will run in the
  consuming project's process. The interactive confirmation/`--allow-r` flow from RFC 0031
  is not implemented yet; declared capabilities currently pass with a warning.

## See also

- [Use external Type Definitions](../howto/external-type-definitions.md)
- [RFC 0031: External type definitions](https://github.com/we-data-ch/typr/blob/develop/rfcs/0031-external-type-definitions.md)
- [`typr types` CLI](https://github.com/we-data-ch/typr/blob/develop/crates/typr-cli/src/type_registry.rs)