---
frontier: ticket
title: The tracker document a session opens is short, and the reference is a file of its own
kind: build
status: open
triage: ready-for-agent
blocked_by: [unfinished-list]
---

Evidence: `frontier-launch.shorter-session`.

The setup puts a link to `docs/agents/issue-tracker.md` into `CLAUDE.md`. Opus 5.6 follows it in 15 of 18 sessions. The document is 34 KB, about 12,000 tokens when it is read whole. Sessions of one kind compared, two at work side by side cost $0.38 each with it and $0.26 with the short one; where the client cut the output short the saving is smaller. The stock document is 2 KB. In the few chains below it is the difference between dearer than stock files and slightly cheaper; that is an indication, not a proven figure.

| Opus 5.6, 62 Tickets, against stock files | Cost, warm | Cost, cold | Time |
| --- | --- | --- | --- |
| Today, 3 chains | 1.16 | 1.11 | 1.09 |
| Today with the short document, 5 chains | 0.98 | 0.98 | 1.00 |
| `unfinished-list` with today's document, 5 chains | 1.07 | 1.05 | 0.96 |
| `unfinished-list` with the short document, 5 chains | 0.87 | 0.91 | 0.93 |

Five stock chains. Every chain in the table ended fully true, and no session opened the reference. On Haiku 5.5, which rarely opens the document, the short one changes nothing: 12 of 12 true.

## What to build

- `docs/agents/issue-tracker.md` becomes the short document below, at most 3 KB.
- Today's text moves to a file of its own. `frontier://tracker-doc` serves that file, so the pointer does not lead back to the short one, and it ships in the package.
- The short document links the reference twice: by the resource, and by a relative path or URL for a session without the server, which cannot open a resource. A consumer copies one file, so say where that link leads for them.
- `## When a Ticket is implemented` stays in the short document. Its wording there was measured only as part of the list below; `completion-paragraph` measured the paragraph on its own. If the builder keeps the paragraph instead, that is the safer choice.
- What moves with it: `src/tracker-doc.ts`, `files` in `package.json`, `test/ship.test.ts` (package files, `Tracker doc revision`, the completion section repeated in the README), `test/check-tracker.test.ts` (the contract markers and the Diagnostics table), and the links in AGENTS.md, the README and `docs/`.

The text that was measured:

~~~~markdown
# Issue tracker: FrontierMCP

Issues and specs for this repo are Tickets: markdown files in `.scratch/`, served by the MCP server
`frontier`. Use its tools and do not read or edit the files yourself. Everything a session needs is
here and in the tools' own descriptions. The full reference is the MCP resource
`frontier://tracker-doc`: open it only for a case this page does not cover.

## Working on a Ticket

1. `list_efforts` shows what is unfinished; `>` marks what can start now. An Effort is one directory
   under `.scratch/`.
2. `update_ticket { id, claim: { by } }` before any work. `by` must be a string no other session
   uses; the server's instructions give its form. If another session holds the Ticket, take another
   or ask.
3. When the work is done and before you report it: `update_ticket` with `tick` for each acceptance
   criterion you verified, and `resolve: { answer_gist }`. If anything the Ticket asks for, as a
   criterion or in prose, is unfinished or unverified, do not `resolve`: say what is left in a
   `comment`.
4. Commit what changed under `.scratch/` with the work, unless git ignores it.

In a checkout the session did not start in, pass its path as `root` on every call.

## What a skill asks for

| Skill says | Call |
| --- | --- |
| publish to the issue tracker | `create_tickets`, all of a breakdown in one call; `blocked_by` takes names |
| fetch the relevant ticket | `get_tickets` |
| what is done, decided or blocked | `get_board` |
| apply a triage label | `update_ticket` with `triage` |
| comment | `update_ticket` with `comment` |
| write or read the spec | `spec` |

## Wayfinding operations

Used by `/wayfinder`. The **map** is an Effort's `map.md`, with one child Ticket per question.

- **Map**: `edit_map`. Decisions so far is generated from the resolved Tickets; never write it.
- **Child ticket**: `create_tickets` with `kind: decision` and `type` `research`, `prototype`,
  `grilling` or `task`, the question in the body.
- **Blocking**: `blocked_by`. **Frontier**: the `>` marks. **Claim**: as above.
- **Resolve**: `update_ticket` with `resolve: { answer, answer_gist }`.
- **Rule out of scope**: `update_ticket` with `drop`.

## Without the server

The same files work by hand. A Ticket is `.scratch/<effort>/issues/<name>.md` and opens with:

```markdown
---
frontier: ticket
title: Cache the auth token
status: open
blocked_by: [token-store]
---
```

`status` is `open`, `claimed` (with `claimed_by` and `claimed_at`), `resolved` (with a one-line
`answer_gist`) or `dropped` (with `dropped_reason`). A Ticket can start when it is `open` and every
Ticket in its `blocked_by` is `resolved`. Tick criteria with `[x]`; comments go under `## Comments`.
~~~~

## Acceptance criteria

- [ ] The short document is at most 3 KB, pinned in a test
- [ ] `frontier://tracker-doc` returns the full reference, and the packed package holds both files
- [ ] A session without the server can publish, claim and close a Ticket from the short document alone: 5 sessions, counted here
- [ ] `/to-tickets`, `/triage` and `/wayfinder` each run once with the short document and the server, and what they had to look up elsewhere is recorded here
- [ ] Five Opus chains of `bench/agent-chains.ts` on the larger tracker with the built version end fully true, and their cost against stock files is recorded here
