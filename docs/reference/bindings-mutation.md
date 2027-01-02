---
description: "How variables are declared, destructured, and reassigned in TypR, and how to share mutable state with State."
---

# Bindings & Mutation

This page covers how variables are declared, destructured, and reassigned in TypR, and how to share
mutable state with `State<T>`.

<!-- truncate -->

## Declaration with `let`

```typr
let x <- 42;
let y: int <- 5;
@pub let z <- "hello";             # public + testable
@testable let cache <- state(0);   # private, visible in build --test via M$.test_cache
@export let api <- fn(x: int): int { x };  # @pub + #' @export roxygen2
```

Both `<-` and `=` work as the assignment operator in `let`. However, a single `=` is **never** a binary infix operator in expressions — it is reserved for named fields (`x = 1`), top-level assignment, and default parameter values.

---

## Tuple destructuring

```typr
let :{a, b, c} <- :{1, 2, 3};
let :{a, _, c} <- :{1, 2, 3};   # wildcard: ignore the element
```

Destructuring is desugared into a temporary variable + positional access via dot (`__tuple_tmp__.1`, `.2`, ...).

---

## Reassignment & mutation

```typr noplayground
# --- setup ---
let x <- 0;
let f <- fn(a: int): int { a + 1 };
let g <- fn(a: int): int { a * 2 };
# ---------------

x <- 10;         # reassign an already-bound variable
x <- x + 1;

# "implicit mutation" sugar: x!; reassigns x to the result of the expression
x |> f() |> g()!;         # ≡  x <- x |> f() |> g();

print(x);
```

The `expr!;` form requires the head of the `.`/`|>` chain to be an assignable variable — `3!;` is rejected at parse time.

A binding with an explicit type keeps that declared type when reassigned:

```typr
type Settings <- list { verbose: bool, level: int };
let s: Settings <- :{ verbose = true, level = 1 };
s <- s$:{ level = 2 };   # s stays Settings
```

Without the annotation, reassignment follows the variable's flow type and anonymous record
literal fields are widened recursively.

### Reassignment is local to the function

As in R, assigning to an outer variable inside a function creates a local one. The outer binding
does not change:

```typr
let x <- 1;
let f <- fn(): int { x <- 2; x };

print(f());   # 2
print(x);     # 1
```

TypR has no `<<-` operator. To change a value from inside a function, use a `State`.

---

## Assigning an element

*Not yet released, after 0.7.2.*

`x[i] <- value` replaces one element of an array. The type of the array does not
change, and an index out of range is an error: unlike R, TypR never grows the
array with `NA`.

```typr noplayground
let vals <- [10, 20, 30];
vals[1] <- 5;
vals[-1] <- 7;   # the last element
print(vals);     # 5 20 7

let rec <- list(xs = [1, 2, 3]);
rec$xs[2] <- 9;  # through fields too
```

The target is a variable, its fields, then at most one index. Replacing a
selection (`vals[1:2] <- [1, 2]`) is rejected (T095). A record field can also be
written `rec[["xs"]]`.

