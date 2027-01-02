---
description: "A comprehensive overview of the TypR type system."
---

# Types

This page provides a comprehensive overview of the TypR type system.

<!-- truncate -->

## Basic types

Typed R provides explicit basic (primitive) types:

| Type | Description | Example |
|------|-------------|---------|
| `int` | Integer numbers | `42` |
| `num` | Floating-point numbers | `3.14159` |
| `bool` | Boolean values | `true`, `false` |
| `char` | Character strings | `"Hello"` |
| `null` | Null value (`NULL`) | `null` |
| `na` | Missing value (R spelling: `NA`) | `na` |
| `Any` | Top type — accepts any value | (used in signatures) |
| `Empty` | Bottom type — no value satisfies it | (return type for side-effect functions) |
| `Self` | Refers to the type that implements an interface | (used in interface definitions) |

### Literal types

Literals can appear as **types** (singleton types), providing more precise type information than their base type:

```typr noplayground
let x: 3 = 3;          # x is exactly 3, not just int
let flag: true = true;  # flag is exactly true, not just bool
let name: "hello" = "hello";  # name is exactly "hello", not just char
```

---

## Composite types

### Records

Records combine named fields of different types. They are the primary way to model structured data:

```typr
type Point <- list { x: int, y: int };
type Config <- record { name: char, timeout: int };   # explicit synonym
```

Equivalent literal forms: `list{...}`, `record{...}`, `object{...}`, `:{...}`.

See [Records & Constructors](records.md) for construction, spread, and named embedding.

### Records that keep the caller's type

When the same written-out record type appears in a parameter **and** in the return type, it is a
*minimum*: the function accepts any record with at least those fields and returns the caller's own
record, extra fields included.

```typr
let bump <- fn(x: list{a: int}): list{a: int} { x$a <- x$a + 1; x };

let p <- bump(list(a = 1, b = true, name = "p"));
let n: char <- p$name;   # `bump` gave back the caller's record, not a `list{a: int}`
```

The body only knows the fields written in the signature, so it must build its result from the
parameter (`x`, or `list(...x, a = 2)`). Returning a fresh record is rejected:

```typr compile_fail
let bad <- fn(x: list{a: int}): list{a: int} { list(a = 2) };
```

To return a new record on purpose, say it with `exact`, the type of a record with *exactly* these
fields, never widened:

```typr
let reset <- fn(x: list{a: int}): exact list{a: int} { list(a = 0) };
let r <- reset(list(a = 1, b = true));
let n: int <- r$a;   # `r$b` is rejected: `r` is closed
```

Data frames keep their columns the same way, and the number of rows comes from each annotation, so
a filter keeps its columns and changes its height:

```typr
let positives <- fn(d: df[#N]{a: int}): df[#M]{a: int} { d };
let d2 <- positives(data_frame(a = [1, -2], label = ["x", "y"]));
let l <- d2$label;
```

Named aliases (`type Point <- list{...}`) are unchanged: `fn(p: Point): Point` is a plain function
on `Point`. Two parameters of the same record type share one type; tag them (`list{a: int}@A`,
`list{a: int}@B`) to make them independent. See [Records & Constructors](records.md).

### Tuples

Tuples combine values of different types by position:

```typr
type Pair    <- tuple{int, char};   # explicit
type PairAlt <- Tuple[int, char];   # bracket notation
type Rest    <- Tuple[T..., U];     # variadic: T... captures a sequence of types
```

### Vectors

```typr
type Vector <- Vec[3, int];
let v <- c(1, 2, 3);
```

### Arrays

```typr
type Array <- [4, bool];
let a <- [true, false, false, true];
```

| Form | Example | Description |
|------|---------|-------------|
| `[T]` (S3 short) | `[int]` | array of integers, free size (`Any`) |
| `[#N, T]` (S3 full) | `[#N, int]` | size indexed by generic `#N` |
| `Array[N, T]` | `Array[3, int]` | named variant, fixed size = 3 |
| `Vec[T]` | `Vec[num]` | native R vector |
| `df[N]{...}` | `df[N]{ name: char, age: int }` | `df` = short alias for `dataframe` |
| `Tibble[N]{...}` | `Tibble[3]{ id: int, active: bool }` | requires a `typeconstructor` declaration |

