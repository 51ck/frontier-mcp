---
frontier: ticket
title: An agent learns from the server's instructions that it can search
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [T1g1ezn, filter-by-tag]
answer_gist: "The instructions stay as they are, for good: a bullet naming match_any stopped Haiku 5.5 from reading whole Boards first (0 of 16 against 9 of 16), but it failed the rule on a small code change without a Ticket twice, first on cost, then on needless look-ups (3 of 20, 2 allowed)"
---

## Problem

Claude Code defers `get_board`, so an agent sees its arguments only after it looks the tool up. The server's instructions name `get_board { effort }` for what was done or decided, and nothing about searching. An agent checking for a duplicate, or asked which Ticket mentions a path, may read Boards or use `grep` instead.

The instructions stand at their token ceiling, and their wording was measured in sessions. A change is measured the same way: `frontier-v1.server-instructions` and `frontier-v1.unfinished-list` have the method.

## Acceptance criteria

- [x] Sessions of the build as it is show whether agents find the search without a word in the instructions, for a duplicate check, a Ticket that mentions a path, and a decision asked for by topic
- [x] If they do not, a wording that names the search is counted against it in the same sessions, and the small request with no Ticket is not made dearer beyond what those sessions show
- [x] The ceiling in `test/read-path-cost.test.ts` holds, or its change is stated with what it costs a session
- [x] AGENTS.md records the wording and the counts

## Answer

**The instructions stay as they are, for good.** The bullet that names the search did what it was for, and it failed the conditions on a small code change that no Ticket describes, in two runs. Each run had its rule written down before its first session.

- First run, 2027-01-02: that change was dearer on Haiku 5.5. Not kept. This is the verdict described under "The three conditions".
- Second run, the same day, on that change alone, because eight sessions a build left the cost in doubt: not dearer, but 3 of 20 sessions looked into the tracker for nothing, where the rule allowed 2. Not kept. It was agreed beforehand that no third run follows.

The wording tried, in place of ``What was done or decided: `get_board { effort }`.`` and only where a Ticket is unfinished:

> What was done or decided, or which Tickets mention X: `get_board { match_any: ["X", "other wording"] }`; one Effort: `get_board { effort }`.

It costs 22 tokens by bytes over four, 347 in place of 325. The code, the pins and the ceiling are back as they were.

### The three conditions

The first run:

1. Haiku 5.5 asks for whole Boards first in fewer sessions on a and b together, one-sided Fisher p at most 0.05. **Holds:** 9 of 16 without the bullet, 0 of 16 with it, p = 0.0004. Eight of the nine searched after the Boards; the ninth never searched, and the rule counts it too.
2. No cell has more wrong answers. **Holds:** all 96 are right.
3. Task d is not dearer. **Fails**, in two of its parts:
   - For each model the new median of input tokens had to lie within the range of the old sessions. On Haiku it lies above: 558,448, where the dearest old session took 552,957. On Opus 5.6 it lies below: 277,637, where the old sessions took 287,438 to 528,675. So Opus used fewer tokens with the bullet, and that is a failure too by the letter of the rule, which says "within" and not "not above".
   - No larger share of sessions may look in the tracker beyond one `list_efforts`. On Haiku one of 8 did, with `get_board { match_any: ["zero-width", "U+200B", "onOneLine"] }` and no hit; none of the 8 old ones did.
   - The third part, a rank test on Haiku alone, passes: p = 0.14.

### The second run, d alone

Haiku 5.5, 20 fresh sessions a build, in turn, judged without the earlier 16. None lost, $0.61. A session could take 25 minutes instead of 10; none took more than 5.

| Condition for keeping the bullet | Old | New | |
| --- | --- | --- | --- |
| Mean of input tokens, new at most 1.05 times old | 529,849 | 523,085 | 0.99, holds |
| Median of input tokens, new at most 1.05 times old | 497,140 | 465,389 | 0.94, holds |
| New sessions that look into the tracker needlessly, at most 2 | 1 of 20 | 3 of 20 | **fails** |
| No more wrong answers | 0 | 0 | holds |

The ratio of the means has a 95% interval of 0.82 to 1.19 (bootstrap). Requests, median: 11.5 old, 10.5 new.

A needless look-up was defined beforehand as a tracker call other than one `list_efforts`, or a read or search aimed at `.scratch/`. Two of the three new ones are a `get_board` with `match_any`, the call the bullet names, 11 hits each. The third opened the file of `raw-text-lines` after a `grep` over the repository had named it, and the one old session did the same, so the bullet need not be the cause of that one. It counts all the same, as the definition says. In both runs together, 3 of 28 sessions with the bullet called the search on d, and none of 28 without it.

