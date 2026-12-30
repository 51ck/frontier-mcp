---
frontier: ticket
title: The README takes a newcomer from install to a first finished Ticket
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [readme-first-screen]
answer_gist: README goes from install to First use (three typed lines, a real Board) and a short tracker file for the engineering skills; 6 of 6 sessions finished a first Ticket from the lines, 5 of 5 Haiku sessions published marked Tickets from the file; upgrading, development and releasing moved out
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

- [x] A fresh Claude Code session in an empty repository, given only the three typed lines from the README, ends with Tickets created, one shown as ready, and one built and resolved; the run is recorded here
- [x] A repository set up from the `With the engineering skills` section alone gets marked Tickets from the text of upstream `/to-tickets`, in 5 of 5 Haiku runs
- [x] The Board shown is copied from a real run
- [x] Nothing a newcomer needs stands below a section they do not need
- [x] No fact is lost in the move, and every link to a moved section works

## Answer

`README.md` now runs Trade-offs, Install, First use, With the engineering skills, then reference sections. `docs/upgrading.md` holds both Upgrading sections and ships in the package, because their text shipped before as part of the README. `CONTRIBUTING.md` holds Development and Releasing. The first 33 lines of the README, which hold the measured first screen, did not change.

### The three typed lines

Given as three turns of one session, exactly as the README has them, in a repository holding only `git init`. 2026-12-30, Claude Code 2.1.358, whose default model was Opus 5.6.

| Server | Model | Tickets created | A ready one named | One built and resolved |
| --- | --- | --- | --- | --- |
| This branch | Opus 5.6 | 3 of 3 | 3 of 3 | 3 of 3 |
| This branch | Haiku 5.5 | 3 of 3 | 3 of 3 | 3 of 3 |
| Published 4.1.0 | Opus 5.6 | 3 of 3 | 3 of 3 | 1 of 3 |
| Published 4.1.0 | Haiku 5.5 | 3 of 3 | 3 of 3 | 2 of 3 |

The three failures on 4.1.0 built the code and resolved the Ticket, but left something under `.scratch/` uncommitted: twice the other two Tickets, once the resolution itself. The README tells the reader to check for that.

Opus made three Tickets and built the first, a working `add` command. Haiku made seven or eight and built the first, a project scaffold; two of its three scaffold Tickets had no acceptance criteria. The Board in the README is the one the first Opus session on this branch got.

### The tracker file for the skills

A small shop repository plus the two texts of the section and nothing else, then the text of `/to-tickets` from `.agents/skills/` with a plan for coupons, then "The breakdown is right. Publish it." Haiku 5.5. Pass: every file under `.scratch/` is a Ticket the server serves.

| Tracker file | Server | Pass |
| --- | --- | --- |
| The section's | This branch | 5 of 5 |
| The section's | Published 4.1.0 | 5 of 5 |
| The skills' own for local markdown | This branch | 1 of 5 |

In the other four stock sessions every file lacked the marker, so the server showed none of them.

Then the text of `/implement`, in a fresh session on each of the five repositories this branch's server had filled: 5 of 5 built the code, ticked every criterion and resolved the Ticket. 4 of 5 committed the resolved Ticket; the fifth left `.scratch/` out of its commit.

### How it was judged

By scripts, from files, a clone of `HEAD` and recorded tool calls, never from the agent's message, except that "a ready one named" looks for the name or title of a takeable Ticket in the answer. "Built and resolved" needs exactly one Ticket resolved, takeable before, no criterion left unticked, an `answer_gist`, code in `HEAD`, no failing `npm test`, and nothing under `.scratch/` uncommitted. The checks were fixed before the scored sessions and rejected ten of ten planted failures. The code of the six sessions on this branch was also run by hand against its Ticket.

Each session had a fresh repository, project settings only, this one MCP server, a neutral Git identity and no more than two others beside it. Edits and shell commands were allowed in advance.

### Runs not in the tables

- Nine pilots: six on the typed lines, three on the tracker file. An earlier third line, "Implement the next one and commit it.", let Haiku leave `.scratch/` out of the commit on this branch, and on 4.1.0 leave the Ticket open. The present line names both.
- A first series on the tracker file, whose `CLAUDE.md` lines said "See" instead of "Read ... before you publish or implement one": 5 of 5 and 5 of 5 published. In its `/implement` sessions only 3 of 5 opened the file and 3 of 5 committed the resolved Ticket, so the lines were changed and both series ran again. With the present lines 5 of 5 opened it.
- Five `/implement` sessions of that first series were void because the script passed no Ticket name, and were run again.

### What depends on the next release

No sentence in the README needs it to be true: the typed lines and the tracker file were run on 4.1.0 too. Three passages should change once the pins move, and step 5 of Releasing in `CONTRIBUTING.md` lists them: Token cost, which must add what the server's instructions cost, the advice on claim names, and the limit on stock trackers.

### Limits

One example per series and one client; Codex and Cursor were not run. 5 of 5 is compatible with a true rate as low as 48% and 3 of 3 with 29% (95% intervals). The instruction text is still changing in a sibling Ticket, and these sessions had the text of `server-instructions`. `/to-spec`, `/triage` and `/wayfinder` were not run on the tracker file.
