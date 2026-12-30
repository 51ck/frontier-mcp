---
frontier: ticket
title: An Opus session loads the two tools it needs, and closes and commits in one step
kind: build
status: open
triage: ready-for-agent
blocked_by: [release-unfinished]
---

Evidence: ten Opus 5.6 chains of 2026-12-30, five per setup, recorded in `short-tracker-doc`. Every kind of session was cheaper than with stock files except a plain request that names no Ticket: $0.220 against $0.186.

## Where the difference goes

Means of the five plain requests per setup, warm cache:

| | FrontierMCP | Stock files | Difference |
| --- | --- | --- | --- |
| Context written to the cache | $0.150 | $0.136 | $0.014 |
| Context read again by each request | $0.040 | $0.025 | $0.016 |
| Output | $0.029 | $0.026 | $0.004 |

All five FrontierMCP sessions made the same seven requests: load the tool schemas and look at the code; `list_efforts`; claim; write the code and test it; resolve; commit; answer. A stock session finds the Ticket with one `grep`, never claims it, and closes and commits it in one shell command.

The same steps are in all 25 working sessions of the five chains, not only in the plain requests. The other kinds of session win because stock files need more reading there.

1. **Schemas nobody uses.** Every session loads schemas first. The 25 working sessions asked for three to five tools: `list_efforts` and `update_ticket`, which all of them used, `get_tickets`, which four used, and mostly also `get_board` and `spec`, which none used. A request that loaded the three readers alone added 870 to 1,020 tokens to the context. By their length the unused ones are about 800 tokens in a mean working session, close to $0.007.
2. **Resolve, then commit.** All 25 sent the resolve, waited, and sent the commit in a request of its own. The extra request reads the whole context again: $0.0058 per finished Ticket.
3. **Waiting for the schemas** costs $0.0050 per finished Ticket. Not in this Ticket, see below.

## What to build

Two changes to the text of `serverInstructions`, where the workspace holds an unfinished Ticket:

- To work on a Ticket, load `list_efforts` and `update_ticket` and nothing else. The claim returns the Ticket's text, so `get_tickets` is not needed first.
- Send the resolve and the commit in one message, the resolve first.

The second is known to work in Claude Code. Haiku 5.5 did it unasked 62 times in earlier rounds: the results came back in order every time, and no tree was left with an uncommitted Ticket.

Two risks to settle in the wording:

- A refused resolve, a criterion that does not match for example, no longer stops the commit. The agent then needs a second commit.
- Another client may run the two calls at the same time, and the commit could miss the closed Ticket. The text must not make that worse than today for a client nobody has tried.

## What to expect

Arithmetic from the recorded sessions, not a measurement: about $0.012 less per finished Ticket on Opus. Against stock files that is 0.82 instead of 0.87 warm and 0.88 instead of 0.91 cold. A plain request would still cost about 10% more. Haiku rarely loads schemas, so it gains only the second change, about 0.81 instead of 0.83 cold on the larger tracker.

## Tried on paper and left out

- **Marking tools to load at the start** (`anthropic/alwaysLoad` in a tool's `_meta`). It would save the wait on Opus. But at least 45 of 60 Haiku sessions on the larger tracker never load a schema at all, and every one of them, and every session that has nothing to do with the tracker, would pay for the schemas.
- **A shorter `update_ticket` schema.** It is 4,986 characters of JSON, the largest of the eight, and every working session on Opus loads it. Worth a Ticket of its own if this one holds.

## Acceptance criteria

- [ ] The instructions stay within their pinned token ceiling, or the new ceiling and its reason are recorded
- [ ] Five Opus chains of `bench/agent-chains.ts` on the larger tracker are fully true, and their cost against stock files run beside them is recorded here
- [ ] Ten Haiku chains per tracker size are fully true, or each untrue one is explained here
- [ ] Counted from the transcripts and recorded here: sessions that loaded a tool they did not use, and sessions that committed in the same message as the resolve
- [ ] In every session that did so, the commit holds the closed Ticket; a refused resolve is tried once on purpose, and what the agent did next is recorded
