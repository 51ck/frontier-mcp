# Issue tracker: FrontierMCP

Issues and specs for this repo are Tickets: markdown files in `.scratch/`, served by the MCP server
`frontier`. Use its tools and do not read or edit the files yourself. If they are missing, work by
hand as the last section says. Everything a session needs is here and in the tools' descriptions.
The reference is the MCP resource `frontier://tracker-doc`, or without the server
<https://raw.githubusercontent.com/51ck/frontier-mcp/master/docs/agents/issue-tracker-reference.md>:
open it only for what this page does not cover.

## Working on a Ticket

1. `list_efforts` shows what is unfinished; `>` marks what can start now. An Effort is a directory
   under `.scratch/`.
2. `update_ticket { id, claim: { by } }` before any work. `by` must be a string no other session
   uses; the server's instructions give its form. If another session holds the Ticket, take another
   or ask.

In another checkout, pass its path as `root` on every call.

## When a Ticket is implemented

Before you report the work done, call `update_ticket`: `tick` each acceptance criterion you verified
and `resolve` the Ticket. If anything the Ticket asks for, as a criterion or in prose, is unfinished
or unverified, do not `resolve`: say what is left in a `comment`. Without the server, edit the file
the same way: `[x]`, `status: resolved` with a one-line `answer_gist`, `## Comments`. Then commit
what changed under `.scratch/` with the work, unless git ignores it.

## What a skill asks for

| Skill says | Call |
| --- | --- |
| publish to the issue tracker | `create_tickets`, a breakdown in one call; `blocked_by` takes names |
| fetch the relevant ticket | `get_tickets` |
| what is done, decided or blocked | `get_board` |
| apply a triage label | `update_ticket` with `triage` |
| comment | `update_ticket` with `comment` |
| write or read the spec | `spec` |

## Wayfinding operations

The **map** is an Effort's `map.md`, with one child Ticket per question.

- **Map**: `edit_map`. Decisions so far is generated from the resolved Tickets; never write it.
- **Child ticket**: `create_tickets` with `kind: decision` and `type` `research`, `prototype`,
  `grilling` or `task`, the question in the body.
- **Blocking**: `blocked_by`. **Frontier**: the `>` marks. **Claim**: as above.
- **Resolve**: `update_ticket` with `resolve: { answer, answer_gist }`.
- **Rule out of scope**: `update_ticket` with `drop`.

## Without the server

A Ticket is `.scratch/<effort>/issues/<name>.md` and opens with this, whatever template a skill
gives:

```markdown
---
frontier: ticket
title: "Cache the auth token"
status: open
triage: ready-for-agent
blocked_by: [token-store]
---
```

Quote text as above. `status` is `open`, `claimed` (with `claimed_at`, and as `claimed_by` your agent
name and the output of `openssl rand -hex 4`), `resolved` (with `answer_gist`) or `dropped` (with
`dropped_reason`). A Ticket can start when it is `open` and every Ticket in its `blocked_by` is
`resolved`.
