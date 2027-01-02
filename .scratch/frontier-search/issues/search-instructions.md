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

- [ ] Sessions of the build as it is show whether agents find the search without a word in the instructions, for a duplicate check, a Ticket that mentions a path, and a decision asked for by topic
- [ ] If they do not, a wording that names the search is counted against it in the same sessions, and the small request with no Ticket is not made dearer beyond what those sessions show
- [ ] The ceiling in `test/read-path-cost.test.ts` holds, or its change is stated with what it costs a session
- [ ] AGENTS.md records the wording and the counts
