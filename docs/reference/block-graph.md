---
description: "Inspect and compare TypR programs through `typr graph`: typed blocks, ports, wires, semantic relations, projections, and the versioned JSON contract."
---

# Block graph

`typr graph` turns a type-checked TypR file into a **block graph**: the program
broken into typed blocks, connected by ports, data wires, and semantic relations.
It is a reading tool for code review, teaching, and tooling — not a build step,
and nothing it produces is fed back into the generated R.

<!-- truncate -->

## Quick start

```bash
typr graph TypR/main.ty                 # full block map as JSON
typr graph --format dot TypR/main.ty    # one Graphviz level
```

`typr graph` re-parses and re-type-checks the file you give it, so a file that
fails `typr check` fails here too, with the same diagnostics, before any graph is
produced. It reads one file at a time: cross-file `import`/`use` resolution is
not expanded, although an in-file `module M { ... }` is a block of its own.

## A first graph

For `let sq <- fn(n: int): int { n * n };`:

```bash
typr graph --format dot --focus val:sq sq.ty
```

produces one level around `val:sq`:

```dot
digraph "val:sq" {
  rankdir=LR;
  node [shape=record, fontsize=10];
  "val:sq" [label="{<n> n}|sq|{<out> out}"];
  "val:sq/#0" [label="{<lhs> lhs|<rhs> rhs}|*|{<out> out}"];
  "val:sq":"n" -> "val:sq/#0":"lhs";
  "val:sq":"n" -> "val:sq/#0":"rhs";
}
```

Read it as: `sq` is a `Function` block with an input port `n` and an output
port `out`; its body contains one `Operator` block for `*`; both operands of the
operator are wired from `sq`'s `n` port. Pipe the DOT through Graphviz to get an
image:

```bash
typr graph --format dot --focus val:sq sq.ty | dot -Tsvg > sq.svg
```

## Anatomy of a block

Every block carries the same fields:

