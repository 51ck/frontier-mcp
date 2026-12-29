# A request language for `get_board`

Date: **2026-11-24**. Ticket: **`frontier-search.tag-filter-rules`** (How a tag filter matches,
combines and is discovered,
[`tag-filter-rules.md`](../../.scratch/frontier-search/issues/tag-filter-rules.md)). Revisits one
exclusion made by **`Tqlzf8v`** on 2026-11-13, "a query language", recorded in
[`2026-11-13-ticket-search.md`](./2026-11-13-ticket-search.md) section 6.
Related: `Tik4z0t`, `Tiovvu9`, `T1g1ezn`, `Tu3qzvu`, `Tmnx44b`, `frontier-search.filter-by-tag`.

Answers: which filter and search combinations `get_board` should take, and whether to express them
as typed optional arguments, as one request language in a string argument, or as a mix. The
maintainer's prompt was "we probably can make a complex request language here". This is evidence
and a recommendation. It decides nothing.

> **Dated snapshot, not a contract.** Per the `docs/research/` rule in [AGENTS.md](../../AGENTS.md),
> this records what primary sources said and what ran on this machine on its date. Do not update it
> in place. The 2026-11-13 document stands for everything it covers and this one does not redo it:
> the needs taxonomy, matching technique, body-search timing and result shape are its findings.

Every claim is marked one of three ways:

