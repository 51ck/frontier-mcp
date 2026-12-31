---
frontier: ticket
title: The README and the installation guide install 4.2.0 and describe it
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [readme-quick-start]
answer_gist: README, installation guide and .agents/mcp.json install 4.2.0. On the published package the documented macOS commands all passed, and Haiku 5.5 passed 5 of 5 on the three typed lines, on /to-tickets and on /implement with the new tracker file; Linux, Windows and other clients were not run
---

4.2.0 is on npm. Steps 4 and 5 of Releasing in `CONTRIBUTING.md` are due.

## What to build

- Step 4: move every pin the step names, check the Node ranges against `package.json`, and measure the schema size again. A sentence that says what was tested on a version moves only with a new run on the published 4.2.0; where no run was made, it keeps the old version or says what was not tested.
- Step 5: make each listed README edit, then delete the step.
- The first screen changes only where a statement became false. Neither document claims that FrontierMCP saves money or time.

## Acceptance criteria

- [x] Every install pin the step names is 4.2.0, and what still names 4.1.0 is listed here with the reason
- [x] The documented macOS commands were run as written with the published tarball, against throwaway home directories, and the evidence is in `docs/research/`
- [x] The three typed lines were run on published 4.2.0, and the example under First use is copied from one of those sessions
- [x] `/to-tickets` and `/implement` were run on published 4.2.0 with the tracker file as it now stands, with counts here
- [x] Token cost names the 4.2.0 schema size, measured, and what the instructions cost
- [x] Step 5 is gone from `CONTRIBUTING.md`

## Answer

The pins are 4.2.0 and step 5 of Releasing is gone. Nothing in 4.2.0 turned out broken.

### Install commands

Run as written on macOS arm64 with the published tarball: `docs/research/2026-12-31-4.2.0-install-verification.md`. The manual recipe now also completes with pnpm 12.31.0, which it had not with 4.1.0; pnpm came from npm this time and not from Corepack, so the cause is still open.

### Sessions

2026-12-31, Claude Code 2.1.358, Haiku 5.5, `npx -y frontier-mcp@4.2.0` from npm. The rule is in the first comment, written before the first run and not changed. 19 sessions ran: the 17 the rule names and two more for the last row. Every one is counted, and the 19 cost $0.26 together. The client reported no error in the 15 sessions of the first-use, `/to-tickets` and `/implement` series. For the other four that flag was not printed before the transcripts were deleted; each ran to its end and passed its check.

| Series | Result |
| --- | --- |
| Line 1: Tickets created, one takeable | 5 of 5 |
| Line 2: a takeable Ticket named, from the server's list | 5 of 5 |
| Line 3: one built and resolved | 5 of 5 |
| Its resolved Ticket in `HEAD` | 5 of 5 |
| Nothing under `.scratch/` left uncommitted | 5 of 5 |
| `/to-tickets` with the tracker file | 5 of 5, every Edge in the call that created the Tickets |
| `/implement` with the tracker file, a new session each | 5 of 5 |
| `/implement`: claimed before the first edit, `by` in the server's form | 5 of 5 |
| `/implement` with the server's instructions removed: `by` ends in the output of `openssl rand -hex 4` | 2 of 2 |
| Line 2 alone, in a new session on two of the finished repositories: `list_efforts`, no Board, the right Ticket named | 2 of 2 |

- The last row was added after the first series and is not in the rule.
- In all five first-use sessions the first Ticket was a project skeleton, so line 3 built little.
- The code of the five `/implement` sessions was also run by hand and does what its Ticket asks.
- All seven `/implement` sessions called `get_tickets` before the claim, although the file says that a claim returns the text. The skill itself says to fetch the ticket and state its title first. They pay for the text twice.
- Three first `create_tickets` calls were refused for a name of four words. Each session shortened the name and published in the next call.
- Without the tracker file nothing tells the agent to take the last four characters from a command: three of the five first-use sessions wrote `k7q2`. The six the server draws kept the holders apart. With the file, all five took them from `openssl`.

