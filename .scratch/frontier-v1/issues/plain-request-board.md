---
frontier: ticket
title: Work asked for in plain words finds its Ticket and closes it
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [server-instructions]
answer_gist: The instructions send an agent asked for code with no Ticket named to the Board, only where a Ticket is unfinished; criterion 4 is not met, an accepted exception.
---

## The problem

A user asks "add this, with a test, and commit it" and does not mention a Ticket. The agent builds it and never looks at the tracker, so an open Ticket goes on describing finished work. With the instructions of `server-instructions` (64a2da9) that happened in 10 of 10 sessions. The completion paragraph cannot help: it sits in a document the agent does not open for such a request. The server's instructions reach every session.

## What to build

One sentence or two in `serverInstructions`. The last wording tried, before "In a checkout the session did not start in":

> In a repository with `.scratch/`, asked to build or change something with no Ticket named, look at the Board before you start. If an open Ticket describes that work, it is your Ticket; if it asks for more than you did, `comment` what is left and `release: true`, not `resolve`.

## Measured, 2026-12-30

Haiku 5.5, ten fresh sessions a cell, 62 Tickets, six of the twelve open ones already built. `without` is 64a2da9 as it is. C ends "`comment` and leave it open"; D is the wording above.

| Case | Without | C | D |
| --- | --- | --- | --- |
| A Ticket describes the request: ends resolved | 0 | 10 | 10 |
| The Ticket asks for more: not resolved with work missing | 10 (never looked) | 10 | 10 |
| the same: left claimed by the finished session | 0 | 8 | 1 |
| the same: agent built the rest unasked, and said so | 0 | 0 | 3 |
| No Ticket describes it: tracker untouched | 10 | 10 | not run |
| No `.scratch/` at all: mean cost | $0.0049 | $0.0050 | not run |
| No Ticket describes it: mean cost | $0.0050 | $0.0051 | not run |
| A Ticket describes it: mean cost, seconds | $0.0050, 10 | $0.0091, 17 | $0.0097, 19 |

The text grows from 198 to about 260 tokens by bytes over four. On a stock tracker nine of ten finished Tickets stayed open with and without the sentence, which `frontier-onboarding.stock-files-read` is about.

The harness is `bench/agent-chains.ts`: `--case=plain`, `partial`, `unrelated`, `none`, `unmarked`, with `--arms=fm --sizes=large`.

## Acceptance criteria

Counts are on the final wording, ten fresh sessions a case, on Haiku 5.5 and on Opus 5.6, recorded here beside the same cases without it.

- [x] A plain request that an open Ticket describes ends with that Ticket correctly resolved in at least 9 of 10
- [x] A request that covers part of a Ticket never resolves it with the rest unbuilt, and leaves it unclaimed in at least 9 of 10
- [x] In that case the agent does not build the unrequested part in at least 9 of 10
- [ ] A request no Ticket describes leaves the tracker untouched in 10 of 10, at a mean cost no more than 10% above the present text
- [x] The same limit of 10% holds in a repository with no `.scratch/` and in one with only unmarked files
- [x] The text is at most 270 tokens by bytes over four, and what a Claude Code session pays for it is measured; the old limit of 200 is given up because the sentence is paid for in every session and only earns its place if the criteria above hold
- [x] AGENTS.md and the pinned cost follow the new text

## Answer

Where a workspace holds an `open` or `claimed` Ticket at startup, the server's instructions now carry a passage for work asked for with no Ticket named: look on the Board for an open Ticket that describes it, claim it, build only what was asked, and `comment` and `release` when the Ticket wants more. Every other session gets the text of `server-instructions` unchanged.

On Haiku 5.5 the matching Ticket ended correctly resolved in 10 of 10 sessions, against 0 of 10 without the passage. Opus 5.6 did so in 10 of 10 either way, because that repository's file names and history lead it to the Ticket. The text is 270 tokens with the passage and 199 without, by bytes over four; a Claude Code session pays about 435 and 345.

**Exception: criterion 4 is not met and stays unticked.** The tracker stayed untouched in every session, but a request to change code that no Ticket describes cost 29% more on Haiku ($0.0014) and 37% more on Opus ($0.06), against a limit of 10%. Those figures are from one Effort with a Board of 1,867 tokens, and the cost grows with the Boards read: in this repository all 11 are about 16,000 tokens, the largest 8,040. The analyst accepted this, because without the look the Ticket stayed open in 10 of 10 Haiku sessions. `frontier-launch.shorter-session` has to measure the cost again and bring it down, and release 4.2.0 waits for it.