- **[sourced]** — a primary source said it; the URL follows. Every URL was fetched on 2026-11-24.
- **[measured]** — it ran here; the method is in [What was examined](#what-was-examined).
- **[inference]** — my reasoning from the other two.

## Short answer

Build one string argument, `q`, in the syntax of GitHub issue search, and keep it small: a space
is AND, a comma is either, a leading `-` negates. No `OR` keyword, no parentheses, no comparison
operators, no sort. It replaces the typed `status`, `kind`, `triage`, `match` and `bodies` that
`Tik4z0t`, `Tiovvu9` and `T1g1ezn` brief, and it carries the tag filter.

The reason is the one this project decides by. The typed design with tags adds 220 tokens to
every session and the language adds 88 **[measured]**. The word "complex" is the part of the
prompt the evidence does not support: the saving exists only while the whole language fits in one
sentence of description.

## What was examined

- **FrontierMCP** at commit `67428bf` (v4.0.0), branch `worktree-agent-a77eb8e1ab975e3c8`.
- **Schema cost.** A throwaway script, kept outside the repository, registered each candidate
  `get_board` on an `McpServer` from `@modelcontextprotocol/server` 2.4.0 with zod 4.6.7, listed
  tools through a real client over a linked in-memory transport, and counted
  `JSON.stringify(entry)` — title, description, input schema and annotations. That is the method
  of "the cost of extra" in `test/read-path-cost.test.ts`. A second script listed the real
  server's eight entries the same way.
- **Token counts** are the repository's convention, bytes divided by four
  (`test/support/tokens.ts`). No real tokenizer was run. JSON Schema is mostly punctuation and
  short keys, which a real tokenizer may count differently from prose; the direction of that error
  was not measured.
- **A writing probe.** Four fresh model sessions, one per pair of {Claude Haiku, Claude Sonnet} x
  {typed design A, language design B}. Each got one tool entry exactly as `tools/list` returns it,
  the list of Statuses and Triage roles, and 18 tasks, and wrote the arguments it would send. One
  run each. The answers came back as text, not through tool-use decoding, and I scored them by
  hand against the grammar in section 2. It is two models from one vendor and 18 tasks: an
  indication of which mistakes happen, not a rate.
- **No timing was measured.** Every filter here runs over the cached scan, and body search was
  timed on both core types on 2026-11-13. Parsing a string of under a hundred characters was not
  timed.
- **Prior art** was read from vendor documentation and from source at recorded commits:
  `github/github-mcp-server` at `c6b62954`, `gastownhall/beads` at `78624109`,
  `atlassian/atlassian-mcp-server` at `352a02b0`.

This repository's own Tickets were used to measure cost and for nothing else. They are one
author's, and no count from them appears below as evidence of how anyone tags or searches.

## 1. The 2026-11-13 exclusion, and whether it holds

The earlier document gave one sentence: "`bd query`, JQL and GitHub qualifiers all exist because
their callers are humans typing into one box. Here every filter is already a named, typed
argument."

I disagree with it, on three counts.

**The first half is wrong about who calls these languages today.** GitHub's MCP server hands its
qualifier syntax to agents. Its lexical `search_issues` describes the tool as "Search for issues in
GitHub repositories using issues search syntax already scoped to is:issue" and the argument as
"Search query using GitHub issues search syntax" **[sourced:
https://github.com/github/github-mcp-server/blob/c6b62954c062b3ad779f4e208716e09cb4a723e0/pkg/github/issues.go,
lines 1954–1958]**. Atlassian's server exposes `searchJiraIssuesUsingJql`, "Search Jira work items
using JQL" **[sourced:
https://support.atlassian.com/atlassian-rovo-mcp-server/docs/supported-tools/]**. The earlier
document listed both tools and did not draw the conclusion.

**The second half was true of the filters known on that date and is less true now.** `status`,
`kind` and `triage` are closed sets of one value each, which is what a typed enum is for. Tags
shipped in 4.0.0 as an open set of arbitrary strings, and the tag filter needs any, all and not.
Typed, that is three more arguments. Filtering on Unimported keys would be two more.

**It was not measured.** Section 2 measures it, and the typed design costs two and a half times
what the language does.

What I keep from it: both products pass through a language that existed before their MCP server
did, with its own parser, documentation and years of text for models to have learned from. Nobody
surveyed invented a language for an agent tool. Beads has one in its CLI, `bd query`, and its MCP
server does not expose it; `list` takes typed `labels` ("AND filter: must have ALL labels") and
`labels_any` ("OR filter: must have at least one") **[sourced:
https://github.com/gastownhall/beads/blob/78624109904655d7a4609f27d34eb0982cd8963f/integrations/beads-mcp/src/beads_mcp/server.py,
lines 410–432; its eighteen tool names hold no `query`]**. FrontierMCP would be the first of this
group to write a dialect. That is the argument for borrowing GitHub's syntax whole and inventing as
little as possible.

The other exclusions of 2026-11-13 are untouched by this. Regex, fuzzy matching, ranking, a
tokenized index and embeddings are matching techniques. A request language is syntax for the same
literal filters, and it reopens none of them.

## 2. Three candidates

All three keep `effort` (optional, omitted for every Effort) and `root` as typed arguments. They
are scope, not filters. Costs are of the whole `get_board` entry, against 155 tokens today
**[measured]**. The eight entries together cost 3,087 **[measured]**.

### A. Typed throughout

What `Tik4z0t`, `Tiovvu9` and `T1g1ezn` brief, plus three tag arguments. Added to the schema's
`properties`:

```json
"status":   {"description":"takeable: only the Frontier.","type":"string",
             "enum":["open","claimed","resolved","dropped","takeable"]},
"kind":     {"type":"string","enum":["build","decision"]},
"triage":   {"type":"string","enum":["needs-triage","needs-info","ready-for-agent","ready-for-human","wontfix"]},
"match":    {"description":"Literal text, case ignored, any of: id, title, gist, dropped reason.",
             "anyOf":[{"type":"string"},{"type":"array","items":{"type":"string"}}]},
"bodies":   {"description":"With match: search Ticket bodies too.","type":"boolean"},
"tags":     {"description":"Carries every one of these tags, exact.","type":"array","items":{"type":"string"}},
"any_tags": {"description":"Carries at least one.","type":"array","items":{"type":"string"}},
"not_tags": {"description":"Carries none.","type":"array","items":{"type":"string"}}
```

Each argument alone, added to today's entry **[measured]**: `status` 33, `kind` 13, `triage` 28,
`match` 42, `bodies` 21, `tags` 27, `any_tags` 23, `not_tags` 21. The tool description grows by 13
to say that filters combine.

### B. One request language

One argument replaces all eight:

```json
"q": {"description":"Filter, GitHub issue-search style: terms AND, a comma is either, - negates. is:open|claimed|resolved|dropped|takeable kind:build|decision triage:<role> tag:a,\"b c\" -tag:d in:body. Other words and \"quoted phrases\" match id, title, gist or dropped reason literally, case ignored.","type":"string"}
```

It names no Triage role. `create_tickets` and `update_ticket` already enumerate the five in every
session, so `triage:<role>` leans on context the caller has paid for.

The grammar this document scores against, and the one I would build:

- `q` splits on whitespace outside double quotes. Every term must hold.
- A term is `[-]qualifier:value[,value…]` or `[-]value[,value…]`. A comma between values means
  any one of them. A leading `-` negates the term.
- Qualifiers are `is`, `kind`, `triage`, `tag` and `in`. `in:` takes `body` and nothing else.
  Repeating `tag:` requires both, as repeating `label:` does on GitHub.
- A value is bare, or a JSON string in double quotes. A tag is written as `get_tickets` shows it
  in `tags=`, where `renderTags` already JSON-quotes any tag holding whitespace, a comma or a
  quote. No new quoting rule exists.
- A term with no qualifier is literal text over id, title, `answer_gist` and `dropped_reason`,
  case ignored, as `Tiovvu9` specifies.
- **An unquoted term holding a colon whose prefix is not one of the five qualifiers is refused.**
  So is a value outside its qualifier's set. Text holding a colon is written in quotes.

The last rule is the one that matters. Without it `staus:open` becomes a text search with no hits,
and the result says nothing matched. The 2026-11-13 document named that failure, in Beads' words,
"cannot silently answer no". It is also how "A tool refuses an argument it does not define" reaches
inside a string.

### C. Typed fields, operators inside the tag entries

`Tik4z0t`'s typed fields as briefed, `match` and `bodies`, and one `tags` array whose entries carry
the operators:

```json
"tags": {"description":"Every entry must hold. \"a\": carries tag a. \"a|b\": either. \"-a\": does not.",
         "type":"array","items":{"type":"string"}}
```

A variant, C2, has no operators in strings: `tags` takes strings and inner arrays, an inner array
meaning any one of, and `not_tags` excludes.

### Schema cost, side by side

| Candidate | Entry, tokens | Added to today's 155 | Share of all eight entries |
| --- | --- | --- | --- |
| Today | 155 | — | — |
| Planned as briefed, no tag filter | 305 | +150 | +4.9% |
| **A**, typed with three tag arguments | 375 | +220 | +7.1% |
| A with `status` taking one or several | 406 | +251 | +8.1% |
| A with enums checked in the handler and most descriptions cut | 294 | +139 | +4.5% |
| A plus `has`, `where` and a `blocked` Status | 458 | +303 | +9.8% |
| **B**, the language | 243 | +88 | +2.9% |
| B plus `has:`, `x.<key>:` and `is:blocked` | 251 | +96 | +3.1% |
| B described in one line, quoting untaught | 197 | +42 | +1.4% |
| **C**, operators in tag entries | 341 | +186 | +6.0% |
| C2, nested arrays and `not_tags` | 374 | +219 | +7.1% |

All **[measured]**. Four things in it:

- B costs less than what is already planned without any tag filter, 88 against 150.
- B's cost barely moves as predicates are added. Unimported-key and Edge predicates cost 8 tokens
  in B and 83 in A. A language pays for a new predicate with a few words in one description; a
  typed argument pays for a property, a type, an `items` and a description every time.
- Stripping A to its cheapest, 139, still leaves it 51 above B, and it buys that by taking the
  enums out of the schema, which is the thing typed arguments were for.
- The 42-token B was not probed and I would not ship it. It tells the caller nothing about commas
  or quotes.

### The six tasks

Arguments as each design takes them. Tokens are of the JSON arguments **[measured]**.

| Task | A | tokens | B | tokens |
| --- | --- | --- | --- | --- |
| Overnight: takeable builds, ready-for-agent | `{"status":"takeable","kind":"build","triage":"ready-for-agent"}` | 16 | `{"q":"is:takeable kind:build triage:ready-for-agent"}` | 13 |
| Open Tickets tagged `hotfix` | `{"status":"open","tags":["hotfix"]}` | 9 | `{"q":"is:open tag:hotfix"}` | 7 |
| Duplicate check before filing | `{"status":"open"}` | 4 | `{"q":"is:open"}` | 4 |
| Its follow-up over closed work | `{"status":"resolved","match":["stale board","watcher","invalidate"]}` | 17 | `{"q":"is:resolved \"stale board\",watcher,invalidate"}` | 14 |
| Resolved Tickets mentioning watcher, bodies too | `{"status":"resolved","match":"watcher","bodies":true}` | 13 | `{"q":"is:resolved watcher in:body"}` | 9 |
| Needs-triage sweep | `{"triage":"needs-triage"}` | 6 | `{"q":"triage:needs-triage"}` | 7 |
| Open, tagged A or B, not C | `{"status":"open","any_tags":["A","B"],"not_tags":["C"]}` | 14 | `{"q":"is:open tag:A,B -tag:C"}` | 8 |

In C the last row is `{"status":"open","tags":["A|B","-C"]}`, 9 tokens, and in C2
`{"status":"open","tags":[["A","B"]],"not_tags":["C"]}`, 13. Every other row of C is A's.

Per call the designs are within a few tokens of each other. The call is not where the money is.
The schema is, because every session pays for it and most sessions make few filtered reads.

### How a malformed request fails

Both fail as a tool result with `isError: true`, which is where the MCP specification wants input
validation errors, because they "contain actionable feedback that language models can use to
self-correct and retry" **[sourced:
https://modelcontextprotocol.io/specification/2025-11-25/server/tools]**.

A's refusals come from the SDK and cost nothing to write **[measured on this server and on a
candidate]**:

