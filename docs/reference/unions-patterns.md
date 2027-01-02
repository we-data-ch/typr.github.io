---
description: "Tagged union types and the match expression."
---

# Unions, Tags & Pattern Matching

This page covers tagged union types and the `match` expression in TypR.

<!-- truncate -->

:::tip Try these examples

Open the example from this guide in the playground, no installation needed:

- [Unions and pattern matching](https://we-data-ch.github.io/typr-playground.github.io/#example=unions-pattern-matching) (runs automatically)

:::

## Defining tagged unions

```typr
type Shape <- .Circle(num) | .Square(num);
let s <- .Circle(3.14);
let n <- .None;                              # tag without payload
```

Each variant is prefixed with a dot (`.`) to distinguish it from regular type names.

---

## The `match` expression

```typr
# --- setup, from the previous block ---
type Shape <- .Circle(num) | .Square(num);
let s: Shape <- .Circle(3.14);
# --------------------------------------

match s {
    .Circle(r) => r * 2.0,
    .Square(side) => side,
}
```

### Available patterns

| Pattern | Example | Description |
|---------|---------|-------------|
| Literal | `0 => a`, `"a" => a`, `true => a` | matches a value |
| Tag with binding | `.Some(a) => a` | destructures and binds the payload |
| Tag without binding | `.None => 0` | matches a zero-payload tag |
| Type pattern | `x as int => x + 1` | type cast/refinement |
| Record pattern | `:{nom: n, age: a} => a` | destructures a record |
| Tuple pattern | `:{a, b} => a` | destructures a tuple |
| Wildcard | `_ => default` | matches anything |
| Variable | `v => v` | binds and returns |

---

## Literal patterns

A branch can name an integer, a number, a string or a boolean. It runs when the value is equal to it.

```typr noplayground
let describe <- fn(n: int): char {
    match n {
        0 => "none",
        1 => "one",
        _ => "many"
    }
};
```

`int`, `num` and `char` have too many values to list, so such a match needs a catch-all (`_` or a
name). When the type lists its values, TypR checks that every one is handled:

```typr noplayground
type Direction <- "north" | "south";

let sgn <- fn(d: Direction): int {
    match d {
        "north" => 1,
        "south" => -1
    }
};
```

The same applies to `bool`: `true` and `false` together cover it.

```typr noplayground
let f <- fn(x: bool): int { match x { true => 1 } };
```

- A name is always a binding: it is never compared with a variable of the same name.
- There is no implicit conversion: `1` does not match a `num` value.
- The scrutinee must be a scalar, and a literal cannot be repeated.
- Equality on `num` is exact: `0.3` does not match `0.1 + 0.2`.
- `NA` fails every literal test and reaches the catch-all. Without one, R stops with
  `match: no branch for this value`.
- Number literals are not supported on the `rust` target.

---

## Qualified union constructors

```typr
type Color <- .Red | .Blue;
Color.Red;                      # qualified reference to a tag (bare, no :{...})

type Rgb <- list { r: int, g: int, b: int };
type Palette <- .Red | .Blue | Rgb;
Palette.Rgb:{ r = 10, g = 20, b = 30 };  # Rgb is a record alias used as a union member
```

**Important**: `Union.Variant:{ field = val }` syntax **only** works when `Variant` is a record alias used directly as a union member — never for a real tag `.Variant(...)`. To construct a tag, use `.Variant(value)`, and `.Variant(:{ ... })` when the payload is itself a record.

---

## Generic tagged unions

Tagged unions work with generics for reusable patterns:

```typr
type Option<T> <- .Some(T) | .None;

let val: Option<int> <- .Some(42);
let empty: Option<int> <- .None;

match val {
    .Some(n) => n,
    .None => 0,
}
```
