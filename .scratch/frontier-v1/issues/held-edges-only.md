---
frontier: ticket
title: An unfinished Ticket's line shows only the blockers that still hold it
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A Board or list_efforts line of an open or claimed Ticket shows only the Edges that still hold it; finished Tickets, get_tickets and write results show every Edge.
---

A Board line and a `list_efforts` line of an open Ticket show every Edge, the satisfied ones too: `> search-console  …  blocked_by=sitemap`, where `sitemap` is resolved. The `>` is right, but an agent reads `blocked_by` as a block.

In the first pilot of `frontier-launch.realistic-benchmark` Haiku 5.5 was asked twice in each of 8 chains what an agent can start now. It left that Ticket out in 11 of 16 answers and often said the Board did not mark it, though it did. With a prototype that leaves satisfied Edges out of the lines of `open` and `claimed` Tickets, 1 of 16. The same fixture, chains run one after the other.

The prototype uses `holding` from `src/frontier.ts` in `renderLine` of `src/tools/get-board.ts`. `get_tickets` still shows every Edge.

## Acceptance criteria

- [x] The line of an `open` or `claimed` Ticket shows only the Edges that `holding` returns
- [x] A dangling, dropped or duplicated blocker still shows
- [x] Finished Tickets and `get_tickets` are unchanged
- [x] Token pins and the rendering rules in AGENTS.md are brought in line

## Answer

`renderLine` in `src/tools/get-board.ts` asks `holding` for an `open` or `claimed` Ticket and renders what it returned, so each Edge is looked up once, as before. A dangling, a dropped and a duplicated blocker with an unresolved claimant still show; a duplicate whose claimants are all resolved is satisfied and does not. With nothing left the line has no `blocked_by=`.

No result, schema, description or instruction got new text. A `blocked_by` replace built from a line therefore drops the satisfied Edges. The Frontier stays as it was, `blocks=` on those blockers loses the Ticket, and reopening one no longer holds it. The write's `blocked_by=` line shows what is left, not what went. The tracker reference, revision 32, says so and points to `add_blocked_by`, whose schema already says it keeps the others.

Measured: the pinned all-open Boards did not change (354 and 371 tokens). The same fifteen Tickets with the first five resolved take 224 tokens in `list_efforts`, 280 with every Edge. This repository's 40 unfinished Tickets at `999e0d5` take 1,389, 1,490 before: the `list_efforts` text from the first blank line, bytes over four. Rendering a Board of 1,000 Tickets with three Edges each, half of them resolved, takes 2.6 ms before and after, the scan not counted.

The Haiku 5.5 sessions were not run again on this build; the counts above are the prototype's.

## Comments

2026-12-31, measured on the build, together with `load-main-tools`: asked what can start, twice a chain, Haiku 5.5 was right in 16 of 16 answers and Opus 5.6 in 16 of 16. The build before both changes, run beside it: 10 of 16 and 15 of 16. The table is in `load-main-tools`.
