---
frontier: ticket
title: The README takes a newcomer from install to a first finished Ticket
kind: build
status: open
triage: ready-for-agent
blocked_by: [readme-first-screen]
---

Found by reading the README at `2fa0aca` as someone who has just installed the server.

## What is missing

- **What to say to the agent.** `First use in a repository` lists `list_efforts`, `get_board` and `get_tickets`. A person does not call tools. After installing, they do not know what to type.
- **What it looks like.** No answer, Board or Ticket is shown anywhere, so nobody can tell from the page what they would get.
- **How the engineering skills find the tracker.** Neither the README nor `docs/installation.md` mentions the repository's `docs/agents/issue-tracker.md` or `CLAUDE.md`. Users of those skills are the audience, and without that file the skills keep writing stock files, which the server does not show.
- **Where the newcomer's part ends.** Upgrading from 1.x and 2.x, Development and Releasing take a large part of the page. npm shows the same page.

## What to build

1. A short `First use` in the reader's words: three things to type to the agent (break this work into Tickets; what can I work on next; implement the next one), with one real Board from a real run under the second.
2. A `With the engineering skills` section: the exact short text to put in `docs/agents/issue-tracker.md`, and the `CLAUDE.md` or `AGENTS.md` line that points to it. The text names the server and the resource `frontier://tracker-doc` and carries the completion paragraph. It is not a copy of the 8,000-token tracker doc: T39 found that a copy with no update path is worse than none, and in 100 agent sessions with the server instructions on, only 3 opened the doc at all.
3. Upgrading moves to `docs/upgrading.md`, Releasing and Development to a contributor page, each with a one-line link. AGENTS.md's pointers follow them.

The Token cost section stays as it is until `frontier-launch.server-vs-paragraph` is decided.

## Acceptance criteria

- [ ] A fresh Claude Code session in an empty repository, given only the three typed lines from the README, ends with Tickets created, one shown as ready, and one built and resolved; the run is recorded here
- [ ] A repository set up from the `With the engineering skills` section alone gets marked Tickets from the text of upstream `/to-tickets`, in 5 of 5 Haiku runs
- [ ] The Board shown is copied from a real run
- [ ] Nothing a newcomer needs stands below a section they do not need
- [ ] No fact is lost in the move, and every link to a moved section works
