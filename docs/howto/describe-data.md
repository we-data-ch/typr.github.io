---
sidebar_position: 10
title: "Describe data with TypR"
description: "Use one TypR schema to describe a dataset, validate real data in R, annotate how to generate synthetic rows, and share the description with an AI without sharing the data."
---

# Describe data with TypR

One file of TypR types can be the single description of a dataset. From it you get a validator in
R, a JSON schema for other tools, and something you can show an AI assistant that contains no data.

## 1. Write the schema

Create `schema.ty`. A `list { ... }` type describes one record; a data frame type describes a
table.

```typr
type Address <- list { city: char, zip: char };

type Sale <- list {
  product: "cat_01" | "cat_02",
  qty: int & (> 0) & (< 100),
  price: num & (> 0),
  discount: num & (>= 0) & (<= 1) | na,
  tags: [char] & length(> 0),
  address: Address
};

type Sales <- df[#N]{
  product: "cat_01" | "cat_02",
  qty: int & (> 0),
  discount: num | na
};

let read_sale <- fn(raw: Any): Sale { raw as! Sale };
```

| You want to say | Write |
|---|---|
| a set of allowed strings | `"cat_01" \| "cat_02"` |
| bounds on a number | `int & (> 0) & (< 100)` |
| a non-empty list of values | `[char] & length(> 0)` |
| the value may be missing | `num \| na` |
| a nested record | a field whose type is another record |

[Refinements](../reference/refinements.md) lists what can and cannot be expressed.

## 2. Check it and validate real data

```bash
typr check schema.ty
typr build schema.ty    # writes schema.R and its helper files in the current directory
```

The generated R defines a `validate_<Type>` function for each record and data frame type:

```r
source("schema.R")
sales <- data.frame(product = "cat_01", qty = -2L, discount = NA)
validate_Sales(sales)
# Error: Validation failed for type Sales: column 'qty': Type refinement violation
#        at validate_Sales: value -2 is out of bounds (0, Inf)
```

Inside TypR, `raw as! Sale` calls the same function.

| Declared type | What the validator checks |
|---|---|
| `int`, `char`, `bool` | the R class, and no `NA` |
| `num` | numeric (integers accepted), and no `NA` |
| `T \| na`, `T \| null` | the checks of `T`, on the values present |
| `"a" \| "b"` | every value is one of them |
| `T & (> c)`, `[T] & length(...)` | the bounds |
| `[T]` | every element |
| a record | each field, without requiring an R class, so a list read from JSON is accepted |

`NA` is rejected unless the type says `| na`. Generic fields, functions and tagged unions are only
checked for presence. An alias that is neither a record nor a data frame, such as
`type Qty <- int & (> 0);`, is checked wherever a field uses it, but has no validator of its own.

R integers matter: a column read as `double` is rejected where the type says `int`. Convert it
first (`as.integer`).

## 3. Say how to generate synthetic rows

Add `#! gen` lines above a type. They are metadata: they change neither typing nor the generated
code.

```typr
#! gen product: category(poids = [3, 1])
#! gen qty: poisson(lambda = 3)
#! gen price: lognormal(meanlog = 1, sdlog = 0.4)
#! gen discount: na = 0.05
type Sale <- list {
  product: "cat_01" | "cat_02",
  qty: int & (> 0) & (< 100),
  price: num & (> 0),
  discount: num & (>= 0) & (<= 1) | na
};
```

`typr check` warns when a line names a column that does not exist or a law that contradicts the
type. TypR does not generate data itself: a generator reads the exported schema, draws values and
keeps them inside the declared domain. See [the annotation syntax](../reference/schema.md#gen-annotations).

## 4. Export it

```bash
typr schema schema.ty > schema.json
```

The [JSON format](../reference/schema.md) keeps the refinements, literal unions, `na` and the
annotations. With these a tool can derive edge cases (the bounds, each literal, the shortest
allowed vector, `NA` where permitted) without any annotation.

## 5. What to share with an AI assistant

| Share | Do not share |
|---|---|
| `schema.ty` or its JSON export, after reading it | the real data |
| `#! gen` lines written by hand, or reviewed | extracts or samples of the real data |
| synthetic rows drawn from the schema | statistics fitted on real data that nobody reviewed |

The schema contains whatever you write in it. Before sharing, check that literal values, field
names and annotation parameters reveal nothing: use neutral codes (`cat_01`) instead of customer
or product names, and remember that an exact bound or weight copied from the data is information
about the data.

An assistant connected through [MCP](mcp-server.md) can call `check` and `schema` on the schema
file alone. Analyses written against synthetic rows then run on the real data, because both satisfy
the same types.
