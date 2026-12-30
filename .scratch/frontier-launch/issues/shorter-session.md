---
frontier: ticket
title: What makes a session with FrontierMCP cheaper and faster than one with stock files
kind: decision
type: research
status: claimed
triage: ready-for-agent
blocked_by: []
claimed_by: analyst-7f21-q8wd
claimed_at: 2026-12-30T15:45:26.887Z
---

The maintainer asked for this study in case the comparison showed no savings. The third pilot of `frontier-launch.server-vs-paragraph` did: a finished Ticket costs the same on a small tracker and about 6% less on a larger one, in 10 to 17% less time.

## Question

Which changes to the server's results and instructions bring a finished Ticket to at most 0.80 of the stock cost and time, without a less true tracker, and which of them are worth building?

## What is known

- A session makes five or six tracker requests one after another: `list_efforts`, `get_board`, `get_tickets`, claim, resolve, and often a second commit for the Ticket's file. Each request sends the whole context again.
- On a tracker of 62 Tickets, 47 of the Board's lines are finished Tickets nobody asked about.
- The same small task with no tracker costs $0.0039 a session on Haiku 5.5. A finished Ticket costs $0.0097 with stock files and $0.0092 with FrontierMCP. Only the difference can shrink.

## Changes to try

Each is a prototype in a scratch copy of the server, measured by `bench/agent-chains.ts`, before any is filed as a build Ticket.

1. A claim returns the Ticket's text, so nobody reads it first.
2. A Board folds its finished Tickets into one line of names.
3. The instructions say to resolve first and commit the Ticket's file with the code.
4. `list_efforts` names what is takeable across Efforts (`Tik4z0t` asks for the same), or shows the whole Board when there is one Effort.

## Rounds, 2026-12-30, not scored

Ratios are FrontierMCP over stock files per finished Ticket, 62 Tickets in one Effort unless said. The prototypes were chosen on these same runs, so the best one is flattered; the scored run is the test.

| Version, Haiku 5.5 | Chains | Cost, warm | Cost, cold | Time | Fully true, all sizes |
| --- | --- | --- | --- | --- | --- |
| Master's server | 6 | 0.89 | 0.91 | 0.76 | 17 of 18 |
| Claim returns the text, Board folds closed Tickets | 8 | 0.85 | 0.88 | 0.78 | 16 of 16 |
| `list_efforts` shows the unfinished ones, hint in the instructions | 8 | 0.84 | 0.88 | 0.72 | 24 of 24 |
| The same, hint in the result | 8 | 0.76 | 0.81 | 0.67 | 19 of 24 |
| The same, instruction reworded | 10 | 0.78 | 0.83 | 0.70 | 30 of 30 |

- Folding the Board was dropped: it hid what was decided, and `list_efforts` does the work without it.
- In the 5 untrue chains of the fourth row the agent built what it was asked in plain words and never called the tracker.
- A small tracker and one of several Efforts gain less: 0.91 and 0.90 warm, 0.78 and 0.81 of the time in the last version.

On Opus 5.6 the order turned round. Master's server cost 1.16 of stock (3 chains) and the last version 1.07 (5 chains), because Opus reads our 34 KB tracker document. With a document of 2.7 KB they cost 0.98 and 0.87, cold 0.98 and 0.91, time 1.00 and 0.93 (5 chains each against 5 stock chains). All 18 of those FrontierMCP chains ended fully true.

Filed from this: `frontier-v1.claim-returns-body`, `frontier-v1.unfinished-list`, `frontier-v1.short-tracker-doc`.

A review found that the harness could time a session late while another chain was being checked. The client's own time gives the same ratios for this table, the Opus chains and the third pilot, within 0.02. The checker was made stricter in the same change, and all 231 chains behind these figures, 2,772 Tickets, were judged again: no verdict changed.

## Next

- Opus spends a request in every session on loading the tool schemas, about 3,000 tokens. Whether the server can shorten that is open.

## Also to measure

- Questions that only read the tracker, where stock files cost most.
- A tracker of several hundred Tickets, and one with several Efforts.
- A larger task, where a tracker is a smaller share of the cost. A saving in percent found on tiny tasks must not be claimed for real ones.
- Measured since: stock files that name a claim's holder stop an agent about as well as the server, once `CLAUDE.md` also says to ask; `server-vs-paragraph`, fourth probe.
- Opus 5.6, the model the maintainer uses.

## Acceptance criteria

- [ ] Each change is measured against the server without it and against stock files, with counts and intervals
- [ ] What a change costs a reader who needed what it hides is stated
- [ ] The changes worth building are filed as build Tickets, with their measurements
- [ ] The findings are a dated document in `docs/research/`
