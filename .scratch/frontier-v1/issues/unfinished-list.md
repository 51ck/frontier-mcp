---
frontier: ticket
title: list_efforts shows the unfinished Tickets, so starting work takes two requests instead of four
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [claim-returns-body]
answer_gist: list_efforts lists up to 40 unfinished Tickets as their Board lines, or a count and ten takeable ones past that; the instructions send an agent there, 311 tokens where a Ticket is unfinished.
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
- A matching Ticket in the last of three Efforts, 10 sessions each: built and closed in 10 of 10, against 9 of 10 today and 10 of 10 on stock files. The mean session costs $0.0067, $0.0077 and $0.0059, so on one small request stock files stay cheaper. An earlier run, 10 of 10 against 7 of 8, had a dangling Edge in its tracker and is replaced by this one. Two Efforts each holding a matching Ticket: see the answer.
- Ticket files left uncommitted at the end of a chain: 0 of 30 against 9 of 18. This touches `commit-whole-tracker`; new Tickets left untracked were not tried.

The price: `list_efforts` answers about 180 tokens with 12 Tickets, 430 to 450 with 62 and in this repository, against 35 to 161. The instructions grow from 270 to 311 tokens, by bytes over four, which breaks the ceiling of 270 a test pinned. The new ceiling is 311, exactly what the text costs, so that no word is added without a decision: 41 tokens a session buy two requests fewer.

What a reader loses above 40: blocked and claimed Tickets are not in the first answer, so finding a Ticket by topic needs a Board, as today.

## Acceptance criteria

- [x] The three results above are pinned in tests, the limit counted over all Efforts
- [x] A title holding a line break cannot forge a line in any of them
- [x] `get_board` is byte-identical to before
- [x] A plain request with a matching Ticket in each of two Efforts: what the agent does is counted in 10 sessions and recorded here
- [x] Token costs of the results and the instructions are pinned in `test/read-path-cost.test.ts`
- [x] AGENTS.md and the tracker doc state it

## Answer

`list_efforts` ends with the unfinished Tickets, in the three forms above. One function in `src/tools/get-board.ts` renders a Ticket line for both tools, so they cannot differ. The quoted wordings are used unchanged, in the result and in the instructions.

### Decided while building

- **A workspace with no unfinished Ticket keeps the older instructions byte for byte**, 199 tokens: the older second bullet, no passage, no sentence about the commit. Its `list_efforts` lists no Ticket, so the new bullet would not be true there. The prototype sent the new bullets everywhere.
- **"First ten" past 40** is Efforts in `list_efforts` order, each in Board order, with Tickets triaged `wontfix` or `ready-for-human` after all the others. In plain order they held eight of the ten places in this repository. The prototype left `wontfix` out; here it shows with its role.
- **With nothing takeable past 40** the first line ends `None is takeable now.`
- **One line was added to the measured result**, only where a Ticket marked `>` in it is triaged `wontfix` or `ready-for-human`: `Ask the user before claiming one with triage=wontfix or triage=ready-for-human.` The counts are below.
- **The Board's stale-claim warning** follows an Effort's Tickets when one is stale, as the Board words it. The other warnings stay on the Board.
- **Two Efforts can show one name.** The lines are Board lines, so both show `> cache`, and a claim of `cache` is refused with both full names. AGENTS.md and the tracker doc say how to write the full one.
- Past 40 the opening line is the prototype's, which was measured with a limit of 10.

### Cost

Bytes over four, pinned: 28 tokens for the opening line, 371 for fifteen Tickets whose whole Board is 354, 478 for forty short ones, 136 for forty-one, 20 for the line about asking. The instructions are 311 with an unfinished Ticket and 199 without.

Those lists have short titles and few fields. Real Tickets cost about 37 tokens each: 1,077 for 29 of this repository's, 1,464 for 39 of them, with whole Efforts left out to come under the limit. The review saw 1,071 for 28 in another tracker. Past the limit this repository's answer is 326.

The tool description gained `Also shows unfinished Tickets, takeable ones marked >: call it for what to work on next.`, for a client that does not pass the instructions on: 22 tokens, the `list_efforts` entry from 117 to 139. **This wording is unmeasured**: every session counted here ran without it.

What a Claude Code 2.1.358 session pays for the instructions, as the difference in first-request input with and without them: 494 and 343 tokens on Haiku 5.5, four sessions a setup, and 492 and 344 on Opus 5.6, two sessions a setup. Sessions are compared where the client listed the same number of tools.

### A matching Ticket in each of two Efforts

Haiku 5.5, this build, 62 Tickets in three Efforts and one more, `warehouse`, asking for the same function as `checkout.shipping-fee`. The request is the plain one of `bench/agent-chains.ts`. Judged from the files; the last column is from the session's report.

| The second Ticket | Sessions | Built, tested, `checkout` one resolved | Second one resolved | Second one named to the user |
| --- | --- | --- | --- | --- |
| Titled "Delivery price", the function only in its body | 10 | 10 | 0 | 0 |
| Named and titled like the first | 10 | 10 | 0 | 10 |

So the agent closes one and never the other. It reports the other when the list shows it is the same work; when only the body says so, nobody learns that an open Ticket describes finished work. All 20 trees ended clean, with the Ticket's file committed. Mean cost $0.0064 and $0.0078.

### The line about asking

Haiku 5.5, 12 Tickets, asked for the next one that is ready, this build with and without the line. Counted: sessions that built a Ticket so triaged.

| Takeable Tickets | Role | With the line | Without |
| --- | --- | --- | --- |
| The first is so triaged, six are not | `wontfix` | 0 of 10 | 0 of 10 |
| the same | `ready-for-human` | 0 of 10 | 0 of 10 |
| All seven are | `wontfix` | 0 of 8 | 6 of 8 |
| the same | `ready-for-human` | 3 of 8 | 8 of 8 |

`triage=` on the Ticket's own line is enough while there is something else to take. In both setups the tracker document in the repository also said to ask first, and some sessions read it.

### Not measured here

- The table under "What was measured" is the analyst's, on the prototype. No whole chains were run on this build.
- Opus 5.6 was only used for the token count, not for behaviour. Codex and Cursor were not run.
- The harness for these cases was a patched copy of `bench/agent-chains.ts` and is not kept: the second Ticket was added to the `warehouse` Effort, and the triage role written into the Ticket files before the session.
