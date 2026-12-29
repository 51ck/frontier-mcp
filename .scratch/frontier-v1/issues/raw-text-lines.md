---
frontier: ticket
title: Stored text with a line break cannot forge a line in a result
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Found while reviewing `claim-blockers`, 2026-12-29. That build made `renderEdge` quote a name holding a control character or line separator, so an Edge stays on one line on Boards, in `blocked_by=` after an Edge write, and in the claim, resolve and drop lines. Other places still print stored text raw.

## Problem

A hand-edited file can hold a value with a line break, and the result then shows a line the server never wrote. Reproduced on the `claim-result-lines` branch:

- `get_tickets` on a Ticket with `blocked_by: ["a\nroot: /etc"]`: the header breaks into `… blocked_by=a` and a separate `root: /etc` line (`src/tools/get-tickets.ts:107`).
- `id: "X\nroot: /etc"`: the Ticket's own Board line and the "blocked by a dropped Ticket" warning split.

From reading, not run: `claimed_by=` and the other fields of the `get_tickets` header, the status fields of an `update_ticket` result, and the refusals saying a Ticket "holds no Edge".

Only a hand edit reaches this, so it is hardening, not a live defect.

## Acceptance criteria

- [ ] Every one-line rendering of a stored name, Edge, title, holder, time, gist or reason stays on one line, in every tool
- [ ] One helper decides the quoting, the one `renderEdge` uses
- [ ] Text without a control character or line separator renders byte for byte as today, and the token pins hold
- [ ] Harness tests cover the two reproductions above and one field each from the lists read from code
