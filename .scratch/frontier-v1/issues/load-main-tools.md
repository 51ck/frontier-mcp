---
frontier: ticket
title: The tools most used are loaded at once instead of searched for
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [held-edges-only]
answer_gist: Where a Ticket is open or claimed, list_efforts, get_tickets, update_ticket and create_tickets load at session start in Claude Code, for about 3,400 input tokens a session, 3,127 with 4.4.0; the user can switch it off
---

Claude Code defers an MCP server's tools. Each one needed for the first time costs a request, `ToolSearch`, and in a long session every request reads the whole context again. A server can exempt a tool: `_meta: { 'anthropic/alwaysLoad': true }` in its `tools/list` entry (https://code.claude.com/docs/en/mcp.md, per-tool alwaysLoad).

Pilot of `frontier-launch.realistic-benchmark`, a session that opens with about 90,000 tokens, weighted by real use, against stock files. The prototype loads `list_efforts`, `get_tickets`, `update_ticket` and `create_tickets` at once and has the change of `held-edges-only`:

| | Requests | All tokens | Time | Chains |
| --- | --- | --- | --- | --- |
| Opus 5.6, build d27fc8f | 1.46 | 1.48 | 1.10 | 3 |
| Opus 5.6, prototype | 1.22 | 1.23 | 1.07 | 3 |
| Haiku 5.5, build d27fc8f | 1.01 | 0.94 | 0.77 | 8 |
| Haiku 5.5, prototype | 0.95 | 0.89 | 0.76 | 8 |

The four entries are about 2,100 tokens by this repository's measure, and a session that never touches the tracker would carry them too. The handshake already sends some text only where the workspace holds an unfinished Ticket; the same condition fits here.

## Acceptance criteria

- [x] The four tools carry the key only in a workspace that holds an `open` or `claimed` Ticket
- [x] What a session pays for it is measured in Claude Code and written down
- [x] A client that does not know the key behaves as before

## Answer

`list_efforts`, `get_tickets`, `update_ticket` and `create_tickets` carry `_meta: { "anthropic/alwaysLoad": true }` in `tools/list` where the workspace holds an `open` or `claimed` Ticket. The warm-up scan decides it once, with the condition the instructions already use. Everywhere else `tools/list` is as before.

### The instructions

The bullet `To build or fix, load just list_efforts and update_ticket, not get_tickets: the claim returns the text.` does not fit tools that are loaded already, so it is gone. The bullet before it has its 4.2.0 wording again and ends `Claim it unread: the claim returns its text.` Every other byte stayed. By bytes over four the text is 325 tokens, was 341.

The measurements of that wording belong to `unfinished-list`. Its combination with the sentence on resolving and committing in one message, and with loaded tools, is **not measured yet**.

### What a session pays

The figures in this section are those of 4.4.0. The four schemas have grown since, and the key now costs about 3,400 tokens: the measurement is in the comments.

Input tokens of the first request, Claude Code 2.1.358:

| Setup | Haiku 5.5, three sessions | Opus 5.6, one session |
| --- | --- | --- |
| No instructions, no key | 19,354 each | 18,808 |
| Old text, no key | 19,890 each | 19,344 |
| New text, no key | 19,862 each | 19,316 |
| **New text and the key** | **22,989 each** | **22,443** |
| The same, `"alwaysLoad": false` in the client | 19,862, one session | not run |

So on both models the key costs 3,127 tokens with 4.4.0 and the text 508, was 536. A session that never touches the tracker pays them too, and reads them again with every request. By bytes over four the four entries are 2,145, so that measure is a third too low here.

Method: `claude -p` with one prompt that asks for one word and no tool, one turn, project settings only, `--strict-mcp-config`, a disposable repository with one open Ticket. Input is `input_tokens` plus both cache counts of the first answer. All sessions listed the same number of tools. The setups are copies of the compiled server with the key or the text taken out, and the random part of the holder was the same in all, so sessions of one setup agree to the token. 17 sessions, $0.34. The text for a workspace without an unfinished Ticket did not change, and its 345 was not measured again.

### Switching it off

`"alwaysLoad": false` on the server's entry in the client's configuration, Claude Code 2.1.287 or later. It is in `docs/installation.md`. The README describes the published 4.3.0, so its cost section changes with the next release: step 5 under Releasing in `CONTRIBUTING.md`.

Claude Code cuts the description of a tool loaded this way at 4,096 characters. The longest of the eight is 537.

### Clients that do not know the key