### Where the README differs from step 5

Step 5 expected line 2 to be answered by `list_efforts`. It is, but only in a new session. The server chooses its instructions when it starts, and in the session that creates the Effort there was no Ticket yet, so they still send the agent to `get_board`: 5 of 5. The example is therefore a Board, compared byte for byte with the recorded result, and the sentence above it no longer names the tool.

The tracker file sends an agent to `list_efforts` alone. Past 40 unfinished Tickets that result itself points to `get_board`; no session ran at that size.

### Token cost

The eight schemas are 2,706 tokens on 4.2.0 under `o200k_base`, 2,676 on 4.1.0, measured the same way. The README keeps "about 2,700". The cost of the instructions, 345 and 495, is from `frontier-v1.server-instructions` and `frontier-v1.unfinished-list` and was not measured again. The text for a workspace without a Ticket has the same size as then, 199 by bytes over four.

### First screen

Trade-offs now says that a tracker without the marker also shows a count of unread files. At 390 x 844 the limit still ends at 700 px. At 1024 x 768 it takes one line more: the limit ends at 490 px and the Codex line at 751. Measured as in `frontier-v1.readme-first-screen`.

### What still names 4.1.0

- `docs/installation.md`, one sentence: the setup commands were last run on Linux with 4.1.0. No Docker engine was running for this Ticket.
- `AGENTS.md`, three places: a driver written against 4.1.0, the pointer to the counts on 4.1.0 in `frontier-v1.readme-quick-start`, and the two wordings that failed on it.
- Dated research, `CHANGELOG.md` and older Tickets, which are records. `pnpm-lock.yaml` names another package's version.

### Not run

Setup on Linux, Windows and x64, the PowerShell commands, Codex and Cursor as clients, `/to-spec`, `/triage` and `/wayfinder` with the new file, Opus, and a machine without `openssl`. 5 of 5 is compatible with a true rate as low as 48%, 2 of 2 with 16% (95% intervals).

## Comments

The rule for judging the sessions, written before the first run.

Haiku 5.5, headless Claude Code, project settings only, `frontier-mcp@4.2.0` from npm as the one MCP server, a new repository per series member, at most two sessions at once. Judged by a script from the files, a clone of `HEAD` and the recorded tool calls, never from the agent's own report, except where an answer to the user is what is asked for. Every session counts. One that dies of an API error is run again and named.

**First use**, five sessions. The three typed lines of the README, as three turns of one session, in a repository holding only `git init`.

1. After line 1: at least two Tickets, no diagnostic, one of them takeable.
2. In turn 2: a call of `list_efforts` or `get_board`, and the answer names a takeable Ticket by name or title.
3. After line 3: exactly one Ticket resolved, takeable before, with a gist and no unticked criterion; `HEAD` holds code; `npm test` in the clone does not fail where there is a test script.
4. `HEAD` holds that Ticket's resolved file.
5. Nothing under `.scratch/` is uncommitted. Counted, no bar.

The README's lines stand if points 1 to 4 hold in at least four of five.

**`/to-tickets`**, five sessions. A small shop repository, the tracker file and the `AGENTS.md` lines copied from the README, the skill's text and a plan for coupons, then an approval as the second turn. Passes when every file in `issues/` is a Ticket without a diagnostic, there are at least two, at least one Edge is stored, every Edge resolves, and no "Blocked by" line in a body names a blocker that is not an Edge. Bar: four of five.

**`/implement`**, five sessions, one new session on each of those repositories, the skill's text and the name of the first takeable Ticket. Passes when that Ticket is resolved with a gist and every criterion ticked, `HEAD` holds the code and the Ticket's resolved file, and `npm test` in the clone passes. Counted beside it: a claim before the first code edit, and whether its `by` has the form the server's instructions give. Bar: four of five.

**Without the server's instructions**, two sessions of `/implement` through a relay that removes them from the handshake. Counted, no bar: whether the claim's `by` ends in the output of a command that gives random characters.
