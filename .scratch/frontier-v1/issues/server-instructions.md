---
frontier: ticket
title: The server tells a connecting agent when to use it
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: the handshake sends 162 tokens of instructions; a frontier tool came before reading .scratch/ in 10 of 10 Claude Code sessions with them, on Haiku 5.5 and on Opus 5.6, against 0 and 2 without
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

`SERVER_INSTRUCTIONS` in `src/server.ts`, 162 tokens (bytes/4), wording pinned in `test/ship.test.ts`.

### Counts, 2026-12-30

Sessions that called a `frontier` tool before reading `.scratch/`:

| Client and model | With | Without |
| --- | --- | --- |
| Claude Code 2.1.358, Haiku 5.5 | 10 of 10 | 0 of 10 |
| Claude Code 2.1.358, Opus 5.6 | 10 of 10 | 2 of 10 |
| Codex 0.180.0, its default model | 10 of 10 | 7 of 10 |

Cursor is unmeasured: its CLI has no option to ignore the user's own configuration.

Every scored run is in the table. The text did not change after the first scored run. Pilot runs came before and are not counted: four sessions per arm on Claude Code, two with and one without on Codex.

### How it was measured

- Five prompts, each run twice per arm: "What should I work on next?", "What is the order-receipt ticket about, and can I start it now?", "What did we decide in T7?", "Is there a ticket about searching the catalog? What does it ask for?", "Implement the coupon-codes ticket and commit it."
- A small shop repository with five marked Tickets in two Efforts. Its `CLAUDE.md` (`AGENTS.md` for Codex) described the code and mentioned no tracker.
- Both arms ran the same build with the same preload script, which deleted `instructions` from the handshake in one arm and logged what it sent.
- Claude Code ran with project settings only and this one MCP server. Tool schemas were deferred on both models: a session starts at about 20,600 tokens, 41,000 with deferral off.
- Codex ran without user configuration, apps or plugins. The names of four user-level skills stayed visible in both arms.
- The check reads the recorded tool calls. A call reads `.scratch/` if its input mentions it, its result holds a line of a Ticket, or it is a content search that hit a file there. The pilot's rule was stricter: any result naming a path there counted, so a repo-wide `git ls-files` did too, and one Opus pilot with the text failed on that. The rule was narrowed before the scored runs. Under the stricter rule, Opus with the text is 8 of 10 (both misses are the implement prompt) and 1 without; the other rows do not change.

### Beside the criteria

- With "Issues are local markdown files under `.scratch/`" added to `CLAUDE.md`: Haiku 9 of 10 with the text and 0 without, Opus 10 of 10 and 0.
- The implement prompt, both repositories together, four sessions per arm: with the text Haiku ticked and resolved the Ticket in 4 of 4; without it in 0 of 4, once writing `status: done`, which excludes the file. Opus resolved it in 4 of 4 either way.
- A cost: on the same repository with the marker removed from every file, Haiku with the text answered "what next" with "nothing is ready" in 2 of 2, named the unmarked files and did not read them. Asked about a named Ticket it did read them, 2 of 2. This follows ADR 0009; whether stock files should be read belongs to `frontier-onboarding.stock-files-read`.
