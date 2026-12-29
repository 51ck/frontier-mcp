---
frontier: ticket
title: A claim by the current holder says it was already held
kind: build
status: open
triage: ready-for-agent
blocked_by: []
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

- [ ] A claim whose `by` equals the stored `claimed_by` returns a line distinct from a fresh claim's result, naming the holder and the earlier `claimed_at`
- [ ] Whether a re-claim refreshes `claimed_at` is decided and stated
- [ ] A fresh claim returns exactly what it returns today
- [ ] The tracker doc tells agents to claim with a session-distinct `by`, gives an example, and its revision is raised
- [ ] The line's token cost is pinned in `test/read-path-cost.test.ts`
- [ ] A re-claim still refreshes `claimed_at`, a claim's only renewal, and the tracker doc says so
- [ ] A re-claim of a Ticket whose stored `claimed_at` is missing or unreadable says it was already held, without inventing a time

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: reproduced, no open design choice. The two added criteria settle the question left to triage. Build before claim-blockers.
