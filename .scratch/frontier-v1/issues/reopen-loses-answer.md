---
frontier: ticket
title: A resolve after a reopen replaces the old answer without a word
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "A reopen archives whatever closed the Ticket, dropped or resolved: the reason, the gist and the text under ## Answer, quoted in the comment log. A resolve after it deletes no line, held by a test over 200 generated Tickets"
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
- [x] A reopen archives whatever closed the Ticket, so a dropped one's answer and gist too; where there is no answer and no such leftover, one-line values are written as before
- [x] The contract in AGENTS.md and the tracker reference says what a reopen does with the answer

## Answer

The first option is built, and made to hold for any body after the review.

The archive comment holds `Reopened:`, then what there is of `Previous dropped_reason:`, `Previous answer_gist:` and `Previous answer:`, the last with a blank line and the old answer as a Markdown quote. The `## Answer` section goes. A Ticket that was resolved and then dropped has all of them archived. A `comment` of the same call follows.

The mechanism has two parts:

- `reopen` finds what to move with the function `resolve` finds its section with, and asks again after each cut until nothing is left to replace. So a later `resolve` has nothing to delete, whether or not the code fences were read right. The check that fences pair up is gone. What is left is one rule: a fence never closed hides nothing.
- The archived text is inert, because a `>` before every line means that none is a heading, a code fence or a checkbox to anything that reads the body. The same is done to a reason, a gist or a `dropped_reason` from its second line on. With one line each they are written as before.

What is not kept byte for byte:

- Each quoted line gets `> `, or `>` alone when it is empty. Taking that off gives the line back.
- Blank lines around the answer are left out.
- Spaces around a gist of several lines are trimmed, as the reader trims every stored gist, so its first line can lose its indentation; accepted.
- The heading of the section moved first gives way to `Previous answer:`. A second `## Answer` keeps its heading in the quote.
- In a body that mixes line endings, the last line of the answer can take the ending of the text put below it.

What reads less nicely, with nothing lost:

- If the answer leaves a fence open and a fence line in the comment log closes it, the log up to there moves into the quote with the answer.
- If a fence left open above the answer is closed by one inside or below it, `## Answer` is hidden. The answer then stays where it is, and the next `resolve` adds a section of its own.
- An unfenced heading inside an answer ends it, and that section stays in the body. Nothing can tell it from one written by hand.

The rule is held by `test/reopen-keeps-lines.test.ts`: 200 generated Tickets with a fixed seed, three times reopened and resolved again each, so 600 pairs, in about three seconds. The bodies are in LF, CRLF and mixed, with closed and open fences and headings in odd places in the body, the answers, the reasons, the gists and the comments, and with drops between the cycles. With other seeds, 6,000 Tickets and 18,000 pairs passed too. On 462bc26 the same test fails for 186 of 200 Tickets, counted one Ticket to a test. Without drops and dropped Tickets it fails for 122, and with one-line reasons and gists as well, for 59.

Token cost: the text of the `reopen` result did not change, nor did any schema, description or the server's instructions. A Ticket read or a claim after a reopen grows by the label and two bytes a line, and once a new answer stands beside it by the whole old one.

Checks: `check`, `test` (1183 tests) and `build` pass on macOS.

Left open:

- A `comment` is written as given, in the same call or a later one. An open code fence or a `## Answer` line in one can still put text where a later `resolve` replaces it.
- A second `resolve` without a reopen still stops at a fenced `##` line of the old answer and leaves the rest in the body.

## Comments

Decision of the maintainer, 2026-12-31: the first option. `reopen` moves the text under `## Answer` into its archive comment, below the old gist.

The independent review of 462bc26 was a FAIL: a reason or a gist of several lines, and code fences that do not close, still let the next `resolve` delete archived text. Decided by the maintainer on 2026-12-31:

- The rule: for any body, reason and gist, a `reopen` and then a `resolve` with a new answer lose no non-blank line that was in the file before, or in the reason or the gist. A line may move into the comment log and gain the quote prefix. Where the end of the answer cannot be known, more is moved, never less.
- The criterion "A reopen of a Ticket without an answer, and of a dropped one, writes what it wrote before" was too narrow. It now reads: a reopen archives whatever closed the Ticket, so a dropped one's answer and gist too. A dropped Ticket with neither is written as before.
- That criterion has one accepted exception, for a Ticket without an answer too: with an example of `## Comments` in a code fence above the real log, the comment now goes to the real log. Before, it went below the example.
- `## answer` and `## Answer ##` stay out: a `resolve` does not replace them, so nothing is lost. The reference says which heading counts.
- A second `resolve` without a reopen, over an answer with a fenced `##` line, stays out of scope.
