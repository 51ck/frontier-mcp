---
header: map
---

# Map

## Destination

An agent finds and narrows Tickets the way a person filters GitHub Issues: by Status (`open`), by arbitrary tags (`hotfix`), and by text, in one call and without reading whole Boards. This Effort tracks that work and decides what is still open in it. It builds nothing itself and fixes no query syntax; the builds stay in `frontier-v1`.

## Notes

The specification of search is the answer of `search-capabilities`, decided on 2027-01-02. `tag-filter-rules` and `Tu3qzvu` hold the tag rules and the excerpt.

Existing work, reused where it lives. No file is moved, so links by path and Edges by id keep working.

- `Tqlzf8v` (frontier-v1): the first research. Evidence in `docs/research/2026-11-13-ticket-search.md`.
- `Tik4z0t`, `Tiovvu9`, `T1g1ezn` (frontier-v1) and `filter-by-tag`: the builds, one after another on one tool: filters across Efforts, text over summary fields, text over bodies, tags.
- `Tmnx44b` (frontier-v1) and `search-docs`: the documents. `search-instructions`: whether the server's instructions name the search, counted in sessions.
- `Tb0znxz` (frontier-v1): `blocks=` on a `get_tickets` header. `Tvndqat` (frontier-v1): `get_tickets` `sections`, which a hit in a body leans on.

Tags shipped in 3.0.0 (`ticket-contract.tags-list`). Showing them on a Board line was measured at 81 tokens for two tags on each line of a 15-Ticket Board, pinned in `test/read-path-cost.test.ts`.

Measured on 2026-11-18 while answering `T45`: with no Status filter, 51% of the `frontier-v1` Board is gists of resolved Tickets, and a narrow `grep` over frontmatter is cheaper than a Board. Filtering is what closes that gap.

Measured on 2026-11-24 for `Tu3qzvu`, 148 Tickets: to judge the 19 body-only hits for `watcher`, whole bodies cost 90,011 characters, the matched section of each 25,954, and one 120-character excerpt line each 2,785. 11 of 79 hits across five queries fall above the first heading, where a section read cannot reach.

## Decisions so far

<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
- [filter-by-tag — A Board can be narrowed to the Tickets carrying a tag](issues/filter-by-tag.md) — get_board takes tags: every one must be carried, whole and case ignored, with every other filter; a tag nobody carries is named with the tags in use
- [search-capabilities — Which search and retrieval capabilities Frontier agent workflows actually need](issues/search-capabilities.md) — get_board gains optional status, kind, triage, tags, match and match_any over every Effort; text search always reads bodies; narrowed lines show blocks=
- [search-docs — The documents say how to search and narrow Tickets](issues/search-docs.md) — The tracker reference has a section Finding Tickets on the filters and the text search, checked against the built server; the short tracker file and the README are unchanged
- [search-instructions — An agent learns from the server's instructions that it can search](issues/search-instructions.md) — The instructions stay as they are, for good: a bullet naming match_any stopped Haiku 5.5 from reading whole Boards first (0 of 16 against 9 of 16), but it failed the rule on a small code change without a Ticket twice, first on cost, then on needless look-ups (3 of 20, 2 allowed)
- [tag-filter-rules — How a tag filter matches, combines and is discovered](issues/tag-filter-rules.md) — tags on get_board is a list: every tag required, whole and case ignored, no exclusion; never on a Board line; an unknown tag lists those in use
<!-- /GENERATED -->

## Not yet specified

- Filtering over extra fields and tags: existence, equality and list membership, once `ticket-contract.extra-metadata` and `ticket-contract.tags-list` exist

## Out of scope

- A ninth tool: every filter is an optional argument on an existing tool
- A query language, regex, fuzzy matching, ranking and embeddings, as `Tqlzf8v` decided
- Filtering inside nested objects of an extra field: deferred


<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
<!-- /GENERATED -->
