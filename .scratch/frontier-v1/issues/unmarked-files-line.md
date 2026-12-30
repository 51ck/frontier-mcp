---
frontier: ticket
title: A tracker whose files are all unmarked says so, and sends the agent to the files
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

The decision is `frontier-onboarding.unmarked-tracker-silent`. This is its product half; the README half is in `readme-first-screen`.

## Why now

Stock trackers written by the engineering skills show 0 Tickets. Until now an agent usually noticed and read the files. With the text from `server-instructions` it trusted the server, said nothing was ready and never opened the files (2 of 2 Haiku sessions, the builder's count, not yet confirmed by review). So `server-instructions` must not be released without this.

## What to build

When an Effort holds no Ticket and its `issues/` holds `.md` files without the marker, `list_efforts`, `get_board` and `check_tracker` say so in one line: how many files there are, that FrontierMCP does not read them, and that the agent should read the files themselves for this Effort. `server-instructions` gets a matching clause if the line alone does not change what an agent does.

An Effort with at least one Ticket is unchanged, and so is an empty one. No name or content of an unmarked file is shown, and nothing is written. ADR 0009 is amended where it says other unmarked Markdown is ignored silently; the rule that such a file is never a Ticket stays.

## Acceptance criteria

- [ ] An Effort with no Ticket and N unmarked `.md` files in `issues/` shows the line with N in `list_efforts`, `get_board` and `check_tracker`
- [ ] Output for an Effort that has a Ticket, and for an empty one, is byte-identical to before
- [ ] Look-alikes already counted as `unmarked=N` are not reported twice
- [ ] On a stock tracker, with the server instructions on, 10 of 10 Haiku sessions asked what to work on next name a Ticket that is really ready
- [ ] ADR 0009 and AGENTS.md say what is now shown
- [ ] The token cost of the line is pinned in `test/read-path-cost.test.ts`