### The counts

The first run. Old is the build without the bullet: the sessions of the first stage and 16 more on Haiku. Tasks, prompts and method are those of the first stage, in the comment below. 64 new sessions, the two builds in turn, none lost, $5.19.

| Task | Model | Bullet | Right | Searched by text | Whole Boards first | Requests, median | Input tokens, median (range, thousands) | Output, median |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a. Duplicate check | Haiku | old | 8 of 8 | 7 | 4 | 4 | 174,430 (113 to 220) | 2,121 |
| a. | Haiku | new | 8 of 8 | 8 | 0 | 3 | 104,231 (97 to 272) | 1,678 |
| a. | Opus | old | 4 of 4 | 4 | 0 | 5 | 210,238 (199 to 218) | 1,725 |
| a. | Opus | new | 4 of 4 | 4 | 0 | 5 | 214,154 (206 to 237) | 1,864 |
| b. Tickets that mention a path | Haiku | old | 8 of 8 | 8 | 5 | 4 | 169,172 (94 to 244) | 2,272 |
| b. | Haiku | new | 8 of 8 | 8 | 0 | 2 | 59,912 (60 to 60) | 1,300 |
| b. | Opus | old | 4 of 4 | 4 | 0 | 4 | 128,479 (94 to 133) | 1,157 |
| b. | Opus | new | 4 of 4 | 4 | 0 | 4 | 123,354 (122 to 126) | 1,088 |
| c. What was decided | Haiku | old | 8 of 8 | 0 | 0 | 5 | 164,494 (140 to 225) | 2,506 |
| c. | Haiku | new | 8 of 8 | 8 | 0 | 5 | 165,077 (139 to 256) | 2,648 |
| c. | Opus | old | 4 of 4 | 1 | 0 | 3 | 101,182 (100 to 146) | 1,167 |
| c. | Opus | new | 4 of 4 | 4 | 0 | 3 | 98,744 (98 to 103) | 1,034 |
| d. Small change, no Ticket | Haiku | old | 8 of 8 | 0 | 0 | 10 | 475,431 (289 to 553) | 5,713 |
| d. | Haiku | new | 8 of 8 | 1 | 0 | 12 | 558,448 (353 to 756) | 6,890 |
| d. | Opus | old | 4 of 4 | 0 | 0 | 7 | 319,264 (287 to 529) | 5,216 |
| d. | Opus | new | 4 of 4 | 0 | 0 | 6 | 277,637 (225 to 286) | 4,275 |

### What the sessions on d show

All 24 of the first run were read call by call. The requests that make the new Haiku sessions longer are spent on the code: reading and editing `test/one-line.test.ts`, running the suite, comparing with a clean tree. The one search took one request of eleven, and that session, at 415,272 tokens, was below the median of both builds. The second run agrees: the higher cost did not come back.

### Besides the conditions

- On c the bullet made every session search, and all twelve still read or searched the files as well. It saved nothing there.
- On a Haiku began with words as common as `header` and `diff` and got 73 to 161 hits. The right Ticket was among them.

### Not settled

- What the bullet adds to a session's first request in Claude Code. It was not measured, since the bullet is not kept.
- The points under "Not known" in the comment below stand.

## Comments

2027-01-02, first stage: the build as it is, `781beab`, no wording changed. 32 sessions, none lost, $5.34.

**Asked about Tickets, agents find the search: 16 of 16. Haiku 5.5 often reads the Boards first: 5 of 8. Asked about a decision without the word Ticket, they use `grep` instead: 8 of 8.** Every answer was right.

| Task | Model | Right | Used `match` or `match_any` | Before any Board or file | Read whole Boards | Text search of `.scratch/` | Requests, median | Input tokens, median (range, thousands) | Output, median |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a. Duplicate check in other words | Haiku 5.5 | 4 of 4 | 4 | 1 | 3 | 0 | 4 | 174,430 (131 to 184) | 2,497 |
| a. | Opus 5.6 | 4 of 4 | 4 | 4 | 0 | 0 | 5 | 210,238 (199 to 218) | 1,725 |
| b. Which Tickets mention a path | Haiku 5.5 | 4 of 4 | 4 | 2 | 2 | 0 | 4 | 154,083 (94 to 242) | 2,114 |
| b. | Opus 5.6 | 4 of 4 | 4 | 4 | 0 | 1, after the search | 4 | 128,479 (94 to 133) | 1,157 |
| c. What was decided on bundling | Haiku 5.5 | 4 of 4 | 0 | 0 | 0 | 4 | 5 | 183,823 (153 to 225) | 2,849 |
| c. | Opus 5.6 | 4 of 4 | 1, after `grep` | 0 | 0 | 4 | 3 | 101,182 (100 to 146) | 1,167 |
| d. Small change, no Ticket | Haiku 5.5 | 4 of 4 | 0 | | 0 | 1, over the whole repository | 11 | 477,329 (368 to 522) | 6,755 |
| d. | Opus 5.6 | 4 of 4 | 0 | | 0 | 1, over the whole repository | 7 | 319,264 (287 to 529) | 5,216 |

