---
description: "Freedom versus safety, and where TypR's gradual typing sits between R and a strict language."
---

# Philosophy

TypR is a development tool for making R easier to build and maintain in
production. It is not a replacement for R, and it does not ask R users to
abandon the ecosystem they already use. It adds the parts of a modern language
toolchain that production code needs — explicit contracts, static feedback,
refactoring-friendly structure, and repeatable verification — then emits plain
R that remains readable and executable on its own.

## The production promise

R is exceptionally good at exploration, modelling and communicating with data.
Production code has a different set of pressures: several people must understand
it, callers must know what a function accepts and returns, data must keep the
shape its consumers expect, and a change must fail early when it breaks a
contract. TypR is designed to bring those guarantees to R code without turning
the project into a different runtime or an isolated language ecosystem.

The guiding idea is **clean code by design, not by effort**. Types, functions,
records, interfaces, modules and pattern matching make the important structure
visible in the source. The compiler then checks that structure before R runs it.
This moves part of the maintenance work from code review and runtime debugging
into a deterministic development loop.

## Six principles

### 1. Keep R's runtime and ecosystem

TypR is a typed superset of R. The output is ordinary, readable R, not a new
runtime hidden behind generated code. Existing R packages, S3/S4/R6 objects and
R conventions remain usable through explicit signatures and interop boundaries.
See [Compatibility with R](../reference/r-typr.md).

### 2. Treat typing as a dial

Safety should be introduced where it pays for itself. A small script can stay
lightly annotated; a package boundary, public function or data model can be
precise. Inference carries local details, while annotations describe the
contracts that other code depends on. Untyped R is still available, but the
boundary is visible rather than accidental.

### 3. Make data contracts first-class

The central question is often not “what class hierarchy is this object in?” but
“what shape does this data have, and what can I do with it?”. Records, vectors,
data frames, unions, refinements and structural interfaces express those facts
directly. The same declarations can also produce runtime validators and a
machine-readable [schema](../reference/schema.md).

### 4. Prefer explicit, explainable rules

TypR favours visible syntax and stable feedback over implicit magic: naming
conventions, documented operators, exhaustive matches, explicit module
visibility and stable diagnostic codes. A rule is useful in production only if a
developer can understand why it exists and how to fix a violation.

### 5. Keep escape hatches small and honest

R remains the escape hatch for the parts of the ecosystem that are difficult to
type — NSE, formulas, existing untyped functions or foreign objects. `extern`,
`function(...)`, `R { ... }`, `Any` and opaque types make those boundaries
explicit, while typed signatures keep the surrounding code checked. The goal is
not to forbid dynamism, but to prevent an untyped fragment from silently
becoming the contract of an entire package. See [Escape hatches](../reference/escape-hatches.md).

### 6. Make the compiler part of everyday development

The compiler is not only a release step. `check`, `build`, the language server,
the tutor and the MCP server give developers and AI assistants fast, structured
feedback while they write code. Documentation explains the intended usage; the
compiler verifies the concrete program. The [MCP integration](../howto/mcp-server.md)
closes that loop for assistants by returning real diagnostics, generated R and
schema information instead of asking them to guess.

## Freedom vs Safety

![freedom vs safety](/img/freedom_safety2.png)

Freedom and safety each have their own advantages and disadvantages. The fundamental challenge is that we cannot maximize both simultaneously. We experienced this tension during the COVID-19 pandemic with measures like lockdowns, masks, and vaccination requirements.

This same trade-off exists in programming languages. Consider R and Rust, two of my favorite languages that are drastically different. R advocates for freedom and flexibility, while Rust prioritizes safety. Consequently, they excel in different use cases: R shines in experimentation, data exploration, and visualization, while Rust is ideal for software development and high-performance applications. This doesn't mean they can't perform each other's tasks, but they won't be as efficient when doing so.

Between strict and permissive languages lies a category of gradually typed languages. These languages allow developers to add types progressively, defining them only when needed. Python (with type hints) and TypeScript exemplify this flexibility. TypR also possesses this property, giving developers the capacity to adjust the balance between freedom and safety. Of course, this doesn't mean TypR is intended to replace R, but rather to work alongside it.

```typr
# a valid TypR code: strong on safety, weak on freedom
let num1: int <- 3;
let num2: int <- 7;

let my_addition <- fn(a: int, b: int): int {
	a + b
};

my_addition(num1, num2)
```

```typr noplayground
# Also a valid TypR code: weak on safety, strong on freedom
let num1 <- 3;
let num2 <- 7;

let my_addition <- function(a, b) {
	a + b
};

my_addition(num1, num2)
```

## Code by design vs code by effort

> Create clean data science code by design, not by effort.

Creating correct code and creating clean code are independent things. Correct code fulfills its purpose while clean code makes the project maintainable and scalable for the long run.

R is great at making correct code for research purpose. But it doesn't give the set of tools needed to make clean code easily, letting package developers hold the responsibility of doing clean code by effort.

"By effort" also mean there is a mental load taking brain resources that could be used for other things directly related to the goal.

That's why TypR delivers a group of tools to make package and app development easier. It also tends to make maintenance and scalability painless. That's why it favors clean code by design. 

## 1. Smart functions by design

Building packages for other users can be hard since we need to know how to expose functionalities to them. Fortunately, with TypR, you don't have to worry which OO system you want (S3, S4, R6, S7) or if you just want to build vanilla code with functions. The main principle is simple:

> All you need are types and functions.

Coding is now about designing your data types and how you manipulate them with functions. TypR will handle the rest.

A great example of its power lies in the capability of a simple function to work with vectorized data through [lifting-based vectorization](https://we-data-ch.github.io/typr.github.io/docs/philosophy/vectorization_by_design).

Another example that shows how functions work for us is a concept called [uniform function call](https://en.wikipedia.org/wiki/Uniform_function_call_syntax). You will understand its power through examples.

By using the power of uniform function call, you have different ways to call your functions (classic, piping, method call). This functionality also supports single dispatch and transpiles to native S3 code.


## Disagreeing with any of this

None of these choices is settled by fiat, and the ones that are still open are
open in public. Language changes go through a written proposal reviewed next to
the compiler — see [Design proposals](design-proposals.md) for how that works
and where the current ones are.
