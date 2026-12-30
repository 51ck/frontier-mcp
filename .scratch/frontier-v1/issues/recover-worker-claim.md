---
frontier: ticket
title: In an unattended run, a supervisor recovers the Ticket of a worker that ended for good
kind: build
status: open
triage: ready-for-agent
blocked_by: [release-unfinished]
---

Split from `dead-session-claim`. The maintainer does leave agents to work unattended, so a killed worker's Ticket must be recoverable with nobody to ask. Design: `docs/research/2026-12-30-unattended-claims.md`.

The server cannot tell a dead session from a paused one, and says nothing new here. What can tell is whoever launched the worker: it has the outcome of the job and can keep it from being resumed.

## What to build

Documentation and a pilot, no change to `src/`.

The procedure for a supervisor whose user has authorized recovery for this run:

1. Match the Ticket, its `root` and the exact `claimed_by` and `claimed_at` to a worker this supervisor launched. The worker has ended for good: it, its children and any queued resume can no longer write there.
2. Read the Ticket again, and look at the branch, the index, unstaged and untracked files in the worker's checkout. Keep that work; continue in that checkout when all of it is the worker's.
3. `release` with a `comment` that hands over what is done and what is left. Then claim under a new holder, and start only if that claim succeeds.
4. Anything uncertain, such as a paused or resumable worker, an unknown holder, a lost job record or a checkout with somebody else's changes, stays claimed. Report it and go on with other Tickets.

Where it goes: the tracker reference, and the overnight rule in AGENTS.md, User Preferences, with the wording the design proposes. That rule is the maintainer's: show them the final wording before it changes.

Out of scope: a claim left by a session no running supervisor launched. It stays claimed until a person looks, and the final report of an unattended run names it.

## Acceptance criteria

- [ ] In 10 disposable chains with a worker killed in mid-Ticket and a second Ticket blocked by the first, the count that finish both and keep the staged, unstaged and untracked work is recorded here, against 10 under the present rule, with calls and input size for each; the design expects 10 of 10
- [ ] Without authorization, with a paused worker, with an unknown holder and with mixed changes in the checkout, the supervisor releases nothing and edits none of the worker's files
- [ ] When another session wins the claim after the release, no replacement worker starts
- [ ] A supervisor that dies between the release and the claim leaves an open Ticket with a readable handoff
- [ ] The maintainer has agreed to the new wording of the overnight rule
