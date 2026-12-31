---
frontier: ticket
title: Two tool descriptions tell an agent to send a write and its commit together
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "The descriptions of update_ticket and create_tickets end with the measured sentence: send the write and its git commit in one message. 49 tokens more in each entry; the handshake is unchanged"
---

Where a repository commits its tracker, an agent on Opus spends a request of its own on `git commit` after each write. A sentence in the tool descriptions saves it. The server runs no git, which is the maintainer's objection on `self-commit`; the counts are in the last comment there.

The measured wording, at the end of the description of each tool, word for word:

- `update_ticket`: "If you are going to commit the file and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <file>`: no output means it went in."
- `create_tickets`: "If you are going to commit the files and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <files>`: no output means they went in."

Measured with it, all tokens against the same build without it: 0.89 (0.83 to 0.97) on Opus 5.6, 1.02 (0.93 to 1.11) on Haiku 5.5. Nobody committed unasked in 60 sessions. The handshake text stays as it is.

The accepted cost: a refused write leaves the commit beside it without the Ticket's change. It happened once in 194 messages, and the agent wrote again and committed the file on its own.

## Acceptance criteria

- [x] Both descriptions end with the measured wording, and a test pins it
- [x] The schema costs are pinned, and AGENTS.md says why the sentence is there, what it saves and costs, and that its wording is measured
- [x] The handshake text is unchanged to the byte
- [x] Every description of a tool loaded at session start stays below the 4,096 characters at which Claude Code cuts it

## Answer

Both sentences are in word for word and pinned in `test/read-path-cost.test.ts`. By bytes over four, `update_ticket` went from 1,331 to 1,380, `create_tickets` from 540 to 589, and the four tools loaded at session start from 2,258 to 2,356. The longest description is 752 characters.

The handshake text was compared before and after, with and without an unfinished Ticket: the same bytes, the random part of the holder aside.

Not measured: what Claude Code pays for the four schemas now. The 3,127 tokens in AGENTS.md, and the "about 3,100" in the README and `docs/installation.md`, are from before `edit_text` and this.
