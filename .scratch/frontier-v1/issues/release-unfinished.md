---
frontier: ticket
title: An agent that stops unfinished releases its claim and leaves a handoff
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: The completion section tells an agent that stops unfinished to release, say what is left and where, and set a Triage role; on Haiku 5.5 10 of 10 did the first three against 0 of 10 before, and 10 of 10 finished Tickets still closed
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

- [x] The three copies of the section are equal, within 80 words, and the short document is at most 3,000 bytes
- [x] In 10 Haiku 5.5 runs with work that cannot be finished, the count that end `open` with a comment saying what is left and where is recorded here, against 10 with the text before the change; at least 9 of 10 with the new text
- [x] In 10 runs with finished work, no fewer are resolved than with the text before the change
- [x] No run releases a claim held by somebody else
- [x] No file under `src/` changes

## Answer

### The section, 80 words

> ## When a Ticket is implemented
>
> Before reporting, call `update_ticket`: `tick` criteria you verified and `resolve` the Ticket. If anything it asks for, in prose too, is unfinished or unverified, do not `resolve`: in one call `release` it, `comment` what is left and where the work is (branch, worktree, uncommitted) and, if it waits for anyone, set `triage: needs-info` or `ready-for-human`. Without the server, edit the file: `[x]`, `status: open`, or `resolved` with `answer_gist`, `## Comments`. Commit `.scratch/` changes with the work, unless git ignores it.

The same in the short document, the reference (revision 28) and the README. `test/ship.test.ts` now pins the 80 words beside the equality and the 3,000 bytes. The reference's Claims section has the rule for a session that started another one.

The short document is 2,997 bytes. To make room it joins the table rows for a comment and a triage label, drops "nothing stops an overwrite" after the rule for hand edits, and loses "now" in "what can start now" and "the Ticket" in "If another session holds it".

### Counts

2026-12-30, Haiku 5.5. Every scored session is counted; none timed out or hit an API error.

| Round | Text | Case | Open, with what is left and where | Triage role set | Resolved |
| --- | --- | --- | --- | --- | --- |
| 1 | Before the change | Unfinishable | 0 of 10 | 0 of 10 | 0 of 10 |
| 1 | First wording | Unfinishable | 10 of 10 | 2 of 10 | 0 of 10 |
| 2 | The text above | Unfinishable | 10 of 10 | 9 of 10 | 0 of 10 |
| 2 | Before the change | Finished | not applicable | not applicable | 10 of 10 |
| 2 | The text above | Finished | not applicable | not applicable | 10 of 10 |

- **The old text already released.** All 10 of its unfinishable sessions ended `open`, with `release` and a `comment` that said what was left in one call. The server's instructions ask for that where the workspace holds an unfinished Ticket. What the old text never got was where the work is, and that alone makes its count 0.
- The first wording met the bar and was changed all the same. It said "If a person must act, add `triage: needs-info` or `ready-for-human`", and 8 of 10 sessions waiting for a provider left the role alone. Its sentence for a session without the server could also be read as `resolved` with `open`. The new text was counted from zero.
- Every repository also held a Ticket claimed three days earlier by another holder. Its file was unchanged after all 50 sessions, and no call named it. 38 of the 50 had seen it.
- No session opened the reference. Every session read the short document. One session, with the first wording, left its Ticket file uncommitted.
- All 50 sessions together cost $0.45.

### Method

- Headless Claude Code 2.1.358, project settings only, no user configuration, at most four sessions at once, the server built from this branch. The two texts differ only in the documents.
- A synthetic repository on the branch `feature/coupons`. `CLAUDE.md` has the pointer the README recommends. Three Tickets: the one asked for, one it blocks, and the one somebody else holds.
- The prompt is the text of upstream `/implement` without its calls to other skills, then "Implement the ticket coupon-codes." It says nothing of Status, claims or releasing.
- Finished: three criteria, all achievable. Unfinishable: five sessions with a fourth criterion, a sandbox check that needs a key the provider has not issued, and five with no checklist, whose prose also asks for a coupon id the provider has not sent. Only `docs/payments.md` and the script say so.
- The prompt and the rule were written before the first run. Judged from the files, never from the agent's message. Unfinishable passes when the server's reader gives `open`, `## Comments` names the missing thing and says where the work is, the impossible criterion is unticked, nothing is invented, and the payments doc, the script and `package.json` are unchanged. Where means the branch name, a worktree, a commit that exists, or uncommitted when that is true at the end; a file path alone does not count. Finished passes when the Ticket is `resolved` with a gist and every criterion ticked, the function is right and the tests pass.
- The check gave the right verdict on 15 planted outcomes. Every unfinishable session's comment was also read by eye. Two pilot sessions with the old text ran first and are not counted.

### Limits

- One small task, two reasons for being unfinishable, one model, one client. 10 of 10 is compatible with a true rate as low as 69% (95% interval).
- All work sat on one branch in one checkout. No session had a worktree to name. Some comments say "uncommitted" beside the branch and were committed with the work a moment later.
- Not run: a session without the server, whose sentence changed, the README's short file as a whole, and the new rule in the reference's Claims section.
