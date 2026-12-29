---
frontier: ticket
title: A value written to a CRLF Ticket takes the file's line endings
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

## Problem

Found 2026-12-29 while building `body-indent-stripped`. Two defects in how `applyEdit` in `src/storage/markdown/serialize.ts` handles line endings in a body edit. Both were reproduced through `update_ticket` on `975522c` and again after that Ticket's fixes.

`applyEdit` turns a body written uniformly in CRLF into LF, edits it, then replaces every `\n` with `\r\n`.

1. The value being written is not turned into LF first. A `comment` or `resolve.answer` that holds CRLF itself comes out as `\r\r\n`.
2. Whether the body is CRLF is judged on the body alone. An empty body, or one of spaces with no line ending, holds no `\r\n`, so the new section is written in LF inside a CRLF file and the file ends up mixed.

## Reproductions

Each file has a CRLF fence (`frontier: ticket`, `title: X`, `status: open`). The result is what follows the closing `---` line.

| Body | Argument | Written |
| --- | --- | --- |
| `\r\nBody.\r\n` | `comment: "one\r\ntwo"` | `\r\nBody.\r\n\r\n## Comments\r\n\r\none\r\r\ntwo\r\n` |
| `\r\nBody.\r\n` | `resolve.answer: "one\r\ntwo"` | `\r\nBody.\r\n\r\n## Answer\r\n\r\none\r\r\ntwo\r\n` |
| empty, or two spaces | `comment: "one"` | `\r\n## Comments\n\none\r\n` |
| empty, or two spaces | `resolve.answer: "one"` | `\r\n## Answer\n\none\r\n` |
| empty, or two spaces | `add_criteria: ["one"]` | `\r\n## Acceptance criteria\n\n- [ ] one\r\n` |

The last three rows show the result after `body-indent-stripped`. On `975522c` the comment and the answer also had two extra `\n` above the heading, which that Ticket fixed.

`add_criteria` cannot show the first defect: a value holding `\r` or `\n` is refused with `MultiLineCriterion`, and nothing is written.

## Out of scope

- A body that mixes both endings, which AGENTS.md says is edited as it stands.
- `create_tickets`, which writes an LF fence and keeps the endings of the body it is given.

## Acceptance criteria

- [ ] On a CRLF body, a `comment` and a `resolve.answer` holding CRLF, LF or both are written with `\r\n` at every line end and no `\r\r\n`
- [ ] In a CRLF file whose body is empty or is spaces with no line ending, a `comment`, a `resolve.answer` and `add_criteria` each leave no bare `\n` in the file
- [ ] `add_criteria` with a value holding a line break is still refused, and the file stays byte-identical
- [ ] On an LF body, a `comment` and a `resolve.answer` are written as they are today, whatever endings the value holds
- [ ] Each is pinned through the harness in `test/fence-edit.test.ts`
