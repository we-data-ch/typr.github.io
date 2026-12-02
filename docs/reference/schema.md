---
sidebar_position: 5
title: "Export a schema (typr schema)"
description: "typr schema and the MCP schema tool: the versioned JSON format of type declarations, with refinements, literal unions and na, and the syntax of #! gen annotations."
---

# `typr schema`

`typr schema` prints the type declarations of a program as JSON, so that other tools can read the
description of your data: field types, [refinements](refinements.md), literal unions, nesting,
`na`, and the `#!` annotations above each type. It reads no data.

```bash
typr schema                          # the project's TypR/main.ty
typr schema --json path/to/types.ty  # --json is the default and only format
```

The JSON goes to standard output and warnings to standard error. A type error stops the export:
exit code 1, nothing on standard output.

The MCP tool `schema` (see [MCP server](../howto/mcp-server.md)) takes the source code and returns
`{ok, schema, diagnostics, warnings}`.

## Example

```typr
#! gen qty: poisson(lambda = 3)
type Sale <- list {
  product: "apple" | "pear",
  qty: int & (> 0) & (< 100),
  discount: num | na
};
```

```json
{
  "version": 1,
  "types": {
    "Sale": {
      "kind": "record",
      "fields": {
        "product": { "type": "char", "enum": ["apple", "pear"] },
        "qty": {
          "type": "int",
          "refine": {
            "value": { "lo": 0, "lo_open": true, "hi": 100, "hi_open": true }
          }
        },
        "discount": { "type": "num", "na": true }
      },
      "meta": { "gen": ["qty: poisson(lambda = 3)"] }
    }
  }
}
```

## Format (version 1)

The top level is `{"version": 1, "types": {Name: declaration}}`. Types, fields, variants and
literals keep their declaration order. A type declared in a module is named `module::Name`. An
imported type that the program refers to without declaring it is added at the end of `types`.
`version` increases whenever a change could break a consumer.

| Key | Content |
|---|---|
| `kind` | On a declaration: `record`, `dataframe` or `alias`. An `alias` also has a `type`; for the two others, `kind` replaces it |
| `type` | `int`, `num`, `char`, `bool`, `na`, `null`, `ref`, `array`, `record`, `dataframe`, `union`, `tag`, `generic`, `opaque` |
| `fields` | Fields of a record, columns of a data frame |
| `of` | Element of an `array`, payload of a `tag` |
| `name` | Target of a `ref`, name of a `tag` or of a `generic` |
| `enum` | The permitted literals |
| `refine` | `{"value"?, "length"?}`, each `{lo, lo_open, hi, hi_open}`. A missing bound is `null`, with no `_open` key |
| `na`, `null`, `exact` | Present only when true |
| `variants` | Members of a union that is not a set of literals |
| `generics` | Type parameters of a generic declaration |
| `repr` | Source form of an `opaque` type (function, interface...), for the reader only |
| `meta` | The `#!` lines above the declaration, grouped by their first word |

A reference to a declared type is `{"type": "ref", "name": "Address"}`. An applied generic type,
such as `Pair<int>`, is expanded in place.

## `#!` annotations

A line starting with `#!` above a type declaration is metadata. It never affects typing and produces
no code. Only blank lines, comments, `@pub` and `@export` may sit between it and the declaration.
`typr schema` copies **every** line into `meta`, valid or not, as raw text: a consumer must not
assume the lines are correct.

## `gen` annotations

`#! gen` lines say how a data generator should draw synthetic rows. The generator is an external
tool: TypR only checks the lines and exports them.

```typr
#! gen qty: poisson(lambda = 3)
#! gen discount: na = 0.05
#! gen price ~ product: lognormal(meanlog = [1.0, 1.5], sdlog = 0.3)
#! gen total ~ 2.5 * qty + normal(0, 1)
#! gen corr(price, qty) = -0.4
type Sale <- list {
  product: "apple" | "pear",
  qty: int & (> 0) & (< 100),
  price: num & (> 0),
  total: num,
  discount: num | na
};
```

| Form | Syntax |
|---|---|
| Law of a column | `column: law(...)` |
| Proportion of `na` | `column: na = p` |
| One law per category | `column ~ category: law(...)`; a parameter may be a list with one value per category |
| Formula | `column ~ expression`, with `+ - * /`, numbers, columns, laws and parentheses |
| Correlation | `corr(a, b) = r` |

A column takes at most one law and one proportion of `na`.

| Law | Parameters, in positional order |
|---|---|
| `uniform`, `uniforme` | none |
| `normal`, `normale` | `mean`, `sd` (> 0) |
| `lognormal`, `lognormale` | `meanlog`, `sdlog` (> 0) |
| `poisson` | `lambda` (>= 0) |
| `binomial`, `binomiale`, `binom` | `size` (whole, >= 0), `prob` or `p` (0 to 1) |
| `category`, `categorie`, `categorielle` | `poids`: a list of weights, as in `[5, 3, 1]` |
| `table` | not checked: its form is not settled |

As in R, unnamed arguments fill the parameters in order.

### Warnings

`typr check`, `build`, `run` and `schema`, the language server and the MCP tools `check` and
`schema` report these. They never change the exit code, and none is reported while the program has
type errors. `typr explain T061` gives an example for each code.

| Code | Warning |
|---|---|
| `T058` | Unreadable line, or a second law (or proportion of `na`) for a column |
| `T059` | Unknown column, or a type without columns |
| `T060` | Unknown law or parameter, or a value the parameter does not accept |
| `T061` | Law incompatible with the type of the column |
| `T062` | Relation between columns of the wrong kind |

`T061` is raised when:

- a numeric law is applied to text or to a union of literals;
- `normal` is applied to a bounded column;
- `lognormal`, `poisson` or `binomial` cannot produce **any** allowed value (truncating a
  `poisson` to `int & (> 0) & (< 100)` is fine);
- `na = p`, with `p > 0`, is applied to a type without `| na`.

For relations (`T062`), formulas and `corr` need numeric columns, the category in
`column ~ category` must be a literal union, `bool` or `char`, and a column cannot depend on itself.
Cycles across several columns and impossible correlation matrices are not detected: the generator
must check them.
