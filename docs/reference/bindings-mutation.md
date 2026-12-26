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
