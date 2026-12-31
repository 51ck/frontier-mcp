---
frontier: ticket
title: update_ticket replaces a passage of a Ticket's text
kind: build
status: open
triage: ready-for-agent
blocked_by: [body-edit]
---

`body-edit` decided it: an optional argument of `update_ticket`, `edit_text: [{ old, new }]`, corrects text a decision has made wrong. The analyst's prototype was used in 32 of 32 measured chains where the text had gone stale and refused in none; its description and counts are on `body-edit`.

## The contract

- **What it reaches.** The body above its first `## Answer` or `## Comments`, whichever comes first, headings found as a write finds them today. Nothing from there on changes by a byte, in any Status, and both are found at the same text afterwards. An edit that would add such a heading, or a fence that hides one, is refused.
- **Match.** `old` is matched exactly, line breaks included, and must stand exactly once in that part. In a body of CRLF lines the line endings of `old` and `new` are treated as those of a comment are. `old` must not be empty; an empty `new` deletes the passage.
- **Criteria.** An edit adds and removes no checkbox and changes the state of none. The wording of an unticked criterion may change. That of a ticked one may not: its tick says that the old wording was verified.
- **All or nothing.** With several edits, or with other arguments in the same call, one refused edit writes nothing. A refusal says which `old`, and why: not found, found more than once, below the Answer or the comment log, or a criterion.
- **When to use it** stands in the argument's description, because the server cannot check it: only for what the user said or what the agent verified itself; a mere doubt is a comment and a question. The old wording is not copied into the comment log.

The rule in AGENTS.md that a write never touches a body section it does not own changes to match.

## Acceptance criteria

- [ ] A passage is replaced as the contract says, and every byte outside it stays, in LF, CRLF and mixed bodies
- [ ] Each refusal of the contract writes nothing and names the reason
- [ ] It combines with the other arguments of a call, and what the order means is stated
- [ ] The schema's cost is pinned, and the tracker reference and AGENTS.md say what the argument does
- [ ] The final description is measured by the analyst before the merge: the stale sentence is corrected, and a requirement the agent only doubts is not