- `{"staus":"open"}`: `Input validation error: Invalid arguments for tool get_board: Unrecognized key: "staus"`, 22 tokens.
- `{"tags":"hotfix"}`: `… tags: Invalid input: expected array, received string`, 29 tokens.
- A `status` outside the set, when `status` is a string-or-array union: `… status: Invalid input`,
  21 tokens. It does not say what is allowed. A free error is not always a good one.

B's refusals have to be written, tested and kept. Drafts, counted as drafted:

- `q: unknown qualifier "in:title". in: takes body. Qualifiers: is kind triage tag in. Quote text that holds a colon.` 29 tokens.
- `q: unknown qualifier "staus:". Qualifiers: is kind triage tag in. Quote text that holds a colon.` 24 tokens.

A refused call and its retry cost roughly the call, the message and the call again, 60 to 80
tokens **[inference from the figures above; the framing a client adds around a tool call was not
measured]**. B saves 132 tokens a session over A. So on tokens alone B loses only if it causes
about two more refused calls than A in an average session, counting the sessions that never
filter.

Two things a strict schema gives that B gives up **[inference from sourced facts]**:

- Clients that turn on constrained decoding get it for A and not for the inside of `q`.
  Anthropic's strict tool use "guarantees Claude's tool inputs match your JSON Schema"
  **[sourced: https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use]**,
  and OpenAI's strict mode makes calls "reliably adhere to the function schema" **[sourced:
  https://developers.openai.com/api/docs/guides/function-calling]**. Both constrain the JSON, and a
  string is valid JSON whatever it says. OpenAI does offer a grammar over free-text tool input,
  for its own custom tools; MCP's `inputSchema` is JSON Schema and has no place to carry one.
