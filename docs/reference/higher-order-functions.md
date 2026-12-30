---
description: "Functions as values: passing, returning, storing, closures, generics, variance, and the standard map/filter/reduce."
---

# Higher-Order Functions

A higher-order function takes a function as an argument, returns a function, or
both. In TypR, functions are first-class values: they have their own type syntax
(`(T1, T2) -> T3`), can be bound with `let`, passed to parameters, returned from
functions, and stored in records and arrays. The type system checks them like any
other value.

This page is the full reference for functions as values.
[Functions](functions.md) covers defining and calling functions; this page focuses
on using functions as values.

<!-- truncate -->

## Function types

A function type lists the parameter types, `->`, and the return type. Parameter
names are optional and do not affect typing:

```typr
type Predicate <- (int, char) -> bool;
type Adder     <- (a: int, b: int) -> int;  # names are ignored for typing
type Nullary   <- () -> int;                # zero parameters
type Mapper<T, U> <- (T) -> U;              # generic function type
```

Use a function type as a parameter type, a return type, a record field, an array
element, or a type alias:

```typr noplayground
type Predicate <- (int, char) -> bool;
type Mapper<T, U> <- (T) -> U;

let is_adult <- fn(a: int, c: char): bool { a >= 18 };
let p: Predicate <- is_adult;

let double: Mapper<int, int> <- fn(x: int): int { x * 2 };

print(p(20, "x"));   # TRUE
print(double(21));   # 42
```

:::caution
`fn(...)` is expression syntax, not type syntax. In type position write
`(int) -> int`; writing `fn(a: int) -> int` is a syntax error.
:::

## Writing function values

There are three ways to build a function value:

1. A named `fn` with explicit parameter and return types.
2. A lambda `\(params) body`, with types inferred from context.
3. Partial application `\f(arg = value)`, which fixes some arguments and returns
   a function with the rest.

```typr
let add <- fn(a: int, b: int): int { a + b };
let square <- \(x) x * x;
let add5 <- \add(a = 5);

print(add(2, 3));    # 5
print(square(4));    # 16
print(add5(3));      # 8
```

Lambdas carry no declared parameter or return types. In particular, `\(x: int) ...`
is a syntax error, and a lambda bound with an explicit function type does not use
that annotation to infer its parameters:

```typr compile_fail
let f: (int) -> int = \(x) x * x;
```

Use `fn` with annotations when an explicit type is required:

```typr
let f: (int) -> int = fn(x: int): int { x * x };
print(f(7));  # 49
```

`fn` requires a return type; a lambda infers it.

## Passing functions as arguments

A higher-order function declares a parameter with a function type. It can be
given a named function, a lambda, a partial application, or a function returned
by another call (bind the returned function first).

```typr
let add <- fn(a: int, b: int): int { a + b };
let apply1 <- fn(f: (int) -> int, x: int): int { f(x) };
let apply2 <- fn(f: (int, int) -> int, x: int, y: int): int { f(x, y) };

print(apply1(fn(x: int): int { x * 2 }, 21));  # 42
print(apply2(add, 2, 3));                      # 5

let add5 <- \add(a = 5);
print(apply1(add5, 3));                        # 8
```

