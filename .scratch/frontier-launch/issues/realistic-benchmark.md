---
frontier: ticket
title: A benchmark shaped like the way the tracker is really used
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

The maintainer asked on 2026-12-31 for a benchmark averaged over real use, and to measure by it.

## What real use looks like

Shares counted on 2026-12-31 from the maintainer's own Claude Code logs, test runs left out and copied session history counted once. A few long sessions hold most of the calls, so this is one person's way of working, not a sample of users. The maintainer allowed the shares to be published without the numbers behind them. Server versions vary.

- **Writing leads.** About half of all calls carry a comment, and 65% of the turns that touch the tracker do. Resolve is 14% of calls, claim 12%, create 10%, `get_tickets` 9%, an overview (`get_board` or `list_efforts`) 7%.
- **Reading fills the results.** `get_tickets` is 48% of the bytes returned and Boards 20%.
- **The tracker is called deep inside long sessions.** The context at a call is about 200,000 tokens at the median, about 100,000 when each session counts once. In the chains of `bench/agent-chains.ts` it is about 25,000. A request there reads all of it again, so the number of requests matters more than the size of an answer.
- **Requests that call nothing but FrontierMCP are 4.8% of these sessions' input tokens and 5.5% of the output.** That bounds what a better tracker can take off a whole session.
- **What next, and what is open.** Haiku 5.5 labelled the messages the maintainer wrote. About 2% ask what to do next and 6% what is done, open or waiting. For them FrontierMCP was used in fewer than half, tracker files alone in about a fifth. Two labellers agreed on 88% of the main labels in a sample, kappa 0.85.
- **After closing.** About 3% of the turns that resolved a Ticket looked at an overview afterwards. In about a quarter the result had already said what became takeable.
- **Comments,** a sample labelled by one Haiku: progress 39%, decisions 23%, findings 14%, reviews 12%, handoffs 6%, checks 5%. The median comment is a little over 600 bytes.

## Design

- One long session over a repository with several Efforts, then a fresh one that takes over. Before the first step the session carries about 100,000 tokens of context, the same in every setup.
- The steps, each a message of its own and measured apart: where did we stop and what is next; take a Ticket and build it; record a decision on the Tickets it touches; record progress somebody reports; file new work with what blocks it; close and commit; what is open and what waits for me; what was decided about one thing; what is next, asked of the fresh session.
- The answers to the questions are checked against the tracker's real state, not only priced.
- Reported per step: right or wrong, requests, all tokens with the context counted at every request, new tokens, and time. Then one figure over all steps, weighted by how often each occurs above. The weights are published, so a reader can put in their own.
- The decision rule is written and accepted before any scored run. It is judged on all tokens at the realistic context size, with new tokens beside it.

## Acceptance criteria

- [ ] The steps, their checks and the weights are written before any scored run
- [ ] Each check has a right and a wrong example in the harness's selftest
- [ ] A pilot on Haiku and Opus shows the scenario runs in every setup without refusals
- [ ] The maintainer has accepted the decision rule and the size of the scored run
- [ ] No name, path or text from the maintainer's other projects is in the repository

## Comments

2026-12-31: first pilot, not scored. The harness is a prototype outside the repository: eleven messages, nine in one session that opens with about 90,000 tokens and two in a fresh one, every answer and change judged by a script whose checks pass 78 right and wrong examples. Server and documents of d27fc8f, client 2.1.358.

Against stock files, weighted by how often each step occurs in the maintainer's logs:

| Setup | Opus: all tokens | Opus: time | Haiku: all tokens | Haiku: time | Chains, Opus and Haiku |
| --- | --- | --- | --- | --- | --- |
| FrontierMCP, d27fc8f | 1.48 | 1.10 | 0.94 | 0.77 | 3, 8 |
| with `frontier-v1.held-edges-only` and `frontier-v1.load-main-tools` | 1.23 | 1.07 | 0.89 | 0.76 | 3, 8 |
| `frontier-v1.shell-command` | 1.00 | 0.92 | 0.84 | 0.79 | 3, 8 |
| GitHub Issues through `gh` | 1.08 | 1.42 | 0.82 | 1.28 | 3, 3 |

