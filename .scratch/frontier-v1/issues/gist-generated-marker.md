---
frontier: ticket
title: A gist or drop reason holding a GENERATED marker corrupts the Map on every refresh
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A GENERATED marker in a name, title, gist or reason no longer breaks the Map and shows there as written; the reader tells the block's own closer from one in a pointer, and most Maps already damaged heal at the next refresh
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

- [x] A resolve or drop whose gist or reason holds a GENERATED open or close marker never leaves `map.md` with a stray marker or a duplicated pointer line
- [x] Repeated refreshes after such a write leave `map.md` byte-identical
- [x] The chosen behavior, refuse or neutralize, is stated in `AGENTS.md`, and a refusal names the argument as `SectionBreakInValue` does
- [x] A harness test runs the three steps above and fails against master `67428bf`
- [x] A gist with no marker renders exactly as today

## Answer

The text is neither refused nor escaped. `locateBlock` in `src/storage/markdown/header-doc.ts` now decides where a generated block ends, for the refresh, `setSection`, `stripGenerated` and the read of hand-owned text alike. The unclosed case is as before.

- The block ends at the first closer after its opener, as before, unless that closer stands in the text of a pointer line.
- Then it ends at the first closer alone on its line, if every line up to there is the server's own: a pointer, a blank line, or what an older version stranded. That is a closer with the rest of a pointer behind it, and then repeats of pointers above it.
- At any other line the block ends at the first closer, and what follows is kept.
- Where a pointer holds a closer and text follows the block's own closer on its line, the refresh moves that text to the next line. Without that, the block's closer would not stand alone and the Map would go on growing.

The line in the Map is now the text as given, for example ``- [T4 — Fourth](issues/4-t.md) — Document the closer `<!-- /GENERATED -->` ``. Outside a code span a Markdown viewer hides such a marker, as it hides any HTML comment; the file holds it.

### Why not only "a closer alone on its line"

That rule was run first. It keeps a clean block clean and heals damage, but it fails in two ways. It deletes a line somebody wrote between a closer inside a line and a later one alone on its line: between stranded lines, or between a block on one line and a second block. And where the block's closer shares its line with other text, the Map goes on growing. Six of the tests here fail against it.

### Which forms did harm

Measured on `95c7f61`: 18 forms in the name, title and gist or reason, and those a filename can hold in the filename, for both blocks, over four refreshes.

- Harm: every form the block expression takes for the closer. That is `<!-- /GENERATED -->`, tight or spaced, in any case, beside an opener or inside an unfinished one. In a title, gist or reason also a tab, line break or no-break space around `/GENERATED`, because folding turns those into a space.
- In Out of scope `edit_map` also read the stranded pointer lines back as hand-ruled items, which this Ticket had not seen.
- No harm: an opener alone, a closer with more text in it (`<!-- /GENERATED x -->`), and unfinished or misspelled forms. A filename cannot hold `/`, so no closer can stand in the link.

### Maps already damaged

Damaged by running `95c7f61`, then refreshed once with this change, for both sections, with LF and with CRLF. No hand-written line was lost, and every Map was byte-identical from the first refresh on.

- Heals: the three steps above, the closer in a code span, an opener behind the closer, and two Tickets that each hold a closer.
- Does not heal, but stops growing:
  - text that ended exactly at the closer, because the stranded lines then follow a closer that stands alone;
  - text an older version has since written in another form, or without the marker. With another closer in it, the next refresh strands the lines below that pointer once more;
  - lines a `rule_out` on an older version moved above the block in Out of scope. The block itself heals;
  - a hand-written line among the stranded ones. It is kept, and so are they.
- What stays in Out of scope goes on being read as hand-ruled items and has to be deleted by hand.

A hand-written line inside a block that has not been damaged is still replaced, as the opener says, if no pointer above it holds a closer. If one does, it is kept.

An older server beside this one still reads the block by the old rule, so its refresh damages such a Map again. Not run separately: it is the old code on the same block.

A stranded opener that a `rule_out` moved above the block can still be taken for the block's own, so later writes refresh that one and leave the real block stale. That is the gap this Ticket lists under Out of scope.

### Criteria

The third criterion is ticked for its first half, the rule in `AGENTS.md`. Its second half, how a refusal is worded, does not apply, because nothing is refused; `edit_map` still refuses a marker in its own values. The tests were seen to fail against `95c7f61`, not `67428bf`: 32 fail there, the three steps among them. The tests for layouts whose pointers hold no closer pass on both.

Checks on the final code: `pnpm run check`, `pnpm test` (1120 tests) and `pnpm run build` pass.

## Comments

**Decided at triage: neutralize, do not refuse.** A resolve or a drop closes a Ticket, and the pointer line in the Map is only a view of it, so the way that view is drawn is no reason to fail the call. A refusal would also come too late for a Ticket that already holds such a value: it is on disk, and every refresh renders it again.

This is the rule of `frontier-v1.raw-text-lines`: stored text stays as the caller gave it, and the place that shows it makes it harmless. So the frontmatter and the tool results keep the exact value, and only the line written to `map.md` differs, in a way that still reads as what was said. It applies to every stored text on a pointer line, the name, title and link as well as the gist and the reason.

**The triage decision changed after review: the text is left alone and the reader is fixed.** This replaces "neutralize" in the comment above. "Do not refuse" stands, for the reasons given there.

The first build, `308c787`, wrote the marker's `<!--` as `<\!--` in the pointer line. An independent review failed it: Markdown drops that backslash only outside a code span, and a gist that names a marker will most likely put it in backticks, so the Map showed a backslash nobody wrote. The fault is on the reading side. The server writes its own closer alone on a line, and a pointer is always one line that opens with `- [`, so the reader can tell the two apart and the text needs no change. The escape is out again.

The review's two minor findings went with it. `AGENTS.md` no longer says that every tool result keeps the exact text, which was wrong for a gist holding a line break or a tab. The test that created a filename with `<` and `>`, which Windows does not allow, is gone.
