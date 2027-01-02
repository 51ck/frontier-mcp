---
frontier: ticket
title: Which search and retrieval capabilities Frontier agent workflows actually need
kind: decision
type: research
status: resolved
triage: ready-for-human
blocked_by: []
answer_gist: get_board gains optional status, kind, triage, tags, match and match_any over every Effort; text search always reads bodies; narrowed lines show blocks=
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
- [x] Each capability is marked must-have or optional, with a real query and its result
- [x] The dependents requirement is checked against what `get_tickets` and `get_board` return today
- [x] Tool boundaries and token costs are stated
- [x] Proposed Tickets or changes to existing ones are listed, none created without the maintainer
- [x] The maintainer has decided which capabilities are in

## Answer

Decided by the maintainer on 2027-01-02. This is the one specification of search. Where the text or the brief of `Tik4z0t`, `Tiovvu9`, `T1g1ezn`, `filter-by-tag` or `Tmnx44b` says otherwise, this holds. Points marked (build) are the orchestrator's detail within the decision, and a builder who finds one wrong says so.

**Arguments of `get_board`, all optional**

- `effort`: one Effort. Left out, every Effort in the workspace.
- `status`: a list of `open`, `claimed`, `resolved`, `dropped`, `takeable`; a Ticket fits when one of them does. `takeable` is exactly what a Board marks `>`. It is a filter value and never a Status: it reaches neither the domain type nor a file.
- `kind`, `triage`: one value each.
- `tags`: a list. The Ticket carries every one, compared whole, case ignored.
- `match`: a list of texts. Every one occurs in the Ticket.
- `match_any`: a list of texts. At least one occurs in the Ticket.
- Different arguments combine with AND, `match` with `match_any` included. An empty list, a blank entry and a bare string in place of a list are refused.
- With neither `effort` nor a filter the call is refused, and the message names `list_efforts` and the filters: every Board at once is about 18,000 tokens.
- With `effort` alone the result is byte-identical to the one before.

**What a text matches**

- A literal, case-insensitive substring; spaces belong to it. Each run of whitespace, line breaks included, counts as one space on both sides. No regex, fuzzy matching or ranking.
- It is looked up in the id or name, title, `answer_gist`, `dropped_reason`, and always in the body, comments and code included. The title and the body count together: one term may be in the one and another in the other. One term never spans two fields or two sections. (build)
- The id or name is what a Board line opens with: the id, or for a Ticket without one its bare name. Not the full `<effort>.<name>`, because then a word of an Effort's slug would hit every Ticket in it, and not the filename of a Ticket that has an id.
- A heading line belongs to its own section for matching, as a `get_tickets` section read returns it. So a text may run from the heading into the paragraph below, and never across the next `##` heading.
- Tags, other frontmatter keys, Maps and Specs are not searched. (build)
- Bodies are read fresh on every call, and nothing read is kept.

**A narrowed result**, meaning any call with a filter or without `effort`

- The opening line gives the exact count and the filters. With text it also gives how many hit on id, name, title, gist or reason alone and how many needed the body.
- No Destination and no Spec opening. Lines are grouped under `<slug>:`, in `list_efforts` order and Board order, and an Effort with nothing to show is left out.
- A line is the Board line, `>` included, and for an `open` or `claimed` Ticket also `blocks=` after `blocked_by=`: its `open` and `claimed` dependents as `get_tickets` shows them, ten and then a count, absent when there are none. A plain Board and `list_efforts` do not show it.
- With text there are two groups: first the Tickets whose summary fields alone satisfy the whole search, then, under `in the text:`, those that needed the body. Each of the second has one indented line below it: its section when it has one, and the excerpt `Tu3qzvu` allows, around the first place in the body of a term its summary fields lack.
- With text, 20 Tickets at most are shown, then one line with the exact number left out, how many of those are unfinished, and how to narrow. Places go to the first group before the second, and in each to unfinished Tickets before finished ones, then by Board order. (build)
- Without text every unfinished Ticket is shown. Finished ones are cut at 20, with the same line, only when `effort` is left out. (build)
- The Frontier, `blocks=` and warnings are computed over the whole workspace before anything is filtered.
- Warnings kept: the workspace's own, and dangling Edges, dropped blockers, `wontfix` and stale claims of the Tickets shown. One more line, only when it applies, counts the files of the Efforts read that no filter saw: the excluded ones, the unmarked look-alikes, which `list_efforts` names `unmarked`, because such a file can hold the text while the search says zero, and the unread ones, those only while their Effort holds no Ticket, because beside Tickets they are notes.

**Nothing found is an answer, not an error**

- With text, every term given, in `match` and in `match_any` alike, with its own count under the filters that are not text, and for a term with spaces also how many Tickets hold its words apart.
- With text, a word that Maps and Specs were not searched.
- A given tag that no Ticket of the Efforts read carries is named, with the tags in use there, most used first, ten and then a count, or that there are none.

**Across the seam** the body search is one optional method of `StorageDriver`: the exported interface is implemented by others, so without it a call with text is refused, and never answered from the summary fields alone. It returns excerpts and sections, never a body.

**Tool boundary:** all of this is `get_board`. Eight tools stay eight, and `list_efforts` and `get_tickets` do not change. The server's instructions do not mention search; their wording is measured, so that is `frontier-search.search-instructions`.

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

2027-01-02, orchestrator: before the maintainer decided, two researchers who did not know of each other, on Opus 5.6 and GPT Astra 6.3, judged the five recommendations above at `66474b2` (210 Tickets, 41 unfinished). They ran no model sessions. The orchestrator recounted the hit counts below with a script of its own, and all agreed.

- **Recommendations 1, 2 and 4:** both agreed, with changes that are in the answer.
- **Recommendation 3 changed.** `disconnect`, `orphan`, `zombie`, `exit`: 0 Tickets hold all four, 24 hold any. An agent looking for a duplicate does not know the wording, and a zero makes it file one. Astra asked for an any-of argument at once, Opus for counts of each term on a zero now and any-of later. Both are in. `worktree` and `claim`: 18 hold both, 108 either.
- **Recommendation 5 changed.** It went against the requirement under "Given" above. Astra wanted dependents on every narrowed result, Opus on `takeable` alone. Cost on the 28 takeable lines: 28 tokens naming unfinished dependents, 56 naming all with full names. Whether an agent misreads the field is not tested.
- **Schema cost**, by registering candidates: 173 tokens today, 344 to 373 with the arguments, 266 to 273 as one string `q`.
- **Left out, and additive later:** an offset for paging, excluding a tag, any-of for tags, a title-only search, text search in Maps and Specs.
