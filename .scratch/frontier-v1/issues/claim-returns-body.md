---
frontier: ticket
title: A claim returns the Ticket's text, so nobody has to read it first
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A claim ends with the Ticket's text, byte for byte what get_tickets returns, read after the write; a read that fails is one line and the claim stands.
---

Evidence: `frontier-launch.shorter-session`, measured together with `unfinished-list`.

## What to build

A session that starts a Ticket reads it with `get_tickets` and then claims it: two requests, each sending the whole context again. The result of an `update_ticket` call that carries `claim` ends with the Ticket exactly as `get_tickets` renders it, after a blank line, below everything the result says today.

- The text is read after the write, by the route `get_tickets` uses, so it is never the cached scan.
- If that read fails, the claim has still landed and the result says so without the text. It must not look like a failed claim.
- A re-claim returns the text too. A refused claim does not change.
- Say it in the tool's description in as few words as will do: an agent that does not know keeps reading first.

## Acceptance criteria

- [x] The result of a claim ends with the same bytes `get_tickets` returns for that Ticket
- [x] A failing read after the write reports the claim as taken
- [x] No other write returns a body
- [x] The token cost of a claim and of the description is pinned in `test/read-path-cost.test.ts`
- [x] AGENTS.md and the tracker doc state it

## Answer

`readText` in `src/server.ts` reads and renders for both `get_tickets` and a claim, so there is one rendering. A claim runs it after the write and appends the text below a blank line, on a first claim and a re-claim. Refused claims and all other writes are unchanged.

The bytes are compared with a `get_tickets` call in `test/claim.test.ts` for a Ticket with an id, one named by its file, one with Unimported frontmatter, `blocks=` and tags, and a claim that also comments, ticks, adds a criterion, changes Edges, tags, title and extra keys.

When the read throws, or no longer finds the Ticket, the result is today's plus the last line `claimed, but its text could not be read, so call get_tickets: <reason>`. The reason is the error, or the file's Diagnostics when it can no longer be opened or is no longer valid, or that the read did not find the Ticket. A file that cannot be opened is diagnosed under its filename, so for a Ticket named by its `id` only the last of these is said.

When the claimed Ticket no longer answers to the name and another does, that other text is not shown. When both answer, because a duplicate appeared after the write, both texts are returned under the `carried by 2 Tickets` line, as `get_tickets` does.

The tool description gained ` (returns the full text; no get_tickets first)`. The prototypes behind `frontier-launch.shorter-session` left that description as it was, so their sessions did not measure this wording.

### Measured cost, bytes over four

- Description: 11 tokens, in every session. The `update_ticket` entry goes from 1207 to 1218.
- Claim: the Ticket's text, plus the blank line. For the fixture Ticket pinned in `test/read-path-cost.test.ts` that is 368 tokens.
- A session that claims unread pays for the text once, as before, and saves one request. A session that reads first and then claims pays for it a second time, and so does every re-claim that only renews a claim. Over the 44 unfinished Tickets of this repository on 2026-12-30 that second copy is a median of 663 tokens, p90 1518, at most 3117.

Not measured here: how often an agent still reads first with this description. `frontier-launch.shorter-session` measured sessions together with `unfinished-list`. The instructions sent at session start are unchanged; `unfinished-list` changes them.
