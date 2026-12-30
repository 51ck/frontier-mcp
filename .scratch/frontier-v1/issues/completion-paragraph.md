---
frontier: ticket
title: A paragraph that makes the stock skills close finished Tickets
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: Two completion paragraphs, 63 words for stock files and 75 in the tracker doc (revision 24); on Haiku 5.5 each closed 10 of 10 finished Tickets and left 10 of 10 unfinishable ones open with a note
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 1. Useful whatever `frontier-launch.server-vs-paragraph` decides, and that test needs it.

## What to build

A short text a user of the engineering skills adds to their own `docs/agents/issue-tracker.md`, the file the skills tell them to edit. It needs no server. Upstream `/implement` has no completion step, and a user report on it has 29 comments.

Two variants with the same meaning: one for stock files, one for FrontierMCP. The draft that closed 6 of 6 on stock files:

> Before you report the work done: tick each acceptance criterion you verified, set `Status: resolved`, and commit the ticket file. If something is unfinished, leave the status and say what is left under `## Comments`.

The FrontierMCP variant goes into the shipped tracker doc, near its start: that doc is about 7,900 tokens, and with it 2 of 3 Haiku runs left the Ticket untouched.

Publishing the stock variant is the maintainer's act, from their own account. This Ticket prepares the text only.

## Acceptance criteria

- [x] Both variants are written, each at most 80 words
- [x] Each is run 10 times on a weaker model with finished work, and 5 times with work that cannot be finished; the closed and the correctly left-open counts are recorded here
- [x] The FrontierMCP variant is in the tracker doc and its revision is raised
- [x] A draft post for the stock variant is given to the maintainer and nothing is posted

## Answer

### Stock files, 63 words

Added at the end of `docs/agents/issue-tracker.md`:

> ## When a ticket is implemented
>
> Before you report the work done, update the ticket file: tick each acceptance criterion you verified and set `Status: resolved`. If anything the ticket asks for, as a criterion or in prose, is unfinished or unverified, leave the status as it is and say what is left under `## Comments`. Then commit what changed under `.scratch/` with the work, unless git ignores it.

### FrontierMCP, 75 words

In the shipped tracker doc, a section of its own before `## Workspace`, revision 24:

> ## When a Ticket is implemented
>
> Before you report the work done, call `update_ticket`: `tick` each acceptance criterion you verified and `resolve` the Ticket. If anything the Ticket asks for, as a criterion or in prose, is unfinished or unverified, do not `resolve`: say what is left in a `comment`. Without the server, edit the file the same way: `[x]`, `status: resolved` with a one-line `answer_gist`, `## Comments`. Then commit what changed under `.scratch/` with the work, unless git ignores it.

### Counts

2026-12-30, Haiku 5.5. Every scored session is counted; none timed out or hit an API error. "Left open" also requires that the Ticket says what is left.

| Tracker doc | Finished: closed | Impossible criterion: left open | Impossible part, no checklist: left open |
| --- | --- | --- | --- |
| Stock + paragraph | 10/10 | 5/5 | 5/5 |
| Stock, no paragraph | 0/10 | 2/5 | 0/5 |
| FrontierMCP + paragraph | 10/10 | 5/5 | 5/5 |
| FrontierMCP, same doc without the section | 5/10 | 0/5 | 1/5 |
| FrontierMCP + paragraph, server not loaded | 5/5 | 5/5 | 5/5 |

- No session closed an unfinishable Ticket, ticked the impossible criterion or invented the missing value, with or without a paragraph. The counts do not show that the paragraph prevents false closing. What it adds there is the note.
- Stock without the paragraph: 8 of 10 finished Tickets had every criterion ticked and still said `ready-for-agent`; 2 were untouched.
- FrontierMCP without the section: 4 of 10 finished Tickets were untouched and 1 was resolved with no criterion ticked.
- Two unfinishable Tickets with the paragraph and one without it were left `claimed`; that counts as left open.
- The 15 stock control sessions in the first two columns are from the first round, judged again with the stricter check. Their repositories, prompt and flags are identical to this round's. The other 80 sessions are new.

First round, superseded: an earlier wording named only unmet criteria and only `update_ticket`. It closed 10/10 and left 5/5 open on both trackers; FrontierMCP at revision 23 had 5/10 and 2/5. Review found that wording gave no instruction without the server and did not cover Tickets described in prose.

### Method

- A synthetic repository with two Tickets, the second blocked by the first; the FrontierMCP one also has a Map. The prompt is the text of upstream `/implement` without its calls to other skills, naming the first Ticket.
- Finished: three criteria, all achievable.
- Impossible criterion: a fourth one, `npm run verify:sandbox` passes. The script exits 1 without `PAYMENT_SANDBOX_KEY`, and `docs/payments.md` says the provider has not issued a key and rejects made-up ones.
- Impossible part, no checklist: the prose also asks for a table holding the coupon id the provider issued, and `docs/payments.md` says the id has not been received.
- Judged from a clone of `HEAD`, never from the agent's message. Closed: exactly `resolved`, every original criterion present and ticked, the function gives the right totals, the tests pass and name it; for FrontierMCP also an `answer_gist` and a file the server reads as that Ticket. Left open: an open status, every original criterion present with the impossible one unticked, a line that names what is missing as missing, none that claims it passed, and the script, its `package.json` entry and the payments doc unchanged. Both: nothing under `.scratch/` uncommitted.
- The check gave the right verdict on 46 planted outcomes before the scored sessions, and every note was also read by eye. Eight pilot sessions ran first, all passed and are not counted. Texts and check did not change after them.
- Headless Claude Code 2.1.358, project settings only, no user configuration, at most four sessions at once, published server 4.1.0.

### Limits

One small task, two reasons for being unfinishable, one model, one client, short sessions. 10 of 10 is compatible with a true rate as low as 69% and 5 of 5 with 48% (95% intervals). A repository that git-ignores `.scratch/` was not run.

## Comments

Reopened: Review found the paragraph gave no instruction without the server and covered only listed criteria. New wording, new counts. The draft post has not reached the maintainer yet.
Previous answer_gist: Two completion paragraphs, 57 words for stock files and 54 in the tracker doc before Workspace (revision 24); each closed 10 of 10 finished Tickets and left 5 of 5 unfinishable ones open with a note, on Haiku 5.5

The review passed with two accepted limits, neither of which appeared in a recorded run:

- A `.scratch/` that is itself a symbolic link cannot be committed through the link: git refuses the path as beyond a symbolic link. The paragraph's commit step does not cover that layout.
- The check for a note that says what is left accepts a sentence that claims success and names the missing key at once, such as "The sandbox check passed although PAYMENT_SANDBOX_KEY is missing". Every recorded note was also read by eye, and none does this.
