# Search and retrieval capabilities that agent workflows use

Date: **2026-11-30**. Ticket: **`frontier-search.search-capabilities`** (Which search and retrieval
capabilities Frontier agent workflows actually need,
[`search-capabilities.md`](../../.scratch/frontier-search/issues/search-capabilities.md)).
Related: `Tqlzf8v`, `Tb0znxz`, `Tvndqat`, `Tik4z0t`, `Tiovvu9`, `T1g1ezn`, `Tu3qzvu`, `Tmnx44b`,
`frontier-search.tag-filter-rules`, `frontier-search.filter-by-tag`, `frontier-v1.claim-blockers`,
`frontier-v1.graph-diagnostics`.

Answers: which capabilities search and retrieval must have, judged by what agents in this
repository looked for in the tracker, how they found it, and what that cost. It does not choose
between typed arguments and a query string. Where a capability's schema cost depends on that
choice, the range is given.

> **Dated snapshot, not a contract.** Per the `docs/research/` rule in [AGENTS.md](../../AGENTS.md),
> this records what ran and what was read on its date. Do not update it in place. The 2026-11-13
> and 2026-11-24 documents stand for what they cover: the needs taxonomy, matching technique,
> body-search timing, prior art and the schema-cost measurements are theirs and are cited, not
> redone.

Every claim is marked one of three ways:

