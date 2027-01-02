---
frontier: ticket
title: Two tool descriptions say plainly how to start an Effort and when to open a Board
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

A public directory's model reviewer scored the eight tools on 2026-12-31 and misread two descriptions. Not urgent: this goes with the next change of the descriptions.

- **`create_tickets`** says "An unknown Effort needs create." The reviewer took it to mean that no tool starts an Effort. Proposed: "To start a new Effort, pass create: true."
- **`get_board`** does not say when to call it and not `list_efforts`, which shows the unfinished Tickets too. Proposed addition: "For what was done or decided; what to work on next is in list_efforts." The handshake says the same.

It is for clarity, not a fix of a failure. In the local logs agents started an Effort with `create: true` in 50 calls over 20 sessions, and none was refused for a missing `create`.

Both wordings are proposals and were not measured in sessions. They need the usual tests, no chains. `create_tickets` is loaded at session start, so its text stays about as long as it is. The measured commit sentence at its end does not change.

## Acceptance criteria

- [ ] The description of `create_tickets` says that `create: true` starts a new Effort, in at most 5 tokens more by the repository's measure
- [ ] The description of `get_board` says what it is for and that `list_efforts` answers what to work on next
- [ ] The commit sentence and every other measured wording are byte for byte as before
- [ ] The token pins in `test/read-path-cost.test.ts`, and the figures in AGENTS.md that they back, match the new descriptions
- [ ] `pnpm run check` and the full test suite pass
