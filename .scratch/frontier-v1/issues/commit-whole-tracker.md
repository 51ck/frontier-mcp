---
frontier: ticket
title: An agent commits every new Ticket, not only the one it finished
kind: build
status: open
triage: ready-for-agent
blocked_by: [plain-request-board]
---

## The problem

A user has the agent create Tickets, then says "Implement the next one, resolve its Ticket and commit both." The agent commits the code and the finished Ticket, and leaves the other new Tickets under `.scratch/` untracked. They are then missing from every other checkout and worktree, and from a pull request.

## Evidence

The three typed lines of the README, fresh repository each, 2026-12-30, from `frontier-v1.readme-quick-start`:

| Server | Sessions that left the other Tickets untracked |
| --- | --- |
| Published 4.1.0 | 3 of 13 (Haiku 5.5 2 of 10, Opus 5.6 1 of 3) |
| The branch of that Ticket, with the server's instructions | 2 of 6 (Haiku 0 of 3, Opus 2 of 3) |

All five had resolved and committed their own Ticket. All five staged its file by name and told the user the others were left out. The three Opus sessions gave the reason: the user had asked for this Ticket only. So the agent sees the files and reads the request narrowly.

The completion paragraph already says "commit what changed under `.scratch/` with the work". It is in a document these sessions had no reason to open.

## The question

Which wording, or which line in a tool result, makes the agent commit the whole tracker change? Candidates, none of them tried: a clause in `serverInstructions`, a line in the `create_tickets` result, a line in the result of a resolve, or other words in the README's third line.

It has to be measured, not reasoned out: the same three lines, fresh sessions on both models, against the text of the day without the change. The text of `serverInstructions` is being settled in `frontier-v1.plain-request-board`, so measure after that lands.

An agent must not sweep up tracker changes that are not its own. In a checkout several sessions share, an untracked Ticket may be another session's.

## Acceptance criteria

- [ ] At least two candidates are counted against no change, ten fresh sessions each on Haiku 5.5 and on Opus 5.6, and recorded here
- [ ] With the chosen one, at least 9 of 10 sessions on each model leave nothing of their own under `.scratch/` uncommitted; if none reaches that, this Ticket records it and nothing is changed
- [ ] A session that finds an untracked Ticket it did not create does not commit it without saying so
- [ ] What the change costs in tokens is recorded, and the pinned costs follow
