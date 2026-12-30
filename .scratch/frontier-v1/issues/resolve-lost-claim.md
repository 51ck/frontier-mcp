---
frontier: ticket
title: A resolve by a session that lost its claim replaces the other session's answer unseen
kind: decision
type: grilling
status: open
triage: ready-for-human
blocked_by: []
---

Found by the design of `dead-session-claim` on 2026-12-30; see `docs/research/2026-12-30-dead-session-claims.md`.

## Question

`resolve` does not check who holds the claim. When one session takes over a Ticket another still works on, both can resolve it: the first holder's later `resolve` succeeds, and the next `resolve` replaces the stored answer without saying so. The first answer is then only in git, if it was committed.

Should a write result say that the Ticket was resolved already, or is held by another holder, should such a resolve be refused, or is today's behavior right? A resolve carries no holder, so the server cannot compare one without a new optional argument, which costs tokens in every session.

## Acceptance criteria

- [ ] The maintainer's choice is recorded with its token cost

## Comments

2026-12-30, the options after the design for unattended runs (`docs/research/2026-12-30-unattended-claims.md`):

| Option | Cost | What it does |
| --- | --- | --- |
| A line in the result when a `resolve` replaces a stored answer: whose claim it was, and the gist it replaced | Nothing in the schema; tokens only when it happens (inference, not measured) | The loss is seen, not prevented. Works whether or not the agent knows about it |
| An optional `if_claim: { by, at }` on `resolve`, `drop` and `release`; a mismatch refuses the whole call | About 68 tokens in every session (measured on the schema, bytes over four) | Prevents the overwrite, but only for a caller that passes it. How often models would is unknown |
| Refuse every `resolve` of a Ticket already resolved | Nothing in the schema | Breaks revising an answer, and keeps the stale holder's answer when that one came first |

The design recommends the second and puts it before everything else. The orchestrator recommends the first now, and the second only once a lost answer is seen in real use: every session would pay for it, and `recover-worker-claim` does not depend on it, since there the supervisor makes sure the old worker cannot come back.
