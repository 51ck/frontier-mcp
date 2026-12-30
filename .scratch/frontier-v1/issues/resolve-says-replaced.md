---
frontier: ticket
title: A resolve that replaces a stored answer says so
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [resolve-lost-claim]
answer_gist: Closing a closed Ticket adds one line with the Status it had and the gist, reason or answer text the call replaced; silent when nothing changed
---

Decided in `resolve-lost-claim`: show the loss, do not refuse it, add no argument.

When a session has lost its claim and both it and its successor resolve the Ticket, the second `resolve` replaces the first `answer_gist` and `## Answer` and the result does not mention it. The first answer is then only in git, if it was committed.

## What to build

A `resolve` on a Ticket that is already `resolved` adds one line to its result: that the Ticket was resolved already, and the gist it had. If the call also replaced the text under `## Answer`, the line says so, since that text is gone from the file. The agent can then compare the two and put back what it should not have replaced.

- Say what is known. A resolve clears `claimed_by`, so nobody can be named.
- What to say when the new gist and answer equal the stored ones, and for a `drop` or a `resolve` on a dropped Ticket, is the builder's choice, to be argued in the answer.
- The old gist is stored text: it goes through `src/one-line.ts` like every other.
- The state shown is the one the write replaced, as with the `already held` line, not a cached one.
- A first `resolve` stays byte-identical.

## Acceptance criteria

- [x] A second `resolve` with another gist lands, and its result shows the gist it replaced
- [x] When the text under `## Answer` was replaced too, the line says so
- [x] The result of a first `resolve` is byte-identical to before
- [x] A gist with a line break or a control character cannot forge a line
- [x] No schema, description or instruction changes, and the cost of the line is pinned in `test/read-path-cost.test.ts`
- [x] AGENTS.md and the tracker reference state the rule

## Answer

A `resolve` or a `drop` on a Ticket that is closed already adds one line below the status fields:

```
already resolved; this replaced answer_gist=Took the first option.
already resolved; this replaced the text under ## Answer and answer_gist=Took the first option.
```

**Cost:** 11 tokens and the old gist, 18 when the answer text was replaced too; 22 and 29 with a gist of 43 characters. At this repository's median gist of 234 bytes the first form is about 70. Nothing in the schema, the descriptions or the instructions.

**Choices the Ticket left open:**

- **Nothing changed, no line.** A repeat with the same gist and the same answer loses nothing, and agents repeat calls. With the same gist and another answer, the line names the answer alone, since the gist stands in the status line above.
- **A second `drop` is treated alike:** `already dropped; this replaced dropped_reason=<old reason>`. The reason is lost the same way.
- **A `drop` of a resolved Ticket, or a `resolve` of a dropped one,** says `already resolved` or `already dropped` and stops there: the old gist or reason stays in the file and in the status line. If such a call does replace a gist, a reason or an answer that outlived the change, the line names it.
- **A resolved Ticket with no gist** gets `already resolved` alone.
- **The old gist comes last**, so nothing written in it can read as more of the server's line.

The gist and Status are those of the Ticket as read, which the revision check guarantees is the one replaced. Whether answer text was replaced is judged by the driver on the bytes it edited and crosses the seam as an optional `TicketWriteResult.replacedAnswer`.

**Not covered:** a `resolve` with an `answer` after a `reopen` still replaces the text under `## Answer` without a word. A reopen archives the gist in a comment but not the answer, and the Ticket is `open`, so this is a first resolve, whose result had to stay as it was.
