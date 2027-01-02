---
frontier: ticket
title: Which search and retrieval capabilities Frontier agent workflows actually need
kind: decision
type: research
status: open
triage: ready-for-human
blocked_by: []
---

## Context

Maintainer direction, 2026-11-30, relayed to the orchestrator thread: the choice between typed
filter arguments and one query string `q` on `get_board` is deferred again. Syntax is chosen after
the capabilities are known, from concrete use cases, not for flexibility for its own sake. The
maintainer first leaned to `q` for flexibility and wants that tested against real workflows.

This Ticket decides what search and retrieval must do. It does not choose `q` or typed, and nothing
is built from it directly.

## Given

- Baseline: filtering Tickets by the applicable frontmatter fields.
- Explicit requirement: when FrontierMCP returns a Ticket, it includes the Tickets that directly
  depend on it, kept distinct from the Tickets it is blocked by.

## To establish

- Free text: over what content, how it matches, whether anything is ranked, whether an excerpt is
  returned.
- Metadata: which fields, single or several values, negation.
- Effort scope: one Effort, several, the whole workspace.
- Graph relations: prerequisites and dependents, direct against transitive, and whether traversal
  belongs to search or to retrieval.
- Tool boundaries: what belongs on `get_board`, on `get_tickets`, on neither. Eight tools stay eight.
- Compact stable ids in results, and what each capability costs in schema and result tokens.
- Must-have against optional, with real queries and results from this tracker.

## Prior work, not to be redone

- `Tqlzf8v` (resolved) and `docs/research/2026-11-13-ticket-search.md`: three kinds of search earn a
  place; a query language was left out.
- `Tb0znxz` (resolved, `19e030f`): `get_tickets` shows `blocks=`, and a resolve says what it freed.
- `Tvndqat` (resolved): `get_tickets` `sections`.
- `docs/research/2026-11-24-search-request-language.md` and its independent review, recorded on
  `tag-filter-rules`.
- `Tik4z0t`, `Tiovvu9`, `T1g1ezn`, `Tmnx44b`, `Tu3qzvu` in `frontier-v1`, and `filter-by-tag` here.

## Acceptance criteria

- [x] A dated research document in `docs/research/` names this Ticket and lists the capabilities with evidence from real workflows
- [ ] Each capability is marked must-have or optional, with a real query and its result
- [x] The dependents requirement is checked against what `get_tickets` and `get_board` return today
- [ ] Tool boundaries and token costs are stated
- [ ] Proposed Tickets or changes to existing ones are listed, none created without the maintainer
- [ ] The maintainer has decided which capabilities are in

## Comments

2026-11-30, orchestrator: research delivered as `docs/research/2026-11-30-search-capabilities.md` (Opus researcher; uncommitted in the main checkout). Findings as reported; the orchestrator has not checked the document against its summary, and it has had no independent review yet.

**Evidence base:** 33 local transcripts from 2026-11-08 on. 78 `get_board` calls, 61 of them in 8 sweeps of 3 to 11 Boards (about 70,400 tokens): four asked what is takeable or open, three were duplicate checks before filing, one an audit. Outside the tool, 8 greps filtered frontmatter across Efforts and about 22 searched Ticket or Map/Spec text. One author's tracker and three weeks of sessions.

**Proposed must-have:**
1. One read across every Effort, grouped by Effort. All 11 Boards cost 14,258 tokens; the takeable Tickets alone are 30 lines, 963 tokens.
2. A Status filter taking several values, plus takeable. "Open" in practice meant open or claimed.
3. Kind and Triage role filters. Takeable, build and `ready-for-agent` returned zero Tickets on the day, about 10 tokens against 14,258.
4. Literal text match over summary fields and bodies, every Status, one 160-character excerpt per body-only hit. Real searches mostly hit only in bodies.
5. Terms that must all occur, as well as any-of. For `claim` and `blocked`: any-of 94 Tickets, all-of 25.
6. An opening line with exact counts, and a cap with an exact remainder. Rendering only.
7. Direct dependents on every Board line.

**The dependents requirement is partly met.** `get_tickets` shows `blocks=` beside `blocked_by=` (Tb0znxz); the labels are distinct. Board lines, `create_tickets` lines and most `update_ticket` results show none. Smallest change: `blocks=` on each Board line that has dependents, rendered as `get_tickets` renders it, no new argument: 132 tokens on the 90-line `frontier-v1` Board (2.0%), 311 across all Boards; 24 and 53 if only on open and claimed lines. Wrinkle: `blocks=` writes another Effort's Ticket as `Tik4z0t@frontier-v1`, which is not valid input.

**Proposed out:** transitive traversal (deepest live chain 5, largest live set 6), "blocked by X" as a filter, `type`, Unimported keys, lifecycle gaps, a chosen subset of Efforts, regex, fuzzy, ranking, embeddings, recency, saved searches, paging. **Optional:** tags (no Ticket here carries one), claim holder and staleness, Map/Spec hits, each blocker's Status on `get_tickets`.

**Schema cost of the must-have set (estimated, not registered and counted):** about 150 to 200 tokens typed, 88 to 107 as one string.

**Proposed Tickets, none created:** a Board line shows what each Ticket blocks (build); search can require every term (decision); builder and reviewer agents read Tickets through FrontierMCP (50 of 64 find-this-file greps came from subagents with no FrontierMCP tools).

**Open for the maintainer:**
1. Dependents on every Board line, or only open and claimed lines. Researcher recommends every line.
2. All-terms matching in the first text build, or later. Recommends the first build.
3. Whether a body search counts Map/Spec hits in its opening line without carrying their text. Recommends yes.
4. Which of the seven are in.

Still unrecorded: the maintainer's 2026-11-24 answers on `Tu3qzvu` exist only in thread `mcp:ea92bfec`, positions 23 and 38 to 40.

2027-01-02, orchestrator: the questions were put to the maintainer again, with fresh counts on this tracker at `b54259c`. 208 Tickets, 41 unfinished.

**What changed since the research of 2026-11-30:**

- `list_efforts` now lists the unfinished Tickets up to 40, so "what can I take" needs no Board there. This tracker has just passed 40 and shows ten of 28 takeable ones.
- All 11 Boards cost about 18,300 tokens, 14,258 in November. The lines of the unfinished Tickets are about 1,300 of them, and the 3 takeable builds that are `ready-for-agent` are 3 lines.
- Claude Code loads the schema of `get_board` only when an agent looks it up, so the 80 to 130 tokens by which one string `q` is shorter are not paid by every session.

**Text search:** 14 words that name features or topics here were looked up in id, title, gist and dropped reason, and then in the bodies. Every one had more Tickets that hold it in the body alone. Examples, summary fields then body alone: `stale` 9 and 43, `watcher` 8 and 23, `reopen` 2 and 26, `alwaysLoad` 0 and 2, `sqlite` 0 and 3. The words were chosen by hand, and it is one tracker.

**Open for the maintainer, each with the recommendation given:**

1. Typed arguments or one string `q`. Recommended: typed.
2. Whether a text search always reads the bodies. Recommended: always, hits in title or gist first, so there is no `bodies` argument.
3. Several words in one search. Recommended: all must occur in the Ticket; another phrasing is another call.
4. Tags. Recommended: a `tags` filter, all given tags required, case ignored, no exclusion, not shown on a Board line.
5. Whether a Board line also shows what the Ticket blocks. Recommended: no, `get_tickets` shows it already.

2027-01-02: the answers that the comment of 2026-11-30 calls unrecorded stand on `Tu3qzvu` since today.
