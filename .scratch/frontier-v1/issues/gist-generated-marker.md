---
frontier: ticket
title: A gist or drop reason holding a GENERATED marker corrupts the Map on every refresh
kind: build
status: open
triage: needs-triage
blocked_by: []
---

First noted in thread `43541d43-821f-40dc-95b1-fac2ab201fdc`, position 202, in `Tvndqat`'s answer:
"Known gap, not fixed: a gist containing the literal `<!-- /GENERATED -->` would still close its
block early." Repeated as a known gap in the PR #57 body at position 330. `Tvndqat` is resolved and
did not claim to fix it.

## Problem

A resolve or drop refreshes the Map's Decisions-so-far and dropped Out-of-scope blocks. A pointer
line carries the `answer_gist` or `dropped_reason` verbatim apart from whitespace folding
(`renderPointers`, `src/storage/markdown/header-doc.ts:213`). A value holding the close marker
writes it into the block. The next refresh finds the block with `GENERATED_BLOCK`
(`header-doc.ts:26`), whose non-greedy match stops at the first close marker, the one inside the
gist. It replaces only that much and leaves the rest of the line, the real close marker and
everything after it in place.

So it is worse than closing early. Every later refresh of that Effort's Map duplicates the stranded
tail, and `map.md` grows with stale pointer lines that nothing removes.

`edit_map` already refuses a GENERATED marker in its own values with `SectionBreakInValue`
(T96, `header-doc.ts:199-200`). A gist or reason gets no such check.

## Evidence

Reproduced on master `67428bf` through the test harness in a temporary fixture, one Map and three
Tickets:

1. Resolve `T1` with `answer_gist: 'kept <!-- /GENERATED --> tail ## X'`. Succeeds; the block holds
   the marker inside T1's line.
2. Resolve `T2` with `answer_gist: 'second'`. Decisions-so-far now holds T1's line, T2's line,
   then a stray `<!-- /GENERATED --> tail ## X`, then the real close marker.
3. Drop `T3`. Decisions-so-far gains a second copy of T2's line and of the stray tail.

An `edit_map` read after step 3 shows nothing wrong, because it leaves out Decisions-so-far. Only
the file shows it.

A drop reason holding an opening marker (`<!-- GENERATED: x -->`) did not corrupt Out of scope in
the same run. Whether some other placement of it does was not tested.

## To weigh at triage

- Refuse such a value on resolve and drop, as `edit_map` does, or neutralize it in the pointer
  only. A refusal fails the lifecycle write; neutralizing changes what the Map shows. The gist
  itself is stored in the Ticket either way.
- Whether Tickets already carrying such a value need anything. None in this repo was checked.

## Out of scope

- Map write paths finding only the first GENERATED block in a section, the other gap listed at
  position 330. Related, separate.

## Acceptance criteria

- [ ] A resolve or drop whose gist or reason holds a GENERATED open or close marker never leaves `map.md` with a stray marker or a duplicated pointer line
- [ ] Repeated refreshes after such a write leave `map.md` byte-identical
- [ ] The chosen behavior, refuse or neutralize, is stated in `AGENTS.md`, and a refusal names the argument as `SectionBreakInValue` does
- [ ] A harness test runs the three steps above and fails against master `67428bf`
- [ ] A gist with no marker renders exactly as today
