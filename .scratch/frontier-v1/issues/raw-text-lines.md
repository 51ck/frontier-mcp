---
frontier: ticket
title: Stored text with a line break cannot forge a line in a result
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "Stored text holding a control character or line separator stays on one line in every result, warning and refusal: names are quoted, prose is folded"
---

Found while reviewing `claim-blockers`, 2026-12-29. That build made `renderEdge` quote a name holding a control character or line separator, so an Edge stays on one line on Boards, in `blocked_by=` after an Edge write, and in the claim, resolve and drop lines. Other places still print stored text raw.

## Problem

A hand-edited file can hold a value with a line break, and the result then shows a line the server never wrote. Reproduced on the `claim-result-lines` branch:

- `get_tickets` on a Ticket with `blocked_by: ["a\nroot: /etc"]`: the header breaks into `… blocked_by=a` and a separate `root: /etc` line (`src/tools/get-tickets.ts:107`).
- `id: "X\nroot: /etc"`: the Ticket's own Board line and the "blocked by a dropped Ticket" warning split.

From reading, not run: `claimed_by=` and the other fields of the `get_tickets` header, the status fields of an `update_ticket` result, and the refusals saying a Ticket "holds no Edge".

Only a hand edit reaches this, so it is hardening, not a live defect.

## Acceptance criteria

- [x] Every one-line rendering of a stored name, Edge, title, holder, time, gist or reason stays on one line, in every tool
- [x] One helper decides the quoting, the one `renderEdge` uses
- [x] Text without a control character or line separator renders byte for byte as today, and the token pins hold
- [x] Harness tests cover the two reproductions above and one field each from the lists read from code

## Answer

`src/one-line.ts` now holds the one quoting helper, moved out of `src/tools/tags.ts` because `names.ts`, `edges.ts` and the failures below the seam need it too. What a caller passes back (a name, id, Edge, slug, holder, `type`, key, path, a Map's fog or out-of-scope item) is quoted as a JSON string. What is only read (title, gist, reason, `claimed_at`) has its whitespace folded and is quoted only if a control character is left.

Beyond the list above, the Board's stale, wontfix, duplicate and linked-Effort warnings, diagnostics, `create_tickets` titles, Map bullets, an Effort slug holding U+2028, the `root:` line and the refusals raised below the seam were raw too. A resolved Ticket whose id held a line break could also write a heading into `map.md`, which `edit_map` then read back as a hand-ruled item; its pointer is now one line, with no control character left raw.

Changed after review:

- `claimed_by` is quoted, not folded. `claim.by` is compared exactly, so a holder `ag<tab>ent` shown as `ag ent` was refused as itself. The `claim-result-lines` test in `test/claim.test.ts` that pinned folding a holder in the `already held` line now expects the quoted form; the time beside it still folds.
- A filesystem error, whose message names a path raw, has that path quoted where every tool registers (`registerTool` in `src/server.ts`).
- `graduate_fog` given the quoted form of a patch the Map holds is refused saying which text to pass.

Text without such a character is unchanged, in results and in the files written: compared with `master` over 200 generated workspaces and over this repository's tracker and the fixtures. Tests are in `test/one-line.test.ts`.