- The schema is the documentation in A. In B the grammar lives in one description and in
  `docs/agents/issue-tracker.md`, and the two can drift.

### What the probe showed

18 tasks: the six above, then harder ones — a tag with a space, a tag with a comma, text with a
colon, a path with a colon, both of two tags, a negated tag, a negated Status, two Statuses at
once, an OR across two fields, a title-only match. **[measured, one run per cell, scored by hand]**

| | A, Haiku | A, Sonnet | B, Haiku | B, Sonnet |
| --- | --- | --- | --- | --- |
| Right, one call | 13 | 15 | 14 | 15 |
| Right, in several calls | 3 | 3 | 0 | 1 |
| Said it cannot be done | 1 | 0 | 3 | 1 |
| Would be refused | 0 | 0 | 1 | 1 |
| Runs and returns the wrong set | 1 | 0 | 0 | 0 |

- **The six tasks came back identical and correct in all four cells.** Both models wrote
  `tag:A,B -tag:C` and `tag:backend tag:perf` unprompted; the description never says that
  repeating `tag:` means both.
- **B answered two tasks in one call that cost A two or three.** "Not resolved" is
  `-is:resolved` against three calls, and "open or claimed builds" is `is:open,claimed kind:build`
  against two. A typed `status` that takes several values fixes the second for 31 more tokens and
  not the first.
- **B's two refusals are the two mistakes one would predict.** Haiku wrote `is:open,tag:urgent`
  for the cross-field OR, stretching "a comma is either" across qualifiers. Sonnet wrote
  `in:title`, which GitHub has and this does not. Under the grammar above both are refused with a
  message. Under a lenient parser both would return a wrong set without a word.
