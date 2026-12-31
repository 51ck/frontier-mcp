---
frontier: ticket
title: A gist or drop reason holding a GENERATED marker corrupts the Map on every refresh
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "A GENERATED marker in a name, title, gist or reason no longer breaks the Map: the pointer line writes its `<!--` with a backslash, visible only in a code span, and the Ticket keeps the exact text"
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

Neutralized, not refused. `renderPointers` in `src/storage/markdown/header-doc.ts` writes `<\!--` for each `<!--` that opens what the reader's own `GENERATED_MARKER` matches. How a block is read is unchanged.

- Before: `- [T1 — First](issues/1-t.md) — kept <!-- /GENERATED --> tail ## X`
- After: `- [T1 — First](issues/1-t.md) — kept <\!-- /GENERATED --> tail ## X`

The Ticket's frontmatter keeps the text as given, and a tool result renders it as any other. Markdown shows `<\!--` as `<!--`, but not in a code span, where the backslash stays visible. That cost is accepted and pinned by a test.

The replacement runs on the finished line, after folding, and looks ahead without consuming, because one match can run over a second marker behind it.

### Which forms did harm

Measured on `95c7f61`: 18 forms in the name, title and gist or reason, and those a filename can hold in the filename, for both blocks, over four refreshes.

- Harm: every form the block expression takes for the closer. That is `<!-- /GENERATED -->`, tight or spaced, in any case, beside an opener or inside an unfinished one. In a title, gist or reason also a tab, line break or no-break space around `/GENERATED`, because folding turns those into a space.
- In Out of scope `edit_map` also read the stranded pointer lines back as hand-ruled items, which this Ticket had not seen.
- No harm: an opener alone, a closer with more text in it (`<!-- /GENERATED x -->`), and unfinished or misspelled forms. The first two are neutralized all the same, because the reader's expression takes them for markers. The rest are not markers, and their lines stay as they were.
- A filename cannot hold `/`, so only an opener can stand in the link. The replacement covers it too; no test does, because Windows reserves `<` and `>` in a filename.

### A Map already damaged

The next refresh still ends at the raw closer in the old line, so it strands what follows that closer one last time. The block it writes is clean, and every later refresh leaves the file byte-identical. No refresh removes the stranded lines, and in Out of scope they go on being read as hand-ruled items.

By hand, after one refresh on the fixed version: the first closer after the opener that starts a line is the block's own, so keep it and delete only the rest of a pointer behind it on that line. Elsewhere in the section delete only what is stranded: a closer with the rest of a pointer behind it, and a repeat of a pointer the block already holds. Every other line stays. Done before that refresh, the raw closer in the old line would strand its tail again; and without the block's own closer, a hand-written line below it would fall inside the block and go at the next refresh.

Healing them in the reader was built once and taken out: it deleted hand-written lines. The comments below hold the three decisions. No Ticket in this repository holds a marker in its name, title, gist or reason in a form that did harm, so nothing here needs it.

### Criteria

The first criterion holds for a Map that is not damaged yet; a damaged one is described above. The third is ticked for its first half, the rule in `AGENTS.md`. Its second half, how a refusal is worded, does not apply, because nothing is refused. The tests were seen to fail against `95c7f61`, not `67428bf`: 26 fail there, the three steps among them. The tests for lines without a marker pass on both.

Checks on the final code: `pnpm run check`, `pnpm test` (1113 tests) and `pnpm run build` pass.

## Comments

**Decided at triage: neutralize, do not refuse.** A resolve or a drop closes a Ticket, and the pointer line in the Map is only a view of it, so the way that view is drawn is no reason to fail the call. A refusal would also come too late for a Ticket that already holds such a value: it is on disk, and every refresh renders it again.

This is the rule of `frontier-v1.raw-text-lines`: stored text stays as the caller gave it, and the place that shows it makes it harmless. So the frontmatter and the tool results keep the exact value, and only the line written to `map.md` differs, in a way that still reads as what was said. It applies to every stored text on a pointer line, the name, title and link as well as the gist and the reason.

**The triage decision changed after review: the text is left alone and the reader is fixed.** This replaces "neutralize" in the comment above. "Do not refuse" stands, for the reasons given there.

The first build wrote the marker's `<!--` as `<\!--` in the pointer line. An independent review failed it: Markdown drops that backslash only outside a code span, and a gist that names a marker will most likely put it in backticks, so the Map showed a backslash nobody wrote. The fault is on the reading side. The server writes its own closer alone on a line, and a pointer is always one line that opens with `- [`, so the reader can tell the two apart and the text needs no change. The escape is out again.

The review's two minor findings went with it. `AGENTS.md` no longer says that every tool result keeps the exact text, which was wrong for a gist holding a line break or a tab. The test that created a filename with `<` and `>`, which Windows does not allow, is gone.

**Three decisions, the last one stands.**

1. Neutralize the marker in the pointer line, do not refuse it. Built, and review failed it because the backslash shows inside a code span.
2. Leave the text alone and let the reader tell the block's own closer from one in a pointer. Built, and review failed it by running it: a refresh or a `rule_out` deleted a hand-written bullet shaped like a pointer, which `95c7f61` keeps; the Ticket in `issues/.md`, whose pointer has no name, was missed, so its Map still grew; and text behind the block's own closer left a second copy of a pointer.
3. Back to the first, with its cost accepted. Telling the server's lines from a person's by their shape cannot be made safe, and losing a person's line is worse than the defect fixed here. The escape is one replacement, covers every pointer whatever its name, touches no hand-written text, and an older server reads the result correctly too.

The cost: in a code span the Map shows `<\!--`. The Map is a derived view, the pointer links to its Ticket, and the Ticket keeps the exact text. Damaged Maps are not healed; they stop growing.
