---
frontier: ticket
title: The server tells a connecting agent when to use it
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 3.

## What to build

The server sends MCP `instructions` in its handshake. Today it sends none. Claude Code defers tool schemas by default and loads only tool names and server instructions at session start, so an agent has nothing that ties a question about Tickets to these tools. The onboarding Spec records an agent that ignored a configured server and grepped the files.

The text says, in this order: use these tools instead of reading `.scratch/` when asked about a Ticket, a Ticket id, or what to work on next; the first call for each of those; claim before work; tick and resolve when the work is done. In two of three Haiku 5.5 runs with the shipped tracker doc the agent built the code and left its Ticket untouched, so the last line matters.

It is paid in every session, so it stays short. No ninth tool, and `frontier://tracker-doc` stays.

## Acceptance criteria

- [ ] A connecting client receives the instructions, pinned through the test harness
- [ ] The text is at most 200 tokens, and its cost is pinned in `test/read-path-cost.test.ts`
- [ ] In 10 fresh Claude Code sessions on a repository with marked Tickets and no mention of FrontierMCP in its instructions or the prompt, at least 9 call a `frontier` tool before reading `.scratch/`; the count is recorded here
- [ ] The same 10 sessions without the instructions are recorded beside it
- [ ] Codex and Cursor are measured the same way or stated as unmeasured