- **[measured]**: it ran here; the method is in [Method](#method-and-its-limits).
- **[read]**: read from a transcript, a source file or a Ticket; the location follows.
- **[inference]**: my reasoning from the other two.

## Short answer

Agents asked the tracker five questions often enough to count, and the tool surface answers none
of them in one call. In 33 sessions since 2026-11-08 they made 78 `get_board` calls; 61 of them sat
in 8 sweeps of three to eleven Boards, about 282KB (~70,400 tokens), to answer "what is takeable",
"what is open" or "is this already filed" **[measured]**. A further 8 shell commands filtered
frontmatter with `grep` across Efforts, and about 22 searched Ticket or Header doc text for a term
**[measured, hand-classified]**.

The must-haves follow from that:

1. **One read across every Effort**, grouped by Effort.
2. **Filters on Status (with "takeable", and several values at once), Kind and Triage role.**
3. **A literal text match over the summary fields and over bodies**, with an opening line that
   counts exactly what was and was not searched, and a cap with an exact remainder.
4. **Two terms that must both occur**, as well as terms of which any may occur.
5. **Direct dependents on every Board line**, the explicit requirement. It is met today on
   `get_tickets` only.

Tags, Unimported keys, lifecycle gaps, claim holder and staleness, `type`, transitive traversal,
a subset of Efforts, Map and Spec text, regex, fuzzy matching, ranking, embeddings, recency, saved
searches and paging have no use case in the evidence that the five above do not already cover.
They are optional or out.

The dependents requirement is **partly met**. `get_tickets` shows `blocks=` beside `blocked_by=`.
A Board line, a `create_tickets` line and an `update_ticket` result do not. The smallest change
is a rendering change with no argument: `blocks=` on each Board line that has dependents. It
costs 132 tokens on the 90-line `frontier-v1` Board, 2.0% of its 6,714 **[measured]**.

## Method and its limits

- **Transcripts.** Every local Claude Code transcript of this project
  (`~/.claude/projects/-Users-epee-Projects-frontier-mcp/`, 149 files with subagents, 2026-08-06 to
  2026-11-30) was parsed by a throwaway script kept in the session scratchpad and not committed.
  Every tool call whose name is `mcp__frontier__*`, or whose input mentions `.scratch`, was
  extracted with its result size. The analysis covers calls from 2026-11-08, when FrontierMCP had
  its current read tools, and excludes this research agent and the builder running beside it.
- **Mapping to threads.** Transcripts were matched to T3 threads by start time and first message:
  `04d7b811` is thread `43541d43-821f-40dc-95b1-fac2ab201fdc` (its first message, "list the open
  tickets", matches); `7a677230` is `mcp:ea92bfec-8ba2-44de-b8a5-442d7afd73bf`; `dffd2236` is
  `f1d8bbf3-5ee6-41dc-a19a-2b7e2c17ed21`; `b1b745f0` is `d0f848a7-79a8-428d-b5c3-4d7448e1bd9e`;
  `9fc505a9` is the orchestrator `12993a1b-1ade-4e72-8bef-1b669773487c`; `bb4a8959` is the
  cross-worktree claims research thread. Older transcripts (`fcfab0c2`, `70552d07`, `d8c6dc42`,
  `6b12a23a`) belong to threads no longer listed and are cited by transcript id and call index.
  Positions given as `#n` are the index of the tracker-relevant call within that transcript or
  subagent; positions given as "pos n" are T3 thread positions.
- **Classifying shell commands** was a regular-expression pass, then a reading by hand of every
  command the pass called a lookup. Of 483 shell or file calls touching `.scratch` since
  2026-11-08, 262 were housekeeping (git status and diff, test fixtures that create a `.scratch`,
  scratchpad paths) and are not counted. The hand classification is one reader's judgement.
- **Measuring the tracker.** The working tree's `.scratch/` (commit `67428bf` plus the uncommitted
  marker migration: 160 Tickets in 11 Efforts, 713,500 bytes of Ticket files, 12 Header docs) was
  copied to the scratchpad and read through the real driver (`createMarkdownDriver`), the real
  Board renderer (`boardFor`, `renderBoard`) and the real `renderNamedFrom`. A narrowed or
  cross-Effort result was simulated by keeping the real Board lines of the matching Tickets under
  one `effort:` heading per Effort, plus one opening line. Text hits use a case-insensitive
  substring over the same fields `Tiovvu9` names and over bodies returned by `readTickets`.
  Excerpts were cut at 160 characters, snapped inward to whole words, by a script cruder than a
  build would be.
- **Tokens** are bytes divided by four, the repository's convention (`test/support/tokens.ts`).
- **One author.** Every Ticket and every transcript here is this maintainer's or their agents'.
  The counts show which questions this workflow asks and what they cost on a tracker of this
  shape. They are not a sample of how anyone else files, tags or searches. In particular, zero
  tags and zero Unimported keys here say nothing about a repository that uses them.
- **Unfavourable end.** Costs are given for the largest Board (`frontier-v1`, 90 lines), the
  whole workspace (11 Boards) and the longest searches observed, not for a typical Effort.
- **Not read:** the Codex thread `ce321871…` (no local Claude transcript), transcripts before
  2026-11-08, and any repository other than this one. No timing was taken; the 2026-11-13
  document's timings stand.

## 1. What agents looked for

### FrontierMCP calls since 2026-11-08

| Tool | Calls | In main sessions | In subagents |
| --- | --- | --- | --- |
| `update_ticket` | 152 | 152 | 0 |
| `get_board` | 78 | 63 | 15 |
| `create_tickets` | 33 | 31 | 2 |
| `get_tickets` | 26 | 20 | 6 |
| `list_efforts` | 11 | 10 | 1 |
| `edit_map` | 5 | 4 | 1 |
| `check_tracker` | 2 | 2 | 0 |

**[measured]** Four of 63 subagents made any FrontierMCP call. The `builder` and `reviewer` agent
types list only file and shell tools **[read: the agent-type listing in this session]**, so their
lookups went to `grep` and `cat` by construction. That is a tool-availability gap, not a search
gap, and their 50 id-to-file lookups and 25 body reads are left out of what follows.

### Multi-Board sweeps

Eight times an agent read three or more Boards within 90 seconds **[measured]**:

| Transcript, call | Date | Boards | Bytes | What it was for |
| --- | --- | --- | --- | --- |
| `04d7b811` #1–11 (thread `43541d43` pos 6–16) | 11-20 | 11 | 51,702 | "list the open tickets" |
| `6b12a23a` (main) | 11-08 | 7 (+1 before) | 16,502 | Duplicate check before filing GitHub issues #41, #42 |
| `70552d07` 10:38 | 11-12 | 8 | 30,179 | Planning: takeable builds to sequence |
| `70552d07` 15:25 | 11-12 | 7 | 30,546 | "let's see what the task can we take" |
| `fcfab0c2` 11-13 13:15 | 11-13 | 3 | 23,688 | Duplicate check before filing four findings |
| `fcfab0c2` 11-18 19:02 | 11-18 | 7 | 34,983 | "list current frontier" |
| `9fc505a9` #3–9 (orchestrator) | 11-30 | 7 | 38,330 | Status audit at session start |
| `9fc505a9` subagent "File five unfiled findings" #9–19 | 11-30 | 11 | 55,816 | Duplicate check before filing five findings |

61 of the 78 `get_board` calls, ~282KB, ~70,400 tokens. Four sweeps asked what is takeable or open,
three were duplicate checks, one was an audit. The purposes are **[read]** from the agent's own
text before each sweep, except `6b12a23a`, where the reasoning names only the `frontier-v1` check
and the seven further Boards are **[inference]** from the sequence.

Two pieces of reasoning say why a sweep cannot be shortened today **[read]**:

- `43541d43` pos 5: "Efforts with frontier at zero can still hold open blocked tickets, so I
  can't skip them. I'll fetch all 11 boards in parallel."
- The file-five subagent, after 11 Boards: "No Board line covers any of the five. Grepping
  `.scratch/` and docs for the key terms." A Board line carries no body, so a Board cannot rule a
  duplicate out.

### Shell fallbacks, by what was sought

From 221 shell or file calls that looked something up in `.scratch/` **[measured, then
hand-classified]**:

| Sought | Commands | Main / sub | Examples |
| --- | --- | --- | --- |
| A Ticket's file from its id, to read or diff it | 64 | 14 / 50 | `ls .scratch/*/issues \| grep -- -T38-` |
| A whole body or Header doc read by path | 59 | 27 / 32 | `cat .scratch/frontier-v1/issues/*T71*` |
| Frontmatter filtered across Efforts | 8 | 7 / 1 | `fcfab0c2` #2: every `status: (open\|claimed)` with id, kind, triage, `blocked_by` |
| A term anywhere in the tracker | 9 (over 30 terms) | 4 / 5 | `bb4a8959` #3 `worktree`; file-five #20, 18 terms in one loop |
| A term in a Map or Spec | 4 | 2 / 2 | `bb4a8959` #4 "session-start digest", found only in `ticket-names/map.md` |
| Prose that names a Ticket id | 9 | 3 / 6 | `grep -rn "T38\b" .scratch -l` before a renumbering |
| A passage in a Ticket already known | 4 | 2 / 2 | `43541d43` `grep -i docker` in `T99` |
| A census of body structure | 6 | 0 / 6 | which sections hold checkboxes, for `add_criteria`'s design |

The frontmatter filters were: open and claimed Tickets with their fields (`fcfab0c2` #2,
`d8c6dc42` #76), every `needs-triage` Ticket not resolved (`fcfab0c2` #19, #45), open Tickets
grouped by Triage role (`fcfab0c2` #44), Status counts (`7a6ae9f3` #4), titles and Statuses of one
Effort with `blocked_by` (`fcfab0c2` subagent #8), and `claimed_by` across git history
(`bb4a8959` #5) **[read]**.

The text searches are the data for free text. What they looked like **[read]**:

- **They searched `docs/` too.** Eight of the nine workspace-wide searches also named another
  directory, mostly `docs/`. A tracker search can only ever cover `.scratch/`; ADRs and research
  stay with `grep` (AGENTS.md: "Scope stops at `.scratch/`").
- **Co-occurrence, not single words.** Five of the file-five loop's 18 terms were two words joined
  by `.*` (`literal.*GENERATED`, `ancestor.*\.mcp\.json`, `offline.*machine`); `bb4a8959` #3 used
  `worktree.*claim|claim.*worktree`; `dffd2236` #6 used phrase alternatives around "claim" and
  "blocked"/"not takeable" within 40 characters.
- **Alternatives in one call.** The 18-term loop is 18 queries for 5 findings; `anyOf`, `oneOf`,
  `combinator` and `schema walker` were four phrasings of one thing.
- **Reference-shaped terms.** `skills/list`, `2026-07-28`, `/GENERATED -->`, `.mcp.json`,
  `expected_revision`, and ids. Literal matching suits them; a tokenizer would split them.
- **An empty result was acted on.** `dffd2236` #6 returned nothing; the agent then read the
  `frontier-v1` Board (25,493 bytes) and filed `frontier-v1.claim-blockers`, whose body says "No
  Ticket, doc or test settles whether a blocked Ticket may be claimed".

### Reads that a Board could not answer

- **Standalone work.** `43541d43` pos 21–27: "I'm counting a Ticket as standalone when it is
  takeable, has no Edges in or out", then one `get_tickets` of 13 bodies, 41,934 bytes. On
  2026-11-20 no read showed dependents; `Tb0znxz` was built later that night. The bodies were also
  read to judge size and staleness, so how much of the 41,934 bytes the graph alone would have
  saved is **[inference]**, not measured.
- **The overnight run never re-read the Frontier.** After pos 16 the main agent made no `get_board`
  call through nine Tickets **[measured]**, although AGENTS.md User Preferences says to
  "Re-evaluate the Frontier after each Ticket". It worked from the plan it made at 12:40. Whether
  the cost of a sweep deterred it is **[inference]**; the resolve result's `now takeable:` line
  now gives that answer for free.

## 2. What the skills and the consumer doc ask

**[read]** from `.agents/skills/*/SKILL.md`, `docs/agents/issue-tracker.md` and
`docs/agents/frontier-consumer.md`:

| Source, step | The question it puts to the tracker | Served today by |
| --- | --- | --- |
| `frontier-consumer.md` step 3 | Is there an open Ticket for this friction already? | `get_board` on `frontier-v1` and `get_tickets` on near matches; one Effort only |
| `triage` "Show what needs attention" | Which Tickets are unlabelled, `needs-triage`, or `needs-info` with activity since the last notes, oldest first? | One Board per Effort; "oldest" and "activity since" have no field |
| `triage` step 1(b) | Was this rejected before? | Nothing; the equivalent here is a dropped Ticket's reason or a Map's Out of scope |
| `wayfinder` "Work through the map" 1–2 | The Map, then the first Frontier Ticket in order | `edit_map` read, `get_board` |
| `wayfinder` 3 | Related or closed Tickets, on demand | `get_tickets` by name |
| `to-tickets` | The Edges a new breakdown declares | `create_tickets`; reads nothing |
| `implement-spec` 1, 6 | The task graph, then whether a merge changed the Frontier | `get_board`; a resolve's `now takeable:` |
| `implement` | One Ticket by reference | `get_tickets` |
| AGENTS.md User Preferences | Takeable `ready-for-agent` build Tickets, re-evaluated after each | A Board per Effort |

Two of these cannot be served from what the schema holds. "Oldest first" and "activity since the
last triage notes" need a time the schema does not record; `claimed_at` is the only timestamp, and
the 2026-11-13 document already left recency to `git log`.

## 3. Use cases, measured on this tracker

Today's cost is the calls an agent makes now; the ideal is one read returning only the deciding
lines, simulated with real Board lines. Workspace today: 160 Tickets; 113 resolved, 40 open,
2 claimed, 5 dropped; 103 build, 57 decision; 137 carry an id, 23 are named by their file
**[measured]**. All 11 Boards together cost 14,258 tokens; `frontier-v1` alone 6,714.

### UC1. What is takeable now, across the workspace

Real: four sweeps above (`43541d43`, `70552d07` twice, `fcfab0c2` 11-18). Today: `list_efforts`
plus 11 `get_board`, 12 calls, 14,258 tokens, read by eye for `>`.

Ideal: the takeable Tickets of every Effort, each line as a Board shows it. Today that is 30 lines
under 8 Effort headings, 963 tokens **[measured]**, one fifteenth of the sweep. Its first lines:

```
effort: frontier-hive
> T106  Per-file invalidation: re-parse only the Tickets whose revision changed  build/open  triage=needs-info
effort: frontier-launch
> T44  How adoption gets observed when the tracker can live anywhere  decision/open  triage=ready-for-human
> T46  What must be true before a stranger is invited to look  decision/open  triage=ready-for-human  blocked_by=T42,T43
```

### UC2. The overnight selection

Real: AGENTS.md User Preferences; the `Tik4z0t` capture (19,800 characters of `frontier-v1` to
mark one Ticket); `70552d07` 15:25. Today: 12 calls, 14,258 tokens.

Ideal: takeable, Kind build, Triage role `ready-for-agent`. Today the answer is **no Ticket at
all** **[measured]**: every takeable build Ticket is `needs-triage`, `ready-for-human`, `wontfix`
or `needs-info`. One opening line saying "0 Tickets" is about 10 tokens. Reading eleven Boards to
learn that nothing qualifies is the costliest form of this question, and an unattended run asks
it after every Ticket.

### UC3. Every open Ticket

Real: `43541d43` "list the open tickets" (11 Boards, 51,702 bytes), with `grep` equivalents in
`fcfab0c2` #2 and `d8c6dc42` #76. The question was open **or claimed**: the agent's answer was
"40 open and 2 claimed, across 9 Efforts".

Ideal: Status open or claimed, every Effort: 42 lines, 1,406 tokens **[measured]**. With open
alone it is 40 lines, 1,326. One Status at a time costs a second call for the two claimed
Tickets; both greps above wrote `open|claimed`.

### UC4. The triage sweep

Real: `fcfab0c2` #19 and #45 (every `needs-triage` file, then `grep -v` resolved ones), #44 (open
Tickets grouped by role); the `triage` skill's "Show what needs attention".

Ideal: Triage role `needs-triage`, Status open: 12 lines, 431 tokens **[measured]**, among them
`frontier-v1.claim-blockers`, `frontier-v1.graph-diagnostics` and `frontier-v1.edge-retarget`.
The role alone returns 17 lines and 783 tokens, because 5 resolved or dropped Tickets still carry
`needs-triage`. The role filter needs the Status filter beside it to be useful, which is what the
greps did with `grep -v`.

### UC5. Is this already filed

Real: three duplicate-check sweeps and `dffd2236` (a failed `rg`, then a 25,493-byte Board). The
file-five subagent spent 11 Boards and an 18-term loop on five findings.

Ideal, in two reads, as `Tmnx44b` plans:

1. The open and claimed Tickets of every Effort, for the caller to judge paraphrase by title:
   UC3's 42 lines, 1,406 tokens.
2. A literal match over every Status, bodies included. The real terms, today **[measured]**:

| Terms | Summary-field hits | Body-only hits | Result, Board lines + one 160-char excerpt per body hit | Whole bodies of the body hits |
| --- | --- | --- | --- | --- |
| `worktree` | 1 | 8 | 73 + 358 tokens | 11,147 |
| `retarget` | 1 | 6 | 33 + 254 | 10,104 |
| `anyOf` or `combinator` | 1 | 2 | 30 + 88 | 2,626 |
| `skills/list` or `Skills over MCP` | 0 | 1 | 0 + 47 | 911 |
| `docker` | 0 | 4 | 0 + 180 | 4,813 |
| `watcher` | 8 | 21 | 552 + 942 | 24,890 |

Summary fields alone would have found none of the `skills/list` or `docker` hits and one of nine
`worktree` hits. These counts include Tickets filed by the very sessions that searched, so they
overstate what those sessions could have found then; the summary-against-body proportion is the
point.

### UC6. Was this decided, or ruled out

Real: `dffd2236` #6, the claim-on-a-blocked-Ticket question; `bb4a8959` #3–4, prior thinking on
cross-worktree claims, whose answer was in the `ticket-names` Map; the `triage` skill's prior-
rejection check.

Ideal: a match over gists, dropped reasons and bodies, with several terms that must all occur.
For "claim" and "blocked": any of the two hits 94 Tickets (15 by summary field, 79 by body);
both hits 25 **[measured]**. On one line, as `.*` asked, it is 11 **[measured over whole files,
frontmatter included]**. "claim" with "not takeable" in one Ticket: 1. "worktree" with "claim":
4 Tickets against 71 for either word. Without a way to require both, this question returns most
of the tracker or needs as many calls as words.

The prior-rejection half is cheap: all 5 dropped Tickets with their reasons are 742 tokens.

### UC7. What names this Ticket in prose

Real: nine `grep` calls for ids, among them `T38` before a renumbering and `T97` while auditing a
stranded branch. Ideal: the id as a literal term over bodies. `T38`: 5 summary hits, 10 body-only;
`Tvndqat`: 1 and 6 **[measured]**. This is UC5's body match with an id as the term; nothing
further is needed.

### UC8. What this Ticket blocks, and what must land first

Real: `43541d43` pos 21–27, "no Edges in or out". Today `get_tickets` answers it per Ticket
(`blocks=`), and a Board line answers only the blocked-by half.

The graph, **[measured]**: 103 Edges, 13 of them across Efforts, none dangling, none to a dropped
Ticket. 64 of 160 Tickets have a dependent; the most any has directly is 4 (`T42`, `T65`). Over
live Tickets only (open or claimed, 42 of them, 12 not takeable), the longest chain is five deep
and crosses two Efforts: `search-capabilities` → `tag-filter-rules` → `Tik4z0t` → `Tiovvu9` →
`T1g1ezn`. The largest live set of everything one Ticket unblocks is 6
(`frontier-search.search-capabilities`, 1 directly); the largest set of live Tickets that must
land first is 5 (`T1g1ezn`, 2 directly).

UC3's 42-line read carries every live Edge on its lines. A caller holding it can work out both
transitive sets in its own context, at no further cost. Transitive answers from the server would
save nothing a live read does not already give.

### UC9. A passage in a Ticket already known

Real: four, among them `docker` in `T99` and `<effort>` in `T52`–`T55`. `get_tickets` `sections`
narrows a read to a heading; an excerpt-bearing body match narrowed to those Tickets would be
cheaper still. No real case lacked an answer, only a cheaper one.

### UC10. Claims

Real: `bb4a8959` #5, a survey of every `claimed_by` value across git history, which no scan holds.
Today 2 Tickets are claimed (`T60`, `T79`), both by `claude` and both past 24 hours **[measured]**.
The Board's stale-claim warning already names them; a filter adds nothing at this size.

### UC11. Tags

Real: none. No transcript filtered by tag, and no Ticket here carries one: the tags in use are an
empty list **[measured]**. The only `hotfix` in the tracker is in `filter-by-tag` and
`tag-filter-rules` themselves.

## 4. Dimension by dimension

### Metadata filtering

| Field | Verdict | Deciding use case |
| --- | --- | --- |
| Status, one or several values | **Must** | UC3: open or claimed, written that way in every `grep` that did it |
| Takeable (derived) | **Must** | UC1, UC2; four sweeps |
| Kind | **Must** | UC2: the overnight rule names build |
| Triage role | **Must** | UC4; UC2 names `ready-for-agent` |
| Negation | Optional | Seen once, `grep -v` resolved, which is open-or-claimed-or-dropped: several values cover it |
| `type` | Out | No use; `wayfinder` reads it from one Ticket |
| Tags | Optional | No use here (UC11); `frontier-search`'s Destination asks for it, and other repositories may use tags |
| `claimed_by`, stale claim | Optional | UC10; the Board warning already names stale claims |
| Has Unimported keys, missing lifecycle field | Out | 0 Tickets with Unimported keys; the Board counts both already |

Combinations seen: takeable with Kind and Triage role (UC2); Status with Triage role (UC4);
Status with text (UC5 and UC6, where the search must cover resolved and dropped). All combine by
AND. No real question combined two fields by OR.

### Effort scope

**Must: one Effort, or every Effort.** Every sweep read every Effort or one. **Out: a chosen
subset**; no case. A cross-Effort result names each Ticket's Effort once per group, so a bare file
name stays unambiguous to the reader. As input, a bare name works while only one Effort has it,
and the 23 file-named Tickets here are all distinct **[inference from no `AmbiguousName` in the
transcripts; not measured directly]**. Where two Efforts share a name, the line would need the
full `<effort>.<name>`; see Result identity.

### Free text

- **Over which content.** **Must:** id or name, title, `answer_gist`, `dropped_reason`, and body,
  with the comment log. The real terms were body terms (UC5, UC7). **Optional:** Map and Spec
  text. Four real lookups needed it, one of them (`session-start digest`) answerable nowhere else;
  12 Header docs hold 95,902 bytes. The 2026-11-13 decision left them out as read whole; a count of
  Header doc hits in the opening line would keep the result honest without carrying their text.
- **Matching.** **Must:** literal, case ignored. Every real term was literal or a literal phrase;
  regex was used only to say "both words".
- **Several terms.** **Must, both:** any of several (the 18-term loop, phrasings of one thing) and
  all of several within one Ticket (seven real patterns). Within one Ticket rather than on one
  line: line-level co-occurrence is regex in disguise, and a Ticket is the unit returned.
- **Order.** Board order within each Effort, summary hits before body hits, as `Tiovvu9` and
  `T1g1ezn` specify. No real search needed ranking: the agent read every hit. **Out:** ranking.
- **Excerpts.** **Must, for body-only hits.** For `watcher`, 21 body-only hits cost 942 tokens
  with one 160-character excerpt each and 24,890 as whole bodies **[measured]**. The maintainer
  answered `Tu3qzvu` on 2026-11-24 in thread `mcp:ea92bfec`: rule protects cost and context
  (pos 23, Q1), excerpt only on a body match (Q2), never a whole body or section (Q3), 160
  characters, "the size of an oldschool sms" (pos 38, Q4), snapped to whole words (pos 38–40, Q6),
  a hit above the first heading keeps its excerpt (Q5), one excerpt per body-only hit (Q7), never
  across a section edge (Q8). **None of this is recorded on `Tu3qzvu`** **[read: the Ticket's
  body]**; it lives only in the thread.

### Graph relations

| Relation | Verdict | Where |
| --- | --- | --- |
| Direct blockers | Have | Board line and `get_tickets` |
| Direct dependents | **Must** (the requirement) | Retrieval: every Board line; have on `get_tickets` |
| Transitive, either way | Out | UC8: a live cross-Effort read carries every live Edge; largest live set 6 |
| "Blocked by X" as a filter | Out | It is X's `blocks=`; no real case asked for it as a filter |
| "Blocked" as a Status-like filter | Optional | Open and not takeable: 12 Tickets, 398 tokens; a live read shows it as lines without `>` |
| Cross-Effort Edges | Have | 13 here; rendered on both reads |
| Dangling, dropped, duplicate blockers | Have, on the Board | 0 of each here; `graph-diagnostics` covers itemizing them |

Traversal belongs in **retrieval**, shown when a Ticket is returned, and only one step deep. It
does not belong in search.

### Result identity

How each path names a Ticket **[read: the renderers; measured on live reads]**:

| Path | The Ticket itself | Its blockers | Its dependents |
| --- | --- | --- | --- |
| Board line | Bare name or id | Bare, `T9@beta`, `beta.name`, `name?` | Not shown |
| `get_tickets` header | Id, or `<effort>.<name>` | As stored: bare, id or `<effort>.<name>`; no `?`, no Status | Board form, `T9@beta` included |
| `create_tickets` line | `<effort>.<name>` | Board form | Not shown |
| `update_ticket` result | Id, or `<effort>.<name>` | Not shown | Only those a resolve freed or a drop stranded |

Everything shown is valid input except `T9@beta`. Passing `Tik4z0t@frontier-v1` to `get_tickets`
returns `not found: Tik4z0t@frontier-v1 (name it 'Tik4z0t')` **[measured]**: one wasted call, then
recovery. The decoration is deliberate (AGENTS.md: "The `@<effort>` is never input").

One inconsistency is worth knowing. On a single `get_tickets` header the two lists use different
forms: `frontier-search.filter-by-tag` shows `blocked_by=tag-filter-rules,Tik4z0t,…`, while
`frontier-search.tag-filter-rules` shows `blocks=filter-by-tag,Tik4z0t@frontier-v1`
**[measured]**. The id `Tik4z0t` alone is valid input everywhere and four characters shorter.

A cross-Effort result needs nothing new: a Ticket with an id is named by its id, which is global,
and one named by its file sits under its Effort's heading. Only if two Efforts share a file name
does the reader need the full form, and then the existing `AmbiguousName` refusal lists both.

## 5. The dependents requirement

"When FrontierMCP returns a Ticket, it includes the list of other Tickets that directly depend on
it, kept distinct from the Tickets it is blocked by."

| Path that returns a Ticket | Blockers | Dependents | Status |
| --- | --- | --- | --- |
| `get_tickets` block | `blocked_by=` | `blocks=`, ten then a count (`Tb0znxz`, `19e030f`) | **Met** |
| `get_tickets` duplicate claimants | Each claimant's header, as above | As above | **Met** |
| `get_tickets` on a diagnosed name | None | None | Not applicable: the file is not a Ticket, and an Edge to it dangles |
| `get_board` line | `blocked_by=` | None | **Unmet** |
| `create_tickets` line | `blocked_by=` | None | Mostly moot: a new Ticket's only dependents are siblings, shown on their own lines, or an older dangling Edge that now resolves (0 here) |
| `update_ticket` result | None | Resolve: `now takeable:`; drop: `now blocked by a dropped Ticket…` | Partly: a subset, by design |

**Verdict: partly met.** The only path that returns a Ticket in full meets it. The path agents
use most, 78 calls against 26 **[measured]**, does not.

**The smallest change** is rendering only, with no argument and no schema cost: a Board line ends
with `blocks=` when the Ticket has dependents, rendered exactly as the `get_tickets` header renders
it (`renderNamedFrom`, ten then a count). Measured on today's Boards **[measured]**:

| Board | Lines | Lines with dependents | Board tokens | Added tokens |
| --- | --- | --- | --- | --- |
| `frontier-v1` | 90 | 31 | 6,714 | 132 (2.0%) |
| `frontier-ids` | 11 | 10 | 1,706 | 50 (2.9%) |
| `ticket-names` | 11 | 7 | 1,154 | 38 (3.3%) |
| All 11 Boards | 160 | 64 | 14,258 | 311 (2.2%) |

Variants: on open and claimed lines only, 24 tokens on `frontier-v1` and 53 across the workspace;
a count instead of names, 78 on `frontier-v1`, saving 54 and losing the names a caller needs next.
Every narrowed or cross-Effort read lists mostly live Tickets, so it would carry the full rendering
at a cost near the live-only variant.

**Naming.** `blocked_by=` and `blocks=` are distinct: different words, both directional, the
second the inverse of the first, as on GitHub ("blocked by", "blocking"). A reader cannot take one
for the other once the pair has been seen together, and a Board line would show them together.
Nothing new is proposed. What a reader can misread is one form: `T9@beta` in `blocks=` looks like
input and is not.

## 6. Must-have, optional, out

| Capability | Verdict | Deciding use case | Schema tokens | Result tokens, measured |
| --- | --- | --- | --- | --- |
| Every Effort in one read | Must | UC1, UC3; 8 sweeps, ~70,400 tokens | ~0–15 (`effort` optional; description) **[inference]** | Narrows below |
| Status, several values, with takeable | Must | UC1–UC3 | Typed 33 one value, 64 several; in a string ~0 above its base **[2026-11-24]** | 963 takeable; 1,406 open or claimed |
| Kind | Must | UC2 | Typed 13 | 10 for UC2's zero result |
| Triage role | Must | UC4, UC2 | Typed 28 | 431 |
| Text over summary fields, any Status | Must | UC5, UC6 | Typed 42 | 30–552 for the real terms |
| Text over bodies, with one 160-char excerpt per body-only hit | Must | UC5–UC7; most real hits were body-only | Typed 21 | 47–942 for the real terms, against 911–24,890 whole |
| All terms required, besides any term | Must | UC6, seven real patterns | Typed one more argument ~20 **[inference]**; in a string ~0–5 **[inference]** | 25 hits against 94 for claim/blocked |
| Opening line: count, fields searched, bodies searched or not | Must | UC2's zero; `dffd2236`'s empty `rg` | 0 | ~10–20 |
| Cap with exact remainder | Must | 94 hits for claim/blocked | 0 | ~15 |
| `blocks=` on Board lines | Must | The requirement; UC8 | 0 | 132 on `frontier-v1`, 311 workspace |
| Tags | Optional | No use (UC11) | Typed 71 for three, or ~33 as one object; in a string ~0 **[2026-11-24, review]** | Unmeasurable: no tags |
| Header doc hits counted | Optional | Four real lookups | 0 if always on | Not measured |
| Blocker Status on `get_tickets` | Optional | `claim-blockers` | 0 | ~10 for four Tickets' Edges |
| Negation, claim holder, stale claim, "blocked" | Optional | Seen once or not at all | 13–33 each typed | Small |
| `type`, Unimported keys, lifecycle gaps | Out | No use | — | — |
| A subset of Efforts | Out | No use | — | — |
| Transitive traversal, "blocked by X" filter | Out | UC8 | — | — |
| Regex, fuzzy, ranking, embeddings | Out | Every real term was literal; regex only expressed "both" | — | — |
| Recency, "oldest first", "activity since" | Out | No field; `git log` answers it | — | — |
| Saved searches, paging, a fields projection | Out | No use; the cap asks the caller to narrow | — | — |

Typed costs are the 2026-11-24 document's per-argument measurements against the 155-token
`get_board` entry. Its whole-language figure was 88 tokens added for every filter at once, 102 with
the Triage roles named per the review recorded on `tag-filter-rules`. So the must-have set costs
roughly **150–181 tokens typed** (as briefed, then with several Statuses) plus whatever "all
terms" costs, against **roughly 88–107 as one string**. That is the whole difference the syntax
decision trades, about 45–115 tokens a session **[inference from measured parts]**.

One input that decision named: the review recorded on `tag-filter-rules` said what would favour a
string is "the predicate list reaching four or more (Unimported keys, Edges)". This research finds
no use for either as a filter. The list does not grow that way. It does grow in two places the
review did not count: several Statuses, and all-terms matching.

## 7. Tool boundaries

Eight tools stay eight. Every capability above is either an optional argument on `get_board` or a
rendering change.

- **`get_board`**: the cross-Effort read, the Status, Kind and Triage role filters, the text
  match, the body match with its excerpt, the opening line and the cap. One call answers UC1–UC7.
- **`get_tickets`**: nothing new is needed for search. `blocks=` is there; `sections` covers UC9
  well enough. Showing each blocker's Status, and rendering cross-Effort dependents in input form,
  are optional rendering changes.
- **Rendering only, no argument**: `blocks=` on Board lines; the count line; the cap line; a
  Header doc hit count, if wanted.
- **`check_tracker`**: graph problems itemized with their holders, which is
  `frontier-v1.graph-diagnostics`, not search.
- **Nowhere**: transitive traversal, recency, saved searches.

## 8. Proposed Tickets

None created. Titles and criteria for the maintainer to accept, change or refuse.

**A. A Board line shows what each Ticket blocks.** Kind build, `frontier-v1`.

- A Board line of a Ticket with dependents ends with `blocks=`, rendered as the `get_tickets`
  header renders it: bare in the same Effort, the Board's cross-Effort form otherwise, ten named
  then a count.
- A line with no dependents is byte-identical to today's.
- A narrowed or cross-Effort read, once built, carries it on every line.
- The added cost is pinned in `test/read-path-cost.test.ts` on the marked fixture, and the cost on
  a Board of `frontier-v1`'s size is recorded.
- The tracker doc's tool table and revision say so.

**B. Search can require every term, not only any.** Kind decision, `frontier-search`, ready for
the maintainer. It decides whether a text match takes terms of which all must occur in one Ticket
as well as terms of which any may, and how the opening line states which. Criteria: decided with
the real lookups of this document as the test set; the cost of the chosen form measured. It
belongs with the syntax decision, since its cost depends on it.

**C. (Outside search) Builder and reviewer agents read Tickets through FrontierMCP.** Kind build,
this repository's agent configuration. 50 of 64 id-to-file lookups were subagents without the
server. Criteria: a builder handed a Ticket name reads it with `get_tickets`; the change is
measured on one overnight-shaped run. Raised because it is where most fallbacks came from, not
because search fixes it.

## 9. Proposed changes to existing Tickets

- **`Tik4z0t`**: the brief's `status` takes one value; UC3 needs open or claimed in one call.
  Add: Status accepts several values. Add the UC2 query and its zero result as the example that
  must work. Add: narrowed lines carry `blocks=` once A lands. Its blocking Edge to
  `tag-filter-rules` stays.
- **`Tiovvu9`**: add the all-terms semantics B decides. Record the measured summary-against-body
  split of the real terms (UC5), which is stronger evidence for `T1g1ezn` than its 2026-11-13
  queries.
- **`T1g1ezn`**: add a criterion for a Header doc hit count in the opening line, or record that
  Header docs stay unsearched. Replace "whatever the excerpt decision allows" with the 160-character
  rule once `Tu3qzvu` is resolved.
- **`Tu3qzvu`**: record the maintainer's answers of 2026-11-24 (thread `mcp:ea92bfec`, pos 23 and
  38–40) on the Ticket. They decide it and exist nowhere in the tracker.
- **`Tmnx44b`**: the step becomes one cross-Effort read of open and claimed Tickets (1,406 tokens
  today), then a match over every Status with bodies, several terms, all required where the
  finding is a combination. State the cost measured after the builds.
- **`filter-by-tag`**: no use case in this tracker. Keep it open and unblocked by nothing new, but
  note that it is optional, and add the trigger for building it: the first repository observed to
  tag.
- **`tag-filter-rules`**: its tag questions can wait with `filter-by-tag`. Its syntax question
  should be decided over the must-have set of section 6, which has no tags in it.

## 10. Open design questions

1. **`blocks=` on every Board line, or on open and claimed lines only?** 132 tokens on the largest
   Board against 24. Recommendation: every line. It is one rule matching `get_tickets`, 2.0% at the
   worst Board, and narrowed reads are mostly live lines anyway.
2. **Must all-terms matching be in the first text build, or follow it?** Recommendation: in the
   first build. Seven of the real patterns asked for it, and without it UC6 returns 94 Tickets.
3. **Do Header docs count in a body search?** Recommendation: count their hits in the opening line
   and carry no text, so a search never says "nothing" when the answer is in a Map.
4. **Should cross-Effort Tickets in `blocks=` render as input?** `Tik4z0t` against
   `Tik4z0t@frontier-v1`. Recommendation: leave it; the Board's rule is deliberate and the failure
   recovers in one call with a hint. Revisit if transcripts show the wasted call recurring.

## What could not be verified

- **Whether the patterns generalize.** One maintainer, one repository, about three weeks of
  sessions. Another team's agents may filter by tags, by holder, or by time.
- **The purpose of the `6b12a23a` sweep** beyond its first Board, and how much of the overnight
  13-body read the graph alone would have saved.
- **Hand classification.** The counts of text, id and Header doc lookups rest on one reading of
  each command.
- **Hit counts at the time of each search.** Measured on today's tracker, which includes Tickets
  those sessions filed.
- **Schema costs of the new forms** (all-terms matching, an optional `effort`, several Statuses in
  a string). Estimated from the 2026-11-24 measurements, not registered and counted.
- **Real token counts.** Bytes divided by four throughout.
- **The Codex thread** and any transcript before 2026-11-08.
