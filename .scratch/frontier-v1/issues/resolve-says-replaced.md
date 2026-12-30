---
frontier: ticket
title: A resolve that replaces a stored answer says so
kind: build
status: open
triage: ready-for-agent
blocked_by: [resolve-lost-claim]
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

- [ ] A second `resolve` with another gist lands, and its result shows the gist it replaced
- [ ] When the text under `## Answer` was replaced too, the line says so
- [ ] The result of a first `resolve` is byte-identical to before
- [ ] A gist with a line break or a control character cannot forge a line
- [ ] No schema, description or instruction changes, and the cost of the line is pinned in `test/read-path-cost.test.ts`
- [ ] AGENTS.md and the tracker reference state the rule
