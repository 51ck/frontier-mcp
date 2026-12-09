---
frontier: ticket
title: update_ticket adds or removes one Edge without replacing blocked_by
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: update_ticket takes add_blocked_by and remove_blocked_by; Edge changes print blocked_by=, an unchanged list is not written
---

GitHub issue #58 (https://github.com/51ck/frontier-mcp/issues/58), filed 2026-12-09 against 4.0.0 from
the staya-dog-meta retro and handed over from thread `8d6f74a7-6ad2-4d2a-bd5b-82c5948704f4` at the
owner's request. Held on the design decision below; nothing is built until it is answered.

## Problem

`update_ticket` `blocked_by` replaces the whole Edge list. An agent that meant to add one blocker
called it with `blocked_by: ["logout-lands-login"]` and the Ticket lost five Edges. The result said
`updated` and `status=open`, so nothing showed the loss. Adding one Edge today takes a `get_tickets`
read, a list rebuilt by hand, and a write.

## Evidence

- `src/tools/update-ticket.ts:57` describes the argument as "Replace the Edges outright"; the agent
  read it and still assumed it added.
- `renderUpdate` (`src/tools/update-ticket.ts:427`) prints the name, `status=` and the lifecycle
  fields. It never prints Edges, so a replace that drops five reads the same as one that drops none.
- `edgesFor` (`src/tools/update-ticket.ts:305`) settles the supplied list and checks cycles; the
  driver settles again on its own read (`updateTicket`'s `settle`). An add or remove has to go
  through both passes.

## Measured cost (2026-12-09, `test/support/tokens.ts`, the counter the cost test uses)

Schema tokens are paid in every session; result tokens only on a call that changes Edges.

| Option | Schema | Result |
| --- | --- | --- |
| `add_blocked_by` + `remove_blocked_by` | 41 + 47 = 88 | 0 |
| `replace_blocked_by: true` guard on a replace that drops an Edge | 32 | 0 |
| Result line `blocked_by=…` after any Edge write | 0 | 8 at one Edge, 24 at six |
| Result line naming only the Edges a write removed | 0 | 20 at five removed, absent at none |

Descriptions used for the count are drafts; the build re-measures and pins the real ones.

## Decision needed

1. Which change ships: the two incremental arguments, the guard, or only a result line.
2. Whether every Edge write prints the Edges it left, or only the ones it removed.

Orchestrator's recommendation: the two arguments plus the full `blocked_by=` result line. The guard
breaks every existing caller that shortens a list, needs a major version, and still leaves the
read-rebuild-write round trip. A result line alone costs no schema tokens and makes the loss visible
in the same turn, but the agent still has to notice and repair it. 88 tokens is about what `extra`
cost on this tool (85).

## Proposed behaviour, if the arguments are chosen

- `add_blocked_by` and `remove_blocked_by` may be combined with each other; either with `blocked_by`
  in one call is refused.
- An added Edge is judged as a supplied Edge is today: `ProbableTypo`, `NameInAnotherEffort`,
  `BoardFormAsEdge`, shortest stored form, cycle check. One already stored is not stored twice.
- A removed Edge is matched by the Ticket it resolves to, else by its stored spelling, case ignored,
  so a dangling Edge can be removed. One that matches nothing fails the whole call and writes
  nothing.
- Stored Edges the call does not name keep their spelling and order.

## Out of scope

- Changing what `blocked_by` does. It stays a whole replace.
- A ninth tool.
- Incremental `tags`.

## Acceptance criteria

- [x] The decision above is recorded on this Ticket before any build starts
- [x] Adding one Edge to a Ticket holding five leaves six, the five byte-identical in the fence
- [x] Removing one Edge leaves the others byte-identical and in order; removing the last removes the key as an empty `blocked_by` does today
- [x] Removing an Edge the Ticket does not hold fails the whole call and writes nothing
- [x] An add that closes a cycle, reads as a typo, or names another Effort's Ticket bare is refused exactly as on `blocked_by`
- [x] `blocked_by` with either new argument in one call is refused at input
- [x] Both settle passes run: an Edge added against a stale scan is stored in the form the driver's own read gives
- [x] A call that changes Edges shows the resulting Edges in its result, rendered as a Board renders them
- [x] The schema and result token costs are measured and pinned in `test/read-path-cost.test.ts`
- [x] `AGENTS.md`, the tracker doc (revision raised) and the tool description state the new arguments

## Comments

Decision, maintainer, 2026-12-09: build the two incremental arguments, `add_blocked_by` and `remove_blocked_by`, and print the full `blocked_by=` line in the result of every call that changes Edges. `blocked_by` stays a whole replace. No guard argument. Two behaviours settled with it: adding an Edge the Ticket already holds succeeds and stores nothing twice, because agents repeat calls after a failure; removing an Edge the Ticket does not hold fails the whole call, writes nothing, and lists the Ticket's current Edges in the message so the caller corrects in one turn. If 88 schema tokens can be cut, cut the descriptions, not the arguments.

Built, implementer-opus, 2026-12-09. Proof per criterion is test/edge-add-remove.test.ts (14 tests), except the costs, which are pinned in test/read-path-cost.test.ts. The stale-scan test fails when the driver's settle is switched off, so it does bite. Measured with test/support/tokens.ts: add_blocked_by is 40 schema tokens, remove_blocked_by 41, 81 for the pair. The tool description's mention adds 6, so update_ticket's entry goes from 1115 to 1202. The result line is 3 tokens at one Edge and 8 at six, below the draft's 8 and 24. Removing an Edge the Ticket does not hold shows its Edges as stored, not as a Board shows them, because the stored spelling is what remove_blocked_by accepts. After the last Edge is removed the result reads `blocked_by=` with nothing after it.

Reopened: Independent review of 8497ec1 failed: Edges a call did not name lost their in-list quoting and comments, and a call that changed nothing still wrote.
Previous answer_gist: update_ticket takes add_blocked_by and remove_blocked_by; every Edge-changing call ends with a blocked_by= line

Scope of criteria 2 and 3, by the orchestrator's ruling, pending the maintainer's confirmation: they hold for every byte of the file outside the `blocked_by` entry, and for the names and order of the Edges inside it. They do not hold for quoting or comments inside the entry. When the list really changes, the entry is re-rendered whole, as a `blocked_by` replace always has been, so `'api'` comes back `api`, `02` comes back `"02"`, and in-list comments are dropped; the flow or block style is kept. When the resulting list equals the stored one, nothing is written, so a repeated add leaves the file byte-identical and returns `<name> unchanged`. Fixed in the same pass: an empty list on either argument is refused at input, which brings the two arguments to 88 schema tokens. Naming an Edge twice in one remove removes it once. A remove given a Board form (`T9@beta`, `name?`) names the stored form to pass. The docs now say the `blocked_by=` line comes after the status fields and before any `now takeable` line and the warnings. CRLF fences and duplicated ids hold, and both are tested.

Re-review fix: the driver now decides whether an Edge list is unchanged, after its settle pass, against the file it is about to write. Before, that decision was made on the cached scan, so the settle pass never ran for it. The tool layer always hands the Edge change down. `updateTicket` drops a settled list equal to the one it read, and when nothing is left it writes nothing and returns `TicketWriteResult.unchanged`. The `blocked_by=` line is resolved against the workspace the settle pass read (`settledAgainst`). Both directions of a stale scan are pinned: a shadow written by hand, then an add, writes the Edge; a shadow deleted, then an add, writes nothing and the revision does not move. A consequence: `blocked_by: []` on a stored `[]` or a null `blocked_by:` is now `unchanged`, and the key stays.
