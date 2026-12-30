---
frontier: ticket
title: A claim returns the Ticket's text, so nobody has to read it first
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Evidence: `frontier-launch.shorter-session`, measured together with `unfinished-list`.

## What to build

A session that starts a Ticket reads it with `get_tickets` and then claims it: two requests, each sending the whole context again. The result of an `update_ticket` call that carries `claim` ends with the Ticket exactly as `get_tickets` renders it, after a blank line, below everything the result says today.

- The text is read after the write, by the route `get_tickets` uses, so it is never the cached scan.
- If that read fails, the claim has still landed and the result says so without the text. It must not look like a failed claim.
- A re-claim returns the text too. A refused claim does not change.
- Say it in the tool's description in as few words as will do: an agent that does not know keeps reading first.

## Acceptance criteria

- [ ] The result of a claim ends with the same bytes `get_tickets` returns for that Ticket
- [ ] A failing read after the write reports the claim as taken
- [ ] No other write returns a body
- [ ] The token cost of a claim and of the description is pinned in `test/read-path-cost.test.ts`
- [ ] AGENTS.md and the tracker doc state it
