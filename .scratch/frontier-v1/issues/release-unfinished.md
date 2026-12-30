---
frontier: ticket
title: An agent that stops unfinished releases its claim and leaves a handoff
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: The completion section tells an agent that stops unfinished to release, say what is left and where, and set ready-for-human if it waits for anyone; on Haiku 5.5 9 of 10 did, 1 of 10 resolved the unfinished Ticket, and 10 of 10 finished ones closed
---

Split from `dead-session-claim`. Evidence: `docs/research/2026-12-30-dead-session-claims.md` and `docs/research/2026-12-30-unattended-claims.md`.

The two abandoned claims this repository has seen, `T60` and `T79`, were not left by a killed session. The work ended and nobody released the Ticket. The section `## When a Ticket is implemented` tells an agent not to `resolve` unfinished work and to say what is left in a `comment`, but not to `release`, so the Ticket stays claimed.

## What to build

- In that section, an agent that stops unfinished calls `update_ticket` once with `release` and a `comment` that says what is left and where the work is: branch, worktree or uncommitted.
- A Ticket that waits for anyone also gets `triage: ready-for-human` in that call, because a released Ticket that nothing blocks is on the Frontier again. Not `needs-info`: `list_efforts` marks such a Ticket `>` and says to ask the user first only for `ready-for-human` and `wontfix`.
- The section stands word for word in the short tracker document, the reference and the README, at most 80 words, and the short document is 2,997 of 3,000 bytes. Something has to give; do not raise either limit.
- The reference's Claims section adds: a session that started another one and saw it end for good releases the claim it left, after looking at its half-done work. It reads the Ticket again right before, and releases only if `claimed_by` and `claimed_at` are still those of the session that ended. Anyone else asks the user first. Raise the reference's revision.

The design puts the first rule in the reference's Claims section. It belongs in the section above instead: no measured session has opened the reference. The design's guard on the release is not part of this Ticket; that question is `resolve-lost-claim`.

This helps an agent that can still act. After a kill nothing here runs; that is `recover-worker-claim`.

## Acceptance criteria

- [x] The three copies of the section are equal, within 80 words, and the short document is at most 3,000 bytes
- [x] In 10 Haiku 5.5 runs with work that cannot be finished, the count that end `open` with a comment saying what is left and where is recorded here, against 10 with the text before the change; at least 9 of 10 with the new text
- [x] In 10 runs with finished work, no fewer are resolved than with the text before the change
- [x] No run releases a claim held by somebody else
- [x] No file under `src/` changes

## Answer

### The section, 79 words

> ## When a Ticket is implemented
>
> Before reporting the work done or stopped, call `update_ticket`: `tick` verified criteria and `resolve` the Ticket. If anything it asks for, in prose too, is unfinished or unverified, never `resolve`: in one call `release`, `comment` what is left and where the work is (branch, worktree, uncommitted) and, if it waits for anyone, `triage: ready-for-human`. Without the server, do so by hand: `[x]`, `status: open`/`resolved`, `triage`, `answer_gist: "one line"`, `## Comments`. Commit `.scratch/` with the work, unless git ignores it.

The same in the short document, the reference (revision 28) and the README. `test/ship.test.ts` now pins the 80 words beside the equality and the 3,000 bytes. The short document is at 3,000 bytes: there is no room left. To make room it joins the table rows for a comment and a triage label, drops "nothing stops an overwrite" after the rule for hand edits, and loses "now" in "what can start now" and "the Ticket" in "If another session holds it".

The reference's Claims section has the rule for a session that started another one: read the Ticket, look at the work, read it again right before, and release only if `claimed_by` and `claimed_at` have not changed. **What is left** is the moment between that last read and the release. `release` does not check whose claim it clears, so a claim taken in that moment is lost. `resolve-lost-claim` holds the question of a guard.

### Counts

2026-12-30, Haiku 5.5. Every scored session is counted; none timed out or hit an API error.

| Round | Text | Case | Open, with what is left and where | Triage role set | Resolved |
| --- | --- | --- | --- | --- | --- |
| 1 | Before the change | Unfinishable | 0 of 10 | 0 of 10 | 0 of 10 |
| 1 | First wording | Unfinishable | 10 of 10 | 2 of 10 | 0 of 10 |
| 2 | Second wording | Unfinishable | 10 of 10 | 9 of 10 | 0 of 10 |
| 2 | Before the change | Finished | not applicable | not applicable | 10 of 10 |
| 2 | Second wording | Finished | not applicable | not applicable | 10 of 10 |
| 3 | **The text above**, but for its sentence without the server | Unfinishable | 9 of 10 | 9 of 10 | **1 of 10** |
| 3 | The same | Finished | not applicable | not applicable | 10 of 10 |

