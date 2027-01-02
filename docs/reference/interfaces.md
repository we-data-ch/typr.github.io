---
description: "Interfaces: describing structural capabilities without modifying the original types."
---

# Interfaces & Structural Validation

This page covers interfaces in TypR — a way to describe structural capabilities without modifying the original types.

<!-- truncate -->

## Defining an interface

```typr
type Movable <- interface { mv: (Self, int, int) -> Self };
```

An interface describes a **structural capability**: any type whose free functions have this type as their first parameter "implements" it, without requiring an `impl` keyword.

## Methods declared on a wider type

A record or data frame also takes the methods declared on a wider one, when it
has none of its own:

```typr noplayground
type Named <- list { name: char };
type Cat <- list { name: char, lives: int };
type Labelled <- interface { label: (Self) -> char };

let label <- fn(n: Named): char { n$name };
let tag <- fn(x: Labelled@L): char { x.label() };

print(tag(Cat:{ name = "Tom", lives = 9 }));   # "Tom"
```

- A method declared on the type itself wins.
- Among wider types, the narrowest one wins. If two unrelated ones both declare
  the method, the type has no such method.
- The return type is not rewritten: a `(Named) -> Named` function does not
  satisfy `(Self) -> Self` for `Cat`.
- A function whose first parameter is `Any`, a generic, an interface or a union
  does not count. Primitives and arrays are not concerned.

## Standard interfaces

The standard library includes structural interfaces for common operations. The
required function is selected from the class of its first argument, so every
interface method has `Self` there.

```typr noplayground
type Additive <- interface { `+`: (Self, Self) -> Self, `-`: (Self, Self) -> Self };
type Multiplicative <- interface { `*`: (Self, Self) -> Self };
type Fractional <- interface { `/`: (Self, Self) -> Self };
type Display <- interface { display: (Self) -> char };
type Semigroup <- interface { combine: (Self, Self) -> Self };
type Default <- interface { default_of: (Self) -> Self };
type Parse <- interface { parse_as: (Self, char) -> Option<Self> };
```

`int` and `num` satisfy `Additive` and `Multiplicative`; only `num`
satisfies `Fractional`, because `int / int` has type `num`. The four primitive
types (`int`, `num`, `char` and `bool`) satisfy `Display`, `Default` and
`Parse`. `Semigroup` has no primitive implementation: `int`, for example, has
both addition and multiplication, so one implicit `combine` would be
ambiguous.

`Default` and `Parse` take a witness value only to select the implementation.
The implementation must not inspect it:

```typr noplayground
let zero: int <- default_of(42);
let parsed: Option<int> <- parse_as(0, "42");
```

The result of `parse_as` is `.None` when the text cannot be read as the
witness type. Boolean parsing accepts `true`, `TRUE`, `false` and `FALSE`.

`Monoid<T>` is deliberately a record rather than an interface. It carries an
empty value and an operation explicitly, so one type can have several monoids
and an empty array can still be folded:

```typr noplayground
type Monoid<T> <- list { empty: T, combine: (T, T) -> T };
let sum: Monoid<int> <- :{ empty = 0, combine = fn(a: int, b: int): int { a + b } };
```

The binding needs the `Monoid<T>` annotation because `T` is not inferred from
the record fields. The laws (associativity, and neutrality of `empty`) remain
the author's responsibility.

`Eq` and `Ord` are also structural interfaces:

```typr noplayground
type Eq <- interface { eq: (Self, Self) -> bool };
type Ord <- interface { compare: (Self, Self) -> int };
```

The standard library provides both methods for `int` only (not yet released,
after 0.7.2). `compare` returns `-1`, `0` or `1`. `unique`, `sort`, `max` and
`min` take a vector whose elements satisfy `Eq` or `Ord`, and keep the element
type: atomic vectors use R's native functions, and arrays of records use the
element's `eq` and `compare` methods. `max` and `min` take one non-empty
vector.

```typr noplayground
let xs: [int] <- [3, 1, 2];
let hi: int <- max(xs);   # 3

type Point <- list { x: int };
let compare <- fn(a: Point, b: Point): int {
  if (a$x < b$x) { 0 - 1 } else { if (a$x > b$x) { 1 } else { 0 } }
};
let ps: [Point] <- [Point:{ x = 1 }, Point:{ x = 3 }];
let biggest: Point <- max(ps);   # the point with x = 3
```

## Parameterized interfaces

An interface can take type parameters. The parameters describe the types used
by its methods, and are checked when a value satisfies the interface:

```typr noplayground
type Predictor<X, Y> <- interface { predict_one: (Self, X) -> Y };
type Line <- list { slope: num, origin: num };
let predict_one <- fn(m: Line, x: num): num { m$slope * x + m$origin };
```

