---
frontier: ticket
title: A claim on a Ticket that is not takeable says what holds it
kind: build
status: open
triage: ready-for-agent
blocked_by: [reclaim-says-held]
---

From the 2026-11-25 architecture discussion, section 2.4 (fail closed when readiness is uncertain), checked against the 4.0.0 tree.

## Problem

The Frontier fails closed, but only for a caller that read the Board. `isTakeable` in `src/frontier.ts` needs every blocker to exist and be resolved. `claimEdit` in `src/tools/update-ticket.ts` checks none of that. It refuses another holder and a closed Ticket, and nothing else. A Ticket whose blocker is open, dangling or dropped is claimed with the same result as a takeable one: `<name> updated` and `status=claimed`.

An agent handed a Ticket by name never sees the Board. The `get_tickets` header shows `blocked_by=` as stored, with no Status per blocker and without the `?` a Board puts on a dangling Edge. The claim is the last point where the server can say the Ticket is held before work starts.

No Ticket, doc or test settles whether a blocked Ticket may be claimed.

## Proposed

One line on the claim result, absent when the Ticket was takeable. For example:

```
claimed while blocked by: T9 (open), cache? (no such Ticket), auth@beta (dropped, never unblocks)
```

Build it the way `graphEffect` builds `now takeable`, from the cached scan the write was checked against, reading no file.

A line, not a refusal. The check runs on the cached scan, which is as stale about other Tickets as a Board, and a refusal on stale data would block a claim the files allow. A person may also claim a blocked Ticket on purpose. Refusing is the alternative to weigh at triage.

## Done when

- [ ] A claim on a Ticket with a blocker that is not resolved adds one line naming each such blocker and why it holds: open or claimed, dropped, or naming no Ticket
- [ ] A claim on a takeable Ticket returns exactly what it returns today
- [ ] A blocker in another Effort renders as a Board renders it
- [ ] A blocker whose name is duplicated holds until every claimant is resolved, as in `src/frontier.ts`
- [ ] The line names ten blockers and counts the rest
- [ ] The line comes from the cached scan and no extra file is read
- [ ] What a re-claim by the same holder says is decided and stated
- [ ] The line's token cost is measured and pinned in `test/read-path-cost.test.ts`
- [ ] The tracker doc describes the line and its revision is raised
- [ ] A re-claim shows the blockers line too
- [ ] A claim that also changes Edges in the same call is judged on the Edges as written, from the driver's own read (`settledAgainst`)

## Comments

2026-11-30, orchestrator: the criterion "What a re-claim by the same holder says is decided and stated" is now the subject of `reclaim-says-held`, filed from `docs/research/2026-11-30-worktree-claims.md`. That Ticket settles the re-claim line; this one keeps the blockers line. Both change the claim result in `claimEdit`, so build them in sequence and tick this criterion by citing that Ticket's answer.

2026-12-29, orchestrator, triaged after an audit against 4.1.0: reproduced. A line, not a refusal, for the reason the Ticket gives.
