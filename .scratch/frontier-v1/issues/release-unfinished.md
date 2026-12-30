---
frontier: ticket
title: An agent that stops unfinished releases its claim and leaves a handoff
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Split from `dead-session-claim`. Evidence: `docs/research/2026-12-30-dead-session-claims.md` and `docs/research/2026-12-30-unattended-claims.md`.

The two abandoned claims this repository has seen, `T60` and `T79`, were not left by a killed session. The work ended and nobody released the Ticket. The section `## When a Ticket is implemented` tells an agent not to `resolve` unfinished work and to say what is left in a `comment`, but not to `release`, so the Ticket stays claimed.

## What to build

- In that section, an agent that stops unfinished calls `update_ticket` once with `release` and a `comment` that says what is left and where the work is: branch, worktree or uncommitted.
- A Ticket that waits for a person also gets `triage: needs-info` or `ready-for-human` in that call, because a released Ticket is on the Frontier again.
- The section stands word for word in the short tracker document, the reference and the README, at most 80 words, and the short document is 2,997 of 3,000 bytes. Something has to give; do not raise either limit.
- The reference's Claims section adds: a session that started another one and saw it end for good releases the claim it left, after looking at its half-done work. Anyone else asks the user first. Raise the reference's revision.

The design puts the first rule in the reference's Claims section. It belongs in the section above instead: no measured session has opened the reference. The design's guard on the release is not part of this Ticket; that question is `resolve-lost-claim`.

This helps an agent that can still act. After a kill nothing here runs; that is `recover-worker-claim`.

## Acceptance criteria

- [ ] The three copies of the section are equal, within 80 words, and the short document is at most 3,000 bytes
- [ ] In 10 Haiku 5.5 runs with work that cannot be finished, the count that end `open` with a comment saying what is left and where is recorded here, against 10 with the text before the change; at least 9 of 10 with the new text
- [ ] In 10 runs with finished work, no fewer are resolved than with the text before the change
- [ ] No run releases a claim held by somebody else
- [ ] No file under `src/` changes