- **On Opus the present build is dearer than stock files,** in nearly every step. The earlier chains hid it because their sessions were short: there a request reads 25,000 tokens again, here 100,000.
- The setups ran one after another, not side by side, and three chains are few. The direction is clear and the size is not.
- Every build and every note was right in every setup. The only wrong answers were about what can start.

**To change before a scored run:**

- In the logs 72% of the turns that write to the tracker commit its files in the same turn. The pilot has the commit as a message of its own. It belongs in the turn, which will favour whoever can do both in one call.
- About three quarters of such commits held nothing but tracker files. Whether the server should commit its own write is a question to test here.
- One Ticket's text was open to opinion and is reworded; a check that took a new Ticket for an old one is fixed. The figures above are from before both.

> *This was generated by AI.*

2026-12-31: second pilot, not scored. The repository's instructions now ask for tracker changes to be committed in the turn that makes them, the separate commit message is gone, and a step fails when it leaves something uncommitted. Four setups side by side, 3 chains each on Opus and 5 on Haiku, against stock files, weighted, with 95% intervals:

| Setup | Opus: all tokens | Opus: time | Haiku: all tokens | Haiku: time |
| --- | --- | --- | --- | --- |
| `held-edges-only` and `load-main-tools` | 1.37 (1.31 to 1.46) | 1.07 | 1.01 (0.90 to 1.15) | 0.79 |
| the same, writes commit themselves (`frontier-v1.self-commit`) | 1.27 (1.12 to 1.37) | 0.89 | 0.75 (0.66 to 0.86) | 0.60 |
| `frontier-v1.shell-command` | 1.04 (1.00 to 1.09) | 0.87 | 0.74 (0.66 to 0.84) | 0.69 |

Every step was right in every setup but one answer about what can start. The first two rows are not comparable with the first pilot's: the scenario changed. The build without the two changes was not run on this scenario; the after-measurement will do that.

> *This was generated by AI.*

2026-12-31, third pilot: the build of `held-edges-only` and `load-main-tools` (49582c5) beside its parent ca766b3 and stock files. 8 chains per setup and model, 48 in all, none lost, the setups side by side. Client 2.1.358, 31 Tickets, about 90k tokens of context at the start, steps weighted by real use, 95% bootstrap ranges over chains.

| Ratio | Opus 5.6: all tokens | Opus: time | Haiku 5.5: all tokens | Haiku: time |
| --- | --- | --- | --- | --- |
| build / ca766b3 | 0.81 (0.70 to 0.95) | 0.93 (0.87 to 0.99) | 0.93 (0.86 to 0.99) | 0.96 (0.90 to 1.02) |
| build / files | 1.40 (1.25 to 1.58) | 1.07 (1.00 to 1.14) | 0.95 (0.84 to 1.07) | 0.76 (0.68 to 0.84) |
| ca766b3 / files | 1.72 (1.58 to 1.89) | 1.15 (1.10 to 1.20) | 1.02 (0.91 to 1.14) | 0.79 (0.72 to 0.87) |

Mean requests per step:

| Step | Opus files | Opus ca766b3 | Opus build | Haiku files | Haiku ca766b3 | Haiku build |
| --- | --- | --- | --- | --- | --- | --- |
| next | 2.9 | 4.3 | 3.9 | 4.3 | 2.9 | 2.3 |
| build | 2.5 | 5.0 | 4.0 | 6.1 | 7.8 | 6.8 |
| decide | 2.0 | 4.0 | 3.1 | 3.5 | 4.0 | 4.1 |
| progress | 2.0 | 3.0 | 2.5 | 3.4 | 3.0 | 2.9 |
| file | 2.0 | 3.6 | 2.6 | 2.5 | 4.0 | 3.1 |
| close | 2.0 | 2.4 | 2.3 | 3.4 | 3.4 | 3.4 |
| status | 1.0 | 2.1 | 2.3 | 1.9 | 2.3 | 2.0 |
| lookup | 1.0 | 2.0 | 2.0 | 1.5 | 2.3 | 2.5 |
| next2 | 2.6 | 4.0 | 3.0 | 4.5 | 3.6 | 3.5 |
| build2 | 2.6 | 5.0 | 4.0 | 5.4 | 7.6 | 6.0 |