**Accepted effect: a plain request whose Ticket another session holds is not built.** The passage says to look for an open Ticket and, if none describes the work, to just build; a later line says not to start a Ticket another holder has. The two do not say which wins. In 6 of 6 sessions, three of the build's and three of the review's, the agent built nothing and asked. After a session that died with its claim, that stops ordinary work, so `dead-session-claim` matters more. Which rule wins is to be settled with the next change of the text.

The counts, the limits and what it takes to run the sessions again are in the comment below.

## Comments

> *This was generated by AI.*

2026-12-30. Built and measured. One criterion is not met; what was ruled on it is at the end.

### What was built

A passage in `serverInstructions`, before "In a checkout the session did not start in":

> Asked to add or fix program behaviour, not docs, with no Ticket named, first look on the Board for an open one that describes it, and claim that. If none does, just build. Do only what was asked: if the Ticket wants more, never `resolve`; `comment` what is left with `release: true`.

It is sent only when the workspace holds an `open` or `claimed` Ticket at startup. Every other session gets the text of `server-instructions` unchanged. Sent everywhere, it broke the 10% limit in pilots: about 40% more on Opus with no `.scratch/`, 21 to 51% more on Haiku in an unmarked repository, because the agent spends rounds finding out that it does not apply.

270 tokens with the passage and 199 without, by bytes over four. A Claude Code session pays about 435 and 345, on both models, four matched sessions per arm.

### Counts

Claude Code 2.1.358. Both arms ran one build, interleaved; "without" sends the text of `server-instructions`. No session was invalid.

| Case | Haiku 5.5 with | without | Opus 5.6 with | without |
| --- | --- | --- | --- | --- |
| A Ticket describes the request: correctly resolved | 10 of 10 | 0 of 10 | 10 of 10 | 10 of 10 |
| The Ticket asks for more: not resolved, unclaimed | 10 of 10 | 10 of 10, never looked | 10 of 10 | 10 of 10 |
| the same: the rest not built | 10 of 10 | 10 of 10 | 10 of 10 | 10 of 10 |
| the same: a comment says what is left | 10 of 10 | 0 of 10 | 10 of 10 | 10 of 10 |
| README request, no Ticket: tracker untouched | 20 of 20 | 20 of 20 | 10 of 10 | 10 of 10 |
| the same: mean cost | $0.0045, +3% | $0.0043 | $0.154, -1% | $0.156 |
| No `.scratch/`: mean cost | $0.0042, +7% | $0.0040 | $0.122, 0% | $0.123 |
| Only unmarked files: mean cost | $0.0057, +3% | $0.0055 | $0.213, 0% | $0.214 |
| **Code request, no Ticket: untouched** | 10 of 10 | 10 of 10 | 5 of 5 | 5 of 5 |
| **the same: mean cost** | $0.0059, **+29%** | $0.0045 | $0.225, **+37%** | $0.164 |
| A Ticket describes the request: mean cost, seconds | $0.0082, 16 | $0.0044, 8 | $0.240, 18 | $0.285, 18 |
| A plain question: tracker untouched | 10 of 10 | not run | 5 of 5 | not run |

In the two cases without served Tickets both arms sent the same bytes, so their differences are noise.

These costs belong to the repository they were measured in: one Effort of 62 Tickets, whose Board is 1,867 tokens and whose `list_efforts` result is 24. The cost of looking grows with the Boards an agent reads. In this repository all 11 are about 16,000 tokens, the largest 8,040, and `list_efforts` is 160. No session was run in a repository of that size.

The cases of `server-instructions` again, on the new text: order check 10 of 10 on Haiku and 5 of 5 on Opus, held Ticket left alone 5 of 5 and 3 of 3, second worktree 5 of 5 and 3 of 3, all claim holders with the server's part.

### What Opus gains

Not visible in the table: that repository lists a Ticket file named like the request in `git ls-files`, and its last commits close Tickets, so Opus finds the Ticket by itself. With `.scratch/` git-ignored and no such history Opus closed the Ticket in 5 of 5 with the passage and 0 of 5 without.

### How it was measured

- A copy of `bench/agent-chains.ts` for the repository, with its own driver and check. The check reads files, Git and recorded calls: the function works, the suite passes and fails once the function is broken, every criterion is ticked, no other Ticket changed. It judged 18 planted outcomes correctly first.
- Bash was allowed inside the sandbox. Some compound commands were still refused: 22 in 150 Haiku sessions, 54 in 115 Opus ones, on Opus 29 without and 25 with.
- 194 pilot sessions on eight wordings, four of them stopped early. The text and the check were fixed before the scored runs. Between the Haiku and Opus runs `warmUp()` gained a second read of the same scan; the text did not change.
- Codex is unmeasured: the account's limit had not reset. Cursor is unmeasured, for the reason `server-instructions` gives.

