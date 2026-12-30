---
frontier: ticket
title: Whether a resolve says how many acceptance criteria are still unticked
kind: decision
type: grilling
status: open
triage: needs-triage
blocked_by: []
---

Found by the independent review of `release-unfinished` on 2026-12-30.

## Question

A `resolve` closes a Ticket whatever its checkboxes say, and its result does not mention the unticked ones. The review reproduced one way it goes wrong: a session reads the Ticket, somebody adds a criterion, and the session ticks what it read and resolves. The Ticket is closed with the new criterion open, its dependents become takeable, and nobody is told.

The result could say it, for example `resolved with 1 of 5 criteria unticked: ...`, at no cost in the schema and only when it is so. Against it: many finished Tickets here have criteria left open on purpose, with the reason in the answer, and an agent may tick them blindly to silence the line. A refusal would be worse for the same reason.

## Acceptance criteria

- [ ] Counted over this repository: resolved Tickets with an unticked criterion, and how many of them say why
- [ ] The choice is recorded with its token cost
