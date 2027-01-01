---
frontier: ticket
title: Two tool descriptions tell an agent to send a write and its commit together
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: 'The descriptions of update_ticket and create_tickets end with a sentence: send the write and its git commit in one message. 49 tokens more in each entry; the handshake is unchanged; the ending is "what it lists was left out"'
---

Where a repository commits its tracker, an agent on Opus spends a request of its own on `git commit` after each write. A sentence in the tool descriptions saves it. The server runs no git, which is the maintainer's objection on `self-commit`; the counts are in the last comment there.

The wording, at the end of the description of each tool, word for word:

- `update_ticket`: "If you are going to commit the file and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <file>`: what it lists was left out."
- `create_tickets`: "If you are going to commit the files and your calls run in order, send `git commit` in the same message, after this call, and end it with `git status --short <files>`: what it lists was left out."

The counts here and below belong to an older ending, "no output means it went in" and "no output means they went in". Those on the present one are in the answer. An empty output does not say that the write was accepted, which the tool result beside it tells, nor that git tracks the file.

Measured with the older ending, all tokens against the same build without it: 0.89 (0.83 to 0.97) on Opus 5.6, 1.02 (0.93 to 1.11) on Haiku 5.5. Nobody committed unasked in 60 sessions. The handshake text stays as it is.

The accepted cost: a refused write leaves the commit beside it without the Ticket's change. It happened once in 194 messages, and the agent wrote again and committed the file on its own.

## Acceptance criteria

- [x] Both descriptions end with the measured wording, and a test pins it
- [x] The schema costs are pinned, and AGENTS.md says why the sentence is there, what it saves and costs, and that its wording is measured
- [x] The handshake text is unchanged to the byte
- [x] Every description of a tool loaded at session start stays below the 4,096 characters at which Claude Code cuts it
- [x] The analyst's counts on the new ending are in before the merge, and AGENTS.md and this Ticket say which figures belong to which ending

## Answer

Both descriptions end with "what it lists was left out", pinned word for word in `test/read-path-cost.test.ts`. By bytes over four, `update_ticket` went from 1,331 to 1,380, `create_tickets` from 540 to 589, and the four tools loaded at session start from 2,258 to 2,355. The longest description is 752 characters. The handshake text is unchanged.

The analyst's counts, 38 sessions in Claude Code 2.1.358 on 2026-12-31, eight of them with the older ending for comparison:

- **A refused write**, refused by a proxy with one of the server's own messages: 20 refusals, 12 on Opus 5.6 and 8 on Haiku 5.5. In all 20 the agent noticed, read again, wrote again and committed the file. 13 came beside a commit in the same message, 12 on Opus and 1 on Haiku. Those commits held the tracker file alone. A commit with code beside a refused close was seen once, earlier the same day.
- **The older ending beside the present one**, four writes a session:

| | Opus 5.6, 5 sessions each | Haiku 5.5, 3 sessions each |
| --- | --- | --- |
| Write and commit in one message, older ending | 20 of 20 | 0 of 12 |
| The same, present ending | 20 of 20 | 2 of 12 |
| Requests a session, older ending | 12.8 | 16.0 |
| The same, present ending | 13.0 | 15.3 |

No session ran a command after its last commit, and none left anything uncommitted.
- **Commits nobody asked for**, present ending: 0 of 24 steps in 12 sessions, half without a commit rule and half under "commit only when I ask you to".

The token comparison, 0.89 on Opus and 1.02 on Haiku, was measured with the older ending and not repeated.

Not measured: what Claude Code pays for the four schemas now. The 3,127 tokens in AGENTS.md, and the "about 3,100" in the README and `docs/installation.md`, are from before `edit_text` and this.

## Comments

Reopened: The review of 0395a0f found the end of both sentences false. "no output means it went in" does not hold after a refused write, where the file has no change and git status --short prints nothing, nor for a file git ignores.
Previous answer_gist: The descriptions of update_ticket and create_tickets end with the measured sentence: send the write and its git commit in one message. 49 tokens more in each entry; the handshake is unchanged
Previous answer:

> Both sentences are in word for word and pinned in `test/read-path-cost.test.ts`. By bytes over four, `update_ticket` went from 1,331 to 1,380, `create_tickets` from 540 to 589, and the four tools loaded at session start from 2,258 to 2,356. The longest description is 752 characters.
>
> The handshake text was compared before and after, with and without an unfinished Ticket: the same bytes, the random part of the holder aside.
>
> Not measured: what Claude Code pays for the four schemas now. The 3,127 tokens in AGENTS.md, and the "about 3,100" in the README and `docs/installation.md`, are from before `edit_text` and this.

Both sentences now end "what it lists was left out", which claims nothing about an empty output. The first ticked criterion says "measured wording": that holds for the text before the colon alone until the counts on the new ending are in.

The four tools loaded at session start are 2,355 tokens by bytes over four, 2,356 with the older ending; the two entries keep their pins, 1,380 and 589.

2026-12-31: what Claude Code pays for the four schemas with this sentence and `edit_text` is measured now, about 3,400 input tokens in the first request. The measurement is a comment on `load-main-tools`. It replaces "Not measured" in the answer.
