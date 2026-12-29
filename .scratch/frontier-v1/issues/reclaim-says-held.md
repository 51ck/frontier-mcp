---
frontier: ticket
title: A claim by the current holder says it was already held
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A re-claim adds `already held by <holder> since <claimed_at>` and still renews claimed_at; a fresh claim is unchanged.
---

## Context

From `docs/research/2026-11-30-worktree-claims.md` (research thread, 2026-11-30), handed to the
orchestrator on the maintainer's relayed instruction. Not started.

## Problem

`claimEdit` (`src/tools/update-ticket.ts`, around line 332) treats a claim whose `by` equals the
stored `claimed_by` as a re-claim and returns the same `updated` result as a fresh claim. Two
sessions passing the same `by` therefore both believe they took the Ticket. Generic holders are
the norm in this repository's history: `claimed_by` is `codex-ship` about 800 times and `claude`
about 450. MCP over stdio carries no session identity, so the server cannot tell the two apart;
it can only say that the Ticket was already held.

## Overlap

`claim-blockers` carries the criterion "What a re-claim by the same holder says is decided and
stated". This Ticket settles that question; `claim-blockers` keeps the line about blockers. Both
change the claim result in the same function, so they are best built in sequence.

## To weigh at triage

Whether a re-claim refreshes `claimed_at`. Today it does, and that is the only renewal a claim has;
the 24h stale flag reads it.

## Acceptance criteria

- [x] A claim whose `by` equals the stored `claimed_by` returns a line distinct from a fresh claim's result, naming the holder and the earlier `claimed_at`
- [x] Whether a re-claim refreshes `claimed_at` is decided and stated
- [x] A fresh claim returns exactly what it returns today
- [x] The tracker doc tells agents to claim with a session-distinct `by`, gives an example, and its revision is raised
- [x] The line's token cost is pinned in `test/read-path-cost.test.ts`
- [x] A re-claim still refreshes `claimed_at`, a claim's only renewal, and the tracker doc says so
- [x] A re-claim of a Ticket whose stored `claimed_at` is missing or unreadable says it was already held, without inventing a time

## Answer

A claim of a Ticket whose Status is `claimed` and whose stored `claimed_by` equals its `by` adds one line after the status fields and any `blocked_by=` line:

```
already held by claude-7f3a since 2026-11-30T10:00:00.000Z
```

The time is the one stored before the call, left out when it is missing or not a date (`Date.parse`, the stale flag's own test). A re-claim still sets `claimed_at` to now, which is a claim's only renewal. A `claimed_by` a hand edit left on an open Ticket is no claim: the Board shows that Ticket as takeable, and claiming it reads as fresh.

The line comes from the Ticket as read, and the revision check refuses the write if the file moved since. So of several parallel claims passing one `by`, exactly one reads as fresh; a loser refused for a moved file sees the line when it retries.

The line costs 15 tokens. The tracker doc, revision 20, has a Claims section asking for a `by` no other session uses.

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: reproduced, no open design choice. The two added criteria settle the question left to triage. Build before claim-blockers.

2026-12-29, implementer, after review: the line now also requires the Status as read to be `claimed`. Before, an open Ticket with a hand-left `claimed_by` answered `already held`. The Answer is updated.
