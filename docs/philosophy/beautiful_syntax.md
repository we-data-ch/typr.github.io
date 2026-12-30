---
description: "The syntax choices that set TypR apart from R, and the reasoning behind each of them."
---

# The beauty of syntax

Even though `TypR` is based on `R`, it has some quirks that make it a bit different from its counterpart. Some may look negative but others are just beautiful (my own perspective).

## The little down side

The `;` is now mandatory so people can have a better syntax. It can look painful at the beginning but people will be able to put it as a reflex like the `.` at the end of a sentence written in human language. 

There is no more `.` in the naming convention.
Bare identifiers cannot contain `.`. If you want to reuse an existing R function that uses `.`, you have two options: replace `.` with `__` (which TypR maps back to `.` in the emitted R), or wrap the full name in backticks to quote it as a literal identifier.

```typr noplayground
# not allowed — bare dot in an identifier
data.frame(...) 

# option 1: replace `.` with `__`
# TypR emits `data.frame(...)` in R
data__frame(...) 

# option 2: quote the name with backticks
# also calls the native `data.frame`
`data.frame`(...) 
```

## Booleans!

Now `true` and `false` are admitted boolean notations. Of course `TRUE` and `FALSE` still exist with `T` and `F`.

```typr
# all valid
print(TRUE);
print(T);
print(true);

# all valid
print(FALSE);
print(F);
print(false);
```

## Better pipelines

I love the fact that R has a pipeline syntax. With TypR the elegance takes place now one can build more beautiful pipelines like this:

```typr
"Hello world" 
    |> toupper()
	|> split()
	|> rev()
	|> paste(collapse = " ")
```

The difference is the elegance and the readability, because the operators are aligned.

## Array notation

One key point of TypR is its built-in vector orientation. It was an interesting challenge to build a type system that implements this design (see [vectorization by design](/docs/philosophy/vectorization_by_design) for more details).

To build a vector in R, you just have to use:

```r
c(1, 2, 3)
```

With TypR we now have the array notation `[]` to build vectors. 

```typr
[1, 2, 3]
```

Compared to `c()`, one can only put side by side elements of the same type without type coercion. I think it makes things more elegant since we have an expected behavior powered with type checking.

## Uniform function call

For those who have the nostalgia of the OOP notation. We have the uniform function call.

```typr
# With the pipeline operator
"Hello world" 
    |> toupper()
	|> split()
	|> rev()
	|> paste(collapse = " ")
```

```typr
# With method call
"Hello world" 
    .toupper()
	.split()
	.rev()
	.paste(collapse = " ")
```

For some, it's simpler and more ergonomic. It goes along with the philosophy of TypR since each function will become an S3 method by default in R (so it is still OOP).

## Beautiful Type Constructor

With TypR, one can have better distinction with the help of constructors.

```r
# classic list constructor in R
list(
	a = 8L, 
	b = 12
)
```

We still keep the original syntax but we add another syntax.

```r
# classic list constructor in TypR
:{
	a = 8L, 
	b = 12
}
```

In R, lists are the equivalent of records in other languages. One can look at them as `object`, but `reccord` si a more accurate term given their behaviour.

One can create some personalized lists within the code with the help of a [custom list type](/docs/tutorials/typed-data-modeling/). You define an alias that targets a list type and you can use this alias to build other types.

```typr
# Define an alias over a list type
type Person <- list {
	name: char,
	age: int
};
```

```typr
# You can use the alias as a constructor
Person:{ 
	name: "Anna", 
	age: 28
};
```

You can also do the same with union type.

```typr
# Define a record type
type Person <- list {
	name: char,
	age: int
};

# Build an union type
type PersonOrInt <- Person | int;

# A scalar member is written as itself
let n: PersonOrInt <- 7;

# A record member is built through the qualified constructor
# (useful for autocompletion)
let p: PersonOrInt <- PersonOrInt.Person:{name: "Bob", age: 12};
```

## Partial function application

Currying is one of the most powerful elements of functional programming. Languages like Haskell do it well. But to be more practical, it's better to be able to pick which parameter to fix with a defined value.

```typr
# Create a function
let add <- fn(a: int, b: int): int {
	a + b
};

# Create other function from it
# by fixing some parameters
let add_b <- \add(a = 10);
let add_a <- \add(b = 10);

# All can be used
add(3, 5);
add_b(4);
add_a(2);
```