Your own types accept `x[i] <- value` once they define `` `[[<-` `` (see
[Indexing interfaces](./interfaces.md#indexing-interfaces)).

## Shared mutable state

A `State<T>` is a mutable cell holding a value of type `T`. Reassignment gives a variable a new
value; writing to a cell changes what every holder of that cell sees.

```typr
let hits: State<int> <- state(0);

set(hits, 5);
update(hits, fn(n: int): int { n + 1 });

print(get(hits));       # 6
print(version(hits));   # 2: one per write
```

| Function | Signature | Effect |
|----------|-----------|--------|
| `state(value)` | `(T) -> State<T>` | creates a cell |
| `get(s)` | `(State<T>) -> T` | reads the current value |
| `set(s, value)` | `(State<T>, T) -> Empty` | replaces the value |
| `update(s, f)` | `(State<T>, (T) -> T) -> Empty` | replaces the value with `f` applied to it |
| `version(s)` | `(State<T>) -> int` | number of writes since creation |
| `map(s, f)` | `(State<T>, (T) -> U) -> State<U>` | creates an independent cell holding `f(value)` |
| `derive(s, f)` | `(State<T>, (T) -> T) -> State<T>` | same as `map`, keeping the type `T` |

`map` and `derive` compute their value once: later writes to `s` do not reach the new cell.

The value keeps its type. An `update` whose function returns another type is rejected:

```typr compile_fail
let hits: State<int> <- state(0);
update(hits, fn(n: int): char { "one more" });
```

### Copying a state shares it

A `State` compiles to an R environment, so it has reference semantics. Binding it to another name,
or passing it to a function, shares the cell. Use `map` to get a separate one:

```typr
let a: State<int> <- state(1);
let b <- a;             # same cell
let c <- map(a, fn(n: int): int { n });   # new cell

set(b, 10);
print(get(a));          # 10
print(get(c));          # 1
```

### Private state in a closure

A function can keep a cell to itself by creating it in an enclosing function. This is the TypR
counterpart of R's `<<-` counter:

```typr
let make_counter <- fn(): () -> int {
  let count <- state(0);
  fn(): int { update(count, fn(n: int): int { n + 1 }); get(count) }
};

let tick <- make_counter();
print(tick());   # 1
print(tick());   # 2
```

### Calling methods of `T` on a `State<T>`

:::info Not released yet
This directive is not part of TypR 0.7.1. It arrives with a later release.
:::

A function `(self: T, ...): T` returns a new value, so applying it to a cell takes an `update`.
The `embed State<T>` directive makes such functions callable on the cell itself:

```typr noplayground
type Person <- list { name: char, age: int };

let birthday <- fn(self: Person): Person {
  self$age <- self$age + 1;
  self
};

let older <- fn(self: Person, years: int): Person {
  self$age <- self$age + years;
  self
};

embed State<Person>::*;

let john <- state(Person:{ name = "John", age = 25 });

john.birthday();            # update(john, fn(p: Person): Person { birthday(p) })
john.older(years = 5);      # extra arguments are forwarded

print(get(john)$age);       # 31
```

A lifted call writes to the cell and returns `Empty`, like `update`. It compiles to a plain
`update` call: nothing changes in the runtime representation of a `State`.

| Directive | Lifts |
|-----------|-------|
| `embed State<T>::*;` | every eligible function visible at the directive |
| `embed State<T>::{birthday};` | only the listed functions |

A function is eligible when its first parameter is `self: T`, its return type is annotated as `T`,
and it has no variadic parameter. With `*`, other functions are ignored: read through `get`, as in
`john.get().greeting()`. Listing an ineligible function by name is an error.

Without the directive, calling such a function on a cell does not compile:

```typr compile_fail
type Person <- list { name: char, age: int };
let birthday <- fn(self: Person): Person { self };

let john <- state(Person:{ name = "John", age = 25 });
john.birthday();
```

Things to know:

- `T` is a concrete type: `State<Person>`, not a generic `State<T>`.
- The directive only applies to the module it is written in.
- A function declared after the directive is not lifted.
- A lifted function can only be called (`john.birthday()` or `birthday(john)`). It cannot be passed
  as a value to another function.
- Names are never shadowed. A name already used by `State` (`state`, `get`, `set`, `update`,
  `version`, `map`, `derive`), lifted twice, or already defined for `State<T>` is an error
  (`T074`). A directive that cannot be applied is `T073`.

### Current limitations

These two are compiler bugs in TypR 0.7.1:

- **A function you write cannot take a `State` as its first parameter.** It type-checks, then the
  call fails at run time with an R `UseMethod` error. Put the state in a later position:

  ```typr
  let add_to <- fn(by: int, cell: State<int>): int {
    update(cell, fn(n: int): int { n + by });
    get(cell)
  };

  let total: State<int> <- state(0);
  print(add_to(3, total));   # 3
  print(get(total));         # 3
  ```

- **`set` does not check the type of the new value at compile time.** `set(hits, "a")` on a
  `State<int>` is accepted by `typr check` and stops at run time with `State type mismatch`.

---

## Visibility annotations

| Annotation | Effect |
|-----------|--------|
| `@pub` | makes the binding public (visible outside the module) |
| `@testable` | private, but exposed as `M$.test_name` in `build --test` mode |
| `@export` | combines `@pub` with a `#' @export` roxygen2 tag |
