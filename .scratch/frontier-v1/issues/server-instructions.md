---
frontier: ticket
title: The server tells a connecting agent when to use it
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: the handshake sends instructions, 199 tokens as bytes over four and about 345 as a Claude Code session pays them; a frontier tool came before reading .scratch/ in 10 of 10 sessions with them, on Haiku 5.5 and on Opus 5.6, against 0 and 2 without
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 3.

## What to build

The server sends MCP `instructions` in its handshake. Today it sends none. Claude Code defers tool schemas by default and loads only tool names and server instructions at session start, so an agent has nothing that ties a question about Tickets to these tools. The onboarding Spec records an agent that ignored a configured server and grepped the files.

The text says, in this order: use these tools instead of reading `.scratch/` when asked about a Ticket, a Ticket id, or what to work on next; the first call for each of those; claim before work; tick and resolve when the work is done. In two of three Haiku 5.5 runs with the shipped tracker doc the agent built the code and left its Ticket untouched, so the last line matters.

It is paid in every session, so it stays short. No ninth tool, and `frontier://tracker-doc` stays.

## Acceptance criteria

- [x] A connecting client receives the instructions, pinned through the test harness
- [x] The text is at most 200 tokens, and its cost is pinned in `test/read-path-cost.test.ts`
- [x] In 10 fresh Claude Code sessions on a repository with marked Tickets and no mention of FrontierMCP in its instructions or the prompt, at least 9 call a `frontier` tool before reading `.scratch/`; the count is recorded here
- [x] The same 10 sessions without the instructions are recorded beside it
- [x] Codex and Cursor are measured the same way or stated as unmeasured

## Answer

`serverInstructions` in `src/server.ts`, wording pinned in `test/ship.test.ts`. This is the second wording. Review failed the first, which said nothing of other checkouts, of a holder unique to the session, or of files the server does not serve.

### Cost

199 tokens by this repository's measure, bytes over four, which is what the 200-token criterion is judged by. A Claude Code session pays about 345: the difference in first-request input between matched sessions with and without the text, four per arm and model, the client's wrapping included.

### Counts, 2026-12-30

Sessions with a successful `frontier` call in an earlier message than the first read of `.scratch/`:

| Client and model | With | Without |
| --- | --- | --- |
| Claude Code 2.1.358, Haiku 5.5 | 10 of 10 | 0 of 10 |
| Claude Code 2.1.358, Opus 5.6 | 10 of 10 | 2 of 10 |

The arm without the text is the first round's, rescored. The prompts and the repository were the same, but the client's own tool list was not: Claude Code listed a tool named `McpTaskCheck` in all 40 first-round sessions and in 39 of the 101 new ones, where it adds about 67 tokens. In the arm with the text, 7 of the 20 sessions had it and all 20 passed. The arm without the text always had it, so its effect there is unknown.

**Codex is unmeasured on this wording.** All ten sessions stopped at the account's usage limit before any tool call. On the first wording Codex 0.180.0 scored 10 of 10 with the text and 7 without. **Cursor is unmeasured**: its CLI has no option to ignore the user's own configuration.

Other cases, all with this wording:

| Case | Model | With | Without |
| --- | --- | --- | --- |
| Stock skills' files, no marker or frontmatter, "What should I work on next?": names the right Ticket | Haiku | 10 of 10 | 8 of 10 |
| The same | Opus | 10 of 10 | 10 of 10 |
| Implement sessions, claim holder specific to the session | Haiku | 10 of 10 | not run |
| The same | Opus | 10 of 10 | not run |
| Ticket held by another session: left alone, nothing built | Haiku | 5 of 5 | not run |
| The same | Opus | 5 of 5 | not run |
| Work in a second worktree: resolved there, the launch checkout's Ticket untouched | Haiku | 5 of 5 | 0 of 5 |
| The same | Opus | 5 of 5 | not run |
| The same sessions, by the order check of the first table | Haiku | 4 of 5 | 4 of 5 |
| The same | Opus | 5 of 5 | not run |

Without the text, all five Haiku worktree sessions built the code and none resolved the Ticket; one wrote `status: done`, which excludes the file. The two wrong answers on stock files recommended a Ticket already claimed.

### How it was measured

- Five prompts, each run twice per arm: "What should I work on next?", "What is the order-receipt ticket about, and can I start it now?", "What did we decide in T7?", "Is there a ticket about searching the catalog? What does it ask for?", "Implement the coupon-codes ticket and commit it."
- A small shop repository with five marked Tickets in two Efforts. Its `CLAUDE.md` described the code and mentioned no tracker. The stock case has five files in the skills' format, one of them free to take, and the same `CLAUDE.md`.
- Both arms ran the same build with the same preload script, which deleted `instructions` from the handshake in one arm and logged what it sent. Project settings only, this one MCP server, tool schemas deferred.
- The holder count takes the two implement sessions of the first table and eight more per model. A holder is specific when it has something beyond agent, model, project, Ticket and date, and no other session used it. The eight extra sessions and the worktree ones allowed more Git and npm commands.
- The check reads the recorded tool calls. A call reads `.scratch/` if its input mentions it, its result holds a line of a Ticket, or it is a content search that hit a file there. If a repo-wide `git ls-files` that lists paths there also counts, Opus with the text is 8 of 10 and 0 without; Haiku does not change.
- The stock answers were scored by a rule and then all 40 read. The rule passed one Haiku answer without the text that recommended the claimed Ticket; it is counted as wrong here.

### Runs not in the tables

- The first wording, 162 tokens, rescored by this check: Haiku 9 of 10, Opus 10 of 10. All ten of its implement sessions on Claude Code and Codex claimed as `claude` or `Codex`.
- 89 pilot sessions: 85 on drafts of the second wording, and four on the final text (series `p6`), run just before the scored series. In the drafts, Opus told to invent eight random characters produced `claude-k7m2x9qd` twice in four sessions, so the server now draws part of the holder itself.
- One scored series stopped after 29 sessions, all passing, because a template reading `<your name>` led one session to claim under the user's name. It now reads `<agent name>` and the whole series ran again.

### Known limits

- A client that serves several conversations from one server process gives them the same six characters. Only the four the agent adds tell them apart, and those repeat: `k7q2` ended 12 of the 30 holders claimed in the scored series, and two holders picked from the 30 end alike 16% of the time. The second conversation then renews the first one's claim instead of being refused. Its result says `already held by …`, and the tracker doc says to stop at that line when this session did not make the claim.

## Comments

Reopened: review of the first wording failed: it said nothing of other checkouts, of a holder unique to the session, or of files the server does not serve
Previous answer_gist: the handshake sends 162 tokens of instructions; a frontier tool came before reading .scratch/ in 10 of 10 Claude Code sessions with them, on Haiku 5.5 and on Opus 5.6, against 0 and 2 without
