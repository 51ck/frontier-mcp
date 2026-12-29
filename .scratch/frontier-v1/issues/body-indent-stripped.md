---
frontier: ticket
title: A body edit keeps the first body line's indentation
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

## Problem

Found 2026-11-21 while building T6xju35. Read from the code, not reproduced through a tool.

Every body edit (a comment, a tick, a resolve answer, `add_criteria`) runs `body = body.replace(/^\s+/, '').replace(/(?:\r?\n)+$/, '')` at `src/storage/markdown/serialize.ts:118`. `/^\s+/` removes the blank lines between the closing fence and the first body line, which AGENTS.md allows. It also removes that line's own leading indentation, which AGENTS.md does not allow: "the blank lines between the closing fence and the first body line become exactly one". A body that opens with an indented line, such as an indented code block or a nested list item, loses its indent on the first annotation. Line 135 has the same trim on the branch for a file with no frontmatter.

## Done when

- [ ] A comment, a tick, an answer and `add_criteria` on a Ticket whose body opens with an indented line keep that indentation byte for byte
- [ ] The blank lines above the first body line still become exactly one, as AGENTS.md states
- [ ] Pinned by a test through the harness, beside the existing body-edge tests in `test/fence-edit.test.ts`
- [ ] `create_tickets` keeps the first body line's indentation too: `serializeNew` trims the body although the argument is described as written verbatim

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: reproduced on comment, tick, resolve and add_criteria, and at a second place on creation. With nested checkboxes only the first loses its indent, which changes the list's structure.
