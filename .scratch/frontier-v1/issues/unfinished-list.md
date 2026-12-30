---
frontier: ticket
title: list_efforts shows the unfinished Tickets, so starting work takes two requests instead of four
kind: build
status: open
triage: ready-for-agent
blocked_by: [claim-returns-body]
---

Evidence: `frontier-launch.shorter-session`. A session asked for the next Ticket calls `list_efforts`, `get_board`, `get_tickets` and claims. With this Ticket and `claim-returns-body` it calls `list_efforts` and claims.

## What to build

**The result.** Below the lines `list_efforts` returns today:

- With 1 to 40 open and claimed Tickets in the workspace, all Efforts counted together: the line `Every unfinished Ticket, as get_board shows it. Claim one marked > by name: the claim returns its full text.`, then each such Ticket as its Board line, in Board order, `>` on the takeable ones. With more than one Effort, each group opens with `<slug>:` and an Effort with nothing unfinished is left out.
- With more than 40: how many there are, that `get_board { effort }` shows them, and the first ten takeable ones by full name, title and kind, the rest counted. A Triage role that changes what a reader should do, `wontfix` or `ready-for-human`, has to be visible here.
- With none: nothing is added.

`get_board` does not change. The hint has to stand in the result: with the hint only in the instructions, agents went on calling `get_board` in 0.47 to 0.85 and `get_tickets` in 0.42 to 0.55 of their sessions; with it in the result, in 0.12 or fewer.

**The instructions.** Measured wording, for the passage sent when the workspace holds an unfinished Ticket:

> Before you add or fix program behaviour, not docs, call `list_efforts`, even if nobody named a Ticket: if an open one describes the work, claim it. If none does, just build; if another session holds it, ask first. Do only what was asked: if the Ticket wants more, never `resolve`; `comment` what is left with `release: true`.

The second bullet becomes two:

> - What is next, or by topic: `list_efforts` shows the unfinished ones, `>` what is takeable. Claim it unread: the claim returns its text.
> - What was done or decided: `get_board { effort }`.

The last line gains: `Then commit its file with the code.` Another wording of these passages left the asked-for Ticket open in 5 of 24 chains, so a changed word has to be measured again.

## What was measured

Haiku 5.5, unscored, against stock files with the same instruction in `CLAUDE.md`, 10 chains with the changes and 8 stock chains per row:

| Tracker | Cost, warm | Cost, cold | Time | Chains fully true |
| --- | --- | --- | --- | --- |
| 12 Tickets | 0.91 | 0.93 | 0.78 | 10 of 10 |
| 62 in one Effort | 0.78 | 0.83 | 0.70 | 10 of 10 |
| 62 in three Efforts | 0.90 | 0.92 | 0.81 | 10 of 10 |

The server without them, six chains each: cost 1.02, 0.89, 0.97; time 0.87, 0.76, 0.87; 17 of 18 true.

- Above the limit, tried with a limit of 10: cost 0.84 and 0.92 on the two larger trackers, 12 of 12 true.
- A code request nothing matches, 10 sessions each: the mean session costs $0.00495, against $0.00462 on the server without the passage, 7% more. Today's server costs $0.00582, 26% more. All 30 built the code. Stock files were not run.
- A matching Ticket another session holds, 8 sessions each: 8 of 8 left the claim and the code alone and asked, against 7 of 8 today. Stock files: `frontier-launch.server-vs-paragraph`, fourth probe. The rule is now stated: a held Ticket wins over "just build".
- A matching Ticket in the last of three Efforts, 10 sessions each: built and closed in 10 of 10, against 9 of 10 today and 10 of 10 on stock files. The mean session costs $0.0067, $0.0077 and $0.0059, so on one small request stock files stay cheaper. An earlier run, 10 of 10 against 7 of 8, had a dangling Edge in its tracker and is replaced by this one. Two Efforts each holding a matching Ticket were not tried.
- Ticket files left uncommitted at the end of a chain: 0 of 30 against 9 of 18. This touches `commit-whole-tracker`; new Tickets left untracked were not tried.

The price: `list_efforts` answers about 180 tokens with 12 Tickets, 430 to 450 with 62 and in this repository, against 35 to 161. The instructions grow from 269 to 311 tokens, by bytes over four, which breaks the ceiling of 270 a test pins today. The new ceiling is 315: 42 tokens a session buy two requests fewer.

What a reader loses above 40: blocked and claimed Tickets are not in the first answer, so finding a Ticket by topic needs a Board, as today.

## Acceptance criteria

- [ ] The three results above are pinned in tests, the limit counted over all Efforts
- [ ] A title holding a line break cannot forge a line in any of them
- [ ] `get_board` is byte-identical to before
- [ ] A plain request with a matching Ticket in each of two Efforts: what the agent does is counted in 10 sessions and recorded here
- [ ] Token costs of the results and the instructions are pinned in `test/read-path-cost.test.ts`
- [ ] AGENTS.md and the tracker doc state it
