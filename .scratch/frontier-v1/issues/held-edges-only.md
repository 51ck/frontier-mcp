---
frontier: ticket
title: An unfinished Ticket's line shows only the blockers that still hold it
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

A Board line and a `list_efforts` line of an open Ticket show every Edge, the satisfied ones too: `> search-console  …  blocked_by=sitemap`, where `sitemap` is resolved. The `>` is right, but an agent reads `blocked_by` as a block.

In the first pilot of `frontier-launch.realistic-benchmark` Haiku 5.5 was asked twice in each of 8 chains what an agent can start now. It left that Ticket out in 11 of 16 answers and often said the Board did not mark it, though it did. With a prototype that leaves satisfied Edges out of the lines of `open` and `claimed` Tickets, 1 of 16. The same fixture, chains run one after the other.

The prototype uses `holding` from `src/frontier.ts` in `renderLine` of `src/tools/get-board.ts`. `get_tickets` still shows every Edge.

## Acceptance criteria

- [ ] The line of an `open` or `claimed` Ticket shows only the Edges that `holding` returns
- [ ] A dangling, dropped or duplicated blocker still shows
- [ ] Finished Tickets and `get_tickets` are unchanged
- [ ] Token pins and the rendering rules in AGENTS.md are brought in line
