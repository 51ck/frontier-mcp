---
frontier: ticket
title: A value written to a CRLF Ticket takes the file's line endings
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A comment or answer written to a CRLF body takes CRLF at every line end, and a body with no line ending takes the fence's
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

- [x] On a CRLF body, a `comment` and a `resolve.answer` holding CRLF, LF or both are written with `\r\n` at every line end and no `\r\r\n`
- [x] In a CRLF file whose body is empty or is spaces with no line ending, a `comment`, a `resolve.answer` and `add_criteria` each leave no bare `\n` in the file
- [x] `add_criteria` with a value holding a line break is still refused, and the file stays byte-identical
- [x] On an LF body, a `comment` and a `resolve.answer` are written as they are today, whatever endings the value holds
- [x] Each is pinned through the harness in `test/fence-edit.test.ts`

## Answer

`applyEdit` now turns the comment and the answer into LF along with the body, and writes all of it back in CRLF.

Which body is CRLF:

- One whose every `\n` is part of a `\r\n`, whatever the fence uses. The blank line under the fence and the last line ending are CRLF there too, even under an LF fence, where they used to come out LF.
- One with no line ending at all (empty, spaces, or a single unended line) when a line between the fence's delimiters, the last one aside, ends in `\r\n`. The endings of that last line and of the delimiters are not looked at, so a fence whose only CRLF is there gives LF.

What happens to a value's own line endings:

- Converted: in a CRLF body, each `\r\n` and each `\n` in the value is written `\r\n`. This is the one exception to a comment being stored byte for byte.
- Preserved: a `\r` with no `\n` directly after it is content and stays, in any body. So a value that itself holds `\r\r\n`, or a comment ending in a lone `\r`, still puts `\r\r\n` in the file, and a later edit of the body keeps it.
- Trimmed: a value's trailing edge. An answer loses the blank lines around it as it is written, and a lone `\r` ending it with them. A comment is written whole, but line endings closing it at the end of the body become one at the next body edit.
- Preserved: in an LF or a mixed body the value is written with the endings it was given, as before, so a CRLF value leaves an LF body mixed.

In a mixed body, `tick` and `add_criteria` find a criterion whether its line ends in `\r\n` or `\n`, and one whose text ends in a lone `\r`. Before, a CRLF criterion above the last line was not seen, so it could not be ticked and could be added twice. A criterion added below another takes the ending of the line it follows, except below the body's last line under a CRLF fence: that line then ends in `\n` and the added one in `\r\n`. Under an LF fence the last line of a mixed body keeps its `\r\n`.

`add_criteria` still refuses a value holding a line break.
