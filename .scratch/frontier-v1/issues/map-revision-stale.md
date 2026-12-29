---
frontier: ticket
title: Whether a Map revision survives the server's own regeneration of its GENERATED blocks
kind: decision
type: grilling
status: open
triage: needs-triage
blocked_by: []
---

## Context

GitHub issue #41 (2026-11-08, against 0.3.1), still open. An agent read the Map, resolved a
Ticket with `update_ticket`, then called `edit_map` with the revision it had read. `edit_map`
refused:

> map:customizer-loading-screen changed on disk since it was read. Nothing was written — re-read it and retry.

Nobody else touched the Map. The resolve regenerated the Map's GENERATED blocks (Decisions so far,
dropped Out of scope), which moved the file's revision, and the `update_ticket` result does not
carry the new one. Every "resolve a Ticket, then edit the Map" flow costs a failed call plus a
re-read.

A write-up existed only as a Ticket file in commit `f901efa` on the unpushed local branch
`t97-tick-lists-criteria`, under the id `T96`, which `master` has since given to another Ticket.
This Ticket carries it over. Recorded on the maintainer's decision of 2026-11-30, relayed to the
orchestrator thread: a decision and triage item only, nothing is built and the revision contract
is not changed yet.

## State on master

Read from code on 2026-11-30 at `67428bf`, not reproduced at runtime:

- The resolve/drop refresh rewrites the Map file (`refreshMapDerivedOnce`,
  `src/storage/markdown/driver.ts` around lines 699 to 720).
- A revision is built from the file's modification time and size
  (`src/storage/markdown/write.ts` lines 12 to 15).
- `update_ticket` returns no Map revision.

So the defect is expected to hold on 4.0.0. Reproducing it through the harness is the first step.

## Options from the report

1. Compute the Map revision over the hand-written parts only, outside the GENERATED blocks, so
   server-owned regeneration never invalidates a caller's revision. Also covers a second session
   regenerating the same Map concurrently.
2. Return the Map's new revision in every result that regenerates it (`update_ticket` resolve,
   drop and reopen; `create_tickets`), so the caller can chain without re-reading.

## What to weigh

- Option 1 touches the ADR 0001 revision contract: a revision is opaque above the seam and built
  by the driver. A content-derived revision for Header docs is a change to what the markdown
  driver's revision means, and needs deciding before any build.
- Option 2 adds tokens to write results on every resolve and drop, and only helps the session
  that made the write.
- Whether `edit_map` could instead tell a server-owned regeneration from a hand edit when the
  revision mismatches.

## Done when, from the original write-up

- [ ] The defect is reproduced on `master`, or shown not to hold
- [ ] A choice between the options, or neither, is recorded with its reason
- [ ] If a build follows: `edit_map` read, then `update_ticket` resolve in that Effort, then an `edit_map` mutation with the first revision succeeds
- [ ] If a build follows: a hand edit to a non-GENERATED Map section between read and write is still refused
- [ ] GitHub issue #41 is answered with the outcome