### Indexing

*Not yet released, after 0.7.2.*

`v[2]` is the second **element**, not a vector of length one as in R. `v[1:3]`
and `v[mask]` select a sub-array, and `v[[2]]` always means one element. `v[-1]`
is the last element.

An index applies to the whole expression on its left, and can be repeated:

```typr noplayground
let rec <- list(xs = [1, 2, 3]);
let two: int <- rec$xs[2];
let pick: int <- [31, 32, 33][2];
```

After a call or a literal, glue `[` to it: with a space or a new line in between,
`[` starts another expression.

Your own types can define the brackets: see
[Indexing interfaces](./interfaces.md#indexing-interfaces).

### Dataframes

```typr
type PersonRows <- dataframe[3]{ name: char, age: int };
```

---

## Generic types

### Generics and kind sigils

```typr noplayground
let id <- fn(x: T): T { x };         # T uppercase = free generic
#N     # "index" generic (array dimension)
$T     # "label" generic (field name)
%R     # constrained: must be a Record
@I     # constrained: must be an Interface
^S     # constrained: must be a char
?B     # constrained: must be a bool
```

### Generic type definitions

```typr
type Option<T> <- .Some(T) | .None;
opaque Factor<L> <- int;             # phantom parameter: L appears only in signatures
```

---

## Function types

Functions are first-class values and have their own type syntax:

```typr
type Predicate <- (int, char) -> bool;   # anonymous function type
type Adder     <- (a: int, b: int) -> int;  # parameter names optional, ignored for typing
```

:::caution
Writing `fn(a: int) -> int` in **type position** (instead of `(int) -> int`) triggers `SyntaxError::FunctionTypeSyntax` — `fn(...)` only exists at the expression level, never in types.
:::

---

## Interfaces

```typr
type Viewable <- interface { view: (Self) -> char };   # structural capability
```

See [Interfaces & Structural Validation](interfaces.md) for details.

---

## Union types

```typr
# --- setup ---
type Movable <- interface { mv: (Self, int, int) -> Self };
type Drawable <- interface { draw: (Self) -> char };
# -------------
type Shape <- .Circle(num) | .Square(num);
type Combined <- Movable & Drawable;          # intersection of interfaces
```

See [Unions, Tags & Pattern Matching](unions-patterns.md) for pattern matching.

---

## Type aliases

Type aliases give a name to an existing type:

```typr
type Person <- list {
    name: char,
    age: int
};
```

With an alias, `Person` and `list { name: char, age: int }` are interchangeable. See [Signatures](signatures.md) for `type` vs `opaque`.

---

## Refined types

A refined type is a base type narrowed by a property, written with `&`: a bound on a value
(`int & (> 0) & (< 10)`) or on a length (`[char] & length(> 0)`).

```typr
type Coordinates <- [num] & length(2);   # a vector of exactly two numbers
let origin: Coordinates <- [0.0, 0.0];
let n: int & (> 0) <- 3;                 # a strictly positive integer
```

A refinement is proven at compile time whenever the compiler can, and checked at run time when it
cannot. See [Refinements](refinements.md) for the full syntax, narrowing by a condition,
validators and limits.

---

## Type inference

Typed R features **type inference** — explicit annotations are not always required. The compiler infers types from:

- literal values
- expressions
- function bodies
- usage context

Explicit types can be added incrementally where clarity or safety is critical.

---

## Summary of type constructors

| Kind | Syntax | Example |
|------|--------|---------|
| Vector | `Vec[n, T]` | `c(1, 2, 3)` |
| Array | `[n, T]` | `[true, false, true]` |
| Record | `list { field: T, ... }` | `list(a = 3, b = false)` |
| Tuple | `tuple{T1, T2}` | `:{1, "hello"}` |
| Function | `(T1, T2) -> T3` | `fn(a: int): bool { true }` |
| Interface | `interface { f: (T) -> T, ... }` | no default constructor |
| Refined | `T & length(n)`, `T & (> c)` | `[num] & length(2)` |
| Union | `T1 \| T2` | no default constructor |
| Tagged | `.Tag(T) \| .Tag2` | `.Some(42)`, `.None` |
| Alias | `type Name = T` | `type Person = list { ... }` |
