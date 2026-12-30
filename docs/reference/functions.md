---
description: "Function definitions, calling conventions, signatures, and advanced patterns."
---

# Functions

This page covers function definitions, calling conventions, signatures, and advanced patterns in TypR.

<!-- truncate -->

## Defining typed functions

The `fn` keyword defines a typed function. Parameter types use `: type`, and the return type appears after the closing parenthesis:

```typr
let add <- fn(a: int, b: int): int {
    a + b
};

print(add(5, 3));
```

:::caution
`fn(...)` **always** requires a return type — omitting it triggers an explicit panic ("You forgot to specify the function return type").
:::

---

## Default parameters

Default values are supported for the **final parameter(s)**:

```typr
let greet <- fn(name: char, greeting: char = "Hello"): char {
    greeting
};

greet("World");        # "Hello"
greet("World", "Hi");  # "Hi"
```

---

## Variadic functions

```typr
let sum_all <- fn(...xs: int): int {
    sum(xs)
};

print(sum_all(1, 2, 3));
```

The `...` prefix makes a parameter accept any number of arguments.

---

## Calling conventions

TypR supports three equivalent ways to call a function, thanks to the **uniform function call syntax** (UFCS):

```typr
# Classic call
print(add(5, 3));

# Pipe syntax (|>)
(5) |> add(3)
    |> print();

# Method call syntax (.)
(5).add(3)
   .print();
```

All three styles produce the same result. The first argument can be "pulled out" as the receiver in pipe or method-call notation — making operation chaining readable and natural.

---

## Lambdas

Lambdas use `\` without type annotations:

```typr
let sq <- \(x) x * x;
```

:::info
`\(...)` (lambda) has no declared parameter types or return type. Use `fn(...)` when types are needed.
:::

---

## Partial application

The `\` symbol also supports **partial application** of functions:

```typr
# --- setup ---
let add <- fn(a: int, b: int): int { a + b };
type Point <- list { x: int, y: int };
# -------------

let add5 <- \add(a = 5);                         # partial application of a function
let origin <- \Point:{ x = 0, y = 0 };           # partial application of a record constructor

print(add5(3));
```

:::note
**Lambda vs partial application**: both use `\`, disambiguating by what follows — `\(` → lambda, `\identifier(` → partial application. `PartialApp` is desugared into `Lang::Function` during type-checking and never reaches transpilation.
:::

---

## Higher-order functions

Functions are first-class values in TypR. They can be passed as arguments and returned as values:

```typr
type Function <- (int) -> bool;

let function0 <- fn(a: int): bool {
    true
};
```

The type system tracks function types using `(T1, T2) -> T3` syntax, ensuring composition and callbacks are type-safe.

### When one function type stands for another

A function of type `(C) -> D` can be used where `(A) -> B` is expected when:

- `A` is a subtype of `C`: the function accepts at least everything it will be given;
- `D` is a subtype of `B`: it returns nothing the caller does not expect.

Every type is a subtype of itself, so identical types always fit. In other words, parameters are *contravariant* and the return type is *covariant*. Both functions must have the same number of parameters, and the rule applies to each one. Parameter names do not matter.

Here `Dog` has every field of `Animal`, so it is a subtype of `Animal`. A function that accepts any `Animal` can handle a `Dog`, and the `Dog` it returns is also an `Animal`:

```typr
# --- setup ---
type Animal <- list { name: char };
type Dog <- list { name: char, age: int };
# -------------

let describe <- fn(a: Animal): Dog { :{ name = a$name, age = 1 } };

let on_dog <- fn(d: Dog, f: (Dog) -> Animal): Animal { f(d) };

let handler: (Dog) -> Animal <- describe;        # accepted
let rex: Dog <- :{ name = "Rex", age = 2 };
let result <- on_dog(rex, describe);             # accepted
```

The reverse is refused. `rename` needs a `Dog`, but a function of type `(Animal) -> Animal` may be given an `Animal` that has no `age`:

```typr compile_fail
# --- setup ---
type Animal <- list { name: char };
type Dog <- list { name: char, age: int };
# -------------

let rename <- fn(d: Dog): Animal { :{ name = d$name } };

let handler: (Animal) -> Animal <- rename;       # refused: rename needs a Dog
```

The rule is the same for an annotation, a returned function, a record field and a function passed to a call. With a generic parameter such as `f: (T) -> U`, `T` is first read from the other arguments. To fix a refused callback, widen its parameter type or narrow its return type.

---

## Closures

Functions can capture variables from their surrounding environment. The type system ensures captured variables and returned functions remain type-safe:

```typr noplayground
let make_adder <- fn(n: int): (int) -> int {
    fn(x: int): int { x + n }
};

let add5 <- make_adder(5);
add5(3);   # 8
```

---

## Signatures: typing existing R functions

By default, most base R functions accept `Any` and return `Empty`. The `@` annotation declares the type of an existing R function without modifying it:

```typr
@toupper: (char) -> char;

toupper("Hi"); # now takes char, returns char
# toupper(7);  # would now fail at compile time
```

See [Signatures, @extern & Foreign](signatures.md) for overloading, `@extern`, and `@importFrom`.

---

## Interfaces: polymorphic functions

Interfaces enable **ad-hoc polymorphism** — write functions that work across multiple types:

```typr
@paste: (Any, Any) -> char;

type Viewable <- interface {
    view: (Self) -> char
};

let double <- fn(a: Viewable): char {
    paste(view(a), view(a))
};

let view <- fn(a: bool): char { "bool" };

true.double();  # works because bool implements Viewable
```

See [Interfaces & Structural Validation](interfaces.md) for details.