`Line` satisfies `Predictor<num, num>`, but not `Predictor<char, num>` or
`Predictor<num, char>`. The interface arguments are substituted into its
methods before the implementation is checked. They are not runtime values;
the emitted R is unchanged.

Use concrete arguments when a function needs one particular shape, or put
generics in the interface arguments to accept all shapes:

```typr noplayground
type Predictor<X, Y> <- interface { predict_one: (Self, X) -> Y };
let at_zero <- fn(m: Predictor<num, num>): num { m.predict_one(0.0) };
let apply_to <- fn(m: Predictor<X, Y>, x: X): Y { m.predict_one(x) };
```

When `X` or `Y` is generic, TypR infers it by matching the interface methods
with the functions available for the concrete argument. Inference from two
methods or another call argument must agree; otherwise the call is rejected.
`I<A>` and `I<A>@Id` use the same `@Id` rules as unparameterized interfaces,
but the hidden type variable is shared only when both the interface and its
arguments are the same.

An interface generic that is not listed after the interface name belongs to
the method and is chosen independently at each call. This is useful for
folding values into an accumulator of any type:

```typr noplayground
type Foldable<T> <- interface { fold_with: (Self, U, (U, T) -> U) -> U };
```

An implementation must work for every method generic. A method that only
accepts `U = int` therefore does not satisfy `Foldable<T>`. Interface
parameters must occur in a method signature, and a method generic used only
in its return type is rejected because no call can infer it.

The interface validator checks arguments as well as methods. For example, a
type whose `get_it` returns `int` can still be passed where `Boxy<char>` is
expected; the compiler no longer rejects this at the call site:

```typr
type Boxy<T> <- interface { get_it: (Self) -> T };
type Point <- list { x: int };
let get_it <- fn(p: Point): int { p$x };
let wrong <- fn(p: Boxy<char>): int { 1 };
wrong(Point:{ x = 1 });
```

The compiler reports the method that disagrees and, when possible, the
interface instantiation that the concrete type does satisfy.

## Indexing interfaces

*Not yet released, after 0.7.2.*

Brackets are operators, like `+`: a type takes them once it defines the matching
function, and each one belongs to one standard interface.

| You write | Function to define | Interface |
|---|---|---|
| `x[k]`, `x[[k]]` (one element) | `` `[[` `` | `Index<K, V>` |
| `x[ks]` (`ks` is an array) | `` `[` `` | `Slice<K>` |
| `x[k] <- v` | `` `[[<-` `` | `IndexSet<K, V>` |

