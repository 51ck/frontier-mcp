---
frontier: ticket
title: The documents say how to search and narrow Tickets
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [T1g1ezn, filter-by-tag]
answer_gist: The tracker reference has a section Finding Tickets on the filters and the text search, checked against the built server; the short tracker file and the README are unchanged
---

## What to build

A reader of the documents learns that `get_board` filters and searches, with which arguments, and what the result does not cover. The behaviour is the answer of `search-capabilities`. Written in parallel with the build, then checked against it.

- `docs/agents/issue-tracker-reference.md`: the tool table, the Skill mapping and the reading steps; its revision number goes up.
- `docs/agents/issue-tracker.md`: at most 3,000 bytes, so only if other words give way, and `## What a skill asks for` alone. Wording counted in sessions stays.
- `README.md`: it installs a published version, so nothing there may promise search to a reader of 4.5.0.
- `CONTEXT.md`: a term only if the result needs a name.
- `docs/upgrading.md` and `docs/installation.md`: only where the new arguments make them false.

## Acceptance criteria

- [x] The reference gives every argument, how they combine, what a text matches and what is not searched
- [x] It has one example for each of: what can start by role, a duplicate check with several phrasings, Tickets with a tag
- [x] The README says nothing a user of the version it installs cannot do
- [x] Every example was run against the built server and gave what the document says

## Answer

`docs/agents/issue-tracker-reference.md`, revision 38, says under "Finding Tickets" how `get_board` filters and searches, what comes back and what no filter sees. Its tool table, agent flow, Skill mapping, tags paragraph and Diagnostics point there.

Checked on 2027-01-02 against the server built at `4af2eae`, through an MCP client over stdio: the examples on this repository, and the statements about results on a small workspace made for it, because no Ticket here carries a tag.

Corrected after that check:

- A text is looked up in the id, or in the bare name of a Ticket without one, never in `<effort>.<name>`.
- Warnings about Edges, `wontfix` and stale claims cover the Tickets shown; a duplicate name is reported always.
- The line `files no filter saw` does not count a file that looks like a Ticket but lacks the marker. `list_efforts` shows those as `unmarked=N`.
- A text should be a word or two, since a longer one rarely occurs as written.

The README installs 4.5.0, which has no search, so it says nothing of it until the next release.

## Comments

2027-01-02, documents agent: written from the answer of `search-capabilities`, before the build existed. The work is on the branch `t3/document-ticket-search`, committed with this comment.

- `docs/agents/issue-tracker-reference.md`, revision 38: a new section "Finding Tickets", with pointers from the tool table, the agent flow, the Skill mapping, the tags paragraph and Diagnostics.
- `CONTEXT.md`: the Tag and Frontier entries each say how a filter uses them. No new term.
- `docs/agents/issue-tracker.md` is unchanged. It is at 2,999 of 3,000 bytes, and its wording was counted in sessions.
- `README.md`, `docs/installation.md` and `docs/upgrading.md` are unchanged: nothing in them becomes false.

Left: run the three examples against the built server, and compare the section with what it returns. The two Edges added here hold this Ticket until the build is done.