| Field | Meaning |
|---|---|
| `key` | Stable identity — a [`BlockKey`](#block-keys) such as `val:norm2` |
| `kind` | One of the [block kinds](#block-kinds) |
| `name` | Source-level name, operator symbol, or member name; absent when anonymous |
| `span` | File and byte offsets, when the block comes from source text |
| `type` | Pretty-printed TypR type, when one was recorded |
| `inputs` / `outputs` | Ports consumed and produced by the block |
| `origin` | `User` for source blocks, `Std` for synthesized library/primitive blocks |
| `body` | `children` and `wires`, absent for leaf blocks |

A port has a `name`, an optional `type`, an `implicit` flag, and a
`visibility`. An implicit input is one the block did not declare in source: a
captured free variable, a loop-state pair, or a name bound by a `match` pattern.
`visibility` is part of the JSON contract; the current builder only emits public
ports.

A wire connects a source port to a consuming input port **inside one body**. The
source is usually a definition's output port, but it can also be an enclosing
boundary's parameter or capture port. A bare variable read does not get its own
block: it becomes a direct wire from its definition (or from the enclosing
boundary's capture port) to the consuming input. This is why `sq`'s two `n` reads
in the example above are wires, not child blocks.

## Block keys

A `BlockKey` is the semantic identity of a block. It is what `--focus` accepts
and what `typr graph diff` pairs blocks by, so it is designed to survive an
edit that does not rename or move the declaration.

| Prefix | Namespace | Examples |
|---|---|---|
| `val:` | Values, functions, modules, anonymous statements | `val:norm2`, `val:Math/pi_approx`, `val:#2` |
| `type:` | Aliases, interfaces, primitive type blocks | `type:Point`, `type:Printable`, `type:int` |
| `std:` | Synthesized stdlib/R references | `std:mean`, `std:@unresolved-foo` |
| `r:` | Reserved for R-package symbols | — |

The synthetic root of a whole file is `val:@program`; its body lists the
top-level blocks. Top-level declarations live directly under their namespace
(`val:norm2`, not `val:@program/norm2`). Nested segments are added one at a
time:

| Form | Meaning | Example |
|---|---|---|
| `/<name>` | A named child (`let`, parameter, module member) | `val:norm2/a` |
| `/<role>` | A fixed structural role | `val:norm2/#1/rhs/arg0` |
| `/#N` | An anonymous child, by position | `val:norm2/#1` |
| `/name(Type)` | An overload, disambiguated by its first parameter type | `val:show(Point)` |

Because the key encodes position and names, renaming a declaration or moving a
statement produces a removed block plus an added block, not a “modified” one.
That is deliberate: it keeps the diff honest about identity.

## Block kinds

| Kind | What it represents |
|---|---|
| `Program` | The synthetic whole-file root, `val:@program` |
| `Literal` | Numbers, integers, booleans, strings, `Null`, `NA`, empty values |
| `Operator` | A binary or unary operator, with `lhs`/`rhs` or `value` inputs |
| `Apply` | A function call: `callee`, `arg0`, `arg1`… inputs and one `out` |
| `Scope` | A braced scope, or one `match` branch |
| `Function` | A named `fn` or a lambda, with parameters and an `out` port |
| `Record` | A record literal or constructor call, with one port per field |
| `Access` | A field access `x$field`: a `value` input and a field-named output |
| `TypeDecl` | A `type X <- ...` declaration |
| `TypeExpr` | A type leaf: record field, interface method, or primitive |
| `Interface` | A `type I <- interface { ... }` declaration |
| `If` | A conditional, with `cond`, a `then` child, and an `else` child |
| `Tuple` | A tuple, with one `elemN` input and output per element |
| `Array` | An array or vector, with one `elemN` input per element |
| `Opaque` | A construct with no dedicated shape, or a synthesized reference |
| `Loop` | A `for`, `while`, or bare `loop`, including its state ports |
| `Match` | A `match` expression, with one `branchN` child per arm |
| `Module` | An in-file `module M { ... }` |
| `RCode` | A raw R block, `@extern` body, or other opaque R boundary |
| `Comment` | A `# …` line; the comment text is the block's `name` |

A `TypeDecl` lists its record fields as body children and the methods discovered
for its type as output ports. An `Interface` lists its required methods as body
children. A `Module` keeps every member as a body child — privacy is enforced
only on its outputs: only `@pub` members get a port.

## Relations

Wires describe dataflow inside a block. **Relations** describe facts *between*
blocks and are not wires:

| Kind | From → To | Meaning |
|---|---|---|
| `Ref` | any block → definition | A name reference or call, on a named port |
| `HasType` | any block → type block | The block has this type, inferred or annotated |
| `TypePosition` | function → type block | The type appears at parameter position `index` |
| `Satisfies` | `TypeDecl` → `Interface` | Structural interface satisfaction, with evidence |
| `DeclaredAs` | `TypeDecl` → `Interface` | The interface is named in an intersection alias |
| `Subtype` | `TypeDecl` → `TypeDecl` | A structural subtype relation |
| `Instantiates` | `Apply` → generic `Function` | The call site binds the callee's type parameters |

`Ref` carries two extras:

- `port` says which input the reference feeds (`callee`, `sq`, `value`…). A
  call's `callee` reference always points at the real definition, never at a
  capture port.
- `confidence` is `exact`, `by_name`, or `ambiguous`. `exact` means one
  candidate, or several narrowed to one by the first argument's type; `by_name`
  means a name-only match; `ambiguous` means several overloads still match.

`Satisfies` carries the pedagogical payload — not just *that* a type satisfies
an interface, but which method provides each requirement:

```json
{
  "kind": "Satisfies",
  "from": "type:Point",
  "to": "type:Printable",
  "evidence": [
    { "requires": "show: fn(a: SELF) -> char", "provided_by": "val:show" }
  ]
}
```

`provided_by` is the free function block that supplies the method, or the
`TypeDecl` itself when the requirement is met structurally (for example a record
field read as a getter). The method set of a type is discovered by looking for
top-level functions whose **first** parameter has that type — there is no
separate `impl` declaration.

## Views and projections

The default view is the full block map. These options reshape it:

| Option | Effect |
|---|---|
| `--format json` | The complete block map (default) |
| `--format dot` | One level rendered with Graphviz; wires are solid, `Ref` edges dashed |
| `--focus <BlockKey>` | One block plus its direct children, and every relation touching them |
| `--projection deps` | Top-level blocks plus flattened `Ref` edges |
| `--projection types` | `TypeDecl`/`Interface` blocks plus type relations |

`--format dot` defaults to the program root. Anywhere else, pass `--focus` (a
key printed by a previous `--format json` run).

The `deps` projection drops every body, keeps top-level blocks (not the
synthetic `Program` root), and collapses each `Ref` chain to an edge between its
two nearest top-level ancestors. Duplicate edges are merged and self-loops are
dropped, so `norm2/a → sq` and `norm2/#1/rhs → sq` become one
`val:norm2 → val:sq` edge. Export this view when you want an architecture
overview for another renderer.

The `types` projection keeps `TypeDecl`/`Interface` blocks and every block
touched by a type relation, drops bodies, and keeps only `HasType`,
`TypePosition`, `Satisfies`, `DeclaredAs`, and `Subtype`. It is the type-level
map, not the value-level one.

A projection applies before `--focus` and before the output format. It also
drops every body — and the `deps` view drops the synthetic program root — so a
projected graph is a flat map of blocks and relations: consume it as JSON.
`--format dot` renders one level of the unprojected graph and needs a `--focus`
key for any level other than the root.

```bash
typr graph --projection deps --format json TypR/main.ty
typr graph --projection types --format json TypR/main.ty
```

## Comparing two versions

`typr graph diff` builds both files independently — they need not be related by
git history — and pairs blocks by `BlockKey`:

```bash
typr graph diff old.ty new.ty
```

For a program where `let msg <- "hi";` became `let msg <- 1;`:

```text
+ type:int
- type:char
~ val:msg
    type: "hi" -> 1
```

`+` is an added block, `-` a removed one, and `~` a block present in both that
changed. The tracked attributes are:

- `kind` and `name`;
- `type`;
- `captures` — the implicit input ports;
- `interface` — the `Satisfies` and `DeclaredAs` targets of a `TypeDecl`.

Body-only edits are not reported on the enclosing block: they show up as inner
blocks being added or removed. Wire-level and `Ref`-level diffing is deliberately
out of scope. `--format json` emits the same result as a machine contract:

```json
{
  "added": ["type:int"],
  "removed": ["type:char"],
  "modified": [
    { "key": "val:msg", "type": ["\"hi\"", "1"] }
  ]
}
```

## JSON contract

The top-level shape is:

| Field | Value |
|---|---|
| `format` | Always `typr-block-graph` |
| `version` | `1`; incompatible changes bump it |
| `root` | The root block key, normally `val:@program` |
| `blocks` | A map from `BlockKey` to block, sorted by key |
| `relations` | An array of relations in builder order |

A complete graph for `let x <- 1;`:

```json
{
  "format": "typr-block-graph",
  "version": 1,
  "root": "val:@program",
  "blocks": {
    "type:int": {
      "key": "type:int",
      "kind": "TypeExpr",
      "name": "int",
      "inputs": [],
      "outputs": [
        {
          "name": "out",
          "type": "int",
          "implicit": false,
          "visibility": "Public"
        }
      ],
      "origin": "Std"
    },
    "val:@program": {
      "key": "val:@program",
      "kind": "Program",
      "inputs": [],
      "outputs": [],
      "origin": "User",
      "body": {
        "children": ["val:x", "type:int"],
        "wires": []
      }
    },
    "val:x": {
      "key": "val:x",
      "kind": "Literal",
      "name": "x",
      "span": { "file": "x.ty", "start": 9, "end": 12 },
      "type": "1",
      "inputs": [],
      "outputs": [
        {
          "name": "out",
          "type": "1",
          "implicit": false,
          "visibility": "Public"
        }
      ],
      "origin": "User"
    }
  },
  "relations": [
    { "kind": "HasType", "from": "val:x", "to": "type:int" }
  ]
}
```

Two details make the JSON easier to read:

- A literal's `type` is the **value** text (`"1"`, `"hi"`), while its `HasType`
  relation points at the primitive type block (`type:int`, `type:char`). The
  primitive blocks themselves are synthesized with `origin: "Std"`.
- `span.file` is best-effort and follows the parser's own help data; it can be
  empty for a top-level node even when its children carry a path.

## Scope and current limits

- **One file at a time.** Cross-file `import`/`use` is not resolved; the graph
  sees only the file you pass. In-file modules are supported.
- **Best-effort name resolution.** There is no separate name-resolution pass:
  names are resolved against the final type context, and stdlib/R functions
  become synthetic `std:` `Opaque` blocks. A name that type-checking accepted
  but this pass cannot find becomes `std:@unresolved-<name>` — it should not
  happen on code that passed `typr check`.
- **Structural interfaces.** A type's methods are the top-level functions whose
  first parameter has that type; `Satisfies` computes the same structural check
  the type checker uses and reports per-method evidence.
- **Simplified structure.** Pattern-destructuring `let` bindings are built
  anonymously, loop state only tracks direct `x <- ...` reassignments, and
  reassignments carry no version label — the graph shows the last binding, not
  every historical one.
- **Total, not exhaustive.** Every construct that passes `typr check` produces
  a graph without panicking; constructs with no dedicated shape fall back to
  `Opaque` rather than failing.
- **Not the typed IR.** `typr ir` is the debug-only, unstable intermediate
  representation read by non-R backends. `typr graph` is the stable, versioned
  JSON view for humans and tools.

## See also

- [Modules & Imports](/docs/reference/modules) — the module boundary the graph
  exposes through its outputs.
- [Interfaces](/docs/reference/interfaces) — the `Satisfies` and `DeclaredAs`
  relations in language terms.
- [Types](/docs/reference/types) — the type names that appear in `HasType`
  relations.
