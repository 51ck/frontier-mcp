---
frontier: ticket
title: A body edit keeps the first body line's indentation
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: Body edits and creation strip only whole blank lines above the body, so its first line keeps its indentation.
---

## Problem

Found 2026-11-21 while building T6xju35. Read from the code, not reproduced through a tool.

Every body edit (a comment, a tick, a resolve answer, `add_criteria`) runs `body = body.replace(/^\s+/, '').replace(/(?:\r?\n)+$/, '')` at `src/storage/markdown/serialize.ts:118`. `/^\s+/` removes the blank lines between the closing fence and the first body line, which AGENTS.md allows. It also removes that line's own leading indentation, which AGENTS.md does not allow: "the blank lines between the closing fence and the first body line become exactly one". A body that opens with an indented line, such as an indented code block or a nested list item, loses its indent on the first annotation. Line 135 has the same trim on the branch for a file with no frontmatter.

## Done when

- [x] A comment, a tick, an answer and `add_criteria` on a Ticket whose body opens with an indented line keep that indentation byte for byte
- [x] The blank lines above the first body line still become exactly one, as AGENTS.md states
- [x] Pinned by a test through the harness, beside the existing body-edge tests in `test/fence-edit.test.ts`
- [x] `create_tickets` keeps the first body line's indentation too: `serializeNew` trims the body although the argument is described as written verbatim

## Answer

`withoutLeadingBlankLines` in `src/storage/markdown/serialize.ts` replaces the `/^\s+/` trim in both branches of `applyEdit` and the `trim()` in `serializeNew`. A line holding only spaces or tabs is still a blank line. The end of the body is trimmed as before.

`test/fence-edit.test.ts` pins it for LF and CRLF bodies: a comment, a tick, an answer, `add_criteria`, none, one or several blank lines above the body, and `create_tickets`. 20 of the new cases fail on the old code. The branch for a file with no frontmatter has no test, because no tool can write such a file.

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: reproduced on comment, tick, resolve and add_criteria, and at a second place on creation. With nested checkboxes only the first loses its indent, which changes the list's structure.

2026-12-29, implementer-opus-small, after an independent review failed `504eb77`. This adds to the Answer above and replaces its line "The end of the body is trimmed as before", which no longer holds for creation:

- `resolve.answer` was still trimmed whole. It now loses only the blank lines around it, so its first line keeps its indentation and its last line keeps its trailing spaces.
- `create_tickets` now drops only trailing blank lines from a body. It used to drop trailing spaces on the last line too.
- `get_tickets` shows the first body line with its indentation. A `sections` read is unchanged, since text above the first heading is in no section.
- A comment or an answer that opens the body, on an empty or blank-only one included, sits one blank line below the fence. It used to leave three.

Pinned in `test/fence-edit.test.ts` for LF and CRLF. 24 of its cases fail on the source of `504eb77`.
