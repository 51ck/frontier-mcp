---
frontier: ticket
title: Whether a very large answer is cut to its useful part, with the size of the rest
kind: decision
type: grilling
status: open
triage: ready-for-human
blocked_by: []
---

## Question

The maintainer asked on 2027-01-02 whether an agent should be warned before it is given an answer past some number of tokens. Should it be, in which tools, and how?

## What is known

Measured on 2027-01-02 on this tracker at `66474b2`, 210 Tickets, tokens as bytes over four:

| Answer | Tokens |
| --- | --- |
| One Ticket by `get_tickets`, median | 975 |
| One Ticket, 90th percentile | 2,478 |
| The largest Ticket | 10,340 |
| The Board of `frontier-v1`, 133 Tickets | 10,405 |
| The next largest Board | 1,706 |
| The Spec of `frontier-v1` | 7,004 |

- `get_tickets` has no limit on how many Tickets one call returns. A text search of `get_board` shows 20 at most and counts the rest.
- Claude Code, by its documentation read that day: a warning past 10,000 tokens, which the documentation describes in the transcript viewer. A result past 25,000 tokens or 50,000 characters goes into a file, and the model gets the path.
- A warning alone costs a request of its own, in which the agent reads its whole context again, before it gets anything.

## Recommendation

No warning. Give the useful part at once and say what was left out:

1. `get_tickets`, past about 10,000 tokens: the Tickets that fit come whole, and the others as a line each with name, size and section headings, to be asked for by `sections` or by name. A single Ticket always comes whole.
2. A large plain Board: every unfinished Ticket, and the finished ones cut, with their number and the filter that shows them. This ends the promise that a plain `get_board { effort }` does not change, so it is a decision of its own.

The cost: an agent that needs all of it makes a second call.

## Done when

- [ ] It is decided for `get_tickets` and for a plain Board, each by itself
- [ ] If a limit is taken, it is a number, and it is said whether the text of a claim is under it
- [ ] Build Tickets exist for what was taken