- **Quoting an odd tag was the weak spot.** The description probed did not show a quoted tag.
  Sonnet wrote `tag:"needs review"` anyway and Haiku said it could not be done; neither found a
  way to write a tag holding a comma. The description in section 2 now shows `tag:a,"b c"`, which
  costs 2 tokens and was not re-probed.
- **A's one wrong set** was Haiku reading "closed ones included" as "closed ones only". That is the
  task's wording, and the same model got it right under B. I count it against neither design.
- Haiku declined the title-only task under both designs, correctly: nothing in either matches a
  title alone. Sonnet's typed answer used `match`, which also reads the id and gist; I counted it
  right.

Nothing here separates the two designs on the tasks that will be most of the traffic. On the odd
ones, A never produced a refused call and B produced two in 36.

## 3. Prior art

Added to the 2026-11-13 survey, which is not repeated.

**GitHub issue search.** A space is AND, a comma inside one qualifier is OR, a hyphen is NOT, and
multi-word values take double quotes. `label:bug label:resolved` "matches issues with the labels
"bug" and "resolved"", `label:bug,resolved` matches either, and `-label:bug` excludes; "Search is
not case sensitive" **[sourced:
https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests]**.
Explicit `AND` and `OR` with parentheses "up to five levels deep" exist on the issues page:
`(type:"Bug" AND assignee:octocat) OR (type:"Feature" AND assignee:hubot)`; without them "GitHub
will treat a space between statements as an `AND` operator" **[sourced:
https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/filtering-and-searching-issues-and-pull-requests]**.
Candidate B is the first sentence of this paragraph and none of the second.

**GitHub's MCP server.** `list_issues` is typed: `state`, `labels` (a string array), `since`,
`field_filters`, ordering and paging. `search_issues` takes one `query` string **[sourced:
https://github.com/github/github-mcp-server/blob/c6b62954c062b3ad779f4e208716e09cb4a723e0/README.md]**.
So GitHub ships both shapes side by side. On github.com `search_issues` defaults to semantic
search and asks for the query "as natural language"; the source comment explains that "semantic
rewards paraphrased natural language and degrades on boolean operators, while lexical needs the
caller's literal keywords and handles OR fine" **[sourced: `issues.go` at the commit above, lines
1948–1958]**. That is a statement about a search engine, not about how well callers write
qualifiers. What it does show is that GitHub teaches its lexical syntax to an agent in seven
words. Whether `labels` on `list_issues` means all or any was not established.