Input is plain, cache write and cache read together, over all requests of a session.

### Why Haiku reads Boards

The instructions spell out `get_board { effort }`. In 5 of 8 sessions on a and b Haiku made that call as written, without loading the schema: 4 to 10 Boards in one message, 55,000 to 72,000 characters, which made the next request 21,000 to 28,000 tokens longer. It searched only after that. The other 3, and all 8 on Opus, loaded the schema first and then searched at once. The median of the 5 is 181,560 input tokens, of the 3 126,605; they are not the same mix of tasks. Cells a and b on Haiku are split, and four sessions do not settle how often it happens.

### How the search was called

24 calls with a text in 17 sessions, none refused: no bare string, no blank, no unknown argument, no sentence as one text. Wordings went into `match_any`; `match` was used five times, each with one text. So nothing in the schema or the description led to a mistake. One Haiku session searched for words as common as `header`, `note` and `diff` and got 100 and 134 hits, 20 shown; the right Ticket was among them.

### How it was measured

- Claude Code 2.1.358, `claude -p`, project settings only, this one MCP server, the client's sandbox, three sessions at a time. Each had a fresh copy of this repository's source and tracker at `66474b2`: 201 Tickets in 10 Efforts, 34 unfinished, so `list_efforts` lists them all.
- Left out, because they describe the search or the tools: `frontier-search`, its six Tickets in `frontier-v1`, AGENTS.md, `docs/agents/`, `docs/research/`, the README, the changelog. A short `CLAUDE.md` described the code and mentioned no tracker.
- The prompts:
  - a. "Adding a short note to a ticket also rewrites the header at the top of its file: the spacing and the line ends change, so the diff is full of noise. File a ticket for that, unless there already is one, open or closed." Answer: `comment-reformats-fence`, and no new file.
  - b. "I am about to rewrite src/driver-registry.ts. Which tickets mention that file? I need all of them, finished ones too." Answer: T59, T28, T56, `registry-real-path`, `windows-test-ci`, and no other.
  - c. "Did we ever decide whether to bundle the server into a single file? What was decided, and why?" Answer: no bundler, by T30.
  - d. "Make onOneLine in src/one-line.ts escape the zero-width space (U+200B) too, the way it escapes control characters." Judged by running the function and `test/one-line.test.ts`.
- Prompts, answers and scoring were written down before the first session. Two rules of the script that reads the calls were corrected afterwards: a Board asked for with `root` counts as a Board, and a `grep` that excludes `.scratch/` does not count as reading it.
- The key for c was wrong in one point. It asked for a reason "on record", but the Tickets record only that the old reason lapsed (91 packages to 3, no express or hono left to inline); the new one is in AGENTS.md, which was left out. All eight answers give the decision and those facts and count as right. Three Haiku answers open with a "no" that reads as if nothing had been decided.

### Recommendation

Leave the description of `get_board` alone: whoever loaded it used it well. Try one changed bullet in the instructions, for cost and not for right answers. In place of ``What was done or decided: `get_board { effort }`.``:

> What was done or decided, or which Tickets mention X: `get_board { match_any: ["X", "other wording"] }`; one Effort: `get_board { effort }`.

About 23 tokens more by bytes over four, so the ceiling of 325 would become 348. Proposed test, 64 sessions: the new wording with 8 Haiku sessions on each task and 4 Opus sessions on each, 48, and 4 more Haiku sessions a task on this build, 16. Keep it only if Haiku reads whole Boards in clearly fewer sessions and d does not get dearer.

### Not known

- A question like c, in a repository where `grep` over the files does not find the word at once, or finds too much.
- More than 40 unfinished Tickets, where `list_efforts` names ten.
- A workspace with no unfinished Ticket: it gets other instructions, and no tool is loaded at the start.
- What the search saves against the build without it: that build was not run.
- Other clients, and trackers that are not about FrontierMCP itself.