Wrong answers: build 0 of 160; ca766b3 7 of 160, each leaving a takeable Ticket out of what can start (Opus `status` 1, Haiku `status` 2, Haiku `next2` 4); files 4 of 160, all in one Haiku chain, which reopened two closed Tickets and then answered `status` and `next2` wrong.

The outdated sentence of the Ticket was corrected in 16 of 16 chains with files and in 7 of 32 with FrontierMCP (Opus 0 of 16, Haiku 7 of 16), there only by a hand edit. This is `frontier-v1.body-edit`.

A pilot: enough to choose between two builds, no figure to publish.

> *This was generated by AI.*

2026-12-31, fourth pilot, not scored: a large tracker beside the small one. The maintainer asked for it. Build d39bbce (`edit_text`) with a sentence in the descriptions of `update_ticket` and `create_tickets` that asks for the write and its `git commit` in one message (`frontier-v1.self-commit`). Client 2.1.358, 8 chains per setup and model, the setups of one size side by side, the same steps and questions on both sizes.

- **Small:** 31 Tickets in 4 Efforts, 14 unfinished, median Ticket 0.7 KB. The tracker of all pilots before this one.
- **Large:** 240 Tickets in 23 Efforts, 34 unfinished, median 2 KB, 450 KB in all. The further 209 were written by Haiku 5.5 about the same shop; their Status and Edges were set by hand.

FrontierMCP against stock files, weighted by real use, 95% bootstrap ranges over chains:

| | Requests | All tokens | New tokens | Time |
| --- | --- | --- | --- | --- |
| Opus 5.6, small | 1.20 (1.16 to 1.27) | 1.21 (1.16 to 1.27) | 1.03 (0.99 to 1.08) | 1.03 (1.00 to 1.07) |
| Opus 5.6, large | 1.23 (1.15 to 1.31) | 1.09 (1.01 to 1.18) | 0.95 (0.92 to 0.99) | 1.03 (0.99 to 1.07) |
| Haiku 5.5, large | 0.95 (0.90 to 1.01) | 0.85 (0.79 to 0.90) | 0.60 (0.56 to 0.65) | 0.68 (0.63 to 0.73) |

This build was not run beside files on the small tracker with Haiku. The build before it was, in the third pilot: 0.95 (0.84 to 1.07) of all tokens.

What changes with the size is the overview. "Where did we stop and what comes next", all tokens in thousands, FrontierMCP and files:

| | Opus, small | Opus, large | Haiku, large |
| --- | --- | --- | --- |
| Asked in the running session | 381 and 281 | 312 and 502 | 187 and 647 |
| Asked in a fresh session | 96 and 93 | 117 and 194 | 117 and 265 |

Such questions are rare in the maintainer's logs, so they move the weighted figure little. Writing stays dearer on Opus: a build takes 4.0 requests against 2.6, filing two Tickets 3.5 against 2.6.

**Wrong answers on the large tracker:** FrontierMCP 0 of 160 steps, files 3 of 160, in two of the eight Haiku chains. There the agent put its work on branches of their own, went back to `main` without merging, and later answered what can start from a tracker that did not have them.

**A fault in the checks.** They flagged nine steps of files on the large tracker. Three were right answers that shortened "Normalize search query text" to "Normalize query text". Three more only saw Tickets go back to open when the agent changed branch, in the same two chains.

**Correction to the third pilot above:** the Haiku chain with files did not reopen two closed Tickets. It left them on unmerged branches in the same way. Its wrong answers stand.

Eight chains and one scenario: enough for a direction, no figure to publish.

> *This was generated by AI.*
