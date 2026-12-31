---
frontier: ticket
title: A resolve after a reopen replaces the old answer without a word
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "A reopen of a resolved Ticket moves the text under ## Answer into its archive comment as a Markdown quote, below the old gist, so a later resolve cannot replace it. A dropped Ticket's reopen is unchanged"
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

- [x] The maintainer's choice is recorded, with its token cost if a result changes
- [x] A reopen of a resolved Ticket moves the whole text under `## Answer` into its archive comment, below the old gist, and leaves no `## Answer` section behind
- [x] Resolve, reopen and resolve again with a new answer keeps the first answer readable in the file, in an LF, a CRLF and a mixed body
- [x] An archived answer that holds `###` headings, code fences or a line that looks like a section heading neither splits the comment log nor is lost by a later write
- [x] A reopen of a Ticket without an answer, and of a dropped one, writes what it wrote before
- [x] The contract in AGENTS.md and the tracker reference says what a reopen does with the answer

## Answer

The first option is built. Below `Reopened:` and `Previous answer_gist:` the archive comment holds `Previous answer:`, a blank line and the old answer as a Markdown quote. The `## Answer` section goes, and a `comment` of the same call follows the quote.

Why a quote: a `>` before every line means that no line of the old answer is a heading, a code fence or a checkbox to anything that reads the body, whatever the answer or the log around it holds. A code fence around the answer would have kept its lines as they are, but a fence left open anywhere else in the body would undo it.

What is not kept byte for byte:

- Each line gets `> `, or `>` alone when it is empty. Taking that off gives the line back.
- Blank lines around the answer are left out.
- In a body that mixes line endings, the last line of the answer can take the ending of the text put below it. In LF and CRLF bodies the endings are the same.

What a reopen takes for the answer: the text from `## Answer` to the next line that opens a section, outside a code fence. So an answer that itself holds an unfenced `## Details` ends there, and that section stays in the body. Nothing can tell it from a section written by hand. In a body with a code fence left open, a fenced `##` line ends the answer too, because the open fence would otherwise hide the comment log. Nothing is lost in either case.

To find the right place, every write now looks for `## Answer` and `## Comments` outside code fences. Before, an example of a Ticket in a fence was taken for the real sections.

Token cost: the text of the `reopen` result did not change, nor did any schema, description or the server's instructions. A Ticket read or a claim after a reopen is longer by `Previous answer:` in place of the heading and by two bytes a line, and later by the whole old answer once a new one stands beside it.

Checks: 25 tests in `test/reopen-answer.test.ts`. Of the 23 written first, 17 fail on the code before the change; the other six pin what must stay the same. `check`, `test` (1138 tests) and `build` pass on macOS. The reproduction above, run on the driver, keeps `The first why.`

Left open:

- A Ticket resolved, then dropped, then reopened still loses its answer to the next `resolve` without a word, and its `answer_gist` at the reopen. The criterion for a dropped Ticket asks for no change there.
- A `resolve` that replaces an answer holding a fenced `##` line still stops at that line, as before, and leaves the rest of the old answer in the body.

## Comments

Decision of the maintainer, 2026-12-31: the first option. `reopen` moves the text under `## Answer` into its archive comment, below the old gist.