The same works with the standard library's `map`, `filter` and `reduce` (see
[Standard higher-order functions](#standard-higher-order-functions)).

## Returning functions

A function can return another function by declaring a function type as its return
type. The returned function closes over the arguments of the outer function (see
[Closures](#closures)).

```typr
let make_adder <- fn(n: int): (int) -> int {
    fn(x: int): int { x + n }
};

let add5 <- make_adder(5);
print(add5(3));  # 8
```

An `if` or `match` expression can choose between function values. Parenthesize
the condition of an `if` used in expression position:

```typr
let choose <- fn(flag: bool): (int) -> int {
    if (flag) {
        fn(x: int): int { x + 1 }
    } else {
        fn(x: int): int { x * 2 }
    }
};

let pick <- choose(true);
print(pick(10));  # 11
```

The same works with `match` on a union:

```typr
type Choice <- .Inc | .Dbl;

let choose_op <- fn(c: Choice): (int) -> int {
    match c {
        .Inc => fn(x: int): int { x + 1 },
        .Dbl => fn(x: int): int { x * 2 }
    }
};

let pick <- choose_op(.Inc);
print(pick(10));  # 11
```

A higher-order function can also return a function value it received:

```typr
let choose_fn <- fn(flag: bool, f: (T) -> U, g: (T) -> U): (T) -> U {
    if (flag) { f } else { g }
};

let inc <- fn(x: int): int { x + 1 };
let dbl <- fn(x: int): int { x * 2 };

let pick <- choose_fn(true, inc, dbl);
print(pick(10));  # 11
```

:::note
TypR's parser does not chain calls in one expression. Bind the returned function
before calling it: `let pick <- choose(true); print(pick(10));`, not
`choose(true)(10)`.
:::

## Storing functions in data structures

Functions can be fields of records and elements of arrays. Access record fields
with `$` and index arrays from 1.

### Records

```typr
type Handlers <- list { inc: (int) -> int, dec: (int) -> int };

let h: Handlers <- :{
    inc = fn(x: int): int { x + 1 },
    dec = fn(x: int): int { x - 1 }
};

print(h$inc(1));  # 2
print(h$dec(1));  # 0
```

A function can return a record of functions:

```typr
type Handlers <- list { inc: (int) -> int, dec: (int) -> int };

let make_handlers <- fn(): Handlers {
    :{
        inc = fn(x: int): int { x + 1 },
        dec = fn(x: int): int { x - 1 }
    }
};

let h <- make_handlers();
print(h$inc(1));          # 2
print(map([1, 2, 3], h$inc));  # [1] 2 3 4
```

### Arrays

```typr noplayground
type IntFn <- (int) -> int;

let funcs: [#N, IntFn] <- [
    fn(x: int): int { x },
    fn(x: int): int { x + 1 }
];

let first <- funcs[1];
print(first(1));              # 1
print(map(funcs, \(f) f(10)));  # [1] 10 11
```

Arrays can hold records whose fields are functions:

```typr
type NamedStep <- list { name: char, step: (int) -> int };

let steps <- [
    :{ name = "inc", step = fn(x: int): int { x + 1 } },
    :{ name = "dbl", step = fn(x: int): int { x * 2 } }
];

print(map(steps, \(s) s$step(10)));  # [1] 11 20
```

A record field can hold a function value too:

```typr
type Box<T> <- list { value: T, apply: (T) -> T };

let b: Box<int> <- :{
    value = 1,
    apply = fn(x: int): int { x * 2 }
};

print(b$apply(b$value));  # 2
```

## Partial application and currying

`\f(arg = value)` fixes named arguments and returns a function with the remaining
parameters. Any subset can be fixed, in any order:

```typr
let add <- fn(a: int, b: int): int { a + b };

let add5 <- \add(a = 5);
let add3 <- \add(b = 3);

print(add5(4));  # 9
print(add3(4));  # 7
```

Partial application also works on a unary function; the result is a zero-argument
function:

```typr
let inc <- fn(x: int): int { x + 1 };
let inc10 <- \inc(x = 10);

print(inc10());  # 11
```

A function can be defined in curried form, with one parameter per function layer:

```typr
let add_curry <- fn(a: int): (int) -> int {
    fn(b: int): int { a + b }
};

let add5 <- add_curry(5);
print(add5(3));  # 8
```

You can also write a helper that performs partial application and returns a
closure:

```typr
let add <- fn(a: int, b: int): int { a + b };
let bind <- fn(f: (int, int) -> int, a: int): (int) -> int {
    fn(b: int): int { f(a, b) }
};

let add5 <- bind(add, 5);
print(add5(3));  # 8
```

Partial application works with defaulted parameters too:

```typr
let greet <- fn(name: char, greeting: char = "Hello"): char { greeting };
let hi <- \greet(greeting = "Hi");

print(hi("World"));  # Hi
```

:::caution
Partial application uses named arguments. A positional application such as
`\add(5)` is a syntax error. A function with default parameters still has its
full arity as a value: it cannot be used where a shorter function type is expected.

```typr compile_fail
let greet <- fn(name: char, greeting: char = "Hello"): char { greeting };
let call_one <- fn(f: (char) -> char, n: char): char { f(n) };
print(call_one(greet, "World"));
```

Partial application is desugared during type-checking and never reaches
transpilation.
:::

## Closures

A closure is a function that captures variables from its enclosing scope. The
captured values keep their types, and the closure remains type-safe.

```typr
let make_adder <- fn(n: int): (int) -> int {
    fn(x: int): int { x + n }
};

let add5 <- make_adder(5);
print(add5(3));  # 8
```

A closure can capture several values:

```typr
let make_pair_adder <- fn(a: int, b: int): (int, int) -> int {
    fn(x: int, y: int): int { a + b + x + y }
};

let add_pair <- make_pair_adder(10, 20);
print(add_pair(1, 2));  # 33
```

Closures capture the variable, not a snapshot of its value: a later reassignment
is visible inside the closure.

```typr
let base <- 10;
let add_base <- fn(x: int): int { x + base };

base <- 100;
print(add_base(5));  # 105
```

For mutable state that outlives a call, use a `State` cell:

```typr
let make_counter <- fn(): () -> int {
    let count <- state(0);
    fn(): int { update(count, fn(n: int): int { n + 1 }); get(count) }
};

let tick <- make_counter();
print(tick());  # 1
print(tick());  # 2
```

Closures can also capture functions, which is how composition helpers work:

```typr
let make_composer <- fn(f: (B) -> C, g: (A) -> B): (A) -> C {
    fn(x: A): C { f(g(x)) }
};

let inc <- fn(x: int): int { x + 1 };
let dbl <- fn(x: int): int { x * 2 };

let composed <- make_composer(dbl, inc);
print(composed(5));  # 12
```

## Generic higher-order functions

Type parameters `T`, `U`, ... in a signature are inferred from the arguments,
so one higher-order function works with many element and function types:

```typr
let apply_to <- fn(f: (T) -> U, x: T): U { f(x) };

let double <- fn(x: int): int { x * 2 };
print(apply_to(double, 21));  # 42
```

Composition uses one type parameter per function:

```typr
let compose <- fn(f: (B) -> C, g: (A) -> B, x: A): C { f(g(x)) };

let inc <- fn(x: int): int { x + 1 };
let dbl <- fn(x: int): int { x * 2 };

print(compose(dbl, inc, 5));  # 12
```

A generic function type can be named:

```typr noplayground
type Mapper<T, U> <- (T) -> U;

let apply_mapper <- fn(m: Mapper<T, U>, x: T): U { m(x) };
let double <- fn(x: int): int { x * 2 };

print(apply_mapper(double, 21));  # 42
```

A higher-order function can return a generic function, and `if` can choose
between two generic function values:

```typr
let choose_fn <- fn(flag: bool, f: (T) -> U, g: (T) -> U): (T) -> U {
    if (flag) { f } else { g }
};

let inc <- fn(x: int): int { x + 1 };
let dbl <- fn(x: int): int { x * 2 };

let pick <- choose_fn(true, inc, dbl);
print(pick(10));  # 11
```

A generic function value such as `id` is accepted where the library expects a
function and gets instantiated:

```typr
let id <- fn(x: T): T { x };
print(map([1, 2, 3], id));  # [1] 1 2 3
```

A concrete function or lambda works the same way:

```typr
print(map([1, 2, 3], fn(x: int): int { x * 2 }));  # [1] 2 4 6
```

## Function subtyping

A function type can stand for another when the parameters are contravariant and
the return type is covariant:

- a function accepting a supertype can be used where a function accepting a
  subtype is expected;
- a function returning a subtype can be used where a function returning a
  supertype is expected.

Both functions must have the same arity, and parameter names do not matter.
Every type is a subtype of itself, so identical types always fit.

```typr
# --- setup, ... ---
type Animal <- list { name: char };
type Dog <- list { name: char, age: int };
# -------------

let describe <- fn(a: Animal): Dog { :{ name = a$name, age = 1 } };
let on_dog <- fn(d: Dog, f: (Dog) -> Animal): Animal { f(d) };

let handler: (Dog) -> Animal <- describe;   # accepted
let rex: Dog <- :{ name = "Rex", age = 2 };
let result <- on_dog(rex, describe);        # accepted
```

The reverse is refused: `rename` needs a `Dog`, but a function of type
`(Animal) -> Animal` may be given an `Animal` without an `age`:

```typr compile_fail
# --- setup, ... ---
type Animal <- list { name: char };
type Dog <- list { name: char, age: int };
# -------------

let rename <- fn(d: Dog): Animal { :{ name = d$name } };
let handler: (Animal) -> Animal <- rename;  # refused
```

The rule applies to annotations, returned functions, record fields and
arguments. With a generic parameter such as `f: (T) -> U`, `T` is first read from
the other arguments. To fix a refused callback, widen its parameter type or
narrow its return type.

## Standard higher-order functions

The standard library provides `map`, `filter` and `reduce`. Their shapes are:

```typr
# map:    ([#N, T], (T) -> U) -> [#N, U]
# filter: ([#N, T], (T) -> bool) -> [#N, T]
# reduce: ([#N, T], (T, T) -> T) -> T
```

They accept a top-level function, a lambda, or a partial application:

```typr
let double <- fn(x: int): int { x * 2 };
let is_gt2 <- fn(x: int): bool { x > 2 };
let add <- fn(a: int, b: int): int { a + b };

print(map([1, 2, 3], double));                          # [1] 2 4 6
print(map([1, 2, 3], fn(x: int): int { x + 10 }));      # [1] 11 12 13
print(map([1, 2, 3], \add(a = 5)));                     # [1] 6 7 8
print(filter([1, 2, 3, 4], is_gt2));                    # [1] 3 4
print(filter([1, 2, 3, 4], fn(x: int): bool { x > 2 }));  # [1] 3 4
print(reduce([1, 2, 3], add));                          # 6
print(reduce([1, 2, 3], fn(a: int, b: int): int { a + b }));  # 6
```

`map` and `filter` preserve the array length; `reduce` folds the array to a
single value. In 0.7.1 `reduce` takes the array and the fold function only —
there is no separate initial-value argument — and both fold parameters must have
the same type `T`.

`map` can accept an array of functions, and can produce an array of functions:

```typr
let funcs <- [
    fn(x: int): int { x },
    fn(x: int): int { x + 1 }
];

print(map(funcs, \(f) f(10)));  # [1] 10 11

let make_adder <- fn(n: int): (int) -> int {
    fn(x: int): int { x + n }
};

let adders <- map([1, 2, 3], make_adder);
print(map(adders, \(f) f(10)));  # [1] 11 12 13
```

:::caution
In 0.7.1, `map`, `filter` and `reduce` accept a callback directly at the call
site. Passing the callback as a parameter of a user-defined wrapper and calling
`map`/`filter`/`reduce` inside that wrapper currently fails at runtime; pass the
callback directly or write the loop in the wrapper.
:::

## Limitations and gotchas

- **Lambdas have no annotations.** `\(x: int) ...` is a syntax error; use
  `fn(x: int): int ...` when annotations are needed. A lambda bound with an
  explicit function type does not infer from that type; use `fn` in that case.
- **Function equality.** As of 0.7.2, `==` on two function values compiles
  (it compares R closures). The result is always `FALSE` for distinct
  closures, so it is rarely useful.

  ```typr
  let f <- fn(x: int): int { x + 1 };
  let g <- fn(x: int): int { x + 1 };
  print(f == g);   # FALSE
  ```
- **No positional partial application.** Use named arguments: `\add(a = 5)`,
  not `\add(5)`.
- **Bind intermediate calls.** `choose(true)(10)` is not parsed as a nested
  call; write `let pick <- choose(true); print(pick(10));`.
- **Defaults keep full arity.** A function with default parameters still has all
  its parameters as a value; see the compile_fail example in
  [Partial application and currying](#partial-application-and-currying).
- **Stdlib callbacks in wrappers.** As noted above, `map`/`filter`/`reduce`
  called inside a user-defined wrapper with the callback as a parameter currently
  fails at runtime in 0.7.1.

## See also

- [Functions](functions.md) — definitions, calls, signatures, closures basics.
- [Types](types.md) — function types and type aliases.
- [Interfaces](interfaces.md) — generic constraints and structural types.
- [Signatures, @extern & Foreign](signatures.md) — function types in `.ty`
  signatures and R interop.
- [Bindings & mutation](bindings-mutation.md) — `State`, reassignment and closures.
