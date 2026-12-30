---
frontier: ticket
title: A resolve by a session that lost its claim replaces the other session's answer unseen
kind: decision
type: grilling
status: open
triage: needs-triage
blocked_by: []
---

Found by the design of `dead-session-claim` on 2026-12-30; see `docs/research/2026-12-30-dead-session-claims.md`.

## Question

`resolve` does not check who holds the claim. When one session takes over a Ticket another still works on, both can resolve it: the first holder's later `resolve` succeeds, and the next `resolve` replaces the stored answer without saying so. The first answer is then only in git, if it was committed.

Should a write result say that the Ticket was resolved already, or is held by another holder, should such a resolve be refused, or is today's behavior right? A resolve carries no holder, so the server cannot compare one without a new optional argument, which costs tokens in every session.

## Acceptance criteria

- [ ] The maintainer's choice is recorded with its token cost
