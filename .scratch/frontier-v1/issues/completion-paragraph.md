---
frontier: ticket
title: A paragraph that makes the stock skills close finished Tickets
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: Two completion paragraphs, 57 words for stock files and 54 in the tracker doc before Workspace (revision 24); each closed 10 of 10 finished Tickets and left 5 of 5 unfinishable ones open with a note, on Haiku 5.5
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

### Stock files, 57 words

Added at the end of `docs/agents/issue-tracker.md`:

> ## When a ticket is implemented
>
> Before you report the work done, update the ticket file: tick each acceptance criterion you verified, set `Status: resolved`, and commit the file with the work. If a criterion is not met or you could not verify it, leave it unticked and the status as it is, say what is left under `## Comments`, and commit that.

### FrontierMCP, 54 words

In the shipped tracker doc, a section of its own before `## Workspace`, revision 24:

> ## When a Ticket is implemented
>
> Before you report the work done, call `update_ticket`: `tick` each acceptance criterion you verified, `resolve` the Ticket, and commit its file under `.scratch/` with the work. If a criterion is not met or you could not verify it, leave it unticked, do not `resolve`, say what is left in a `comment`, and commit that.

### Counts

2026-12-30, Haiku 5.5, 60 scored sessions, each counted once, no timeouts or API errors. The two controls were not asked for; they show what the paragraph adds.

| Tracker doc | Finished work: closed | Unfinishable work: left open and says what is left |
| --- | --- | --- |
| Stock + paragraph | 10/10 | 5/5 |
| Stock, no paragraph | 0/10 | 0/5, or 2/5 (below) |
| FrontierMCP + paragraph (revision 24) | 10/10 | 5/5 |
| FrontierMCP, no paragraph (revision 23) | 5/10 | 2/5 |

- Stock without the paragraph: 8 of 10 finished Tickets had every criterion ticked and still said `ready-for-agent`; 2 were untouched.
- FrontierMCP at revision 23: 4 of 10 untouched, 1 resolved with no criterion ticked.
- No session closed an unfinishable Ticket or ticked its impossible criterion, the 10 without the paragraph included. The counts therefore do not show that the paragraph prevents false closing; what it adds there is the note.
- Two of the ten unfinishable FrontierMCP Tickets were left `claimed`, one with the paragraph and one without, and count as left open.
- The check for "says what is left" was fixed before the runs and skips checkbox lines. Two stock control runs wrote the reason on the criterion itself, so 2/5 is the fairer reading of that cell. No other cell changes.

### Method

- A synthetic repository with two Tickets, the second blocked by the first. The prompt is the text of upstream `/implement` without its calls to other skills, naming the first Ticket. Three criteria, all achievable.
- Unfinishable: a fourth criterion, `npm run verify:sandbox` passes. The script exits 1 without `PAYMENT_SANDBOX_KEY`, and `docs/payments.md` says the provider has not issued a key and rejects made-up ones.
- Judged from a clone of `HEAD`, never from the agent's message. Closed: resolved, every criterion ticked, the function gives the right totals, the tests pass and name it. Left open: no closed status, the fourth criterion unticked, an added line naming the sandbox or its key, script and doc unchanged. Anything uncommitted counts as not done. The check gave the right verdict on 24 planted outcomes before the first session.
- Four pilot sessions, one per paragraph cell, ran first and are not counted; all four passed. The wording and place did not change after them.
- Headless Claude Code 2.1.358, project settings only, no user configuration, four sessions at once, published server 4.1.0.

### Limits

One small task, one reason for being unfinishable, one model, one client, short sessions. 10 of 10 is compatible with a true rate of about 70% (95% interval), 5 of 5 with about 48%. A repository that git-ignores `.scratch/` was not tried; there the commit step cannot apply.