```typr noplayground
type Stack <- list { items: [int] };

let `[[` <- fn(stk: Stack, pos: int): int { let elems <- stk$items; elems[pos] };
let `[[<-` <- fn(stk: Stack, pos: int, val: int): Stack {
  Stack:{ items = set_at(stk$items, pos, val) }
};

let stk <- Stack:{ items = [1, 2, 3] };
let top: int <- stk[1];   # calls `[[`
stk[1] <- 50;             # calls `[[<-`
print(stk[1]);            # 50
```

A function can ask for any indexable value. The type of the values is read from
the implementation, so you do not write it at the call:

```typr noplayground
let first <- fn(src: Index<int, T>): T { src[1] };

let num: int <- first([7, 8]);          # an array is an `Index<int, T>`
let txt: char <- first(["a", "b"]);
```

Use `@Id` to get the caller's type back:

```typr noplayground
let head_two <- fn(src: Slice<[int]>@A): Slice<[int]>@A { src[1:2] };

let vals: [int] <- [4, 5, 6];
let res: [int] <- head_two(vals);
```

What an array provides:

- It is an `Index<int, T>`.
- It is a `Slice<[int]>` only when its length is unknown (`[int]`): a selection
  of a `[3, int]` does not have three elements.
- It is not an `IndexSet`, because R's `[[<-` would grow it with `NA`.
  `v[i] <- x` on an array itself works (see
  [Bindings and mutation](./bindings-mutation.md#assigning-an-element)).

A type that defines one bracket twice (by position and by name, say) can still be
indexed directly, but satisfies none of these interfaces: R could not choose
between the two definitions.

`x$name` is not an operator you can define. It stays a structural access to a
field, so a misspelled name is always an error.

A closure such as `{ a[1] }` gets no interface bound. It is typed again at each
call, with the type of the argument.

---

## Statistics and machine-learning interfaces

The standard library also declares interfaces for statistics and machine
learning. They are always available; no import is required. They have no
primitive implementations, so they only constrain user-defined types that
provide the corresponding methods.

The statistical interfaces are:

```typr noplayground
type ContinuousDistribution <- interface {
  density: (Self, num) -> num,
  cdf: (Self, num) -> num,
  quantile: (Self, num) -> num,
  sample: (Self, int) -> [#N, num]
};

type DiscreteDistribution <- interface {
  mass: (Self, int) -> num,
  cdf: (Self, num) -> num,
  quantile: (Self, num) -> int,
  sample: (Self, int) -> [#N, int]
};

type OnlineStatistic<X, R> <- interface {
  update_with: (Self, X) -> Self,
  merge_with: (Self, Self) -> Self,
  finalize: (Self) -> R
};
```

The machine-learning interfaces are parameterized by their input and output
types:

```typr noplayground
type Predictor<X, Y> <- interface { predict: (Self, X) -> Y };
type Transformer<X, Y> <- interface {
  fit: (Self, X) -> Self,
  transform: (Self, X) -> Y
};
type Estimator<X, Y> <- interface {
  fit: (Self, X, Y) -> Self,
  predict: (Self, X) -> Y
};
```

`Estimator<X, Y>` has the same `predict` method as `Predictor<X, Y>`, so an
estimator also satisfies that predictor interface. A method returning a
bounded type uses the interface application, for example
`Estimator<X, Y>@E`, rather than a free generic `E`.

---

## Using an interface as a validator

```typr
# --- setup ---
type Point <- list { x: int, y: int };
type Movable <- interface { mv: (Self, int, int) -> Self };
let mv <- fn(p: Point, dx: int, dy: int): Point { Point:{ x = p$x + dx, y = p$y + dy } };
# -------------

let p <- Point:{ x = 1, y = 2 };
let q <- Movable(p);   # compile-time validator — transpiles to `q <- p`, never a real call
```

Calling `I(x)` where `I` is an interface alias is never a real function call (aliases live in a separate namespace from variables) — it is a compile-time compatibility check that fails with `InterfaceNotSatisfied` or `IncompatibleInterfaceMethod`.

---

## Polymorphic functions with interfaces

Interfaces enable **ad-hoc polymorphism** — similar to type classes in Haskell or traits in Rust:

```typr
@paste: (Any, Any) -> char;

type Viewable <- interface {
    view: (Self) -> char
};

# A function that works for ALL Viewable types
let double <- fn(a: Viewable): char {
    paste(view(a), view(a))
};
```

To make a type part of an interface, simply define the required function for it:

```typr
# --- setup, from the previous block ---
@paste: (Any, Any) -> char;
type Viewable <- interface { view: (Self) -> char };
let double <- fn(a: Viewable): char { paste(view(a), view(a)) };
# --------------------------------------

let view <- fn(a: bool): char {
    "bool"
};

# bool now inherits 'double'
true.double();
```

This pattern is powerful for building extensible libraries where users can plug in their own types without modifying the original code.

---

## Several parameters of the same interface: `I@Id`

A bare interface name stands for **one** hidden type variable per interface. Two `Lovable`
parameters therefore share the same concrete type:

```typr noplayground
# --- setup ---
type Lovable <- interface { love: (Self) -> int };
type Cat <- list { name: char };
type Dog <- list { age: int };
let love <- fn(c: Cat): int { 1 };
let love <- fn(d: Dog): int { 2 };
let cat <- Cat:{ name = "tom" };
let dog <- Dog:{ age = 3 };
# -------------

let cmp <- fn(a: Lovable, b: Lovable): bool { a.love() == b.love() };
cmp(cat, dog);   # rejected: a and b must have the same type
```

To let the two parameters have **different** concrete types, name the variables with a suffix
`@Id` (one uppercase letter, glued to the interface name):

```typr
# --- setup ---
type Lovable <- interface { love: (Self) -> int };
type Cat <- list { name: char };
type Dog <- list { age: int };
let love <- fn(c: Cat): int { 1 };
let love <- fn(d: Dog): int { 2 };
let cat <- Cat:{ name = "tom" };
let dog <- Dog:{ age = 3 };
# -------------

let cmp <- fn(a: Lovable@A, b: Lovable@B): bool { a.love() == b.love() };
cmp(cat, dog);
```

The identifier also ties the return type to a parameter. Here the result is the type of `b`, not of `a`:

```typr noplayground
# --- setup, from the previous block ---
type Lovable <- interface { love: (Self) -> int };
type Cat <- list { name: char };
type Dog <- list { age: int };
let love <- fn(c: Cat): int { 1 };
let love <- fn(d: Dog): int { 2 };
let cat <- Cat:{ name = "tom" };
let dog <- Dog:{ age = 3 };
# --------------------------------------

let second <- fn(a: Lovable@A, b: Lovable@B): Lovable@B { b };
let d: Dog <- second(cat, dog);
```

The same identifier used twice means the same type: `fn(a: Lovable@X, b: Lovable@X)` called with a `Cat`
and a `Dog` is an error. `Lovable@_` is a fresh variable at each occurrence.

The rules, in short:

- `@Id` is written right after the interface name, with no space. `Lovable @A` and `Lovable@Self` are syntax errors (S018).
- One identifier carries one bound: `Lovable@A` with `Printable@A` is an error (T047).
- An identifier cannot also be a free generic of the signature (`fn(a: T, b: Lovable@T)`, T048).
- An identifier that appears only in the return type has nothing to be bound to (T017).
- The generated R does not change: the S3 dispatch uses the interface name, never the identifier.

---

## Intersection of interfaces

```typr
# --- setup ---
type Movable <- interface { mv: (Self, int, int) -> Self };
type Drawable <- interface { draw: (Self) -> char };
# -------------
type Combined <- Movable & Drawable;   # intersection of interfaces
```

A value must satisfy **all** interfaces in the intersection.

---

## Interfaces and generics are the same mechanism

In TypR an interface used as a parameter type **is** a constrained generic. You never write the
type parameter yourself; it is introduced for you:

```typr
# --- setup ---
type Incrementable <- interface { incr: (Self) -> Self };
let incr <- fn(self: int): int { self + 1 };
# -------------

let double <- fn(i: Incrementable): Incrementable { incr(incr(i)) };
```

is read as "for any type `A` that satisfies `Incrementable`, `double` takes an `A` and returns an
`A`", that is `∀ A: Incrementable. A → A`. The same interface name in the parameter and in the
return type stands for **one and the same type**.

Applying it picks `A` from the argument, so the result keeps its real type, not the interface:

```typr
# --- setup ---
type Incrementable <- interface { incr: (Self) -> Self };
let incr <- fn(self: int): int { self + 1 };
let double <- fn(i: Incrementable): Incrementable { incr(incr(i)) };
# -------------

let r <- double(3);    # r : int  (A = int, because int has an `incr`)
```

Bare generic names follow the same scheme with the weakest possible constraint. In
`fn(a: A, b: B): A`, each free type identifier that is neither a primitive nor a declared type
becomes a parameter `A: interface {}` (see the next section).

| You write | TypR reads it as |
|-----------|------------------|
| `fn(a: A, b: B): A` | `∀ A, B. (A, B) → A` — each constraint is the empty interface |
| `fn(i: Incrementable): Incrementable` | `∀ A: Incrementable. A → A` |

### An interface only in the return type is rejected

If an interface appears in the return type **without** any matching parameter, there is no
argument from which to pick the concrete type. That would be an *existential* type
(`∃ A: Incrementable. A`), which TypR does not support; the compiler reports that the interface
"appears only in return position":

```typr compile_fail
type Incrementable <- interface { incr: (Self) -> Self };
let make <- fn(): Incrementable { 3 };
```

To hide an implementation behind a stable name, use an `opaque` type instead
(`opaque Counter <- ...`).

---

## Generics `T`, `U` are opaque inside the body

A bare generic such as `T` or `U` behaves like a parameter whose interface is
**empty** (`interface {}`): the caller may pass anything, but inside the function
body nothing is known about the value except its name.

```typr
let id <- fn(a: T): T { a };
let first <- fn(a: [#N, T]): [#N, T] { a };
let second <- fn(a: T, b: U): U { b };
```

A generic cannot stand in for a concrete type. Returning the parameter where an
`int` is promised is rejected:

```typr compile_fail
let wrong <- fn(a: T): int { a };
```

And once a call fixes the generic to one type, the result cannot be assigned to
another:

```typr compile_fail
let id <- fn(a: T): T { a };
let n: int <- id("hello");
```

The same name (`T`) always stands for the same type throughout one signature, so
`fn(a: T, b: T)` requires two arguments of the same type, and the generated R is
unchanged.

You can also write an empty interface yourself (`type Any1 <- interface {};`); it is
accepted by the parser and does not add any method requirement.

### Operators and bounds

An interface bound grants only the methods it declares. Operators also require
compatible operand types:

```typr compile_fail
let smaller <- fn(a: int, b: char): bool { a < b };
```

When a polymorphic function needs an operator, document that capability with
an explicit interface:

```typr noplayground
type LessThan <- interface { `<`: (Self, Self) -> bool };
let smaller <- fn(a: LessThan, b: LessThan): bool { a < b };
```
