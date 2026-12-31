---
frontier: ticket
title: Two tool descriptions tell an agent to send a write and its commit together
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Where a repository commits its tracker, an agent on Opus spends a request of its own on `git commit` after each write. A sentence in the tool descriptions saves it. The server runs no git, which is the maintainer's objection on `self-commit`; the counts are in the last comment there.

The measured wording, at the end of the description of each tool, word for word:

- `update_ticket`: "If you are going to commit the file and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <file>`: no output means it went in."
- `create_tickets`: "If you are going to commit the files and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <files>`: no output means they went in."

Measured with it, all tokens against the same build without it: 0.89 (0.83 to 0.97) on Opus 5.6, 1.02 (0.93 to 1.11) on Haiku 5.5. Nobody committed unasked in 60 sessions. The handshake text stays as it is.

The accepted cost: a refused write leaves the commit beside it without the Ticket's change. It happened once in 194 messages, and the agent wrote again and committed the file on its own.

## Acceptance criteria

- [ ] Both descriptions end with the measured wording, and a test pins it
- [ ] The schema costs are pinned, and AGENTS.md says why the sentence is there, what it saves and costs, and that its wording is measured
- [ ] The handshake text is unchanged to the byte
- [ ] Every description of a tool loaded at session start stays below the 4,096 characters at which Claude Code cuts it