**Linear.** Filters are a typed object per field with comparators, merged "using a logical **and**
operator", with an `or` key to switch; a label filter matches "at least one label" by default and
`every` asks for all **[sourced: https://linear.app/developers/filtering]**. It is the fully typed
end of the range, and its nesting is what candidate A+ starts to look like. Linear's MCP page
still lists no tool schemas **[sourced: https://linear.app/docs/mcp]**.

**Jira.** JQL has `AND`, `OR`, `NOT`, `EMPTY` and parentheses "to control the order in which
clauses are executed" **[sourced:
https://support.atlassian.com/jira-software-cloud/docs/jql-keywords/]**. Atlassian passes it to
agents whole. The input schema of `searchJiraIssuesUsingJql` is still not published on the
supported-tools page.

**Gmail and Slack.** Both are the compact shape B copies: `label:`, `has:`, `is:`, `-` to exclude,
quotes for an exact phrase **[sourced: https://support.google.com/mail/answer/7190 and
https://slack.com/help/articles/202528808-Search-in-Slack]**. Gmail also has `OR`, braces and
parentheses; Slack has none of them and gets by.

**Vendor guidance on tool arguments.** It leans typed, and none of it measures the question.
OpenAI: "Use enums and object structure to prevent invalid states" **[sourced:
https://developers.openai.com/api/docs/guides/function-calling]**. Anthropic: "Avoid ambiguity by
clearly describing (and enforcing with strict data models) expected inputs and outputs", and
error responses should "clearly communicate specific and actionable improvements" **[sourced:
https://www.anthropic.com/engineering/writing-tools-for-agents, dated Sep 11, 2025]**. OpenAI's
advice on grammars for free-text tools is to "limit your grammar to the rules and patterns your
tool needs", and it warns that a model can "go out of distribution" on an unfamiliar one
**[sourced: same OpenAI page; the sentence around the second quotation was not read in full]**.

I found no primary source that compares how reliably a model writes a small filter string against
filling typed arguments. The probe in section 2 is the only evidence here, and it is thin.

## 4. Does the caller already know the syntax

Mostly, and that cuts both ways.

For it: GitHub's own server spends seven words on the syntax and trusts the model with the rest.
In the probe both models produced the AND, the comma-OR and the negation correctly from one
sentence, including the repeat-for-both form that the sentence does not mention. The same
description for an invented syntax would have had to spell each of those out.

Against it: what the model knows is GitHub's language, and B is a dialect. `tag:` is not `label:`,
and `is:takeable`, `kind:` and `triage:` are new. Sonnet reached for `in:title`. Others to expect
are `label:`, `state:`, `no:tag`, `sort:`, `OR` and parentheses **[inference; only `in:title` was
observed]**. Each costs a refused call. Accepting `label:` and `state:` as aliases would cost
nothing in the schema and I would do it. I would not accept `OR` and parentheses: every further
operator is more description, more parser, and one more thing for a model to half-remember from
the real GitHub.

So familiarity buys a short description and good first guesses. It also makes strict refusal
necessary, because a familiar-looking term the parser does not know is the likeliest thing a
model will write.

## 5. The open tag questions

**Several tags.** Both forms and exclusion, in GitHub's spelling: `tag:a,b` either, `tag:a tag:b`
both, `-tag:c` neither. In A these are `any_tags`, `tags` and `not_tags`, the first two being
Beads' `labels_any` and `labels`.

**Case.** Compare without regard to case and show as stored, by the same `toLowerCase` fold
`src/names.ts` uses for names and ids. Tags stay written exactly as given; nothing is trimmed or
normalized on disk or in the comparison beyond the fold. GitHub's search does the same. The cost
is that `Bug` and `bug` are two strings in two files and one tag to a filter, which is the cost
names already accept. **[inference]**

**Which characters.** No new restriction. Tags have shipped as arbitrary non-blank strings and a
hand can write any. This is where the designs differ most in kind. In A and C2 a tag is a JSON
array element and JSON does the quoting. In B a tag with whitespace, a comma or a quote must be
written quoted. In C a tag that starts with `-` or holds `|`, both legal today, collides with the
operators, and that is why I drop C: it pays for typed fields and still needs an escaping rule
exactly where the strings are least predictable.

**Tags on a Board line.** No. The rule in AGENTS.md stands and nothing here weakens the
measurement behind it, 81 tokens on a 354-token Board. A filtered result does not need them: its
opening line states the filter, so every line listed is known to satisfy it.

**Finding out which tags exist.** At the moment of the miss. When a `tag:` value matches no Ticket
in scope, the opening line of the result says so and names the tags in use, the most used first,
capped at twenty with the rest counted. A session that never filters by tag pays nothing; one that
guesses wrong learns the vocabulary in the reply it was getting anyway. I estimate the line at 40
to 60 tokens **[estimated; no workspace with real tags was available to measure]**. A full listing
belongs on `check_tracker`, which is already the itemized read. It does not belong on
`list_efforts`, which every session calls.

**Triage role.** Stays its own field. It is one value from five, validated on read, with a Board
warning attached to `wontfix`, and `docs/agents/triage-labels.md` binds the five names to the
skills. As a tag it would lose all four properties and a Ticket could carry two roles.

**Unimported and `extra` keys.** Not yet, in either design. The cached scan carries only
`hasUnimportedKeys`, so a filter on a named key needs the key names in `TicketSummary`, and
equality needs values, with the question AGENTS.md already answers once for names — whether `2`
equals `02` — to answer again. No capture shows an agent asking. If one does, existence comes
first (`has:<key>`), then scalar equality by source text, then list membership by the tag rule. In
B a key needs a prefix, `x.<key>:<value>`, or an unknown key cannot be told from a misspelled
qualifier. The syntax can be reserved now at no cost.

**Edge predicates.** `is:takeable` exists. `is:blocked`, open and not takeable, is one more value
and I would add it with the first build. "What does this block" is already `blocks=` on
`get_tickets`. Nothing else has a capture behind it.

## 6. Recommendation

**Build B.** `get_board` takes `effort`, `root` and `q`. All **[inference]** from the
measurements above.

The trade is 132 tokens in every session, and a cost that stays flat as predicates are added,
against a parser this repository has to own. That parser is not free in a codebase that pins every
edge: quotes, a `-` before text, an empty value, a repeated `is:`, contradictory terms and
Unicode whitespace each want a rule and a test. I think it is worth it because the grammar is
five qualifiers and three operators, and because the refusal rule turns every case the parser
does not know into a message.

**Keep it small.** Nothing in the six tasks needs `OR` or parentheses. The one probe task that
did, open or tagged urgent, is two calls, and both models found them. A complex language would
give back the description tokens that are the only reason to prefer a language at all.

What it changes in the planned builds:

- **`Tik4z0t` should not be built with typed `status`, `kind` and `triage` until this is
  decided.** Its behaviour is unaffected and can be built now: the cross-Effort read, the narrowed
  result, the opening line, the warnings rule, the byte-identical unfiltered call and the pinned
  costs. Only the arguments change. Shipping the typed three and adding `q` later means paying
  150 and then 88, or a breaking removal. If B is accepted, the brief's argument shape becomes
  `effort` optional plus `q`, and the filter is parsed into one typed value above the seam that
  the Board code takes. That module sits in `src/tools/` and imports nothing from `src/storage/`.
- **`Tiovvu9`** keeps every criterion. `match` becomes the unqualified terms of `q`; its array
  becomes a comma. One addition: two text terms separated by a space must both occur.
- **`T1g1ezn`** keeps every criterion. `bodies: true` becomes `in:body`, refused when `q` holds no
  text term. `Tu3qzvu` is untouched.
- **`filter-by-tag`** becomes the `tag:` qualifier under the rules of section 5.
  `TicketSummary.tags` is already in the cached scan.
- **`Tmnx44b`** writes its two calls in `q`.
- **AGENTS.md** would need the refusal rule extended to say that `q` refuses a qualifier or value
  it does not define, and the `frontier-search` Map's out-of-scope line names "a query language".
  Both are the maintainer's to change.
- The build should pin the entry's cost in `test/read-path-cost.test.ts`, and should repeat the
  probe through real tool calls on at least two clients before the description is frozen.

**If the maintainer keeps typed arguments**, build A, not C: `tags`, `any_tags` and `not_tags`,
with `Tik4z0t` exactly as briefed and startable today. Consider letting `status` take several
values. That is 220 to 251 tokens, and it is the design with no refused calls in the probe.

**Still out, for the reasons of 2026-11-13:** regex, fuzzy matching, ranking, a tokenized index,
embeddings, sorting and paging. A language makes each of them easier to ask for, since a new
qualifier is cheap to describe. They stay out because of what they cost to run and to trust, and
the syntax changes none of that.

**The strongest argument against this recommendation.** Its only hard number is the schema
saving, 132 tokens, about what two refused calls cost. Everything on the other side is unmeasured:
how often real agents, on real clients, across vendors, write a `q` that is refused or, worse,
accepted and wrong. The probe saw two refusals in 36 answers and none for typed arguments, on two
models from one vendor. Every vendor's guidance read here says to prefer enums and structure. If
the refusal rate in practice is a few times what the probe suggests, A is cheaper as well as
safer, and the project will have written a parser to find that out.

## What could not be verified

- **How reliably models write `q` through real tool-use decoding**, on any client, or on any
  model outside the two probed. One text run per cell is all there is.
- **Real token counts.** Everything is bytes divided by four. A tokenizer may count A's JSON
  Schema and B's prose differently, in a direction not measured.
- **The framing cost of a tool call and its error**, so the break-even of two refused calls is an
  estimate.
- **The final B description**, with a quoted tag shown, was measured for cost and not re-probed.
- **Linear's MCP tool schemas** and **the input schema of `searchJiraIssuesUsingJql`**, as on
  2026-11-13: neither is published, and no authenticated client was connected.
- **Whether GitHub's `list_issues` `labels` means all or any**, and what GitHub does with an
  unknown qualifier.
- **Atlassian's JQL reference page** for labels and `~`; the page fetched came back truncated, and
  only the keywords page was read.
- **The tag-discovery line's cost**, for want of a workspace with tags that is not this author's.
- **Parser size and its test burden.** Reasoned about, not written.
