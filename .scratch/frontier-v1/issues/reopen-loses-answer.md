---
frontier: ticket
title: A resolve after a reopen replaces the old answer without a word
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Found while building `resolve-says-replaced`. `reopen` archives the `answer_gist` in a comment but leaves the text under `## Answer` where it is. The next `resolve` with an `answer` replaces that text, and nothing says so: the Ticket is `open` by then, so the `already resolved` line does not apply. The old answer is then only in git, if it was committed.

## Reproduction

Run through the tools on 2026-12-31, on one Ticket:

1. `resolve: { answer_gist: "First.", answer: "The first why." }`
2. `reopen: { reason: "Not done." }`
3. `resolve: { answer_gist: "Second.", answer: "The second why." }`

The last result is the status line alone. The file holds `Previous answer_gist: First.` in the comment log, and `The first why.` nowhere.

## Question

What should happen to the old answer?

- **`reopen` moves it into its archive comment**, below the old gist. Nothing is lost, no schema changes, and an open Ticket no longer shows an answer that was withdrawn. The comment grows by the length of the answer.
- **The `resolve` says it replaced the text under `## Answer`.** The driver already reports this as `TicketWriteResult.replacedAnswer`, so it is one short line. It shows the loss and does not prevent it, and it would also appear on a first `resolve` over an answer drafted by hand.
- **Leave it.** Git has the old answer when it was committed.

The builder of `resolve-says-replaced` suggests the first: `reopen` already archives what closed the Ticket, and the answer is the longer half of that.

## Acceptance criteria

- [ ] The maintainer's choice is recorded, with its token cost if a result changes
- [ ] A reopen of a resolved Ticket moves the whole text under `## Answer` into its archive comment, below the old gist, and leaves no `## Answer` section behind
- [ ] Resolve, reopen and resolve again with a new answer keeps the first answer readable in the file, in an LF, a CRLF and a mixed body
- [ ] An archived answer that holds `###` headings, code fences or a line that looks like a section heading neither splits the comment log nor is lost by a later write
- [ ] A reopen of a Ticket without an answer, and of a dropped one, writes what it wrote before
- [ ] The contract in AGENTS.md and the tracker reference says what a reopen does with the answer

## Comments

Decision of the maintainer, 2026-12-31: the first option. `reopen` moves the text under `## Answer` into its archive comment, below the old gist.
