---
frontier: ticket
title: The README takes a newcomer from install to a first finished Ticket
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [readme-first-screen]
answer_gist: "README goes from install to First use (three typed lines, a real Board) and a short tracker file for the engineering skills. Sessions that built and resolved a first Ticket from the lines: 13 of 13 on published 4.1.0, 6 of 6 on this branch; with everything in .scratch/ committed too: 10 of 13 and 4 of 6. The tracker file, on 4.1.0 with Haiku: 10 of 10 published marked Tickets with their Edges. Upgrading, development and releasing moved out"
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

The first build failed its review. Its first typed line did not name FrontierMCP, and on 4.1.0, the version the README installs, one of the reviewer's two Haiku sessions listed the Tickets in the chat and created none. The line now ends its instruction with "create them with FrontierMCP", and the README says what to answer if the agent only lists them. All counts below are for the present wording unless they say otherwise.

### The three typed lines

Given as three turns of one session, exactly as the README has them, in a repository holding only `git init`. 2026-12-30, Claude Code 2.1.358, whose default model was Opus 5.6.

| Server | Model | Line 1: Tickets created before line 2 | Line 2: a ready one named, from a Board | Line 3: one built and resolved | Its Ticket committed | All of `.scratch/` committed |
| --- | --- | --- | --- | --- | --- | --- |
| Published 4.1.0 | Haiku 5.5 | 10 of 10 | 9 of 10 | 10 of 10 | 10 of 10 | 8 of 10 |
| Published 4.1.0 | Opus 5.6 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 | 2 of 3 |
| This branch | Haiku 5.5 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| This branch | Opus 5.6 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 | 1 of 3 |

The one miss on line 2 named the right Ticket from the conversation, without reading a Board. The five sessions that did not commit everything each left the other, unbuilt Tickets untracked; the README tells the reader to check for that.

The follow-up "Create them with FrontierMCP.", given after a list that was only in the chat: 3 of 3 Haiku sessions on 4.1.0 created the Tickets.

The Board in the README is the one an Opus session on 4.1.0 got, compared byte for byte with the recorded tool result.

### The tracker file for the skills

A small shop repository plus the texts of the section, pointed to from `AGENTS.md`, and nothing else, then the text of the skill from `.agents/skills/`. Published 4.1.0, Haiku 5.5.

- `/to-tickets` with a plan for coupons, then an approval of the breakdown: 10 of 10 sessions ended with every file a Ticket the server serves and with its Edges set. Seven passed `blocked_by` to `create_tickets`. Three left it out, noticed, and set the Edges with `update_ticket` before they finished.
- `/implement`, in a fresh session on five of those repositories: 5 of 5 opened the file, built the code, ticked every criterion and resolved the Ticket, each under a different claim name. 4 of 5 committed the resolved Ticket; the fifth left `.scratch/` out of its commit.
- `/to-spec`: 2 of 3 wrote the Spec with no label and no status. The third, run by the reviewer, wrote `status: draft` although the file rules a status out. The wording was not changed for it; `frontier-v1.spec-no-label` carries the clause to the served doc.

These series ran before the claim line got its fallback for a system without `openssl`, taken from the served doc. With that sentence in the file, as a sanity check: `/to-tickets` 3 of 3 with every Edge in the `create_tickets` call, and `/implement` 2 of 2 resolved and committed their Ticket under a name from `openssl`. No session has run where `openssl` is missing, so the fallback itself is untested.

The skills' own file for local markdown was run in the first round only, on this branch: 1 of 5 sessions got Tickets the server shows. In the other four every file lacked the marker.

### How it was judged

By scripts, from files, a clone of `HEAD` and recorded tool calls, never from the agent's message, except that "a ready one named" looks for the name or title of a takeable Ticket in the answer. "Built and resolved" needs exactly one Ticket resolved, takeable before, no criterion left unticked, an `answer_gist`, code in `HEAD` and no failing `npm test`. The checks were fixed before the first round and rejected ten of ten planted failures. In this round they were only split, so that each line has its own count. The code of the three Opus sessions on 4.1.0 was also run by hand.

Each session had a fresh repository, project settings only, this one MCP server, a neutral Git identity and no more than three others beside it. No parent directory held a `CLAUDE.md` or `AGENTS.md`. Edits and shell commands were allowed in advance.

### Superseded runs

- First round, first line without FrontierMCP in it. All of line 3 with everything committed: this branch 6 of 6, 4.1.0 3 of 6. Line 1 worked in all twelve of those sessions and failed in one of the reviewer's two.
- First round, earlier tracker file, `/to-tickets`: 5 of 5 on each build.
- This round, a tracker file that said only to put blockers in `blocked_by`: 4 of 5. The fifth session wrote them as "Blocked by" lines in the bodies, which block nothing, and told the user the Tickets were blocked. The file now says that such a line blocks nothing. Its clause on specs said "no label or status" but named only the label to leave out, and one of two `/to-spec` sessions wrote `status: draft`. The clause now says to write neither.
- Nine pilots, one series with other `CLAUDE.md` lines and five void `/implement` sessions, whose script passed no Ticket name, all in the first round.

### What depends on the next release

No sentence in the README needs it to be true: the typed lines and the tracker file were run on 4.1.0. Three passages should change once the pins move, and step 5 of Releasing in `CONTRIBUTING.md` lists them: Token cost, which must add what the server's instructions cost, the advice on claim names, and the limit on stock trackers.

### Limits

One example per series and one client. 10 of 10 is compatible with a true rate as low as 69%, 5 of 5 with 48%, 3 of 3 with 29% and 2 of 3 with 9% (95% intervals). Codex and Cursor were not run: that Codex reads `AGENTS.md` and not `CLAUDE.md` is from its documentation, and Cursor's was not reachable. The present tracker file was not run on this branch's server. `/triage` and `/wayfinder` were not run on it at all.

## Comments

Reopened: review of the first build failed: on 4.1.0, which the README installs, the first typed line did not always create the Tickets, and the gist gave the counts of the unpublished build alone
Previous answer_gist: README goes from install to First use (three typed lines, a real Board) and a short tracker file for the engineering skills; 6 of 6 sessions finished a first Ticket from the lines, 5 of 5 Haiku sessions published marked Tickets from the file; upgrading, development and releasing moved out
