---
header: map
---

# Map

## Destination

An agent finds and narrows Tickets the way a person filters GitHub Issues: by Status (`open`), by arbitrary tags (`hotfix`), and by text, in one call and without reading whole Boards. This Effort tracks that work and decides what is still open in it. It builds nothing itself and fixes no query syntax; the builds stay in `frontier-v1`.

## Notes

Existing work, reused where it lives. No file is moved, so links by path and Edges by id keep working.

- `Tqlzf8v` (frontier-v1, resolved): the research. Search is three operations: a field filter, a graph query, a text search. Evidence in `docs/research/2026-11-13-ticket-search.md`.
- `Tik4z0t` (frontier-v1, open): `get_board` across every Effort, narrowed by `status` (including `takeable`), `kind` and `triage`, combined with AND. This is the Status half of the need, already specified. Its argument shape is held until the request-language research below returns.
- `Tiovvu9` (frontier-v1, open): `match`, a literal case-insensitive search over id, title, gist and dropped reason. Blocked by `Tik4z0t`.
- `T1g1ezn` (frontier-v1, open): `bodies: true`, the same match over Ticket prose. Blocked by `Tiovvu9` and `Tu3qzvu`.
- `Tu3qzvu` (frontier-v1, open, the maintainer's): whether a search result may carry one bounded excerpt of a body. In grilling since 2026-11-24.
- `Tmnx44b` (frontier-v1, open): the consumer doc's scan-before-filing step, rewritten onto the cross-Effort read and `match`.
- `Tb0znxz` (frontier-v1, resolved): reverse Edges, the graph query. `blocks=` on a `get_tickets` header.
- `Tvndqat` (frontier-v1, resolved): `get_tickets` `sections`, which a section-level search hit leans on.

Tags shipped in 3.0.0 (`ticket-contract.tags-list`): an optional `tags` list of strings kept exactly as written, set by `create_tickets` and replaced whole by `update_ticket`, shown in the `get_tickets` header, with no effect on Status or Edges. Filtering by them is what remains here. Showing them on a Board line was measured at 81 tokens for two tags on each line of a 15-Ticket Board, pinned in `test/read-path-cost.test.ts`.

Under research since 2026-11-24, for `tag-filter-rules`: whether the filters are separate typed arguments or one request language in a single argument. This revisits the query-language exclusion `Tqlzf8v` made; the Out of scope line stands until the maintainer decides.

Measured on 2026-11-18 while answering `T45`: with no Status filter, 51% of the `frontier-v1` Board is gists of resolved Tickets, and a narrow `grep` over frontmatter is cheaper than a Board. Filtering is what closes that gap.

Measured on 2026-11-24 for `Tu3qzvu`, 148 Tickets: to judge the 19 body-only hits for `watcher`, whole bodies cost 90,011 characters, the matched section of each 25,954, and one 120-character excerpt line each 2,785. 11 of 79 hits across five queries fall above the first heading, where a section read cannot reach.

## Decisions so far

<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
<!-- /GENERATED -->

## Not yet specified

- How several tags combine in one filter (any, all), and whether a tag can be excluded
- Whether tags compare by case, and what characters a tag may hold
- Whether a tag filter composes with `match` and with the `Tik4z0t` filters in one call, or some pairs are refused
- Whether the Board line shows a Ticket's tags, and what that costs in tokens per Board
- How an agent learns which tags exist in a workspace without reading every Board
- Whether Triage role stays its own field or becomes one tag among others
- Filtering over extra fields and tags: existence, equality and list membership, once `ticket-contract.extra-metadata` and `ticket-contract.tags-list` exist

## Out of scope

- A ninth tool: every filter is an optional argument on an existing tool
- A query language, regex, fuzzy matching, ranking and embeddings, as `Tqlzf8v` decided
- The final argument names and syntax, until the tag key itself is settled in the schema
- Filtering inside nested objects of an extra field: deferred


<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
<!-- /GENERATED -->
