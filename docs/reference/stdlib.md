---
description: "Typed signatures, structural interfaces and compiler intrinsics from TypR's standard library."
---

# Standard Library

TypR's standard library declares typed signatures for R functions and, for a few
operations, compiler **intrinsics** emitted directly by the transpiler. Intrinsics
are not R functions generated into your package: they compile to exact R
expressions (and, where available, to the Rust backend's runtime).

## Standard interfaces

The standard library declares these structural interfaces:

| Interface | Required shape |
|---|---|
| `Additive` | `` `+`: (Self, Self) -> Self `` and `` `-`: (Self, Self) -> Self `` |
| `Multiplicative` | `` `*`: (Self, Self) -> Self `` |
| `Fractional` | `` `/`: (Self, Self) -> Self `` |
| `Display` | `display: (Self) -> char` |
| `Semigroup` | `combine: (Self, Self) -> Self` |
| `Default` | `default_of: (Self) -> Self` |
| `Parse` | `parse_as: (Self, char) -> Option<Self>` |
| `Tabular` | `nrow: (Self) -> int`; `ncol: (Self) -> int` |

`int` and `num` satisfy `Additive` and `Multiplicative`; only `num`
satisfies `Fractional` (`1 / 2` has type `num`). The four primitive types
(`int`, `num`, `char` and `bool`) satisfy `Display`, `Default` and `Parse`.
No primitive satisfies `Semigroup`, because one type can have several valid
associative operations.

Every typed data frame satisfies `Tabular`:

```typr
let cells <- fn(t: Tabular@T): int { t.nrow() * t.ncol() };
print(cells(data_frame(a = [1, 2], b = ["x", "y"])));   # 4
```

`default_of` and `parse_as` receive a witness value to select the type-specific
method. The implementation does not inspect that witness:

```typr noplayground
default_of(0);             # 0
default_of("");            # ""
parse_as(0, "42");         # .Some(42)
parse_as(0, "4.2");        # .None
```

`Eq` and `Ord` provide structural equality and three-way comparison. The
standard library implements them for `int` only; your own types opt in with an
`eq` or `compare` function. `unique`, `sort`, `max` and `min` are constrained by
them (not yet released, after 0.7.2): atomic vectors use R's native functions,
and arrays of records call the element's `eq` or `compare`. See
[interfaces](interfaces.md).

`Monoid<T>` is a record, not an interface. It carries an empty value and an
operation explicitly, allowing several monoids for one type and folds over
empty arrays:

```typr noplayground
type Monoid<T> <- list { empty: T, combine: (T, T) -> T };
let int_sum: Monoid<int> <- :{ empty = 0, combine = fn(a: int, b: int): int { a + b } };
```

## Statistics and machine-learning interfaces

The standard library also includes interfaces for statistical and
machine-learning components. They are loaded automatically, so they can be
used without an import. No primitive type satisfies them; define the required
methods for a user type to implement one.

| Interface | Required methods |
|---|---|
| `ContinuousDistribution` | `density`, `cdf`, `quantile: (Self, num) -> num`; `sample: (Self, int) -> [#N, num]` |
| `DiscreteDistribution` | `mass: (Self, int) -> num`; `cdf: (Self, num) -> num`; `quantile: (Self, num) -> int`; `sample: (Self, int) -> [#N, int]` |
| `OnlineStatistic<X, R>` | `update_with: (Self, X) -> Self`; `merge_with: (Self, Self) -> Self`; `finalize: (Self) -> R` |
| `Predictor<X, Y>` | `predict: (Self, X) -> Y` |
| `Transformer<X, Y>` | `fit: (Self, X) -> Self`; `transform: (Self, X) -> Y` |
| `Estimator<X, Y>` | `fit: (Self, X, Y) -> Self`; `predict: (Self, X) -> Y` |

`Estimator<X, Y>` also satisfies `Predictor<X, Y>` because it provides the
same `predict` method. These interfaces are structural: their methods are
ordinary top-level functions whose first parameter has the implementing type,
or a wider record or data frame type (see [interfaces](interfaces.md#methods-declared-on-a-wider-type)).

## Removed arithmetic helpers

The standard library no longer declares `add`, `minus`, `mul` or `div`.
Use `a + b`, `a - b`, `a * b` and `a / b` directly. In particular,
`int / int` returns `num`, so a quotient should be annotated as `num`, not
`int`.

## `split`

```typr noplayground
@split: (s: char, sep: char) -> [#N, char];   #! targets: r, rust
```

`split(s, sep)` splits a string into its parts at every occurrence of `sep` and
returns a `[char]` vector. Both prefix and method (UFCS) syntax work:

```typr
let parts <- "Jean;Marie".split(";") as! [char];
let same <- split("Jean;Marie", ";") as! [char];
print(parts);
```

The separator is always **literal**, never a regular expression:

```typr
let parts <- "a.b.c".split(".") as! [char];
print(parts);   # "a" "b" "c"
```

In R this compiles to `strsplit(s, sep, fixed = TRUE)[[1]]`. Compared with base
R's `strsplit()`:

- `fixed = TRUE` is always set, so `.`, `|` or `[` split literally instead of
  being interpreted as regex metacharacters.
- The `[[1]]` unwrap is part of the intrinsic, so the scalar result is the
  character vector of parts — not a one-element list containing it.
- No `split` function is generated in `R/`. Base R's `split()` (factor-based
  grouping, e.g. `split(df, df$group)`) is therefore never shadowed.

TypR also lifts `split()` element-wise over vector inputs, as it does for any
lifted call (see [vectorization by design](/docs/philosophy/vectorization_by_design)).
The `[[1]]` unwrap is applied to each element's split result, never to the whole
list:

```typr
let names: [char] = c("Jean;Marie", "Luc;Paul");
let all = names.split(";");
print(all);
```

For a `[char]` input, `all` is inferred as `[M, [#N, char]]` — one parts vector
per input string. The emitted R is an element-wise `lapply` around
`strsplit(.typr_x, sep, fixed = TRUE)[[1]]`, so `names.split(";")` produces the
same nested shape as `list("Jean;Marie".split(";"), "Luc;Paul".split(";"))`.

When calling R's `strsplit()` directly instead, TypR types it as an untyped R
function (`Any`); see the [whole-game tutorial](/docs/tutorials/whole-game) for
that escape-hatch pattern and [escape hatches](escape-hatches.md) for the `as!`
cast. Use `split()` when you want a typed `[char]` result and literal separators.
