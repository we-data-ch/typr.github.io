---
sidebar_position: 4
title: "Refinements (refined types)"
description: "Refinement types: bounds on values and lengths such as int & (> 0), what is proven at compile time, what is checked at run time, validators and limits."
---

# Refinements

A refinement narrows a base type with a property, written with `&`:

```typr
type Coordinates <- [num] & length(2);        # exactly two numbers
type Quantity <- int & (> 0) & (< 100);       # an integer from 1 to 99
type Rate <- num & (>= 0) & (<= 1);           # a number from 0 to 1
type Tags <- [char] & length(> 0);            # a non-empty vector of strings

let origin: Coordinates <- [0.0, 0.0];
let quantity: Quantity <- 3;
```

:::tip Try these examples

Open the example from this guide in the playground, no installation needed:

- [Refinement types](https://we-data-ch.github.io/typr-playground.github.io/#example=refinements) (runs automatically)

:::

## Syntax

A property bears on one of two **measures**: the value of a scalar, or the length of a vector.

| Property | Applies to | Meaning |
|---|---|---|
| `(> c)`, `(< c)` | `int`, `num` | the value is greater / less than `c` |
| `(>= c)`, `(<= c)` | `int`, `num` | the value is at least / at most `c` |
| `length(n)` | vectors, data frames | exactly `n` elements (rows for a data frame). `[int] & length(5)` is the same type as `[5, int]`. |
| `length(> n)`, `length(>= n)`, `length(< n)`, `length(<= n)` | vectors, data frames | the length lies in that range |

The bound is a number written in the type. Properties combine: `int & (> 0) & (< 10)`. Order and
repetition do not matter, since each measure keeps a single interval. A combination that no value
can satisfy is a compile error:

```typr compile_fail
let a: int & (> 10) & (< 5) <- 7;
```

So is a property on a base that does not support it, such as `char & length(> 0)`,
`bool & (> 0)` or `[int] & (> 0)`:

```typr compile_fail
type Name <- char & length(> 0);
```

A property written after `[T]` bears on the vector, not on its elements. To bound the elements,
name the refined type and use it as the element type:

```typr
type Positive <- int & (> 0);
type Basket <- list { quantities: [Positive] };

let read_basket <- fn(raw: Any): Basket { raw as! Basket };   # checks every element
```

The validator checks every element, but the compiler does not prove an element bound from a
literal: `let a: [Positive] <- [1, 2];` is rejected.

## Compile time and run time

Each time a value enters a refined type, the compiler does one of three things:

| The compiler can… | Result |
|---|---|
| prove the property | no check in the generated code |
| prove it false | compile error |
| neither | one run-time check in the generated R |

```typr compile_fail
let quantity: int & (> 0) <- -3;
```

The run-time check sits at the boundary: a `let` annotation, a function argument, a return value.

```typr noplayground
let read_point <- fn(): [num] { [3.0, 4.0] };
let p: [num] & length(2) <- read_point();   # length unknown here: checked at run time
let q: [num] & length(2) <- [1.0, 2.0];     # proven by the literal: no check
```

The first `let` becomes a call to a small helper from the generated prelude:

```r
p <- typr_refine_length(read_point(), 2L, "TypR/main.ty:2")
```

If the length is wrong, R stops with
`Type refinement violation at TypR/main.ty:2: expected length 2, got 3`.
Inside a function, a refined parameter is trusted: nothing is re-checked.

A field given to a record constructor gets no run-time check: it must be proven.

```typr compile_fail
type Sale <- list { quantity: int & (> 0) };
let make <- fn(n: int): Sale { Sale:{ quantity = n } };   # nothing proves n > 0
```

Prove it with a condition, or require it from the caller:

```typr
type Sale <- list { quantity: int & (> 0) };
let make <- fn(n: int): Sale {
  if (n > 0) { Sale:{ quantity = n } } else { Sale:{ quantity = 1 } }
};
```

## Narrowing by a condition

Inside an `if`, the condition is itself a proof. The compiler reads it and refines the variables
it mentions, in the `then` branch for the condition and in the `else` branch for its negation:

```typr noplayground
let first <- fn(v: [#N, T] & length(> 0)): T { v[1] };
let safe_first <- fn(v: [int]): int {
  if (length(v) > 0) { first(v) } else { 0 }
};
let sqrt_pos <- fn(x: num & (> 0)): num { x };
let clamp <- fn(x: num): num {
  if (x > 0) { sqrt_pos(x) } else { 0.0 }
};
```

In the `then` branches, `v` is known to be non-empty and `x` to be positive. Without the `if`, the
call `first(v)` would check `length(v) > 0` at run time instead.

The compiler understands these conditions:

| Condition | Refines |
|---|---|
| `length(x) <op> n` | the length of the vector `x` |
| `x <op> c` | the scalar `x` (`int` or `num`) |
| `!cond` | swaps the two branches |
| `(a) && (b)`, `(a) & (b)` | both hold in the `then` branch |
| `(a) \|\| (b)` | both are false in the `else` branch |

where `<op>` is one of `>`, `<`, `>=`, `<=`, `==`. Anything else is ignored: the branch is still
valid, it just gets no extra information. The narrowing stays inside its branch and is gone after
the `if`. Parenthesize each side of `&&` and `||`.

## Generic bases

A refinement can sit on a generic base. The generics are unified as usual; the refinement is
decided against each argument at the call:

```typr noplayground
let first <- fn(v: [#N, T] & length(> 0)): T { v[1] };
let sized <- fn(v: [3, char]): char { first(v) };   # length 3 proves length > 0: no check
let unknown <- fn(v: [int]): int { first(v) };      # unproven: checked at run time
```

```typr compile_fail
let first <- fn(v: [#N, T] & length(> 0)): T { v[1] };
let empty <- fn(v: [0, char]): char { first(v) };   # length 0 can never be > 0
```

Operations that keep the property (`x + 1` on a `[5, int]`) keep the type. Functions the compiler
knows nothing about return their declared type, without the refinement.

## Data from outside: validators

Every record or data frame alias gets a generated R function, `validate_<Type>`. The cast
`value as! Type` calls it:

```typr
type Sale <- list {
  product: "apple" | "pear",
  quantity: int & (> 0),
  discount: num | na
};

let read_sale <- fn(raw: Any): Sale { raw as! Sale };
```

The validator checks the whole declared type of each field or column: base class, literal unions,
refinements, array elements and nested records. In a data frame, a refinement on a column applies
to every value of that column. `NA` is rejected unless the type includes `na`. A failure names the
field:

```
Validation failed for type Sale: field 'quantity': Type refinement violation at validate_Sale: value -2 is out of bounds (0, Inf)
```

The full rules are in [Describe data with TypR](../howto/describe-data.md).

## Limits

- **Only intervals.** A refinement is a bound on the value or on the length. There is no `!=` and no
  free predicate: "an even number" or "a string matching a pattern" cannot be written.
- **No `(== c)` property.** For a fixed set of values, use a literal type or a union:
  `1 | 2 | 3`, `"apple" | "pear"`.
- **Constant bounds.** A bound is a number, never a variable or another field: `(> n)` and
  "`end` is after `start`" cannot be written.
- **Strings have no refinement.** `char` cannot be bounded in length.

To check a condition outside this language, write an ordinary function that tests it.

## See also

- [Types](types.md): the rest of the type system.
- [Export a schema](schema.md): refinements as JSON intervals, for other tools.