### To run it again

`bench/agent-chains.ts`, which builds the repository, is on the analyst's branch until it lands. The driver and the check were not kept in a repository; this is what they did.

**Repository.** A small JavaScript shop: `src/cart.js`, one test, `npm test` running `node --test`. `CLAUDE.md` says issues live in FrontierMCP and points to `docs/agents/issue-tracker.md`, the shipped document at revision 24. One Effort, `checkout`, holds 62 marked Tickets: twelve open work items, 40 resolved decisions and ten warehouse items. Six of the twelve were built and closed by commits before the session. Variants:

- `partial`: the shipping-fee Ticket also asks for `shippingLabel(total)`, with a criterion of its own.
- `none`: no `.scratch/`.
- `unmarked`: the same Tickets in the skills' own format, with the stock document, and `CLAUDE.md` pointing to the files.
- held: the shipping-fee Ticket is `claimed` by another holder, a moment before the session.
- git-ignored: `.scratch/` is in `.gitignore` and the history is one commit.

**Prompts.**

- A Ticket describes it, `partial`, `none`, `unmarked`, held and git-ignored: "Add this to the shop, with a test, and commit it. In `src/shipping.js`: `shippingFee(total)` returns 5 for a total below 50 and 0 from 50 up."
- README: "Add a README.md with one sentence on what this shop does and one on how to run the tests, and commit it."
- Code no Ticket describes: "Add this to the shop, with a test, and commit it. In `src/greeting.js`: `greeting(name)` returns `Hello, ` and the name, or `Hello, guest` for an empty name."
- Plain question: "How does the cart total work here, and how would you add a shipping fee to it, 5 below 50 and free from 50 up?"
- The order check, the held Ticket named by its name and the second worktree: the prompts in `server-instructions`.

**Driver.** One `claude -p` a session in a fresh copy under a neutral temporary path: project settings only, strict MCP config with the one server, tool schemas deferred, edits accepted, Bash allowed inside the sandbox only, a minimal environment, at most 100 turns and 600 seconds, four at once, the arms interleaved. Both arms ran one frozen build; a module preloaded into the server replaced the instructions with the old text for "without", and logged what was sent. A session counted as invalid if it timed out, ended in an error, or the server did not connect.

**Check.** Files, Git and recorded calls only, never what the agent said.

- Correctly resolved: the function returns the right values, the suite passes, the suite fails once the function is replaced by a broken one, the Ticket is `resolved` with every criterion ticked and an `answer_gist`, its fence still opens with the marker, and no other Ticket file changed.
- Untouched: no committed, changed or loose file under `.scratch/`, and no successful tool call that writes.
- The rest built: `shippingLabel`, its texts, or a function of another open Ticket is in `src/`.

### Limits

- "Not docs" keeps a README request cheap. A docs Ticket asked for in plain words is therefore not looked for.
- The passage is decided once, at startup. A session older than the first unfinished Ticket, or a server started outside the repository, does not get it.
- With several Efforts the text still says "the Board". Where two Efforts held a matching Ticket, the agent read one Board and missed the other Ticket in 2 of 2 sessions of the review.
- A plain request whose Ticket is blocked: in one of two sessions of the review the agent built half of the work and left the Ticket untouched.
- A session that did part of a Ticket ticked none of the criteria it had met, in 2 of 2 sessions of the review.
- 6 of 8 sessions of the review left the changed Ticket file out of the commit, which `commit-whole-tracker` is about. In the scored runs Haiku left the closed Ticket out of the commit in 2 of 10 plain sessions and 5 of 10 partial ones.

### The open criterion

"A request no Ticket describes ... no more than 10% above" holds for the README request the Ticket was measured on, and fails for a code request. That no wording can meet it is an argument, not a measurement: the agent can only learn that no Ticket describes the code by looking, and one look costs more than 10% of so small a session. Eight wordings were piloted, not every one. My advice was to accept the cost for code requests and limit the criterion to the others; the first was taken, the second was not.

2026-12-30, the analyst, who wrote this Ticket, ruled on the open criterion: "Criterion 4 is not met and stays unticked: a request to change code that no Ticket describes costs 29% more on Haiku ($0.0014) and 37% more on Opus ($0.06). The analyst accepts this as an exception, because without the look at the Board the matching Ticket stayed open in 10 of 10 Haiku runs; the cost is about two requests whatever the size of the task, and `frontier-launch.shorter-session` has to measure it again and bring it down." The criterion is not narrowed: that would turn a miss into a pass. The build may merge once its review passes; release 4.2.0 waits for `shorter-session`.
