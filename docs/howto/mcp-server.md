---
sidebar_position: 7
title: Connect an AI assistant via MCP
description: "Give Claude Code, Claude Desktop, Cursor or any MCP client direct access to the TypR compiler, so it checks its own generated code instead of guessing."
---

# Connect an AI assistant via MCP

[FAQ #33](/docs/faq#33-how-do-i-get-an-ai-assistant-to-write-correct-typr) covers
the first step: feed your assistant `llms.txt`/`llms-full.txt` so it knows the
*syntax*. That fixes what the assistant writes. It does not fix what happens
after — an assistant that only reads Markdown still has to guess whether the
code it produced actually compiles, or wait for you to paste an error back.

`typr mcp` closes that loop. It runs the compiler itself as an
[MCP](https://modelcontextprotocol.io) server over stdio, so the assistant can
call `check`/`build` directly and see real diagnostics — the same ones `typr
check` would print — without shelling out or parsing terminal output.

## 1. Make sure `typr` is on your `PATH`

```bash
typr --version
```

If that fails, follow the [installation guide](../reference/installation.md)
first (`cargo install TypR` gets you a `typr` binary on `PATH`).

## 2. Point your MCP client at it

Add a `typr` server to your client's MCP configuration — for Claude Code or
Claude Desktop, that is the `mcpServers` block:

```json
{
  "mcpServers": {
    "typr": {
      "command": "typr",
      "args": ["mcp"]
    }
  }
}
```

Building from a local checkout of the compiler instead of installing it? Point
`command` at the built binary directly, e.g. `target/debug/typr` or
`target/release/typr`.

## 3. What the assistant gets

| Tool | What it does |
|---|---|
| `check` | Type-checks TypR source in-process, returns `{ok, diagnostics[{code, message}], warnings}` with stable `T0xx` (type errors) / `S0xx` (syntax errors) codes. `warnings` reports faulty [`#! gen` annotations](../reference/schema.md#gen-annotations); they leave `ok` true |
| `build` | Same as `check`, plus the transpiled R code (`r_code`) — produced even when there are type errors, so the assistant can inspect a best-effort translation while it fixes them |
| `explain` | Takes a diagnostic `code` from `check`/`build` and returns a longer explanation plus a minimal before/after TypR example — for every code the compiler can produce. `found: false` means the code is declared but unreachable; fall back to the diagnostic's own `message` |
| `schema` | Takes source code and returns `{ok, schema, diagnostics, warnings}`: the type declarations as JSON, in the format of [`typr schema`](../reference/schema.md). It describes data without containing any |
| `docs_search` | Finds documentation pages by keyword (`refinement`, `schema`, `dplyr`...) and returns their title and URL |

These tools run without a filesystem or a project directory: no
`.typr_cache`, nothing written to disk. That also means they only see the
source you pass them — for project-wide context (existing modules, types
defined elsewhere) the assistant still needs the files themselves, the same
as any other editing task.

`explain` closes the last gap in the check-and-fix loop: a diagnostic's
`message` says *what* is wrong (`"Parameter type mismatch: expected char, got
int"`), not always *why* TypR flags it or how to fix it without trial and
error. Ask for `explain({code: "T002"})` after a `check`/`build` call comes
back with that code, and the assistant gets the longer story plus a working
before/after pair, instead of guessing from the short message alone.

The server also publishes read-only **resources**:

| Resource | What it holds |
|---|---|
| `typr://lexicon` | Every keyword, literal and primitive type, one line each — the same table as [Lexicon](../reference/lexicon.md) |
| `typr://operators` | Every operator and sigil, with precedence — the same table as [Operators](../reference/operators.md) |
| `typr://stdlib` | Typed signatures of the standard library |
| `typr://pitfalls` | [Known pitfalls](../concepts/known-pitfalls.md) |
| `typr://escape-hatches` | [Escape hatches](../reference/escape-hatches.md) |
| `typr://cheatsheet` | [TypR vs R](../reference/cheatsheet.md), including refinements and data validation |
| `typr://docs-index` | Every documentation page, with its URL |

The lexicon and operator tables exist for the moment a `check`/`build` diagnostic mentions a sigil or
operator the assistant does not recognize (`?B`, `%R`, `|>`) — it can read the
resource and look the token up in the same turn, instead of guessing or
leaving the session to search the docs site. Most MCP clients list resources
alongside tools automatically; consult your client's docs if yours does not
surface them.

## Learn TypR with the tutor

The server also carries the TypR tutor, the course behind `typr tutor`, so an
assistant can teach it to you. It exposes a `tutor` **prompt**: pick it in your
client (in Claude Code, type `/mcp__typr__tutor`, optionally followed by a lesson
number) and the assistant walks you through the twelve lessons.

It teaches rather than solves: it presents each lesson, lets you write the
code, grades every attempt with the real compiler, gives hints one at a time,
and ends each lesson with the documentation pages that take you further. The
tools behind it are available to any client:

| Tool | What it does |
|---|---|
| `tutor_lessons` | Lists the lessons, with their title and goal |
| `tutor_lesson` | Returns a lesson file: its explanation and its exercise |
| `tutor_check` | Grades an attempt: `passed`, the compiler's diagnostics and their explanations, what is still missing, and once passed, the pages to read next |
| `tutor_hint` | Returns a hint, from vague (level 1) to nearly the answer |

The terminal version and the AI version grade the same way, so you can switch
between them: the assistant can read the lesson files in a `typr-tutor/`
folder created by `typr tutor` (see [Getting started](../intro.md)).

## Why not just tell it to run `typr check` in a terminal?

You can — nothing above is required. MCP mainly saves the round trip: the
assistant gets structured diagnostics back in the same turn instead of
shelling out and re-parsing text output, which matters most in agentic
workflows that check-and-fix in a loop. If your client does not support MCP,
a terminal-based assistant with `typr check`/`typr build` available works the
same way, just one step slower.

## The two together

`llms.txt` teaches the syntax; `typr mcp` verifies the result. Give an
assistant both and the loop closes: it writes TypR informed by the real
grammar, checks it against the real compiler, and reads back real error
codes instead of inventing plausible-looking ones.
