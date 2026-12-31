# Issue tracker: FrontierMCP

Issues (Tickets) and specs for this repo are markdown files in `.scratch/`, served by the MCP server
`frontier`. Use its tools: do not edit the files yourself, and read one only if no tool shows it. If
the tools are missing, work by hand as the last section says. Only for what this page lacks, open the
MCP resource `frontier://tracker-doc`, or without the server
<https://raw.githubusercontent.com/51ck/frontier-mcp/master/docs/agents/issue-tracker-reference.md>.

## Working on a Ticket

1. `list_efforts` shows what is unfinished; `>` marks what can start. An Effort is a directory
   under `.scratch/`.
2. `update_ticket { id, claim: { by } }` before any work. `by` must be a string no other session
   uses; the server's instructions give its form. If another session holds it, take another or
   ask.

In another checkout, pass its path as `root` on every call.

## When a Ticket is implemented

Before reporting the work done or stopped, call `update_ticket`: `tick` verified criteria and
`resolve` the Ticket. If anything it asks for, in prose too, is unfinished or unverified, never
`resolve`: in one call `release`, `comment` what is left and where the work is (branch, worktree,
uncommitted) and, if it waits for anyone, `triage: ready-for-human`. Without the server, do so by
hand: `[x]`, `status: open`/`resolved`, `triage`, `answer_gist: "one line"`, `## Comments`. Commit
`.scratch/` with the work, unless git ignores it.

## What a skill asks for

| Skill says | Call |
| --- | --- |
| publish to the issue tracker | `create_tickets`, a breakdown in one call; `blocked_by` takes names |
| fetch the ticket | `get_tickets` |
| what is done, decided or blocked | `get_board` |
| comment, apply a triage label | `update_ticket` with `comment` or `triage` |
| publish or read a spec | `spec`. It has no label and no status: write neither, even if asked for `ready-for-agent` |

## Wayfinding operations

The **map** is an Effort's `map.md`, with a child Ticket per question.

- **Map**: `edit_map`. Decisions so far is generated; never write it.
- **Child ticket**: `create_tickets` with `kind: decision` and `type` `research`, `prototype`,
  `grilling` or `task`, question in the body.
- **Blocking**: `blocked_by`. **Frontier**: the `>` marks.
- **Resolve**: `update_ticket` with `resolve: {answer, answer_gist}` or `drop` to **rule out of scope**.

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
`dropped_reason`). A Ticket can start when `open` and all in its `blocked_by` are `resolved`.
Edit by hand only while no other session writes.
