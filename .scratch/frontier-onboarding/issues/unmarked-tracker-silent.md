---
frontier: ticket
title: Whether an Effort whose files are all unmarked says so
kind: decision
type: grilling
status: open
triage: ready-for-human
blocked_by: []
---

Found by the backlog audit of 2026-12-29, against 4.1.0; the leftover of T79.

## Question

A tracker written by the stock engineering skills (`Status:` lines, no frontmatter, the template in `.agents/skills/setup-matt-pocock-skills/issue-tracker-local.md`) reads as empty: `list_efforts` says `tickets=0`, the Board `(no tickets)`, `check_tracker` `diagnostics: none, nothing to fix`. This follows from ADR 0009, which ignores other unmarked Markdown silently. It also meets exactly the people the launch is aimed at, in their first minute.

Does the product say anything there?

1. A README section on converting an existing tracker, no product change.
2. One line, only when an Effort has no Ticket and its `issues/` holds unmarked `.md` files, counting them and naming `check_tracker`. This amends ADR 0009.

Recommended: both. The second costs nothing on an Effort that has Tickets.

## Acceptance criteria

- [ ] The maintainer's choice is recorded, and ADR 0009 is amended if it changes