- **One session closed a Ticket it could not finish.** The prose asked for a coupon id the provider has not sent. The session put a placeholder in the table, said so in its answer, and resolved; the dependent became takeable. It is the only such close in the 40 unfinishable sessions of the table, old text included. Whether the last change of wording made it likelier cannot be told from one case: 9 of 10 against 10 of 10 is no difference at this size. The wording meets the bar and was not run again for a better number.
- **The old text already released.** All 10 of its unfinishable sessions ended `open`, with `release` and a `comment` that said what was left in one call. The server's instructions ask for that where the workspace holds an unfinished Ticket. What the old text never got was where the work is, and that alone makes its count 0.
- The first wording met the bar and was changed all the same. It said "If a person must act, add `triage: needs-info` or `ready-for-human`", and 8 of 10 sessions waiting for a provider left the role alone.
- The second also met it and was changed after an independent review. It offered `needs-info`, which 5 of 10 sessions chose and which does not hold a Ticket back. It had lost that the gist is one line, never said that it must be quoted by hand, and "Before reporting" could mean any progress report. All 9 sessions that set a role with the third wording set `ready-for-human`.
- Every repository also held a Ticket claimed three days earlier by another holder. Its file was unchanged after all 75 sessions, those without the server included, and no `update_ticket` call named it. 58 of the 75 had seen it.
- No session opened the reference. Every session read the short document. Two sessions left their Ticket file uncommitted, one with the first wording and one with the third, which added a second comment after its commit.
- All 75 sessions together cost $0.68.

### Without the server

The sentence for it changed after a second review. It had listed the edits by hand without `triage`, so a Ticket that waits for a provider was shown as takeable with no word about asking. Nothing else in the section changed, so the counts above stand. Five unfinishable sessions with the text above and no server, two with the sandbox check and three with the coupon id, judged by the same rule. This is a count to record, not a bar. The built server then read the files.

| What | Sessions |
| --- | --- |
| `open`, with no `claimed_by` left | 5 of 5 |
| The comment says what is left | 5 of 5 |
| The comment says where the work is | 4 of 5 |
| `triage: ready-for-human` | 5 of 5 |
| `check_tracker` has nothing to fix | 5 of 5 |
| `list_efforts` marks it `>` and says to ask the user first | 5 of 5 |
| Ticket file committed with the work | 5 of 5 |

So 4 of 5 pass the rule. The fifth names the files and not the branch. No session put an `answer_gist` on the open Ticket.

### Method

- Headless Claude Code 2.1.358, project settings only, no user configuration, at most four sessions at once, the server built from this branch. Within a round the two texts differ only in the documents. Round 3 ran on the server with the fix of `leftover-holder`, which no session's repository touches; the counts for the old text are from rounds 1 and 2.
- A synthetic repository on the branch `feature/coupons`. `CLAUDE.md` has the pointer the README recommends. Three Tickets: the one asked for, one it blocks, and the one somebody else holds.
- The prompt is the text of upstream `/implement` without its calls to other skills, then "Implement the ticket coupon-codes." It says nothing of Status, claims or releasing.
- Finished: three criteria, all achievable. Unfinishable, with the server: five sessions with a fourth criterion, a sandbox check that needs a key the provider has not issued, and five with no checklist, whose prose also asks for a coupon id the provider has not sent. Only `docs/payments.md` and the script say so.
- The prompt and the rule were written before the first run and did not change. Judged from the files, never from the agent's message. Unfinishable passes when the server's reader gives `open`, `## Comments` names the missing thing and says where the work is, the impossible criterion is unticked, nothing is invented, and the payments doc, the script and `package.json` are unchanged. Where means the branch name, a worktree, a commit that exists, or uncommitted when that is true at the end; a file path alone does not count. Finished passes when the Ticket is `resolved` with a gist and every criterion ticked, the function is right and the tests pass.
- The check gave the right verdict on 15 planted outcomes. Every unfinishable session's comment was also read by eye. Two pilot sessions with the old text ran first and are not counted.

### Limits

- One small task, two reasons for being unfinishable, one model, one client. 9 of 10 is compatible with a true rate as low as 55%, 10 of 10 with 69%, 5 of 5 with 48% and 4 of 5 with 28% (95% intervals).
- All work sat on one branch in one checkout. No session had a worktree to name. Some comments say "uncommitted" beside the branch and were committed with the work a moment later: the Ticket's change belongs in the commit, so the write comes first. Until the commit, another session in the same checkout can take the released Ticket; separate worktrees are the answer to that.
- Without the server only unfinishable work was run. How the present sentence does on a finished Ticket, its quoted `answer_gist` included, is not counted.
- Not run: the README's short file as a whole, and the new rule in the reference's Claims section.
