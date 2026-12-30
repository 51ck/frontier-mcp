---
frontier: ticket
title: An open Ticket with a leftover claimed_by can be claimed
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A claim is refused for its holder only when the Ticket is claimed; on an open one it replaces a leftover claimed_by and claimed_at
---

Found by the independent review of `release-unfinished` on 2026-12-30, by a run through the built server.

A session without the server releases a Ticket by setting `status: open`, as the tracker document says. The old `claimed_by` and `claimed_at` stay in the file. `list_efforts` and the Board then mark the Ticket `>`, and `check_tracker` has nothing to say, but a claim under any other name fails with `is already claimed by <old holder>`. `release` fails too, because the Ticket is already open. Only another hand edit gets it out.

`claimEdit` in `src/tools/update-ticket.ts` compares the holder without looking at the Status. AGENTS.md already says a `claimed_by` left on an open Ticket is no claim, and the `already held` line follows that.

## What to build

A claim is refused for its holder only when the Ticket is `claimed`. On an open one it lands and replaces both fields. A resolved or dropped Ticket is still refused, for its Status rather than for a holder left on it.

## Acceptance criteria

- [x] A Ticket with `status: open`, a foreign `claimed_by` and a `claimed_at` is claimed at the first call, and both fields are the new ones
- [x] The result has no `already held` line
- [x] A `claimed` Ticket of another holder is refused as before, and a resolved or dropped one with a leftover `claimed_by` is refused for its Status
- [x] Tests enter through the tool layer and fail without the change

## Answer

`claimEdit` in `src/tools/update-ticket.ts` now looks at the Status before the holder. An open Ticket with somebody's leftover `claimed_by` is claimed at the first call and gets the new holder and time. A resolved one is refused with `is already resolved, so there is nothing to claim` and a dropped one with `is already dropped, so there is nothing to claim`, whatever holder is left on it. A `claimed` Ticket of another holder is refused with the same message as before.

Three new tests in `test/claim.test.ts`, one of them for each closed Status, go through the tool layer. All three failed before the change. The test that a `claimed` Ticket is refused was there already and still passes.

The file still shows the leftover holder until somebody claims it. `check_tracker` says nothing about it, as before.
