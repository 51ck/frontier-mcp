---
frontier: ticket
title: Two tool descriptions say plainly how to start an Effort and when to open a Board
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "create_tickets says 'To start a new Effort, pass create: true.' (+2 tokens) and get_board says it is for what was done or decided, with what to work on next in list_efforts (+18)"
---

A public directory's model reviewer scored the eight tools on 2026-12-31 and misread two descriptions. Not urgent: this goes with the next change of the descriptions.

- **`create_tickets`** says "An unknown Effort needs create." The reviewer took it to mean that no tool starts an Effort. Proposed: "To start a new Effort, pass create: true."
- **`get_board`** does not say when to call it and not `list_efforts`, which shows the unfinished Tickets too. Proposed addition: "For what was done or decided; what to work on next is in list_efforts." The handshake says the same.

It is for clarity, not a fix of a failure. In the local logs agents started an Effort with `create: true` in 50 calls over 20 sessions, and none was refused for a missing `create`.

Both wordings are proposals and were not measured in sessions. They need the usual tests, no chains. `create_tickets` is loaded at session start, so its text stays about as long as it is. The measured commit sentence at its end does not change.

## Acceptance criteria

- [x] The description of `create_tickets` says that `create: true` starts a new Effort, in at most 5 tokens more by the repository's measure
- [x] The description of `get_board` says what it is for and that `list_efforts` answers what to work on next
- [x] The commit sentence and every other measured wording are byte for byte as before
- [x] The token pins in `test/read-path-cost.test.ts`, and the figures in AGENTS.md that they back, match the new descriptions
- [x] `pnpm run check` and the full test suite pass

## Answer

Both proposed wordings are in, as they stood in the Ticket.

| Entry | Before | Now |
| --- | --- | --- |
| `create_tickets`, without the mark that loads it at session start | 589 | 591 |
| `get_board` | 155 | 173 |
| The four entries loaded at session start | 2,355 | 2,358 |

The figures are bytes over four. `get_board` is not loaded at session start in Claude Code, so its sentence costs nothing until the tool is looked up. Its entry had no pin and has one now.

The `tools/list` answer and the instructions were compared with those of the commit before both Tickets: the instructions and the entries of `update_ticket` and `list_efforts` are byte for byte the same. The commit sentence of `create_tickets` is pinned word for word, and the hints in the result of `list_efforts` were not touched.

No session was run on either wording, as the Ticket says.