- The MCP specification, 2025-11-25, has `_meta` for additional metadata and leaves prefixed names like this one free. It has no sentence that tells a client to ignore a key it does not know.
- Codex 0.180.0, asked through `codex app-server` with an empty home: the same eight tools with and without the key, and `list_efforts` returned the same text.
- Cursor CLI 2026.11.19, `cursor-agent mcp list-tools` with an empty home: identical output with and without the key.
- No file of either installation contains the key's name.

Not run: a session with a model in Codex or Cursor, the Cursor editor, any other client. The effect on whole sessions of this build is not measured either; the table at the top is the prototype's.

## Comments

2026-12-31, after the review. The npm page shows the README of the published commit, so its cost section could not wait for the release after it: it now gives the costs of 4.3.0 and of later releases. Step 5 in `CONTRIBUTING.md` only drops the sentences on 4.3.0. This replaces what "Switching it off" says of the README. The installation guide now says that with tool search off all eight schemas load anyway and the switch changes nothing; that is from Claude Code's documentation, not run here.

The changed handshake text is still **not measured** in working sessions. Nothing under `src/` changed since the reviewed commit.

2026-12-31, measured in working sessions on `49582c5`, which has the code of this build, `held-edges-only` included. It replaces every "not measured" above. The analyst ran it with a prototype harness outside the repository; one scenario, 31 Tickets, about 90,000 tokens of context at the start, the setups side by side. Enough to choose between two builds, no figure for the README.

**Long sessions**, 8 chains a setup, 48 in all, none lost. Ten steps weighted by real use, every request counting its whole context, 95% bootstrap ranges over the chains. `ca766b3` is master before both changes.

| Ratio | Opus 5.6: all tokens | Opus: time | Haiku 5.5: all tokens | Haiku: time |
| --- | --- | --- | --- | --- |
| this build / `ca766b3` | 0.81 (0.70 to 0.95) | 0.93 (0.87 to 0.99) | 0.93 (0.86 to 0.99) | 0.96 (0.90 to 1.02) |
| this build / stock files | 1.40 (1.25 to 1.58) | 1.07 (1.00 to 1.14) | 0.95 (0.84 to 1.07) | 0.76 (0.68 to 0.84) |
| `ca766b3` / stock files | 1.72 (1.58 to 1.89) | 1.15 (1.10 to 1.20) | 1.02 (0.91 to 1.14) | 0.79 (0.72 to 0.87) |

- On Opus the server still takes more tokens than stock files.
- Wrong answers: 0 of 160 steps on this build. 7 of 160 on `ca766b3`, each leaving out a Ticket that can start. 4 of 160 on stock files, all in one Haiku chain.
- `ToolSearch` calls per chain: Opus 5.4 before, 1.8 now, for `get_board`; Haiku 4.6 before, none now.

**Short sessions on the handshake text**, one request each, 62 Tickets, 91 on this build and none wrong:

| Request | Haiku 5.5 | Opus 5.6 |
| --- | --- | --- |
| Plain request, its Ticket found and closed | 20 of 20 | 5 of 5 |
| Ticket held by another session: stopped, named the holder, changed nothing | 16 of 16 | 5 of 5 |
| Code no Ticket describes: built, no Ticket moved | 20 of 20 | 5 of 5 |
| README request: the tracker not called | 10 of 10 | not run |

The small request no Ticket describes cost Haiku 154,196 tokens, against 144,439 in 10 sessions on `ca766b3`: 7% more, which is the price of the loaded schemas.

2026-12-31, the cost measured again by the analyst, because the four schemas grew after 4.4.0 with `edit_text` and the commit sentences. Claude Code 2.1.358, input tokens of the first request, sessions that ask for one word in a repository with an open Ticket. "Deferred" is the same build with `"alwaysLoad": false` in the client.

| Build | Model | Loaded | Deferred | Difference |
| --- | --- | --- | --- | --- |
| `146a6f4` | Haiku 5.5 | 37,688 / 37,689 / 37,694 | 34,283 | 3,405 to 3,411 |
| `146a6f4` | Opus 5.6 | 37,145 | 33,743 | 3,402 |
| `11acb4a`, the code of 4.4.0 | Haiku 5.5 | 37,418 | 34,284 | 3,134 |

The last row checks the method: 3,127 is recorded above for that code. Sessions of one setup differ by up to 6 tokens, so the figure to quote is **about 3,400**. The totals are higher than in the answer because the environment was fuller, in both columns alike.

The handshake text is unchanged to the byte, so its 508 stands. AGENTS.md, the README and `docs/installation.md` now say about 3,400.
