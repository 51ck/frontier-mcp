---
frontier: ticket
title: An agent learns from the server's instructions that it can search
kind: build
status: open
triage: ready-for-agent
blocked_by: [T1g1ezn, filter-by-tag]
---

## Problem

Claude Code defers `get_board`, so an agent sees its arguments only after it looks the tool up. The server's instructions name `get_board { effort }` for what was done or decided, and nothing about searching. An agent checking for a duplicate, or asked which Ticket mentions a path, may read Boards or use `grep` instead.

The instructions stand at their token ceiling, and their wording was measured in sessions. A change is measured the same way: `frontier-v1.server-instructions` and `frontier-v1.unfinished-list` have the method.

## Acceptance criteria

- [x] Sessions of the build as it is show whether agents find the search without a word in the instructions, for a duplicate check, a Ticket that mentions a path, and a decision asked for by topic
- [ ] If they do not, a wording that names the search is counted against it in the same sessions, and the small request with no Ticket is not made dearer beyond what those sessions show
- [ ] The ceiling in `test/read-path-cost.test.ts` holds, or its change is stated with what it costs a session
- [ ] AGENTS.md records the wording and the counts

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
