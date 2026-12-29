---
frontier: ticket
title: check_tracker itemizes what is wrong with the graph, each with the Ticket holding it
kind: build
status: open
triage: needs-triage
blocked_by: []
---

From the 2026-11-25 architecture discussion, section 2.6 (broken references are reported whether or not they block), checked against the 4.0.0 tree.

## Problem

`check_tracker` itemizes file Diagnostics only (`renderCheck` in `src/tools/check-tracker.ts`). What is wrong with the graph is reported per Effort, in a Board's grouped warnings (`collectWarnings` in `src/tools/get-board.ts`).

- The dangling line lists the Edges, not the Tickets holding them. Finding the holder means reading the Board's lines for `name?`.
- A check of the whole workspace is one `get_board` per Effort, eleven in this repo, each paying for a whole Board.
- No read names a cycle. A cycle through a written Ticket is refused on write. One a hand edit made keeps its Tickets off the Frontier, and no line says why. The word appears in no Board or driver warning.

The grouping on the Board is right and stays. AGENTS.md already calls `check_tracker` the itemized listing; it stops at files.

## Done when

- [ ] `check_tracker` lists one line each for: a dangling Edge with the Ticket holding it, an open or claimed Ticket blocked by a dropped one, each set of duplicate ids or names with its files, and each cycle
- [ ] Each line names its Ticket in a form `get_tickets` and `update_ticket` accept, so a dangling Edge is fixed with one `update_ticket` `blocked_by` call
- [ ] Each line says what it does to the Frontier
- [ ] `effort` narrows to the problems whose holding Ticket is in that Effort
- [ ] A workspace with no graph problem gets a result byte-identical to today's
- [ ] Board warnings are unchanged
- [ ] Whether a graph problem is a `Diagnostic` or a section of its own is decided and stated. `Diagnostic` today requires a `file` and an effect of `excluded` or `suggestion`, and a dangling Edge has neither
- [ ] No ninth tool and no new argument
- [ ] The cost of a result with findings is measured and pinned in `test/read-path-cost.test.ts`
- [ ] The tracker doc describes the section and its revision is raised

## Out of scope

- A stored Edge that changes target under the nearest-first order, such as a local `cache` deleted while another Ticket carries `id: cache`. Read from `edge()` in `src/names.ts` and not reproduced; file it separately if it reproduces.
- Stale claims and `wontfix` Tickets. Neither is a broken reference.
