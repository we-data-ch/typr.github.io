---
sidebar_position: 11
title: Keep a project ledger
description: "Tie a project's contract files, witnesses, decisions and bug cases together with typr ledger, so an agent or a teammate cannot silently weaken what you decided."
---

# Keep a project ledger

A project accumulates promises: "distances are never negative", "this function
takes two points". They usually live in prose, and prose drifts from the code.
The **ledger** keeps each promise in a form the compiler can check, and records
who agreed to it.

It is four directories and one lock file:

| Path | Holds |
|---|---|
| `spec/` | contract files (`*.spec.ty`) and witnesses |
| `rfcs/` | requests to change the contract |
| `decisions/` | choices the maintainer has accepted (`typr decision`) |
| `cases/` | reproducible bugs (`typr case`) |
| `spec.lock` | a digest of `spec/`, written by a human |

## 1. Create the missing pieces

```bash
typr ledger init
```

It adds `spec/witnesses/`, the RFC template and the READMEs, and leaves
anything that already exists alone.

## 2. Write a contract file

A contract file is a `.ty` file under `spec/` whose name ends in `.spec.ty`.
It holds types, `@` signatures with no body, and `Test {}` blocks. It may not
define a function.

```typr noplayground
# spec/distance.spec.ty
type Meters <- num & (>= 0);
type Point <- list { x: num, y: num };

# Euclidean distance. Symmetric; zero only between a point and itself.
@distance: (Point, Point) -> Meters;
```

`typr check` and `typr build` load every contract file before `TypR/`. A type
declared there is in scope in `TypR/` and must not be redeclared. Each `@name`
must be defined in `TypR/` with exactly the declared signature. Parameter names
do not count: a signature names none.

A contract file does not import modules: `mod x;` would read `TypR/x.ty`, so it
is refused. It sees the types of every other contract file without importing
them.

### Put a module under contract

A project split into modules describes each one with a `module` block. Its
types live in the contract module `spec::<name>`; each `@name` in it promises a
**public** member of that module.

```typr noplayground
# spec/coords.spec.ty
module coords {
    type Coords <- [2, int];
    @origin: () -> Coords;
    @shift: (Coords, Coords) -> Coords;
};

Test {
    test_that("shift adds", {
        coords::shift(coords::origin(), [1, 1]).expect_equal([1, 1]);
    });
}
```

The code imports the contract's types instead of declaring them, and defines
the promised members with `@pub`:

```typr noplayground
# TypR/coords.ty
use spec::coords::Coords;

@pub
let origin <- fn(): Coords { [0, 0] };

@pub
let shift <- fn(a: Coords, b: Coords): Coords { a + b };
```

Declare the module in `TypR/main.ty` (`mod coords;`): only a module at the top
of the program can be checked. Another contract file, or another module of
`TypR/`, reaches the type the same way: `use spec::coords::Coords;`. A block
with types only makes no promise and needs no module in `TypR/`. `spec` is a
reserved name.

### Check a contract on its own

```bash
typr check spec/coords.spec.ty
```

The contract is checked first on its own: its promises stand for the functions
`TypR/` does not define yet, so its tests type-check before any code exists.
This part decides the exit code. Then, if `TypR/main.ty` exists, the command
reports how far `TypR/` conforms ("TypR/ does not conform to it yet") without
failing: `typr check` on the whole project is the gate. In an editor, the
language server shows the same findings on the `@name` line, a missing
definition as a warning.

### Error codes

| Code | Meaning |
|---|---|
| T063 | a contract file defines something (a function body, or a `let` in a module block) |
| T064 | a contract type is declared again in `TypR/` |
| T065 | a promised definition, or a promised module, is missing |
| T066 | a promised definition has another type |
| T067 | a contract file imports a module of `TypR/` |
| T068 | a promised module member is not `@pub` |

## 3. Back a decision with a witness

A witness is a small program in `spec/witnesses/<id>/` whose header says what
the compiler must do with it:

```typr noplayground
#@witness 0003
#@expect rejects T001
let d: Meters <- -1.5;
```

| Header line | Meaning |
|---|---|
| `#@witness <id>` | required; matches the folder name |
| `#@expect compiles` | the program type-checks |
| `#@expect rejects <CODE>…` | it does not compile, and each code appears |
| `#@pending <RFC-NNNN \| id>` | expected to fail until that RFC is implemented |

Replay them all:

```bash
typr ledger verdicts              # PASS, PENDING, READY, FAIL, MALFORMED
typr ledger verdicts --id 0003    # one decision or RFC
```

It exits 1 on `FAIL` or `MALFORMED`. `READY` means a `#@pending` witness now
holds: a human may remove the marker.

## 4. See where the project stands

```bash
typr ledger status
typr ledger status --json
```

It lists the RFCs in flight, the share of prose among the contract files, the
witnesses, the open cases, and the **escape rate**: among the cases that carry
both `found_in` and `shipped_in` in their `case.toml`, the share found in a
release at or after the one that shipped the behaviour. Until a case has both
fields, it prints "not measured yet".

## 5. Lock the contract

Once the decision or RFC that authorises a change is accepted, a human runs:

```bash
typr ledger lock --by 0003
```

This rewrites `spec.lock`. Nobody edits it by hand, and an agent never writes
it. In CI, run:

```bash
typr ledger check            # decisions, lock, witnesses; exits 1 on any error
typr ledger check --verify   # also git verify-commit on the commit that touched spec.lock
```

Changing `spec/` without a matching lock fails the check, so a contract cannot
be weakened by accident.

## Weighing an RFC against the contract

When an RFC would relax a promise, list what changes before deciding:

```bash
typr ledger verdicts --against main   # #@expect lines changed since `main`
typr ledger verdicts --compiler ./typr-0.7.0 --json
```

The second form replays the witnesses with another `typr` binary and reports
the verdicts that differ. Only "compiles" versus "rejects" is compared, because
older releases print no error codes.

## With an AI assistant

The [MCP server](/docs/howto/mcp-server) exposes the workflow as a resource, a
`ledger` prompt and the `witness` and `ledger_lint` tools, so an assistant
follows the same rules: it replays witnesses before touching a contract, and it
never edits a witness or `spec.lock`.
