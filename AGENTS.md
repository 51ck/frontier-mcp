# FrontierMCP

The product is **FrontierMCP**; "Frontier" alone always means the set of takeable Tickets. MCP server
name `frontier`; npm package `frontier-mcp`; tools namespaced `mcp__frontier__*`.

This repository runs on the **DOX framework** — the AGENTS.md hierarchy defined below. This file is
the DOX rail: project-wide instructions, durable workflow rules, and the top-level Child DOX Index.

## Purpose

An MCP server exposing the markdown issue tracker under a repo's `.scratch/` as a queryable graph, so
agents stop re-parsing prose to find what is open, blocked, or takeable. Serves the engineering skills
(`/to-tickets`, `/wayfinder`, `/triage`, `/to-spec`, `/implement`) without forking them.

Vocabulary is defined in [CONTEXT.md](./CONTEXT.md) and is binding on code, tools, and docs.

## Ownership

Root owns the application, tracker, and project configuration. The children
[.agents/skills/AGENTS.md](./.agents/skills/AGENTS.md) and [scripts/AGENTS.md](./scripts/AGENTS.md)
own installed upstream skills and runtime, setup and Linux-test scripts respectively.

## Core Contract

- AGENTS.md files are binding work contracts for their subtrees
- Work products, source materials, instructions, records, assets, and durable docs must stay
  understandable from the nearest applicable AGENTS.md plus every parent AGENTS.md above it

## Read Before Editing

1. Read the root AGENTS.md
2. Identify every file or folder you expect to touch
3. Walk from the repository root to each target path
4. Read every AGENTS.md found along each route
5. If a parent AGENTS.md lists a child AGENTS.md whose scope contains the path, read that child and
   continue from there
6. Use the nearest AGENTS.md as the local contract and parent docs for repo-wide rules
7. If docs conflict, the closer doc controls local work details, but no child doc may weaken DOX

Do not rely on memory. Re-read the applicable DOX chain in the current session before editing.

## Update After Editing

Every meaningful change requires a DOX pass before the task is done.

Update the closest owning AGENTS.md when a change affects:

- purpose, scope, ownership, or responsibilities
- durable structure, contracts, workflows, or operating rules
- required inputs, outputs, permissions, constraints, side effects, or artifacts
- user preferences about behavior, communication, process, organization, or quality
- AGENTS.md creation, deletion, move, rename, or index contents

Update parent docs when parent-level structure, ownership, workflow, or child index changes. Update
child docs when parent changes alter local rules. Remove stale or contradictory text immediately.
Small edits that do not change behavior or contracts may leave docs unchanged, but the DOX pass still
must happen.

## Hierarchy

- Root AGENTS.md is the DOX rail: project-wide instructions, global preferences, durable workflow
  rules, and the top-level Child DOX Index
- Child AGENTS.md files own domain-specific instructions and their own Child DOX Index
- Each parent explains what its direct children cover and what stays owned by the parent
- The closer a doc is to the work, the more specific and practical it must be

## Child Doc Shape

- Create a child AGENTS.md when a folder becomes a durable boundary with its own purpose, rules,
  responsibilities, workflow, materials, or quality standards
- Work Guidance must reflect the current standards of the project or user instructions; if there are
  no specific standards or instructions yet, leave it empty
- Verification must reflect an existing check; if no verification framework exists yet, leave it empty
  and update it when one exists

Default section order:

- Purpose
- Ownership
- Local Contracts
- Work Guidance
- Verification
- Child DOX Index

## Style

- Keep docs concise, current, and operational
- Document stable contracts, not diary entries
- Put broad rules in parent docs and concrete details in child docs
- Prefer direct bullets with explicit names
- Do not duplicate rules across many files unless each scope needs a local version
- Delete stale notes instead of explaining history
- Trim obvious statements, repeated rules, misplaced detail, and warnings for risks that no longer
  exist

## Closeout

1. Re-check changed paths against the DOX chain
2. Update nearest owning docs and any affected parents or children
3. Refresh every affected Child DOX Index
4. Remove stale or contradictory text
5. Run existing verification when relevant
6. Report any docs intentionally left unchanged and why

## Local Contracts

Design decisions settled and binding until an ADR revises them:

- **Markdown is canonical, behind a storage driver seam.** Files under `.scratch/` are the source of
  truth and the only driver in v1. A driver is the workspace *cached and live*: what it holds, when
  that goes stale, and how it hears that another process wrote are answers about one physical model,
  so a layer above the seam settling them for every driver would be one model's policy wearing a
  generic interface. A SQLite driver with `md ↔ db` conversion is planned; the seam exists in v1 so
  it can land without touching the tool layer. See [ADR 0001](./docs/adr/0001-markdown-canonical-behind-a-storage-driver.md).
- **The server owns writes.** Full CRUD through tools; hand-editing stays legal but is what the
  schema drifts from.
- **Every tool states the side effects that are meaningful for it.** `destructiveHint` and
  `openWorldHint` both default to *true* when omitted, so silence declared a purely-local `.scratch/`
  editor open-world and the additive `create_tickets` destructive. Every tool sets
  `openWorldHint: false`. The four writers also set `destructiveHint` — `false` on `create_tickets`
  alone, `true` out loud on the three that replace or remove, so that the one `false` reads as a
  decision rather than an oversight; the deprecated `spec` is annotated as `edit_spec` is. The four
  readers — `check_tracker` among them — set neither `destructiveHint` nor `idempotentHint`: both are
  meaningless under `readOnlyHint: true`. Pinned in `test/ship.test.ts`.
- **Nothing is minted, and nothing configures an id**
  ([ADR 0008](./docs/adr/0008-a-ticket-is-named-by-its-path.md)). There is no id pattern, minting
  plan, id-shape predicate or guard file: whether a string is a Ticket's id is a lookup in
  `src/names.ts`, never a shape. `<storageDir>/frontier.yml` is read once at driver construction,
  never watched, and never validated. One that still sets `id_pattern`, or that does not parse, puts
  one line in the Board's warnings (`StorageDriver.workspaceWarnings()`) saying it is ignored since
  2.0 and can be deleted; nothing of its contents is echoed, and no write is refused because of it.
  An absent or empty file, or one without that key, is silent. Guard files 1.x left in the storage
  directory (`.frontier-id-N-<n>.guard`, and `.frontier-id-<id>.guard` from before 1.0) are neither
  read nor deleted.
- **`.md` with YAML frontmatter.** Not `.mdc`.
- **Formal metadata in frontmatter, prose in the body.** Identity, status, edges, and kind are fields.
  Everything an agent reads as prose stays prose.
- **Stable `id`, cosmetic filename.** An `id` a file already carries — `T12`, `Tik4z0t`, `AUTH-7`,
  `T35-ab12`, any shape 1.x minted or a hand wrote — is read forever, unique across every Effort,
  and never changed; no tool writes a new one. On a file carrying an id, `<NN>-<id>-<slug>.md` carries
  a hint for Board order in `NN` and nothing else. Frontmatter is the authority — on disagreement the field wins, and the
  filename is never rewritten: another Effort's prose may link it by path.
- **A Ticket with no `id` is named by its file** ([ADR 0008](./docs/adr/0008-a-ticket-is-named-by-its-path.md)):
  the stem less a leading `<digits>-`, any stem accepted. An id is global; a
  stem name is local to its Effort and `<effort>.<name>` in full. A stored Edge resolves nearest
  first — `<effort>.<name>` on the longest known slug, then a name in the Ticket's own Effort, then
  an id anywhere — and a full name whose Effort holds no such Ticket falls through to the next step.
  Tool input has no Effort: a full name wins outright, then an id or a bare name one Effort alone
  has. A bare name in several Efforts, or a string that is an id and another Ticket's bare name at
  once, is refused with `AmbiguousName` listing every candidate in full. Names and ids compare without regard to case and
  show as stored. The order lives once, in `src/names.ts`.
- **A name reads back as it was written.** An `id`, or a `blocked_by` entry, that YAML reads as
  something other than a string is taken as its source text, by one rule in `ticket.ts`, so
  `id: 02` and an Edge `[02]` name each other rather than the number 2 — at the accepted cost that
  a quoted `"2"` no longer matches an id written `02`. An alias is followed to its scalar; a null
  entry is still no Edge. A write quotes such a name. Validation reads every schema scalar by the
  same rule, so a tagged one (`id: !!timestamp 2026-11-19`, which YAML gives as a date) validates
  and reads as its source text; only a mapping or list is not a scalar.
- **Type what gets surgically mutated; leave the rest opaque.** The Map has typed sections because
  wayfinder edits them section by section. The Spec is an opaque body because nothing edits it.
- **Derive, don't store, what tickets already know.** The Map's Decisions-so-far renders from resolved
  tickets, one named by its file included, under its bare name. The frontier is computed. Neither is written to disk as state. See
  [ADR 0002](./docs/adr/0002-map-decisions-derived-from-tickets.md).
- **A Ticket is marked, valid, and in `issues/`** ([ADR 0009](./docs/adr/0009-a-ticket-is-recognized-by-an-explicit-marker.md)).
  A file is a Ticket when it is a `.md` directly in `<storage>/<effort>/issues/` whose fence carries
  the top-level line `frontier: ticket`, quoting allowed, detected on the fence's text before YAML
  is parsed. Top level is column 0 of a block-mapping fence, so an indented root mapping or a
  flow-mapping fence cannot be marked; a leading UTF-8 BOM is skipped, and a write keeps it. A
  marked file is excluded from the Board, the Frontier, Edge resolution as a target and every write
  when its fence does not parse as a mapping, `title` or `status` is missing or blank, `status`, a
  set `kind` or a set `triage` is outside its values (blank included; null is unset), a set
  `blocked_by` is not a list of scalars (null is no Edges), a set `tags` is not a list of
  non-blank scalars (null is no tags), a set `title`, `status`, `id`, `type`,
  `answer_gist`, `dropped_reason`, `claimed_by` or `claimed_at` is not a scalar (`invalid-value`
  naming that key), or `frontier` holds anything but `ticket`. A value the validator cannot handle, such as a circular anchor, excludes its own file
  and fails nothing else; a Diagnostic's `found` is cut to 80 characters. Every other field keeps its default; a lifecycle gap
  stays a counted warning. Validation is `classifyTicketFile` in `src/storage/markdown/ticket.ts`.
  A key outside the schema is an Unimported key, governed by its own rendering rule below. Nothing
  is ever parsed from prose, and no file is normalized, migrated, marked or moved by the server.
  Reads never mutate files. A file in `issues/` the scan cannot open (`EACCES`, `EPERM`) is
  diagnosed `unreadable` and fails nothing else, so a Ticket never vanishes unseen; a loose `.md`
  read only for the marker reads as unmarked when it cannot be opened.
- **Only known locations are inspected.** The driver lists the storage directory, each Effort
  directory and each `issues/`, and nothing else. A directory under the storage directory whose
  name is not a slug — empty, starting with a dot, holding `/`, `\` or a control character — is
  skipped whole (`isEffortSlug` in `schema.ts`, the one slug rule): never an Effort, never scanned
  for a stray marked file, never watched, and refused as a slug. A directory inside `issues/` is noticed from its
  entry and never entered; no other directory of an Effort is read. The `.md` files directly in an
  Effort directory, `map.md` and `spec.md` aside, are read for the marker alone, and so are those of
  any other directory under the storage directory: one holding a marked file is scanned only so
  that file is diagnosed `ticket-outside-issues` and found by name. It is not an Effort — never in
  `list_efforts`, never a Board, and no write lands in it, except that a write with `create: true`
  and its exact spelling (`create_tickets`, `edit_map` or `edit_spec`) starts the Effort there, creating
  `issues/`. The one symbolic link followed is the storage directory itself; a linked
  `frontier.yml` is not read. These link checks are made before each operation and are not atomic
  against a concurrent swap of a directory for a link, which is accepted for a local server running
  with its user's own rights (T59). A linked Effort directory is not an Effort: no
  read or write follows it — a caller naming one gets `SymlinkedEffort` — and every Board names
  the links in one `symlinked-effort` warning line. A linked `issues` is never followed by a read, a write lookup or `create_tickets`, and is diagnosed
  `symlinked-issues`. A `map.md` or `spec.md` that is a link is neither read nor written by any
  path, the resolve/drop Map refresh included: `edit_spec` and `edit_map` refuse with
  `SymlinkedHeaderDoc`, the refresh reports its stale-blocks warning, and the Board shows the
  Effort without that doc, diagnosed `symlinked-header-doc`. Linux's per-directory watcher watches exactly this set.
- **Diagnostics are one shape, above the seam.** `Diagnostic` in `src/domain.ts`: `{ code, effect,
  file, key?, expected?, found?, fix }`, `file` workspace-root-relative and `/`-separated. They
  cross the seam on `Effort.diagnostics`, computed by the scan, and by name through
  `StorageDriver.diagnosticsFor()`, which answers every name of one call from one walk;
  `readTickets()` returns the same answer for the names it missed from its own walk, and that
  walk's summaries as `all`, so `get_tickets` walks once. `excluded` codes are `yaml-unparseable`, `missing-key`,
  `invalid-value`, `ticket-outside-issues`, `directory-in-issues`, `symlinked-issues`,
  `symlinked-header-doc` and `unreadable`; the one
  `suggestion` is
  `unmarked-ticket-like`, for an unmarked `issues/` file whose fence parses as a mapping holding
  the keys `title` and `status`, whatever their values. Other unmarked Markdown is never diagnosed, named or
  written. The scan counts it per Effort, `issues/` alone, in `Effort.unread`, shown only while that
  Effort holds no Ticket (the unread line, below).
- **A write never reformats what it did not touch.** Frontmatter is parsed with the `yaml`
  package's document API, not a frontmatter library that re-serializes the whole block, and edited
  as text: every field write (lifecycle, identity, triage, `blocked_by`, `tags`, `extra`) replaces
  the span of each entry it names with that entry freshly rendered under its key's own spelling,
  appends a new one at the end of the fence, and cuts a removed one as `drop_keys` does. Entries are
  found by the key the reader gives them, so `extra: { "12": … }` replaces a stored `12:`. Every
  other entry, comment, blank line and line ending stays byte-identical, CRLF included — each
  line keeps its own ending, and an inserted line takes the ending of the line it follows (the
  fence's dominant one only when no line precedes it); an `id: +02` and an Edge `[+03]` keep their
  spelling and still resolve. An entry runs from its key's line — its `?`'s, for an explicit key,
  a comment on the `?` line allowed — to the end of the line holding its value's last non-blank,
  non-comment character, never a node range past it; a comment or blank line after it belongs to no entry and is never replaced or cut,
  even the blank lines a kept-chomped (`|+`, `>+`) scalar counts as its value. A replaced explicit key (`? title`) is rewritten as a plain key; a comment on its `?` line is
  kept byte-identical as a line of its own just above it. A new
  entry goes before a closing `...` line. Entries are matched by `readerKey` in `frontmatter.ts`,
  the `yaml` package's own key conversion, so `null:` and `~:` are the key `""` and `1.0:` is
  `1`: `extra: { "null": … }` beside a stored `null:` appends a quoted `"null":` and leaves it
  alone, and `drop_keys: [""]` removes it — the empty string is accepted there
  alone, never as an `extra` key. A comment, a tick, an added criterion, an answer or an `edit_text`
  leaves the fence alone, and a field
  write leaves the body alone. The result is read back and refused with `FenceNotCleanlyEditable` (or, for a drop,
  `KeyNotCleanlyDroppable`) unless every entry reads as it did or as the write set it *and*
  every byte outside the written text is the same raw byte, with no line-ending normalization and
  no exception for any scalar style, *and* the reader finds every untouched entry as the same
  text in the same order. So a write that would move a kept-chomped scalar off the end of the
  fence, or append after one, is refused rather than changing its value. Judged on lines alone, every
  own-line comment of the old fence must also be in the new one, byte for byte and in order, unless
  it sat inside a replaced entry with that entry's content below it; a written value ending
  in newlines that ends the fence carries one more line ending of its own, as part of what it
  wrote. Then, beside `assertStillATicket` in the driver, the scan's own reader re-reads the
  result and the write is refused with `FenceNotCleanlyEditable` unless every schema field the
  write did not set — `id`, name, `title`, `kind`, `type`, `status`, `triage`, the lifecycle
  fields, Edges and tags — reads exactly as before, a list entry by entry, and Edges a write set
  read exactly as written; and every Unimported key it did not touch reads as before with every
  alias followed and each scalar by its source text: a value compare misses a name, which is read
  by its source spelling, and YAML reads `2` and `02` as one number. The fence
  is never re-rendered whole (`applyEdit` in `serialize.ts`). See
  [ADR 0003](./docs/adr/0003-frontmatter-round-trips-through-a-yaml-document.md).
- **A tool refuses an argument it does not define.** Every input object in `src/tools/` is a
  `z.strictObject` — each tool's top level, `update_ticket`'s `claim`, `resolve`, `drop` and
  `reopen`, each of its `edit_text` entries, and each `create_tickets` entry — so a misspelled or
  removed argument fails the call in
  the SDK's validation, before the handler reads or writes anything, with a message naming each
  key and, when nested, its path (`resolve: Unrecognized key: "anwser"`), and the emitted JSON
  Schema says `additionalProperties: false` on each. `extra` alone stays open. The 15 declarations
  cost 109 tokens across the tool entries. Pinned in `test/ship.test.ts`
  and `test/unknown-arguments.test.ts`.
- **Eight tools, permanently.** Every tool schema is context in every session, except where the client
  defers it until its first use, against a project whose whole purpose is token cost. A ninth tool is
  not a trade-off to weigh; an optional argument on an existing tool is the answer. The eight are named
  in the spec's Tool surface table.
  - **`tools/list` shows nine until the next major, by the maintainer's word** (`frontier-v1.rename-spec`).
    `spec` is the old name of `edit_spec`, kept beside it because renaming alone would be a break. It
    ends with that major, `frontier-v1.remove-spec`, and is no leave for another ninth tool.
  - Both names register one handler in `src/server.ts`, and `editSpecInputSchema` is built from the
    arguments of `specInputSchema`; `test/edit-spec-alias.test.ts` compares the two. `spec` has to be listed, because a client
    offers its model only what `tools/list` holds. Its entry carries no argument descriptions and costs
    145 tokens against the 310 of `edit_spec`, pinned in `test/read-path-cost.test.ts`. Neither loads at
    session start in Claude Code; a client that defers nothing pays both.
- **The handshake tells an agent when to use the tools.** MCP `instructions` (`serverInstructions` in
  `src/server.ts`) say, in this order: call these tools instead of reading `.scratch/`; the first
  call for each kind of question, with its arguments, because a model may call a deferred tool
  without loading its schema; read the files only when the tools show no Tickets or not the one asked
  for, since unmarked files are not served; pass `root` in another checkout; claim before work under a
  holder no other session uses, and leave a Ticket another holder has; tick and resolve when it is
  done. Claude Code shows an agent this text at session start, while it still defers most tool schemas.
  - Three parts are sent only where the workspace holds an `open` or `claimed` Ticket. For what is next
    or by topic, `list_efforts` shows the unfinished Tickets and one is claimed unread, with `get_board`
    left for what was done or decided. Every other workspace keeps the older line, `list_efforts` then
    `get_board`, because its `list_efforts` lists no Ticket. A passage before the `root` line covers work
    asked for with no Ticket named: call `list_efforts`, claim an open Ticket that describes the work,
    build only what was asked, and `comment` and `release` instead of `resolve` when the Ticket wants
    more. The last line adds: commit the Ticket's file with the code, in one message with the resolve if
    calls run in order. An agent cannot tell that the
    passage does not apply without spending rounds on it, which took a small session in a repository
    with no tracker or an unmarked one past 10% extra cost; the server knows from the warm-up scan. So
    `McpServer` is built when `FrontierMCP.server` is first read, after `warmUp()`: the SDK takes
    `instructions` at construction and has no setter. Reading `server` first loses these parts and fails nothing, so
    `test/exit-on-disconnect.test.ts` asks the packaged binary for them. The scan decides once: a
    session that starts before the first unfinished Ticket exists never gets them. The passage says "not
    docs" because without that an agent looked in the tracker for a README request too.
  - **A held Ticket wins over "just build".** Asked in plain words for work whose Ticket another session
    holds, an agent asks before it builds, and the passage says so.
  - **Four tools load at session start under the same condition** (`frontier-v1.load-main-tools`).
    `list_efforts`, `get_tickets`, `update_ticket` and `create_tickets` carry
    `_meta: { "anthropic/alwaysLoad": true }` in `tools/list` (`LOADED_AT_START` in `src/server.ts`);
    Claude Code defers every other MCP tool, and the first use of one costs a request that reads the
    whole context again. This bullet and its figures hold with tool search on, which is the default. In
    sessions that open with about 90,000 tokens, this and `frontier-v1.held-edges-only` together took 0.81
    of the tokens of the build before them on Opus 5.6 and 0.93 on Haiku 5.5, 8 chains each. **On Opus that
    is still 1.40 times the tokens of stock files**, 1.72 before; on Haiku 0.95, no clear difference. These
    four find, read, change and publish Tickets; no smaller set was tried. The others stay deferred.
    - **It adds about 3,400 input tokens to the first request of every session that starts so**, one
      that never touches the tracker included, in Claude Code 2.1.358, on Haiku 5.5 and Opus 5.6 alike;
      4.4.0 added 3,127. Every later request reads them again. By bytes over four the four entries are 2,358, pinned in
      `test/read-path-cost.test.ts`.
    - `"alwaysLoad": false` on the server's entry in the user's configuration defers every tool again
      (Claude Code 2.1.287+), checked on 2.1.358: that first request is as long as one without the key.
    - Claude Code cuts the description of a tool loaded so at 4,096 characters; the longest is 752.
    - To MCP the key is metadata. Codex 0.180.0 and the Cursor CLI 2026.11.19 listed all eight tools
      with it, and Codex ran one; no model session was run in either.
  - **One sentence saves Opus 5.6 a request**: send the resolve and the commit in one message
    (`frontier-v1.leaner-opus-session`). "If your calls run in order" is there for a client
    that runs the calls of one message side by side, where the commit could miss the closed Ticket.
    A second sentence of that Ticket, which two schemas to load, went when the four tools began to load at
    once, and the 4.2.0 wording before it came back, whose chains are in `frontier-v1.unfinished-list`.
    That wording with the commit sentence and the loaded tools was then run in 91 sessions of one request
    each, none wrong; the counts are in `frontier-v1.load-main-tools`.
  - **The descriptions of `update_ticket` and `create_tickets` end with a sentence of the same kind**
    (`frontier-v1.commit-sentence`): send `git commit` in the message of the write, after it. Where a
    repository commits its tracker, Opus otherwise spends a request on the commit after each write, not after
    a resolve alone. The agent runs git, because the maintainer did not accept a server that does.
    - The token comparison was measured with an older ending, "no output means it went in", which was false
      after a refused write and for a file git ignores. It was not repeated: the present ending was compared
      with that one by requests, 13.0 a session against 12.8 on Opus and 15.3 against 16.0 on Haiku.
    - All tokens against the same build without it: 0.89 (0.83 to 0.97) on Opus 5.6, 8 chains, and no clear
      difference on Haiku 5.5, 1.02 (0.93 to 1.11), 4 chains. On Opus that is 1.21 times the tokens of
      stock files.
    - It costs 48 and 49 tokens, one description each, in every session that loads the schema. A refused
      write leaves the commit beside it without the Ticket's change: once in 194 messages, and the agent
      wrote again and committed the file.
    - `git status --short` lists what the commit left out. An empty output does not say that the write was
      accepted, which the tool result beside it tells, nor that git tracks the file.
    - "If you are going to commit" is there so that nobody commits unasked: 0 of 60 sessions did, and 0
      of 12 with the present ending. The wording is pinned in `test/read-path-cost.test.ts`: change it only
      with the chains of `frontier-v1.self-commit` run again. Those also tried it in the handshake, which
      gained nothing clear.
  - A refused resolve no longer stops the commit beside it, which then holds the Ticket as `claimed`. In
    six such sessions the agent resolved again: the three that had not pushed, two on Opus and one on
    Haiku, amended; the three that had, all on Opus, pushed a second commit without force and said so.
    Not tried: `--amend` in a checkout two sessions share, which rewrites the other session's commit if
    that one came in between.
  - The holder carries six hex characters drawn once per server process, because models told to
    invent random characters invent the same ones. A client that serves several conversations from
    one process gives them all the same six, and only the four characters the agent adds tell those
    apart: weakly.
  - Every session pays for it. By this repository's measure, bytes over four, the ceiling is 200
    tokens without the three parts and 325 with them; it costs 199 and 325, pinned in
    `test/read-path-cost.test.ts`. **What a session pays is more: about 345 and 508 tokens** in Claude
    Code 2.1.358, the client's own wrapping included, observed as the difference in first-request input
    between matched sessions with and without the text. The second is the same on Haiku 5.5 and Opus 5.6,
    and 536 with the 4.3.0 text; the first was not measured again, its text being unchanged. Quote those
    as the cost to a user, and add to the second what the four schemas cost, about 3,400.
  - The passage also costs a look at the tracker. A small request to change code that no Ticket
    describes cost 7% more on Haiku 5.5 than without the passage, on the analyst's prototype
    (`frontier-v1.unfinished-list`). With the older wording, which sent the agent to the Board, it was
    29% on Haiku and 37% on Opus 5.6 (`frontier-v1.plain-request-board`); Opus is not measured on the
    present one. Past 40 unfinished Tickets the agent may still open a Board.
  - The wording is pinned in `test/ship.test.ts` because its effect was measured on that wording:
    change it only with the sessions of `frontier-v1.server-instructions` run again, and the three parts
    with the chains of `frontier-v1.unfinished-list`: a near variant left the asked-for Ticket open in 5
    of 24.
  - **A bullet that names the text search was tried and taken back** (`frontier-search.search-instructions`).
    In place of "What was done or decided" it read ``- What was done or decided, or which Tickets mention X:
    `get_board { match_any: ["X", "other wording"] }`; one Effort: `get_board { effort }`.``, 22 tokens more,
    which would have made the ceiling 347. 96 sessions on both wordings, every answer right.
    - Asked about Tickets, Haiku 5.5 asked for whole Boards before it searched in 9 of 16 sessions without it
      and in 0 of 16 with it. Opus 5.6 searched at once in 8 of 8 either way.
    - A small code change that no Ticket describes failed the rule written down beforehand. On Haiku its median
      was 558,448 input tokens against 475,431, above the dearest of the eight sessions without it, and one of
      eight searched the tracker for nothing, against none. On Opus it was not dearer. The sessions vary so
      much that the Haiku difference may be chance (p = 0.14).
    - A second and last run of that change alone, on Haiku, 20 sessions each: not dearer, 0.99 of the tokens
      (0.82 to 1.19), but 3 of 20 looked into the tracker for nothing, against 1 of 20, where its rule allowed 2.
      So the bullet is not kept, for good.
- **Scope stops at `.scratch/`.** `CONTEXT.md` and `docs/adr/` are out — they have no graph and low
  volume. Tickets reference ADRs as plain links.
- **Never fork the engineering skills.** They update upstream. Adapt them through
  `docs/agents/issue-tracker.md`, which every skill already treats as the extension point.

Structure served:

```
.scratch/<effort>/
├── map.md            # wayfinder header doc — typed sections
├── spec.md           # to-spec header doc — opaque body
└── issues/
    └── <name>.md     # tickets; an older file may carry an `NN-` prefix
```

A Ticket is a marked file in `issues/`; any other file or directory there, or beside the Header docs,
is ignored, counted or diagnosed, never an error, and never read below that level.

## Work Guidance

TypeScript, Node 24 development, stdio MCP server. pnpm — never npm or yarn. The emitted package
supports Node 20.20.2+ on 20.x, 22.17.1+ on 22.x, and 24.15.0+ on 24.x; `src/` still requires Node
24's native TypeScript execution.

Stack, settled:

- **`@modelcontextprotocol/server`** for the server, **zod** for tool input schemas. No protocol
  revision is pinned; the SDK negotiates. It settles on `2025-11-25` while the published spec is at
  `2026-07-28` — irrelevant here, because the only feature we cared about in that revision is Roots,
  which we deliberately do not use.
  - The v1 monolith `@modelcontextprotocol/sdk` is **not** what we depend on. It split into a scoped
    family at `2.0.0` — `/server`, `/client`, `/node` — and T30 moved us onto it. `/client` is a dev
    dependency, for the test harness only. `/node` is HTTP-only and has no place in a stdio server.
  - The move changed nothing on the wire; it was a dependency-line decision, measured in
    `docs/research/sdk-v2-family.md`.
- **`yaml`** (`parseDocument`) for frontmatter, per ADR 0003. Not `gray-matter`.
- **`node:fs.watch`** for T8 — recursive on macOS and Windows, one watch per directory on Linux,
  for the reason at the end of this bullet. A re-scan costs ~13ms at this repo's size — see the scan-cost paragraph
  below — cheap enough that the watcher debounces and drops the driver's whole scan; per-file event
  granularity, which is what chokidar actually buys, is worth nothing here. A watch is **not live
  when `watch()` returns** — on macOS libuv registers the FSEvents stream off-thread, and a change
  landing in that window is dropped outright rather than replayed. So every attach, a per-directory
  re-sync that attaches any watch included, also schedules a few unconditional invalidations on a
  settle schedule; without them a server started and hand-edited immediately serves a stale Board
  until the next edit. A settle drops the scan without a re-sync, so in per-directory mode a Board
  can show a new Effort before any watch covers it. If a watch heard its creation, the debounce that event started then
  re-syncs and drops the scan again; if the event was lost, the Effort stays unwatched until the
  next event that is heard. The window was measured at up to 345ms while this suite runs, and past 500ms while
  `fseventsd` was saturated, so no fixed wait makes a macOS watch live. A change the Board shows
  does not prove one live either, since a settle can have shown it: `quiesce` in
  `test/watcher.test.ts` writes probe Tickets there until the Board has shown one more than the
  invalidations one attach can leave pending, which several attaches in a row could still exceed.
  `{ recursive: true }` is used only on macOS and Windows, where it is native. On Linux it is
  Node's JavaScript emulation, which from 24.22.0 throws `ENOTDIR` inside its own event callback
  when a watched directory is replaced by a same-named file — uncatchable, so the server died
  (T99, nodejs/node#66791). There the watcher keeps one non-recursive watch per directory and
  re-syncs that set before each debounced invalidation. The set is the storage directory, each
  Effort directory and each `issues/` — what the scan lists, never deeper. A watch follows an
  inode, so one whose directory is removed or moved — an event Linux names after the directory
  itself — is dropped with every watch below it, and the re-sync watches whatever directory holds
  the path by then. A re-sync lists first and closes every watch off the list before it attaches
  one, because libuv shares one inotify watch per inode and names its events after the path that
  registered it first; a storage directory that can no longer be listed hands back to the root watch
  until it reappears (T109). `watcherPerDirectory` exists so `test/watcher.test.ts` runs that mode
  on macOS; it accepts only `true`, so no option can select the recursive watch where it is not
  native. After a re-sync those tests prove different things by platform: on Linux they outwait the
  settle before writing, so only the new watch can surface the write; on macOS they write at once,
  so a pass proves the write surfaces, whether the watch or the settle carried it. The settle after
  a re-sync has a test of its own on every platform, whose debounce outlasts it and which tells
  that the re-sync ran by the number of watches held, never by the Board. How many watches
  it holds is counted there, as Node's active `FSEventWrap` handles and, on Linux, the process's
  inotify watches in `/proc/self/fdinfo`; which directories they cover is not observable through
  the harness and is held by code inspection alone.
- **`tsc` alone** for the build, no bundler. The SDK stopped being a heavy dependency at the scoped
  split: `/server` brings a runtime closure of three packages — itself, `/core` and zod — where the
  v1 monolith brought 91, express and hono among them. There is nothing left that bundling would
  collapse, and `/server` ships its validator pre-bundled rather than resolving one.
- **`oxlint`** for linting and **`oxfmt`** for formatting. No ESLint, no Prettier.
  - `oxfmt` is configured to the style the repo already had — single quotes, `printWidth` 100 to
    match the prose in these docs, `arrowParens: avoid` — rather than the other way round.
  - It never touches markdown or installed upstream skills. `**/*.md`, `.scratch/**`, and
    `.agents/skills/**` are in `ignorePatterns`: tracker data is input under test, and skill files
    stay as their upstream copies.
  - `oxfmt` sorts `package.json` keys by default. That is left on.
  - Lint categories are `correctness`, `suspicious`, and `perf`. `pedantic`, `style`, and
    `restriction` are off — they need a suppression list before they say anything useful.
- Imports name `.ts` files and `rewriteRelativeImportExtensions` emits `.js`, so `node src/bin.ts`
  runs under Node's native type stripping with no build step. `erasableSyntaxOnly` keeps it that way
  — no enums, no namespaces, no parameter properties.
- TypeScript 7 needs `"types": ["node"]` set explicitly; it does not pick up `@types/node` on its own.
- **`release-it`** with **`@release-it/conventional-changelog`** cuts releases, configured in
  `.release-it.json` and driven by `.github/workflows/release.yml`. **This bullet is the only place
  the release rationale is written down**; `CONTRIBUTING.md` tells a releaser what to do and points
  here for why, so a change lands in one file rather than three. Six things in that config and
  workflow are load-bearing and will look like cruft to anyone who does not know the reason:
  - It publishes through **`pnpm publish`**, not npm — `npm.publishPackageManager`. No step needs a
    globally installed npm, and whatever OIDC needs has to come from pnpm.
  - Auth is npm **Trusted Publishing (OIDC)**, so the workflow sets no `NODE_AUTH_TOKEN` *and* no
    `registry-url`. Both write credentials — a token from a secret that may not exist expands to an
    empty one, and `setup-node`'s `registry-url` writes an `.npmrc` whose `${NODE_AUTH_TOKEN}`
    placeholder pnpm cannot expand, at which point it discards the whole file with a warning.
  - **`npm.skipChecks` is on.** Release-it's pre-publish checks run `npm whoami` (`isAuthenticated`)
    and `npm access list collaborators` (`isCollaborator`). Neither has an answer when the only
    credential is a short-lived OIDC token, so leaving the checks on fails every release.
  - **`npm.publishArgs` carries `--no-git-checks`**, which is a *different* check from the one above:
    that one is release-it's, this one is pnpm's own refusal to publish from a dirty tree. Release-it
    bumps the version and rewrites `CHANGELOG.md`, then publishes, and only *then* commits and tags —
    so the tree is dirty at publish time by construction, with release-it's own two files and nothing
    else. Left on, it fails every release with `ERR_PNPM_GIT_UNCLEAN`. Turning it off here rather
    than in an `.npmrc` keeps the guard alive for every other `pnpm publish` in the repo.
  - **pnpm is pinned to 10** in the workflow. 11 404s on OIDC publish (pnpm/pnpm#11513).
  - **Node is pinned to 24.15.0** in the workflow, the floor `runtime.yml`'s development job
    tests on. That job also tests the newest 24, but a floating `24` here can resolve to a release
    newer than the gate's last run, which is how a release once failed on a Node the gate had never
    seen (T99). Move the floor pin in both files together.

  The CHANGELOG intro lives in the plugin's `header` option, because the plugin strips and
  re-prepends only the header it is given and would otherwise bury any prose beneath the newest
  release. Keep that string byte-identical to the head of `CHANGELOG.md`.

**A full workspace scan costs 9–13ms at this repo's size, and this paragraph is the only place those
numbers are written down** — the watcher comments and ADRs 0005 and 0006 cite it rather than restating it.
Harness: [`bench/scan-cost.ts`](./bench/scan-cost.ts), `pnpm run bench:scan`; throwaway by intent
and not shipped. On Node v24.15.0, darwin arm64, Apple M4 Pro, 12 cores, 24GB, n=30 per group,
against this repo's own `.scratch/` — 33 Tickets, 3 Efforts, 102KB — a cold scan is 8.91ms median /
14.97ms p95, the re-scan an invalidation provokes is 12.94ms / 17.28ms, and a warm read off the
cache is 0.01ms. **The re-scan is the operative number** for anything reacting to a write, and it is
not single-digit. Cost is roughly linear in Ticket count above a ~7ms floor: 18.80ms cold / 31.96ms
re-scan at 200 Tickets, 78.73ms / 100.88ms at 1000. A completed scan retains 1.2MB of heap here and
5.2MB at 1000 Tickets; the much larger RSS deltas — 5.5MB and 96.5MB — are transient scan buffers
Node has not handed back to the OS, not retained cost. Two caveats travel with every citation of
these: no scan is OS-cold, because dropping the page cache needs root, so they are the optimistic
end; and the re-scan is slower than the cold scan at every size because `invalidate()` drops the
previous scan just as an equally sized one is allocated, leaving both briefly live — production does
exactly that, so the number is representative rather than an artifact. The volume at which any of
this starts to matter is ~1000 Tickets, thirty times every Ticket in this repo put together and
forty times its largest single Effort.

**A text search costs a fresh walk and the matching: 22.86ms median / 25.66ms p95 at this repo's size on
2027-01-02**, 212 Tickets and 1129KB, beside 13.21ms / 14.87ms for a cold scan of the same files, on the
machine above at a core index of 7ms. On its efficiency cores (`taskpolicy -b`, index 57ms) it is 139.65ms /
248.66ms beside 79.98ms / 160.94ms. At 1000 synthesized Tickets, 3213KB, it is 80.65ms, and 565.18ms on
the efficiency cores. Measured is the real driver's `searchBodies` alone, with no rendering, for four words
of which 171 of the 212 bodies hold one: `pnpm run bench:scan --group=search`, n=30. It walks rather than
reading the bodies alone, because the Tickets and their text must be of one moment.

**Every number above is a floor, not a typical value**, because the machine is a fast one. What the
scan is actually spending is CPU on parsing, not time on disk: re-run under `UV_THREADPOOL_SIZE=1`,
which serializes every file read, and the numbers do not move (9.94ms cold at this repo's size
against 8.91ms). So the cost tracks single-core speed almost exactly, and the honest way to state it
is per Ticket. Re-run pinned to the same machine's efficiency cores — `taskpolicy -b pnpm run
bench:scan`, which is background QoS and the slowest core available here — and the marginal cost is
**~0.46ms per Ticket against ~0.08ms on a performance core, a factor of about six**. Both are flat
in Ticket count; the ~7ms floor above only shows up when a performance core makes the per-Ticket
work small enough to see it. In whole numbers, on efficiency cores this repo's re-scan is 17.93ms
median but 41.71ms p95, and 1000 Tickets is 457.91ms. Assume a reader's machine is somewhere in that
band rather than at the fast end, and note that variance widens far more than the median does — the
worst single cold scan at 1000 Tickets was 1883ms.

To place another machine in that band, the harness prints a **core index**: a fixed unit of the
string and object work a scan is made of, timed. It reads **11ms on this machine's performance cores
and 52ms on its efficiency ones**, and the scan cost between those two runs moved by about the same
factor — so scaling the numbers above by your own index is a fair first estimate. It is printed
because the CPU model is not enough: `cpus()[0].model` returns the same string however the run was
slowed down, so two result files would otherwise be indistinguishable and equally quotable.

Source layout:

| Path | Holds |
| --- | --- |
| `src/domain.ts` | The CONTEXT.md vocabulary as types. Naming here is bound by the glossary, including its `_Avoid_` lines. Ids are opaque strings here, and have no shape to test. The `Diagnostic` shape lives here too. |
| `src/frontier.ts` | The Frontier computation, and the Edges that hold a Ticket off it. Takes every Ticket in the workspace, because an Edge can lead into another Effort. |
| `src/names.ts` | How a string names a Ticket: Edge and tool-input resolution, duplicate claimants, the form a supplied Edge is stored in or refused for, and the graph nodes cycle checks walk. The Frontier, the Board, the tool lookups and the markdown driver's file lookup all resolve through it. |
| `src/board-order.ts` | Board order, derived from the Edges on each Board, and the prefix-then-name tie-break the driver's scan also sorts by. |
| `src/sections.ts` | How a Ticket body divides into `##` sections and which lines sit in a code fence. Above the seam because the body crosses it as one string; the `get_tickets` section read and `add_criteria`'s placement both ask it. |
| `src/text-match.ts` | Whether a text occurs in another, as `get_board` `match` means it, and where a body holds it with the excerpt around it. Outside `src/tools/` because the driver searches bodies by it. |
| `src/one-line.ts` | How stored text is shown on one line: `onOneLine` quotes, `proseOnOneLine` folds. Outside `src/tools/` because `names.ts`, `edges.ts` and the failures raised below the seam show the same text. |
| `src/edges.ts` | Cycle detection over the Edge graph. Above the seam, because a cycle is a rule about the domain rather than about storage — the same reason the Status model is checked in the tool layer. |
| `src/storage/driver.ts` | The ADR 0001 seam, its edit vocabulary, and its typed failures. A driver is the workspace cached and live, so `close()` sits here beside the reads and writes. |
| `src/storage/markdown/` | The only driver, and the only place that knows the `.scratch/` layout, which it takes as a construction parameter — `frontmatter.ts` splits the fence, `ticket.ts` classifies a file as a Ticket, excluded, an unmarked look-alike or nothing, `header-doc.ts` reads and edits the Map's typed sections and regenerates Decisions-so-far / dropped Out-of-scope between GENERATED markers, `serialize.ts` applies an edit, `create.ts` writes a new batch at the paths its names imply, `schema.ts` is the one definition of the schema's keys, types and values, the marker, the Ticket locations and the layout contract `check_tracker` shows, `write.ts` renames it into place, `watcher.ts` tells the driver another process moved the workspace under it. |
| `src/workspace.ts` | Workspace resolution — the only module above the driver that reads a *served* repository, and only to locate its root. `.scratch` is a marker only as a directory; `.git` counts as a file too, so a worktree or submodule resolves to itself rather than to the repository enclosing it. `workspaceDirectory` names the directory a root reaches — `realpathSync.native`, so a symlink is followed and case folds exactly where the volume folds it, measured: the JavaScript `realpathSync` keeps the given case on a case-insensitive APFS volume — and a path that does not exist yet is its nearest existing ancestor's real path with the rest as given, so a write creating it does not move it to a second driver. |
| `src/driver-registry.ts` | One driver per workspace directory, keyed on and built with `workspaceDirectory`'s answer, which it is handed rather than importing `node:fs`, and the `closeAll()` that shuts them. Built with the directory rather than the first spelling, so a link repointed later cannot carry a driver away from its key. A lookup, not a layer: it hands back the driver itself, so no read or write passes through it. |
| `src/tools/` | One module per tool: its input schema, its description, and how its result renders. `workspace-line.ts`, `diagnostics.ts`, `unread.ts`, `tags.ts` and `extra.ts` are the exceptions — the single renderings of which repository a call served, shared by `list_efforts` and every write, of Diagnostics, shared by the Board, `list_efforts`, `get_tickets` and `update_ticket`, of the unread line, shared by the Board, `list_efforts` and `check_tracker`, of tags, whose input rule `create_tickets` and `update_ticket` share, and of the `extra` input with its reserved-key refusals, likewise shared. |
| `src/tools/find-tickets.ts` | What `get_board` returns when it is narrowed: which Tickets fit, which are shown, and the lines around them. `get-board.ts` keeps the schema, the Board and the line both show. |
| `src/server.ts` | Wires the above into an `McpServer`, and holds the `instructions` its handshake sends, chosen by the warm-up scan. |
| `src/tracker-doc.ts` | Loads the shipped tracker reference, `docs/agents/issue-tracker-reference.md`, for the `tracker-doc` MCP resource, from beside `dist/` in the installed package rather than from the working directory. |
| `src/index.ts` | The package's library surface. Deliberately narrow — below-seam modules are not exported. |
| `src/bin.ts` | The stdio entry point. Owns process lifecycle: it exits on client disconnect — the transport closing, stdin EOF, `SIGTERM`, `SIGINT` — so every driver's watcher gets released rather than orphaning the process (T95). |

Nothing under `src/tools/` may import from `src/storage/`.

Exactly three modules above the seam import `node:fs`. `src/workspace.ts` walks for a root marker
and asks which directory a root names, both before there is a driver to ask; `src/tracker-doc.ts`
reads a document shipped inside this package; `src/server.ts` reads this package's own
`package.json` for `SERVER_VERSION`. None reads a served repository's tracker data, so none is a
route around the seam. A fourth wanting one is a design signal, not a fourth exception.

Rendering rules that are load-bearing, not cosmetic:

- **A Board never carries a body.** Bodies come from `get_tickets`, by name, and from a claim, only
  for the Tickets actually being worked. The read path is built that way and not merely rendered so:
  `listTickets` yields `TicketSummary`, so a scan parses frontmatter and keeps no prose, and the
  driver caches exactly what a Board is built from. `readTickets()` opens the named files and
  is the only route to a whole body — it walks fresh rather than reading the cached scan, which is why
  neither can serve prose another process has already rewritten.
  - **A search result may carry one excerpt** (`frontier-v1.Tu3qzvu`): only on a call that searches
    text, one for each Ticket that needed its body to hit, at most 160 characters of whole words, never
    across the edge of a section. It comes from a fresh read through the driver's own search method, and
    nothing read is cached. No call returns a whole body or section on a Board-shaped result, except that
    one shorter than the limit fits its excerpt whole, accepted because the rule protects cost; a wider
    excerpt is a new decision. An excerpt is `placesIn` of `src/text-match.ts`: a word is cut inside only
    when it does not fit by itself, the `…` marks and the escapes of a control character count, and the
    heading is left out of an excerpt from below it, since the line names the section.
- **`get_board` narrowed by a filter reads every Effort** (`frontier-v1.Tik4z0t`; the specification is the
  answer of `frontier-search.search-capabilities`). `status` is a list, any of which fits; `kind` and
  `triage` are one value; `tags` is a list, every one of which the Ticket carries, compared whole with case
  folded as a text search folds it and nothing trimmed; different arguments combine with AND. `takeable` is a filter value, exactly what
  a Board marks `>`, and never a Status: it is in the input schema and in `src/tools/find-tickets.ts`, and
  reaches neither the domain type nor a file. `effort` alone is the plain Board, byte-identical to the one
  before filters, pinned in `test/find-tickets.test.ts`. Neither `effort` nor a filter is refused, naming
  `list_efforts`: every Board at once was about 18,000 tokens here on 2027-01-02.
  - The first line is the exact count and the filters. There is no Destination and no Spec opening. Lines
    stand under `<slug>:`, in `list_efforts` and Board order; an Effort with none to show is left out.
  - A line is the Board line, and on an `open` or `claimed` Ticket also `blocks=` after `blocked_by=`, its
    `open` and `claimed` dependents as `get_tickets` shows them, ten and a count. A plain Board and
    `list_efforts` never show it.
  - Every unfinished Ticket is shown. Finished ones are cut at 20, only when `effort` is left out, and one
    line counts the rest, says how many of it are unfinished and names the arguments still free.
  - The Frontier, `blocks=` and the warnings are computed over the whole workspace before anything is
    filtered. Kept are the workspace's own warnings and those about the Tickets shown: dangling Edges,
    dropped blockers, `wontfix`, stale claims. They name a Ticket as a call takes it (`Names.addressOf`),
    since two Efforts may share a bare name. `files no filter saw` counts, of the Efforts
    read, the excluded files, the look-alikes as `unmarked`, since one can hold the text while the search
    says zero, and the unread ones by the rule of the unread line. Nothing found is a zero count, not an error.
  - A tag no Ticket of the Efforts read carries is named, with the tags in use there, most used first, ten
    and a count (`frontier-search.filter-by-tag`), since an agent can only guess which tags exist.
  - The one takeable Ticket of three Efforts costs 31 tokens against 1,164 for the three Boards. The
    filters and what the description says of them took the tool entry from 173 tokens to 402, which
    Claude Code loads on first use only. Both are pinned in `test/read-path-cost.test.ts`.
- **`match` and `match_any` find a literal text** (`frontier-v1.Tiovvu9`, `frontier-v1.T1g1ezn`). Every
  text of `match` occurs in the Ticket, and at least one of `match_any`. The rule is `src/text-match.ts`,
  above the seam, so that a driver asks the same question: a substring, case folded character by character,
  each whitespace run one space on both sides; no regex, fuzzy match or ranking. A space at the end of a
  text belongs to it, and the line break or blank lines ending a section or the body satisfy it.
  - Looked up in what a Board line opens with (the id, or the bare name of a Ticket without one, never
    `<effort>.<name>` nor the filename of a Ticket with an id), the title, `answer_gist`, `dropped_reason`,
    and always the body, comments and code included: most of what was looked for here stands in bodies
    alone. Title and body count together. No text is found across two fields or two `##` sections; a
    heading belongs to its section, so a text may run from it into the paragraph below. Tags, other keys,
    Maps and Specs are not searched.
  - Tickets their summary fields alone satisfy come first. Under `in the text:` stand those that needed
    the body, each with an indented line below it: its section, and the excerpt around the body's first
    place of a text the summary fields lack. The first line counts both.
  - At most 20 Tickets are shown, the first group before the second, in each unfinished before finished,
    then Board order; what is shown stands in Board order. One line counts the rest.
  - **The body search crosses the seam as `StorageDriver.searchBodies`**, which is optional, as the package
    exports the interface: a driver without it refuses a call with a text and is never answered from the
    summary fields alone. It returns places, never a body, the Efforts and Tickets of the same walk,
    and the workspace's warnings about that walk, which the whole result is built from: a call with a text
    asks the driver for nothing else. So each file is opened once, in a workspace not scanned before too, a
    title and a body are of one moment, and a duplicate or a linked Effort made just before the call is
    shown with the warning that explains it. Nothing read is kept.
  - With nothing found, each text of `match` and `match_any` alike has its own count among the Tickets that
    every other argument lets through, one with spaces also the count of its words apart, and one line says
    that Maps and Specs were not searched.
- **A write names the workspace it resolved; a read does not** ([T11](./.scratch/frontier-v1/issues/11-T11-should-a-mutating-call-report-the-workspace-it-r.md)).
  A Ticket's name is unique within a repository, not across repositories, so `T10 updated` is as plausible
  against the wrong repository as the right one, and it is the one result a caller cannot check from
  what it got back. A read needs no such line: the wrong repository returns visibly wrong content.
  What decides is *whether the call wrote*, not whether the tool can — `edit_map` with no section
  fields, `edit_spec` with no content, and `check_tracker` are reads, and pay nothing.
  Measured at ~10 tokens on a typical checkout; a forty-write session costs less than one Board.
  The line shows the caller's own spelling, resolved against the working directory, never the
  directory's real path: a root given through a symlink reads back as the link.
- **Warnings are grouped, never itemized per Ticket or file.** An Effort of migrated Tickets carries a
  dangling Edge on nearly every Ticket, and one left unmarked after an upgrade has a look-alike per
  file; itemizing produced a warnings block longer than the Board it annotated, which undoes the
  saving the Board exists to deliver.
- **Diagnostics render grouped, counted and by name** (`src/tools/diagnostics.ts`). A Board shows
  one warning line per code over its Effort's `diagnostics`, naming at most 3 files and counting the
  rest. `list_efforts` suffixes an Effort `excluded=N` and `unmarked=N`, counting files, each only
  when N is non-zero. A `symlinked-header-doc` diagnostic is shown on the Board and by `check_tracker` only. `get_tickets` given a name a diagnosed file would have — its id when the
  fence parsed and carried one, and its stem less any `NN-` prefix, bare or as `<effort>.<stem>` —
  returns that file's diagnostics in place of `not found:`, for an unmarked look-alike's suggestion
  and a marked file outside `issues/` as for an exclusion; `update_ticket` refuses with them and writes nothing.
  `check_tracker` is the itemized listing, one line per Diagnostic, the Board's linked Header docs
  included.
- **An Effort with no Ticket counts the files it does not show** (`frontier-v1.unmarked-files-line`).
  `unread (N): .md files in issues/ without the line frontier: ticket, which FrontierMCP does not
  read; for this Effort, read them yourself` stands under a Board's `(no tickets)` and last in
  `check_tracker`, which names each such Effort with its count when no `effort` narrows it.
  `list_efforts` suffixes the Effort `unread=N` and puts the one line below the Efforts, its N the sum. A tracker
  written without this server is all such files and otherwise reads as empty. N leaves out every file
  a Diagnostic names, so a look-alike is `unmarked=` and never `unread=`; an Effort whose unmarked
  files are all look-alikes has no line. The text says `other .md files` when an Effort in the result
  has a Diagnostic whose `key` is `frontier`, a look-alike's or a wrong marker value's: that file
  lacks the line too. A linked `.md` is not counted. It is a count on `Effort`, not a Diagnostic: a Diagnostic
  names one file and its fix, and `check_tracker` and `get_tickets` show each one. The contract keeps
  these files under `ignored, no diagnostic`, which stays true beside a count. `Effort.unread`, and
  `ticketCount` and `unread` on `DirectoryDiagnostics`, are optional, because the package exports the
  driver interface and a driver written for 4.1.0 has none of them: left out, nothing is said. A field
  added there in a minor is optional for the same reason. One Ticket in the
  Effort, whatever its Status, and nothing is said. The condition and the text are
  `src/tools/unread.ts`. 34 tokens on a Board, 39 in `check_tracker`, 43 in `list_efforts` with two
  such Efforts, pinned in `test/read-path-cost.test.ts`.
- **The line of an `open` or `claimed` Ticket shows only the Edges that hold it**
  (`frontier-v1.held-edges-only`), on a Board and in `list_efforts` alike: what `holding` in
  `src/frontier.ts` returns, which the Frontier itself asks. A dangling, a dropped and a duplicated
  blocker with an unresolved claimant still show; with nothing left there is no `blocked_by=`. Agents
  read a satisfied Edge as a block, against the `>` beside it: asked what can start now, Haiku 5.5 left
  such a Ticket out in 11 of 16 answers, and in 1 of 16 without those Edges. A `resolved` or `dropped`
  Ticket's line, `get_tickets`, a `create_tickets` result and the `blocked_by=` line of a write show
  every Edge. No result says that a line leaves some out. The accepted cost: a `blocked_by` replace
  built from a line drops the satisfied Edges. The Frontier stays as it was, but `blocks=` on those
  blockers loses the Ticket, and reopening one no longer holds it. The write's `blocked_by=` line shows
  what is left, not what went. The tracker reference says to use `add_blocked_by`, whose schema already
  says it keeps the others. Fifteen named Tickets with the first five resolved cost 224 tokens in
  `list_efforts`, 280 with every Edge, pinned in `test/read-path-cost.test.ts`.
- **A blocker in another Effort with an id renders `T9@beta`, one named by its file `beta.token-cache`, a
  local one bare.** The full name is valid input. The
  `@<effort>` is never input: a pasted `T9@beta` fails — `NoSuchTicket` on a write, the `not found:` line on
  `get_tickets` — and both name `T9` back.
- **A stored value never forges a line** (`frontier-v1.raw-text-lines`). Every one-line rendering of
  stored text, in a result, a warning or a refusal, goes through `src/one-line.ts`. Text with no
  control character (`\p{Cc}`), U+2028 or U+2029 renders as it stands. Any other goes by what the
  field is for. One a caller passes back or looks up — a name, id, Edge, slug, `claimed_by`, `type`,
  frontmatter key, path, a Diagnostic's fields, a Map's fog and out-of-scope items — is quoted by
  `onOneLine`: a JSON string with every such character escaped, so its exact text survives. One that
  is only read — title, gist, reason, `claimed_at` — is folded by `proseOnOneLine`, every whitespace
  run to one space, and quoted only if a control character is left. A Board line and a Map's
  generated pointer fold the second group whatever it holds. A Board line and the `already held` line
  also collapse whitespace in a `claimed_by` shown as it stands, never inside a quoted one
  (`onOneLineOrFlat`), so a quoted holder is exact everywhere. A filesystem error quotes the paths Node put in its message, at the one place
  every tool registers (`registerTool` in `src/server.ts`). `graduate_fog` given a patch's quoted
  form is refused saying so, as a removed Edge is. A new
  field takes one of the two, and a message quoting text as JSON uses `quoted` there, never a bare
  `JSON.stringify`, which leaves DEL, C1 and the separators raw. Pinned in `test/one-line.test.ts`.
- **A Ticket read shows what it blocks; a resolve or a drop says what it moved.** The
  `get_tickets` header carries `blocks=` after `blocked_by=`: every Ticket with a stored Edge
  resolving to this one (`Names.dependents` in `src/names.ts`), each rendered as a Board renders a
  blocker, absent when there is none. A `resolve` result carries `now takeable: …`, the dependents
  that joined the Frontier; one another blocker still holds, a duplicate's unresolved claimant
  included, is not named. A dropped blocker never satisfies an Edge, so a `drop` result carries
  `now blocked by a dropped Ticket, which never unblocks: …`, its open and claimed dependents. Each
  list names ten and counts the rest, and is absent when empty; no other write says either.
  Neither reads a file: `get_tickets` uses the summaries of the walk its bodies came from, and
  `graphEffect` in `src/tools/update-ticket.ts` works on the cached scan the write was checked
  against with the written Ticket in place of the read one — a resolve compares the Frontiers of the
  two, a drop filters the swapped scan's dependents and says nothing on a re-drop — so both differ
  by this write alone — and are as stale about other Tickets as a Board built from that scan. Measured:
  `blocks=` adds 9 tokens to the reads test's `get_tickets` and 42 across fifteen Tickets, the
  resolve line 11, pinned in `test/read-path-cost.test.ts`.
- **An unresolvable Edge renders `T9?`** and is counted in the warnings block. It never silently
  makes a Ticket look takeable.
- **A duplicate id is one grouped warning**, on every Board, computed from the cached scan the Board
  is built from. Case does not tell two ids apart. It names the files of at most 3 ids, 10 more ids bare,
  then counts the rest; the total stays exact, and no cause is guessed at. Two Tickets that share a full name — two stems of one Effort, or `a/b.foo` beside
  `a.b/foo` — are a duplicate under the same rules, in a `duplicate names` warning of the same
  shape that labels each by that full name. `Names.claimants` in `src/names.ts` is the one
  definition; the driver's warning and refusals ask it. Every
  claimant answers to the duplicated id or name and nothing reaches just one. `get_tickets` returns every claimant once under a line
  saying so. An Edge to a duplicated id is satisfied only when every claimant is resolved, and cycle
  checks follow every claimant's Edges: a duplicate never enlarges the Frontier. A Ticket whose own
  id is duplicated is never takeable, because every write to it is refused.
- **Unimported keys are counted in one grouped line.** A Ticket whose fence holds a key outside the
  schema, with or without an `id`, is counted in `N/M Tickets hold Unimported keys`, which names
  `get_tickets` and `update_ticket drop_keys` and lists no Ticket, and does not show at zero. It
  crosses the seam as `TicketSummary.hasUnimportedKeys`, set from the frontmatter the scan already
  parses.
- **A lifecycle Status missing its field is counted, per Status** (T85): `N/M resolved Tickets
  carry no answer_gist`, likewise `dropped` / `dropped_reason` and `claimed` / `claimed_by` and `claimed_at`. M is
  that Status's count; no Tickets are listed. Computed from the cached scan. `list_efforts` stays
  silent on it.
- **A write that changes Edges shows the Edges it left.** Every `update_ticket` call passing
  `blocked_by`, `add_blocked_by` or `remove_blocked_by` carries `blocked_by=…` on the line after
  the status fields, before any `now takeable` line and the warnings: each Edge as a Board
  renders a blocker, satisfied ones too, empty when none is left, so a replace that drops some is
  visible in the same turn to a caller that knew them (`edgesLine` in `src/tools/update-ticket.ts`,
  resolved against the workspace the driver's settle pass read, `TicketWriteResult.settledAgainst`, with the written Ticket swapped in). No
  other write carries it. A call the driver finds already as asked writes nothing and returns
  `<name> unchanged`, the status fields as the driver read them and that line, with no `root:`
  line, since it wrote nothing. Measured: 3 tokens at one Edge, 8 at
  six, pinned in `test/read-path-cost.test.ts`.
- **A re-claim says the Ticket was already held** (`frontier-v1.reclaim-says-held`). MCP over stdio
  carries no session identity, so two sessions passing one `by` are one holder to the server, and
  the second would otherwise read a fresh claim's result. A claim on a `claimed` Ticket whose stored
  `claimed_by` is its `by` adds `already held by <holder> since <claimed_at>`, the time stored
  before the call, after the status fields and any `blocked_by=` line and before the warnings
  (`claimEffect` in `src/tools/update-ticket.ts`). It comes from the Ticket as read, which the
  revision check guarantees is the one replaced. The time is left out when missing or when
  `Date.parse`, the stale flag's own test, rejects it. A `claimed_by` a hand edit left on an open Ticket
  is no claim: it adds nothing, and a claim by anyone replaces it and its `claimed_at`
  (`frontier-v1.leftover-holder`). A resolved or dropped Ticket is refused for its Status, whatever holder
  is left on it. A fresh claim is unchanged. 15 tokens, pinned in `test/read-path-cost.test.ts`.
- **A resolve or a drop of a closed Ticket says what it replaced; it is never refused**
  (`frontier-v1.resolve-says-replaced`). A session that lost its claim can still resolve, and would
  otherwise replace the other session's answer unseen. `already resolved; this replaced the text under
  ## Answer and answer_gist=<old gist>` comes after the status fields and any `blocked_by=` line, before
  what `graphEffect` says and the warnings. It gives the Status the write replaced, then the stored
  text it replaced, one the new text extends included: the old `answer_gist` on a resolve or
  `dropped_reason` on a drop, by `proseOnOneLine` and last, and the answer. With no such text it ends at
  the Status: a drop of a resolved Ticket leaves the gist in the file and in the status line. Nobody is
  named, because closing clears `claimed_by`. A call that leaves the Status, its gist or reason, and the stored answer as they were adds
  nothing, since agents repeat calls. Neither does closing an `open` or `claimed` Ticket, one with text
  already drafted under `## Answer` included. `alreadyClosed` in `src/tools/update-ticket.ts` takes the
  Ticket as read, which the revision check guarantees is the one replaced, and compares it with what the
  call set, never with the Ticket read back, which another process may have moved on. Whether answer text
  was replaced is `TicketWriteResult.replacedAnswer`, from the bytes the driver edited, optional as a driver written
  before it says nothing. 11 tokens and the old gist, 18 with the answer, pinned in
  `test/read-path-cost.test.ts`: about 70 at this repository's median gist of 234 bytes on 2026-12-30.
- **A claim on a blocked Ticket says what holds it; it is never refused**
  (`frontier-v1.claim-blockers`). `claimed while blocked by: T9 (open), cache? (no such Ticket),
  beta.auth (dropped, never unblocks)` is the last line before the warnings and the
  Ticket's text, below any `already held` line, on a first claim and a re-claim alike, and absent when no Edge holds. A
  line and not a refusal, because the scan is as stale about other Tickets as a Board and a
  person may claim a blocked Ticket on purpose. What holds is `holding` in `src/frontier.ts`, which
  the Frontier itself asks, so the two cannot disagree; an Edge to a duplicated name holds until
  every claimant is resolved, and shows `duplicated` and the Statuses of those that are not. Each
  blocker renders as on a Board, once; the line names ten and counts the rest. `claimEffect` in
  `src/tools/update-ticket.ts` reads no file, nor uses the text's read: it takes the cached scan the
  write was checked against or, when the call changes Edges, `TicketWriteResult.settledAgainst`. The Edges judged are those
  written and every Status is as read, so a Ticket blocked by itself shows the one it had. 19 tokens at two blockers, 71 at ten, pinned in
  `test/read-path-cost.test.ts`.
- **A claim ends with the Ticket's text** (`frontier-v1.claim-returns-body`), so a session claims
  without reading first: one request instead of two. After everything else the result says and a
  blank line come the bytes `get_tickets` returns for that Ticket, on a first claim and a re-claim
  alike. `readText` in `src/server.ts` is the one read and rendering both use, run after the write and
  never on the cached scan. By then the claim has landed, so nothing there may fail the call: a read
  that throws, or that no longer finds the Ticket, gives the last line `claimed, but its text could not
  be read, so call get_tickets: <reason>` instead. The reason is the error, the file's Diagnostics by
  `renderDiagnostic`, or that the read did not find it, by `proseOnOneLine`. A refused claim and
  every other write return no body. An agent that read first pays for the text twice: a median of 663
  tokens, p90 1518, over this repository's 44 unfinished Tickets on 2026-12-30. The description says so
  in 12 tokens. That and a claim whose text is 368 tokens are pinned in `test/read-path-cost.test.ts`.
- **A `create_tickets` result lists each Ticket by full name**, `<effort>.<name>`, with its Edges as
  the Board renders them, so a dangling one shows as `name?` at once. It carries no warning: the
  ignored-`frontier.yml` line belongs to Boards.
- **Board order comes from the Edges, never from a stored order** (ADR 0008). A Ticket is listed
  below every Ticket of its own Effort that blocks it. Among those whose blockers are all listed,
  the next is the smallest by the tie-break: the filename's numeric prefix where it has one
  (`TicketSummary.orderHint`; digits then a hyphen, so `2fa.md` has none), a prefixed file before
  an unprefixed one, then the name, case-folded and compared by code unit so no locale moves it.
  An Edge into another Effort, a dangling one and
  one to a duplicated name order nothing. A cycle never truncates the listing: when every remaining
  Ticket waits on another, the smallest Ticket that is itself on a cycle is listed, so one merely
  downstream of a cycle still follows its blocker. So an Effort whose Edges agree with its
  prefixes lists by prefix, and one whose Edge points at a higher prefix lists the blocker first.
  `boardOrder` in `src/board-order.ts` applies it to a Board only; the scan and the Map's generated
  blocks use the tie-break alone.
- **Every Ticket is nameable.** A Board line opens with the Ticket's bare name — its id, or its
  file's name. `get_tickets` and a write result head it with the id or the full `<effort>.<name>`.
  The `<effort>#<order>` handle is neither produced nor accepted.
- **Unimported keys are shown until an agent drops them.** `get_tickets` appends a Ticket's frontmatter keys
  outside the schema (`Ticket.unimported`, body path only) under `## Unimported frontmatter` as a
  `yaml` block whose backtick delimiter outruns any run inside it. Every Ticket shows only its
  unimported entries, each sliced from the file's own text, whether or not it carries an `id`; the
  whole fence shows only when an entry cannot be cut cleanly (a non-scalar or explicit key).
  Conforming Tickets gain nothing. No ordinary write removes them: a comment and a claim keep the
  stray keys. A key written through `extra` is an Unimported key like any other: no separate term,
  section or count. Only `update_ticket` `drop_keys` removes one (T103), cutting each named
  entry out of the fence's text — block scalars, nested maps and sequences whole, a comment on its
  line with it, an own-line comment above or below it and trailing blank lines kept — so a drop alone leaves the rest byte-identical.
  A schema key, the marker and `id` among them, or an absent key (`NoSuchKey`)
  fails the whole call; the tool layer refuses a schema key first, naming the Ticket and the
  argument that sets it, and the driver's `SchemaKeyNotDroppable` stays behind it. The cut is read back
  before it is written, and refused with `KeyNotCleanlyDroppable` unless exactly the other entries
  survive with the values they had — an alias left without its anchor, a flow mapping sharing the
  entry's line, or an alias falling back to an earlier anchor of the same name would land a fence
  that no longer parses, or one whose `status` quietly changed. The marker, `title` and `status`
  are never droppable, so a drop always leaves a fence. Dropping a Ticket's
  last Unimported key takes it out of the Board's Unimported count. There is no
  `no id` Board warning. The schema key list is single-sourced in `src/storage/markdown/schema.ts`.
- **A section read keeps the header line and only the sections named.** `get_tickets` `sections`
  matches each name, trimmed, against each heading name, case ignored and in full, by `sectionsOf`
  in `src/sections.ts`; a blank name is refused at input. A heading is a line opening `## ` or
  `##` and a tab outside a code fence, and its name is the rest of the line less a closing `#` run
  that follows whitespace (`## Notes ##` is `Notes`, `## C#` is `C#`), trimmed. A fence opens on
  three or more backticks or tildes — a backtick run whose info string holds a backtick opens
  none — and closes only on a run of its own character at least as long with nothing after it;
  `add_criteria` and `tick` skip the same fenced lines. A section runs from its heading to the next
  heading, `###` subsections included, its trailing blank lines cut; every section under a
  repeated heading is returned, in file order. The text above the first heading is in no section,
  so a filtered read leaves it out. The Unimported appendix counts as the section
  `Unimported frontmatter`, kept only when named. A Ticket lacking a name gets `no section: ## <name>`
  in its own block and fails nothing; diagnostics by name, `not found:` and duplicate claimants are
  unchanged, and a read without `sections` is byte-identical to one before it. The argument costs
  41 tokens; a criteria read of a long resolved Ticket costs a tenth of the whole, both pinned in
  `test/read-path-cost.test.ts`. A Map read takes no such argument: `edit_map` renders the typed
  sections alone and never carries Decisions-so-far or a GENERATED block — every block of a
  section is left out, and an opener with no closer runs to the end of its section. A generated
  pointer is always one line: its title and gist or reason have every whitespace run, line breaks
  included, folded to one space, a control character left in either, or in its name, is quoted by
  `onOneLine`, and its link percent-encodes one, so a multi-line one can neither be read back as a
  hand-ruled item nor split the section.
  A GENERATED marker on that line is neutralized, never refused (`frontier-v1.gist-generated-marker`):
  every `<!--` that opens what `GENERATED_MARKER` in `header-doc.ts` matches, opener or closer, is
  written `<\!--`. A closer would end the block there, and each refresh would strand what follows it.
  It is done on the finished line, name, title and link included, because folding can make a marker of
  text that was none, and in `map.md` alone: the Ticket keeps the text as given, and a tool result
  renders it as any other. A line without a marker is not changed. Markdown shows `<\!--` as `<!--`, but
  not in a code span, where the backslash stays visible: the accepted cost, since the pointer links to
  its Ticket. The reader does not tell the block's own closer from one in a pointer instead, because that
  was built once and deleted hand-written lines, whose shape no rule tells safely from the server's. A Map damaged before this keeps its stranded lines, plus those its next refresh strands, and
  then stops growing; no refresh removes them.
- **A missing storage directory explains itself; an empty one does not** (T105). Only when
  `.scratch/` does not exist, `list_efforts` returns four lines: the root line suffixed
  `(resolved by <source>)`, `no tracker here`, a `start one` line naming real `create_tickets` /
  `edit_map` arguments, and the tracker-doc URI. The source comes from `locateWorkspace()` in
  `src/workspace.ts`; existence crosses the seam as `StorageDriver.absentStorage()`, which never
  creates the directory. An empty `.scratch/` keeps `(no efforts)`, and no other result carries the
  `resolved by` suffix — a populated tracker is its own proof of the root.
- **`list_efforts` shows the unfinished Tickets, so starting work needs no Board**
  (`frontier-v1.unfinished-list`). Below the lines on the Efforts and a blank line, by how many `open`
  and `claimed` Tickets the workspace holds, all Efforts together:
  - 1 to 40: the line `Every unfinished Ticket, as get_board shows it. Claim one marked > by name: the
    claim returns its full text.`, then each as its Board line, `>` included, in Board order. With more
    than one Effort in the workspace each group opens with `<slug>:`, and an Effort with nothing
    unfinished has none. A line shows the bare name, as on a Board, so two groups can both show `cache`;
    a claim of `cache` is then refused with both full names, and the full name is the group's slug, a dot
    and the name. `ticketLines` in `src/tools/get-board.ts` renders both, so they cannot differ,
    and the order is taken over the whole Effort before finished Tickets are left out. Of a Board's
    warnings only the stale-claim line comes along, indented below its Effort's Tickets; the others,
    dangling Edges and blockers that were dropped among them, stay on the Board.
  - More than 40: how many, that `get_board { effort }` shows them, and the first ten takeable ones as
    `> <full name>  <title>  <kind>`, the name being one a claim takes as it stands
    (`Names.addressOf`), then `and N more takeable`. "First" is Efforts in `list_efforts` order, each in
    Board order, with those triaged `wontfix` or `ready-for-human` after all the others and showing
    `triage=`: in this repository they held eight of the ten places. With nothing takeable the line ends
    `None is takeable now.` and no Ticket is named.
  - None: nothing, not even the blank line.
  - Where a Ticket marked `>` in the result is triaged `wontfix` or `ready-for-human`, the line `Ask the
    user before claiming one with triage=wontfix or triage=ready-for-human.` follows the first, because
    the first tells an agent to claim what is marked. With every takeable Ticket triaged so, Haiku 5.5
    built one anyway in 14 of 16 sessions without the line and in 3 of 16 with it; with others to take it
    never did, with or without.
  - The hint stands in the result because agents followed it there and not in the instructions alone.
    Its wording is measured, like theirs. 28 tokens for the hint, 371 for fifteen Tickets whose whole
    Board is 354, 478 for forty short ones, 136 for forty-one and 20 for the line about asking, pinned
    in `test/read-path-cost.test.ts`. **Real Tickets cost more, about 35 tokens each**, for their longer
    titles, Triage roles and Edges: 1,389 for 40 of this repository's at `999e0d5`, hint included, 1,490 with every Edge.
    So a list near the limit costs several times what one past it does, 326 here.
  - The tool description says it too, for a client that does not pass the instructions on: 22
    tokens, the entry 139, pinned there. That wording is not measured in sessions.
- **`list_efforts` names the server version; nothing else does** (T4pe7az). The handshake's
  `serverInfo.version` reaches the client, never the agent, so every `list_efforts` result — populated,
  `(no efforts)` and the four-line no-tracker one — ends its `root:` line, after any
  `(resolved by …)`, with `  frontier-mcp <version>`: the last token on the line, so a root path
  holding spaces stays parseable, and no line is added. The value is `SERVER_VERSION` in
  `src/server.ts`, the one the handshake reports, passed to the renderers in
  `src/tools/list-efforts.ts`; `workspaceLine` stays version-free, so a write's `root:` line is
  unchanged. 5 tokens, once a session, pinned in `test/read-path-cost.test.ts`.
- **`check_tracker` returns the contract and itemizes every Diagnostic** (it took `migrate_effort`'s
  slot, so the surface stays at eight). The schema, the layout contract with its version
  (`LAYOUT_VERSION`) and a valid example are `trackerContract()` in `src/storage/markdown/schema.ts`,
  built from the same `FIELDS` table `validate` in `ticket.ts` checks key by key and the same
  code-keyed placement table the scan's codes must fill; the scan takes each Diagnostic's `effect`
  from `DIAGNOSTIC_EFFECTS` through `diagnostic()` there, never a literal — crossing the seam as
  `StorageDriver.contract()`, rendered by `src/tools/check-tracker.ts`. A new schema key is one
  `FIELDS` entry and needs no change to the tool; a new Diagnostic code is one `DIAGNOSTIC_EFFECTS`
  entry in `src/domain.ts`, and the typecheck then demands its placement. Diagnostics come from
  `StorageDriver.trackerDiagnostics()`, one fresh walk, directories scanned only for a stray marked
  file included; one per line, by `renderDiagnostic`. `effort` narrows to one Effort and refuses an
  unknown one as `get_board` does. The tracker reference's Ticket frontmatter section carries the contract
  verbatim between `check_tracker contract` markers, pinned by `test/check-tracker.test.ts`; its
  Diagnostics table is pinned to the contract's codes. A clean result is ~1350 tokens and the tool
  entry 177, against `migrate_effort`'s 181, pinned in `test/read-path-cost.test.ts`.
- **A Board line never shows tags**, a narrowed one included: `get_board` filters by them, `get_tickets` shows them.
  Two tags on each of the 15 lines of the named Board would cost 81 tokens (354 to 435), pinned in
  `test/read-path-cost.test.ts`. `get_tickets` shows them in its header line as `tags=a,b`, a tag
  holding a comma, whitespace, a quote, a control character or U+2028/U+2029 JSON-quoted, with no
  control character or line separator left raw, so a header never spans lines or carries a raw control character
  (`src/tools/tags.ts`).
- **A Spec-only Effort opens with its Spec's first paragraph**, labelled `spec:` rather than
  `destination:`. Destination is a Map section; calling a Spec's opening one would be a lie in the
  vocabulary. Multi-line header prose has its continuation lines indented, after any line break and not
  `\n` alone, so it can never be read as further Ticket lines.

Write rules, equally load-bearing:

- **Atomic or not at all.** Write a temporary file in the same directory, rename over the target.
  No lock files, ever — a crashed session must never be able to wedge the tracker.
- **A file that is not valid UTF-8 is never written.** `update_ticket`, `edit_map` and the
  resolve/drop Map refresh decode the file they edit with a fatal decoder and refuse with
  `FileNotUtf8`, naming the file: a lenient decode turns an invalid byte into U+FFFD, a byte
  the write never touched. Reads stay lenient.
- **A transient Windows `EPERM` retries the filesystem replace, not the write.** Ticket replacement
  keeps the same staged file and revision guard, rechecks the expected revision before each retry,
  and stops after 10, 20, 40, and 80ms delays. A changed target becomes a revision mismatch; every
  other error and every write without an expected revision fails on its first rename.
- **Claims are guarded by a revision-keyed exclusive create**, per [ADR 0004](./docs/adr/0004-claims-are-guarded-by-a-revision-keyed-exclusive-create.md). An optimistic check alone is not compare-and-set across processes — measured, four sessions claiming one Ticket produced three false winners.
- **Every write carries the revision it read.** `TicketSummary.revision` is opaque above the seam;
  the markdown driver builds it from modification time and size, a SQLite driver would use a
  rowversion. The check runs against the file immediately before the write, not against the cached
  scan, because the scan may be stale.
- **A write never reorders frontmatter.** New fields are appended; only a block this driver creates is in schema order. `flowCollectionPadding: false` matters — without it an untouched `[a, b]` comes back `[ a, b ]`.
- **A write lands only a file the scan reads as a Ticket.** `update_ticket` and `create_tickets`
  classify the text they are about to write with `classifyTicketFile`, the scan's own validator,
  before anything is staged or renamed; a file that would be excluded — a blank title, a marker
  aliased to an edited anchor — is `WriteWouldExclude` and nothing is written, nothing of a batch.
  Both tools also refuse a blank `title` at input.
- **`extra` writes top-level keys, never a key named `extra`.** `create_tickets` (per Ticket)
  and `update_ticket` take `extra`, an object whose every key is written at the top level of the
  fence; created ones follow the schema fields in the caller's order, an update appends a new key
  and replaces an existing one's value whole, with no deep merge, and leaves every key it does not
  name alone. Every schema key — the contract's `fields`, so `frontier` and `id` too — is reserved
  from `extra` and from `drop_keys`, and so is `__proto__`, which an object cannot carry as its own
  key by assignment, so it is refused rather than silently lost. `extra` itself is reserved from
  `extra` only: a hand-written `extra:` entry is an Unimported key, which `drop_keys` removes. A
  refusal fails the call whole and writes nothing,
  no Ticket of a batch included, with a message naming the Ticket or batch entry, the key, and the
  argument that sets it, or that none does (`src/tools/extra.ts`). A key in both `extra` and
  `drop_keys` is refused. A value is any JSON value, written by the `yaml` package's `createNode`
  (block collections, `[]`/`{}` when empty, scalars plain or quoted as needed) and read back as
  YAML 1.2 core: `-0`, an unpaired surrogate, a blank key and a key holding a control or line
  separator character are refused at input; the driver re-reads the final text the scan's way and
  refuses with `ExtraDoesNotReadBack` any value that would come back different, then
  `assertStillATicket` judges the file. A nested value is never at column 0, so it cannot be read
  as the marker. A string ending in newlines, written as a kept block scalar, keeps them when it is
  the fence's last entry. Extra keys never reach Status, Edges, the Frontier,
  Board order or names. The argument costs 65 tokens on `create_tickets` and 85 on
  `update_ticket`, pinned in `test/read-path-cost.test.ts`.
- **Tags are written as given and replaced whole.** `create_tickets` and `update_ticket` `tags`
  refuse a blank or non-string tag at input, and fold, trim and deduplicate nothing. An empty list
  removes the key; a Ticket given none is written without one. A tags-only update rewrites only
  the `tags` entry. An entry the package would write plain but that reads back as something else (`-\n---\n-`) is
  double-quoted; one that already round-trips keeps its rendering, `blocked_by` included. Replacing
  or removing a value that holds an anchor another field aliases is refused with `AliasedValue`,
  naming the key and the anchor, and writes nothing: copying the value into the alias was tried and
  silently changed values outside the edit.
- **A write never touches a body section it does not own, except a passage the caller quotes.** The
  answer replaces up to the next `##`, so the comment log survives. Prose above both changes through
  `edit_text` alone, below.
- **`update_ticket` `edit_text: [{ old, new }]` corrects a Ticket's prose** (`frontier-v1.edit-text`,
  decided in `frontier-v1.body-edit`), because a comment left the wrong sentence standing above it. It works
  in every Status, on the body above the first `## Answer` or `## Comments`, in any spelling a section read
  takes (`## answer`, `## Answer ###`).
  - **It guards against an agent's slip, not an attacker**, who could edit the file by hand. So it compares
    lines and reads no Markdown (`withEditedText` in `serialize.ts`). A scanner that followed every Markdown
    reader was built and dropped: 600 lines nobody could keep right.
  - **The finished text is judged**: everything from the Answer or the log on is the same, and above it so
    is the sequence of code fence lines, checkboxes with their marker, indentation and state, the name of a
    tag or the `<!` that opens a line, any closing tag or `-->` from the first of those on, and the lines
    of ticked items. A ticked item runs to the next blank line, or to a list item that `tick` does not take
    for part of it (`isCriterionContinuation`). A code block, balanced or not, is neither added nor removed,
    and no wording may be shared by more criteria than before. The refusal shows the first line that differs
    and what stood there, or the heading or the criterion.
  - **All else may change**, an unticked criterion's wording and an ordinary heading included, and nothing
    is promised about how the text renders: an indented `## Answer`, a tag opened in the middle of a line, an
    opening tag that loses its `>` and a list item that ends up under another one are not noticed.
  - **Every `old` is matched against the stored text**, exactly, and must stand there once. Two may not
    overlap, nor may one stand in another's `new`: repeated, such a call could undo itself. In a CRLF body
    the values take its line endings; in a mixed one an edit that would part a `\r\n` is refused. An empty
    `new` deletes; a control character in it, a lone `\r` among them, is refused at input.
  - **It is applied before everything else in the call**, so a `tick` names a criterion by its new wording.
    One refusal, of an edit or of another argument, writes nothing. Alone it changes no other byte of the
    file, the blank lines at the body's edges included.
  - **A repeated edit whose `old` is gone, or stands only inside its `new`, is refused**, never reported as
    done, because the server cannot tell it from one that never fitted; the refusal says what stands there.
    One whose `new` forms its `old` again with the text beside it (`ab` to `b` in `aab`) is made again.
  - The old wording is not copied into the log, and the result says nothing of the edit.
  - **When to use it stands in the argument's description alone**, since the server cannot check where a
    change comes from: only for what the user said or the agent verified; a doubt is a comment and a
    question. The wording is pinned in `test/read-path-cost.test.ts`: change it only with
    sessions counted again, which that Ticket records. 108 tokens and 5 in the tool description, in
    every session that loads the schema.
  - `StorageDriver.appliesTextEdits` says that a driver knows the edit. It is optional, as the package
    exports the interface; without it a call with `edit_text` is refused before anything is written, or
    a driver written before it would drop the edit and report success.
  - `test/edit-text-keeps-bytes.test.ts` holds over 500 generated bodies and edits that no byte outside the
    passage changes, that no ticked criterion does, that a refusal writes nothing, and that a section read,
    a tick, a resolve and a comment find what they find in the unedited Ticket.
- **A reopen archives whatever closed the Ticket, and the resolve after it deletes nothing**
  (`frontier-v1.reopen-loses-answer`). For any body, reason and gist, no non-blank line of the body, the
  reason, the gist or the `dropped_reason` is gone after a reopen and a resolve with a new answer; it may
  have moved into the comment log and gained a quote prefix. `test/reopen-keeps-lines.test.ts` holds this
  over 200 generated Tickets, three cycles each. The comment reads `Reopened: <reason>`, then what there
  is of `Previous dropped_reason: …`, `Previous answer_gist: …` and `Previous answer:` with a blank line
  and the text that stood under `## Answer`. A Ticket resolved and then dropped has all of them. A
  `comment` of the same call follows. The result says nothing of it.
  - What a reopen moves is found by the function a resolve finds its section with, asked again after
    each cut until nothing is left to replace (`withoutAnswer` in `serialize.ts`). So the rule does not
    rest on reading the code fences right. A second `## Answer` moves too, its heading kept in the quote.
    An Answer section without text stays as it is.
  - A quote keeps the archived text inert (`quoteLines` in `src/sections.ts`): every line opens with
    `> `, or `>` alone when it is empty, so to every reader here none is a heading, a fence or a checkbox,
    whatever stands around it, and taking the prefix off gives the text back. A code fence was not used:
    one left open elsewhere in the body would undo it. A reason or a gist of several lines is quoted from
    its second line on; one of one line stands as given. Blank lines around the answer are not kept.
  - The answer runs to the next `##` line outside a code fence, so an unfenced `##` line inside an answer
    ends it, and what follows stays in the body as a section of its own.
  - Outside the rule: a `comment` is written as given, so an open fence or a `## Answer` in one can still
    put text where a later resolve replaces it.
  - Above the seam no body is known, so the edit carries `TicketEdit.moveAnswerBelow`, the opening of
    `comment` below which the driver puts the text. A driver that ignores it writes the comment alone.
- **A write finds `## Answer` and `## Comments` outside code fences** (`sectionStartsForWrite` in
  `src/sections.ts`), so an example of a Ticket in a fence is neither answered, moved nor commented in,
  and a comment goes below a fenced `##` line of the log. A fence never closed hides nothing, or the log
  below it would not be found. One that a later fence line closes by accident hides what is between: a
  reopen then takes the log along with the answer, and a resolve or a comment that finds no heading adds
  one. Only `## Answer` and `## Comments` spelled so count, where a section read also takes `## answer` and
  `## Answer ##`; a resolve leaves those alone, so nothing under them is lost. A resolve that replaces an
  answer still stops at any `##` line, fenced or not.
- **A Map value that would split its section is refused, never demoted.** A `##` line in
  `destination`, `notes`, `add_fog` or `rule_out` — matched by the reader's own section-break regex,
  fenced code included — fails with `SectionBreakInValue` and writes nothing (T96). So does a
  GENERATED marker in any of the four, which the reader would take for a block the server owns.
  A newline in `add_fog` or `rule_out` fails with `MultiLineBullet` (T98): a bullet is one line
  to the reader, so the rest could never be graduated. Both name the argument, not the section.
- **A write addressed to a duplicated id or name refuses** with `DuplicateId`, naming every file, before
  any other rule judges one claimant. `update_ticket` asks `StorageDriver.assertAddressable()`
  first, which never writes. Nothing renumbers: a new id cannot reach the commit messages and
  PR bodies already naming the old one, so a human renumbers all but one file by hand.
- **A mismatch is never retried.** It is re-read only to produce a better message — usually
  "already claimed by X" — and then the original failure is raised. A mismatch may equally be
  somebody's hand edit, and overwriting that is what the check exists to prevent.
- **Writes are serialized per workspace.** Otherwise two calls racing on one Ticket both pass the
  revision check before either renames, and the loser's edit is lost rather than refused. A
  workspace is a directory, not a spelling: a symlink, another case on a volume that folds it, and
  redundant segments all reach that directory's one driver and its one write queue.
- **Resolve/drop Map refresh is best-effort.** After the Ticket write lands, regenerating
  Decisions-so-far / dropped Out-of-scope must not make a completed lifecycle change look like a
  failure. The tool returns success with a warning that those blocks may be stale; a later
  successful refresh or Map mutation catches them up.
- **Claims are flagged when stale, never auto-released.** 24h; use `release` to drop a claim explicitly.
  A re-claim by the holder sets `claimed_at` to now, and is a claim's only renewal.
- **A batch creation is all or none.** Every name and Edge is checked before anything is written,
  above the seam and again by the driver on a fresh read, so one refused name or a cycle leaves the
  workspace untouched. Siblings name each other by `name`; a call still passing `key` is refused.
- **A created Ticket opens its fence with `frontier: ticket`**, then the schema fields in schema
  order, and is classified on read-back by the same validation as any file (ADR 0009).
- **A created Ticket is `issues/<name>.md` with no `id` and no `NN-` prefix.** `newNameProblem` in
  `src/names.ts` holds the grammar — one to three hyphen-joined words of lowercase ASCII letters
  and digits, a letter first, at most 24 characters — and the reserved words: `lock`, the YAML
  words, the Windows device names. A name already a Ticket of the Effort by the read path's
  derivation (`cache` against `05-cache.md`), equal to an id anywhere, or repeated in the call is
  refused, case ignored; each refusal names the entry and the rule. So is one whose full name a
  Ticket of another Effort already has (`foo` in `a.b` beside `a/issues/b.foo.md`).
- **`create_tickets` refuses an Effort that differs from an existing one only by case**, with
  `EffortSpelledDifferently` naming the spelling on disk, in the driver before anything is staged.
  A case-insensitive filesystem would open the existing directory while every rule keyed on the
  slug was skipped. `edit_map` and `edit_spec` do not check this.
- **The exclusive create sits on the Ticket file.** Each file is staged, then hard-linked into
  place: a link refuses an existing target where a rename would replace it, and publishes the file
  whole. Two processes creating one name leave one file and one `TicketAlreadyExists`, and no guard
  file exists to be left behind. Before staging, the driver checks every target filename against a
  fresh listing of `issues/`, case ignored, and refuses the whole batch there — a path can be held
  while its name is free (`cache.md` carrying an id), and finding that at the link would show a
  reader the files linked before it. Links are taken one at a time in name order and stop at the
  first one lost, so two batches sharing several names cannot each win one and both give up.
- **A staged file never opens an existing path.** `stage` unlinks its temporary name, then creates
  it exclusively. A create that died between its link and its cleanup leaves a staged name sharing
  an inode with a live Ticket, and a later process reusing the pid and sequence would otherwise
  write through it.
- **A batch that loses a link takes back only files that are still its own.** Before unlinking, it
  compares the target's device and inode with the staged file it still holds. Any write to a Ticket
  renames a new file over the path, so a mismatch is another session's write — a claim taken the
  moment the Ticket appeared — and that file stays. The failure is then `BatchNotUndone`: it names
  each Ticket of the batch that remains on disk and says the batch was not fully undone. A named
  leftover is the accepted cost; destroying another session's write is not. A scan reads a Ticket
  file that vanished after it was listed as absent, not as a failure, because a batch being taken
  back is visible to other processes meanwhile.
- **Creation needs hard links, and says so.** A link failing for any reason but an existing target
  is `TicketStorageUnusable`, naming the directory and the errno; there is no fallback write path.
  `issues` existing as a file is the same failure, saying so.
- **A creation that landed reports success.** The driver falls back to the text it wrote if the
  read-back fails, and `create_tickets` lists the full names with a note, without Edges, if the
  scan it renders them from fails.
- **A caller's Effort slug is one directory name, or the call is refused.** `effortDir` in the
  markdown driver is the only place a caller's slug becomes a path, for `create_tickets`,
  `edit_map` and `edit_spec`, on reads as much as writes — the slug is joined under
  the storage directory, so `../../x` wrote outside the workspace. Empty, a leading dot (so `.` and
  `..`), `/` or `\`, or any control character (`\p{Cc}`: NUL, the rest of C0, DEL, C1) fails with
  `InvalidEffortSlug`, naming the slug, before a path is built. `get_board` looks a slug up among
  scanned Efforts and builds none. Nothing else is restricted: spaces, dots inside, and non-ASCII
  stay legal.
- **A cycle is refused on both write paths**, creation and Edge update, and only when it runs through
  the node being written. A cycle already in the workspace is somebody's hand edit; refusing it here
  would make an unrelated Effort unwritable, and the Board already reports the damage it does.
- **A dangling Edge is refused only when it reads as a slip.** `Names.stored()` in `src/names.ts`
  is the one check, run by `create_tickets` and `update_ticket` `blocked_by` and `add_blocked_by`
  on the Edges the call supplies. A reference that resolves to nothing is `ProbableTypo` when it is a near miss of a name
  in the writing Ticket's Effort (siblings of the same call included), of any id, or — for
  `<effort>.<name>` on a known Effort — of a name there: 1 edit when the shorter string has 4–6
  characters, 2 from 7 up, never at 1–3, an adjacent swap counting as one, case folded. The
  message gives both outs: write the near name, or declare the Ticket in the same call or create
  it first. A bare reference that is exactly a name in another Effort is `NameInAnotherEffort`,
  judged before any near miss; a Board's `<name>@<known effort>` whose name resolves there is
  `BoardFormAsEdge`, naming the form to write. Everything else, an unknown Effort included,
  dangles as a Board warning: pointing at a Ticket not yet written is how a breakdown gets built
  up. An Edge the Ticket already stored is never refused, and Edges elsewhere are never judged.
- **A supplied Edge that resolves is stored in the shortest form that resolves to the same
  Ticket**, in the target's spelling: bare within the Effort, the id, else `<effort>.<name>`. Two
  that mean one Ticket are stored once, where the first stood. Both write paths settle Edges
  twice: on the cached scan, then inside the driver on the read it writes from
  (`CreateOptions.settle`, `updateTicket`'s `settle`), and what the second pass returns is what is
  written — a scan taken before a hand-written file landed never decides a stored form.
- **`update_ticket` adds or removes Edges without restating the rest** (`frontier-v1.edge-add-remove`). `blocked_by` stays a
  whole replace; `add_blocked_by` and `remove_blocked_by` combine with each other but not with
  `blocked_by`, which the schema's own refinement refuses at input, as it refuses an empty list
  on either. Both start from the stored list. Removals apply first, each judged against the
  stored list, so a repeat within one call removes once: each matches the stored Edges leading to
  the Ticket it resolves to, else those spelled the same, case ignored, so a dangling Edge can be
  removed. One matching nothing fails the whole call and writes nothing; the message names the
  stored form when it was given a Board's rendering (`T9@beta`, `name?`), else lists the Edges
  held. Each addition is judged and stored as a supplied Edge, then appended unless a kept Edge
  already leads to the same Ticket, so an Edge removed and added in one call moves to the end.
  Removing the last Edge removes the key as an empty `blocked_by` does. The driver's settle pass
  rebuilds the list from its own read (`incremental` in `src/tools/update-ticket.ts`).
- **An Edge list equal to the stored one is not written**, on all three arguments: same entries in
  the same order, as the reader reads them. The driver decides, after its settle pass, against
  the file it is about to write: the tool layer always hands the Edge change down, and
  `updateTicket` drops a settled list equal to the one it read; when nothing is then left, it
  writes nothing and returns `TicketWriteResult.unchanged`, so neither the bytes nor the revision
  move. A repeated add leaves the file byte-identical, and is a success rather than
  `Nothing to do`, because agents repeat calls. So `blocked_by: []` on a Ticket storing
  `blocked_by: []` or a null `blocked_by:` is `unchanged` and the key stays; only a list that
  held Edges loses the key. A list that does change is written as any field write is: the `blocked_by` entry
  is re-rendered whole, and every byte outside it stays. Inside it, each kept Edge keeps its name
  and order and the list keeps its flow or block style, but quoting and comments are not kept
  (`'api'` comes back `api`, `02` comes back `"02"`), as with `blocked_by`. The two arguments cost
  88 tokens and the tool description 6 more, pinned in `test/read-path-cost.test.ts`.

Annotation rules — a comment, an added or ticked criterion, and a Triage role are records of work,
not moves in the graph:

- **Nothing is injected into content an agent wrote.** A comment is stored byte-for-byte, including
  `/triage`'s mandatory disclaimer, which is the skill's own to write. The one exception is its line
  endings in a CRLF body, below. An answer a reopen archives is quoted, a `>` before each line, and so
  is a reason or a gist there from its second line on.
- **A comment, a tick, an added criterion or an answer leaves every fence byte alone, CRLF
  included**, pinned in
  `test/fence-edit.test.ts`. Outside what they write, the one change is at the body's edges: the
  blank lines between
  the closing fence and the first body line become exactly one, and the body's trailing blank
  lines become one line ending. A body written uniformly in CRLF is edited as LF and written back
  in CRLF, so a tick finds its line and an append keeps every existing ending; a body mixing both
  is edited as it stands, its criteria found by `tick` and `add_criteria` whichever ending their
  lines have. Under an LF fence its last line keeps a `\r\n`; under a CRLF fence
  the file ends in `\r\n`, and text put below the last line leaves that line ending in `\n`.
  A body holding no line ending — empty, spaces, one unended line — is
  CRLF when a line between the fence's delimiters, the last one aside, ends in `\r\n`; the endings of
  that last line and of the delimiters are not looked at. A field write leaves the body whole.
- **A comment or an answer written to a CRLF body takes its line endings**, whatever the fence
  uses: each `\r\n` and each `\n` in the value is written `\r\n`. A `\r` with no `\n` after it is
  content, not a line ending, and stays, a comment's last character included: no later body edit
  takes it for part of the ending after it. In an LF or a mixed body the value's endings are written
  as given, so a CRLF value leaves an LF body mixed.
- **A value's trailing edge is trimmed.** An answer loses the blank lines around it as it is written,
  and a lone `\r` ending it with them; spaces ending its last line stay. A comment is written whole,
  but line endings closing it at the end of the body are the body's trailing blank lines, which the
  next body edit makes one line ending.
- **Ticking a criterion changes only its checkbox.** Every other line of the body stays
  byte-identical, its edges aside, and the criterion keeps its own indentation and wording. Wrapped criteria
  match both as `get_tickets` returns them and re-joined onto one line — comparison collapses
  whitespace, so house-style continuations are not a silent miss.
- **Naming a criterion that does not exist fails**, rather than writing nothing and reporting success.
  The failure lists the criteria `tick` could have matched, in file order, whitespace collapsed
  onto one line and case kept, each a JSON string, so a `"` or `", "` inside one never blurs the
  entries and one read back and passed to `tick` ticks it; a Ticket with none says so. A reference
  fitting several quotes those candidates the same way. Each list names ten and counts the rest
  (`quoteCriteria` in `serialize.ts`), so its size grows with criterion length, never count: ~435
  tokens at ten 160-character criteria, pinned in `test/read-path-cost.test.ts`.
- **Adding a criterion inserts lines and changes none** (`update_ticket` `add_criteria`). The criteria
  list is the checkboxes, outside code fences, of one `##` section, a `##` line in a fence starting
  none: `## Acceptance criteria` when it holds one; else that section, empty, when it exists; else
  the first section that holds one. `## Answer` and `## Comments` never count, since a resolve
  replaces the one and the other is a record. Each value becomes `<indent><bullet> [ ] <text>` after
  the list's last criterion and its continuations, at its first criterion's indentation and bullet,
  and in a body mixing endings with the ending of the line it follows, except below the body's last
  line under a CRLF fence, where that line then ends in `\n` and the added one in `\r\n`;
  into an empty `## Acceptance criteria` it goes at the section's end; with neither, into a new one
  above the Answer and the comment log, else at the end. A value holding `\n`, `\r`, U+2028 or U+2029 is
  `MultiLineCriterion`; one equal to any checkbox `tick` could match, or to another of the call,
  after `tick`'s whitespace-collapsing, case-folding compare, is `DuplicateCriterion`; a blank one is
  refused at input. Either refusal writes nothing. Added before the ticks of the same call, so it may
  tick them; allowed in every Status. The argument costs 40 tokens, pinned in
  `test/read-path-cost.test.ts`.
- **A Triage role never moves the Frontier.** Only Status and Edges decide what is takeable, so
  `/triage` and the graph never compete for one field. A `wontfix` Ticket stays takeable and is named
  in the warnings block instead, leaving the judgement to the reader; `list_efforts`, which has no such
  block, says to ask the user first, for `ready-for-human` too.

## Verification

```
pnpm run check        # typecheck + lint + format:check — what pre-commit runs
pnpm test             # vitest, the MCP tool layer only
pnpm run build        # tsc emit to dist/
pnpm run release:dry  # needs a clean tree and an upstream branch
```

`.github/workflows/runtime.yml` runs for every pull request, on each push to `master`, and by hand
(`workflow_dispatch`). A push to any other branch starts nothing by itself, so a pull request's commit
is checked once, and a branch without a pull request only by a dispatch. It runs `check`, `test`, and
`build` on two versions of Node 24: the 24.15.0 floor, which alone packs the tarball the downstream
jobs use, and the newest 24.x, so a Node regression on Linux surfaces in the gate rather than in a
release (T99). The newest-24.x leg floats, so a new Node release can turn it red on a change that
touched nothing relevant — check the Node version the leg printed before blaming the change. Its
development job is the test gate; keep failures blocking the downstream
package compatibility and setup jobs. The setup matrix provisions real fnm and verifies registration
and saved launches on macOS, Linux, and Windows; scripts DOX owns the checks. Reuse this gate rather than adding a second test workflow. The release
workflow remains a separate manual publish path.

`release:dry` is the odd one out: `.release-it.json` sets `requireCleanWorkingDir` and
`requireUpstream`, so unlike the three above it will not run against uncommitted work. Commit first.
It skips the `before:init` hooks rather than running them — release-it prints a skipped command with
a `!` — so it is cheap, and it is not a substitute for `check` and `test`. The script carries `--ci`
because release-it prompts without it; a `pnpm run release:dry -- --ci` does not reach release-it.

Releases are cut from GitHub Actions (`Release` workflow, `workflow_dispatch`), from `master` only —
the job refuses any other ref before checkout, because release-it commits, tags and pushes as part of
the run, so a dispatch from a feature branch would rewrite that branch. That job runs
`release-it --ci`, which bumps the version and updates package `CHANGELOG.md`, publishes with `pnpm`,
then commits, tags, pushes, and opens a GitHub Release. **Publishing genuinely comes before the
commit** — release-it runs its plugins in the order `['npm', 'git', 'github', …]` — which is why the
tree is dirty at publish time and why `--no-git-checks` is needed; see the release-it bullet in Work
Guidance. Do not treat that changelog as tracker vocabulary — see `CONTEXT.md`. Version
pins stay manual after each release; step 4 of the Releasing section in
[CONTRIBUTING.md](./CONTRIBUTING.md) is the one list of where they are.

The dispatch takes an increment of `auto`, `patch`, `minor` or `major`, defaulting to `auto`. `auto`
passes **no** `--increment`, which is what hands the decision to `@release-it/conventional-changelog`
— it derives the bump from the conventional commits since the last tag, so `feat:` gives a minor and
`fix:` a patch. The explicit three exist to override that, not to substitute for it. Two things about
`auto` are worth knowing before dispatching it:

- **Nothing releasable is a green no-op.** With no qualifying commits since the last tag, release-it
  prints `No new version to release` and **exits 0**. The job succeeds having shipped nothing, so a
  green run is not by itself evidence that a version went out — check the tags.
- It reads the same commit range the changelog does, so everything below about a missing `v*` tag
  applies to the version choice too, not just to the changelog prose.

Every release needs the previous one to carry a `v*` tag: `@release-it/conventional-changelog` takes
"every commit since the last tag", so a missing tag makes the next changelog restate the whole
history and can recommend a bump from a breaking change that already shipped. `v0.1.0` was tagged
retroactively onto `5f57754`, the commit 0.1.0 was published from by hand before this workflow
existed — which is why that one tag has no `chore(release)` commit of its own.

**Publishing is CI-only.** There is no local `release` script and should not be one: CI authenticates
by OIDC, which issues no credential a laptop can hold, so a local publish path means minting the
long-lived npm token the setup exists to avoid. An emergency release is the same one dispatch as any
other. Why the release config looks the way it does is in Work Guidance, not here.

Individually: `typecheck` (tsc over src and test), `lint` / `lint:fix` (oxlint), `format` /
`format:check` (oxfmt), `release:dry` (release-it wrapper in `package.json`).

`.githooks/pre-commit` runs `check` — never `test`, which is slow enough to make people reach for
`--no-verify` out of habit. The hook **checks and never rewrites**: a hook that reformats mid-commit
can stage changes you deliberately left unstaged. When it fails, run `pnpm run format` or
`pnpm run lint:fix` yourself.

It checks the working tree, not the staged content, so staging a fix while leaving a broken version
on disk still fails. `git commit --no-verify` skips it.

Hooks are wired by `core.hooksPath`, set by the `prepare` script on `pnpm install` — so a fresh
clone needs one `pnpm install` before the hook is live, and nothing needs to be committed into
`.git/`. The hook shells out to `pnpm`, so it needs `pnpm` on `PATH`; a GUI git client with a
stripped environment will not find it.

Tests enter through `test/support/harness.ts` — a real MCP client speaking to the server in-process
over a linked transport pair, against a temporary fixture tree. That is the only test seam, per the
spec's testing decisions. Nothing below the tool layer gets a test entry point of its own, and a test
that would need one is a design signal, not a reason to add a seam.

**Three deliberate exceptions** spawn real OS processes. `test/cross-process-claim.test.ts` for the
compare-and-set claim and `test/cross-process-create.test.ts` for creating one name twice share one shape:
concurrency needs real concurrency — one process shares a scan, a write queue and module state, all
of which hand an in-process test a pass it has not earned, which is how the claim guarantee came to
hold only in-process. Both were checked against a deliberately broken implementation to confirm they
bite. `test/exit-on-disconnect.test.ts` (T95) is a different shape: the defect it guards is in
`dist/bin.js` itself — the file `package.json`'s `bin` field points at — not in anything the tool
layer runs, so only spawning the packaged binary and watching the OS process die is evidence of
anything; a mocked transport would prove the mock's callback fires, not that the shipped binary
exits. Its `beforeAll` runs `pnpm run build` itself, since `dist/` is gitignored and
`runtime.yml` builds after `pnpm test` — that keeps `pnpm test` on a clean clone self-contained
rather than depending on workflow step order. Add a fourth only for something that needs the real
process for one of these two reasons — genuine concurrency, or a defect below the in-process seam
entirely — not merely because a test would be more convenient to write out-of-process.

`vitest.config.ts` runs the suite in three groups, one after another: every in-process test, two
files at a time, then the two cross-process files and `test/create-mid-batch.test.ts` (a 1,502-Ticket
batch held open as a race window) one at a time, then `test/exit-on-disconnect.test.ts` alone. A new
test that spawns processes or holds a race window open with volume joins the second group; one that
bounds a process's startup or exit in time joins the third.

`taskpolicy -b pnpm test` must pass. Test timeouts are wall-clock, and macOS runs the suite on
the efficiency cores, which its own background jobs share: four or more probe processes got about 2.6
of the four cores while one malware scan process (`XProtectRemediator`) ran, 1.6 while two did.
The load average does not show it. So the in-process group has two workers: on 11 of its files, 11
workers took 40s and timed a test out at 5.7s, two took 23s with none past 0.71s. On this
machine's ordinary cores the suite took 22 to 23s either way: `test/watcher.test.ts` alone takes 14s,
every other in-process file together 7s. Before raising a timeout or the worker count, compare a
test's time alone with its time in the suite (`vitest run --reporter=json`).

`test/fixtures/legacy/` holds two Efforts copied **verbatim** out of sobrina and tag-customizer.
Never tidy them, and refresh them by re-copying rather than editing. Every file in them is fenceless,
so under ADR 0009 they hold no Ticket: they are negative input, and `test/ticket-marker.test.ts`
pins that both produce no Ticket and no diagnostic, only the unread line, and stay byte-identical
after every tool. They
also carry the spec's read-whole token measurements.

`test/fixtures/marked/` holds the same two Efforts migrated once by 2.x's `migrate_effort` and
given `frontier: ticket` as each Ticket's first fence line: valid input of the same size, which the
Board measurements in `test/read-path-cost.test.ts` run on. Generated, committed, never edited by
hand; regenerate it from `legacy/` by the recipe in its `README.md` if that is refreshed.

The tracker document is two files, both in the package:

- `docs/agents/issue-tracker.md` is what a session opens, through the link the setup puts in
  `CLAUDE.md` or `AGENTS.md`. It stays at most 3,000 bytes, pinned in `test/ship.test.ts`, because Opus
  reads it in most sessions and pays for all of it (`frontier-launch.shorter-session`). A new rule goes
  into the reference or a tool description. It goes here only when counted sessions showed that they need
  it in this file, and other words give way to keep the limit. The file must be enough alone, with the server and
  without it; the sessions that showed so are in `frontier-v1.short-tracker-doc`, and changed wording is
  unmeasured. Without the server, four wordings failed there: an unquoted `title` in the example (a
  title with a colon then excludes its file), no form for `claimed_by`, no word that missing tools mean
  working by hand, and no word that the format beats a skill's own template. Two rules stay in it because
  without them it was false or unsafe: read a file when no tool shows it, since a file without the marker
  is not served, and edit by hand only while no other session writes, since a hand edit has no revision
  check.
  The row for a spec is such an exception: publish one with `edit_spec`, and write no label and no status.
  `/to-spec` asks for `ready-for-agent`, and none of the ten Haiku 5.5 sessions that ran it with this file
  opened the reference. The row's wording was counted in `frontier-v1.spec-no-label`, and again with the
  name `edit_spec` in `frontier-v1.rename-spec`: 5 of 5, each calling `edit_spec` and none `spec`.
- `docs/agents/issue-tracker-reference.md` is the full text, and what `frontier://tracker-doc` serves.
  The short file points to it by that resource and by its raw GitHub address on `master`, never by a
  relative path: a consumer copies the short file alone, and a session without the server cannot open a
  resource. So moving the reference breaks every copy; the test pins the address to the shipped path.
  The resource matches the installed version and the file on `master` may be newer, so the README, which
  pins a published version, never presents the linked file as what the resource serves.

`Tracker doc revision <n>` stands at the top of the reference alone, pinned in form only by
`test/ship.test.ts`; raise it by hand whenever the reference's contract changes. The short file has none:
it would cost every session, and what it states of the schema changes only with a major, where
`docs/upgrading.md` says to replace a copy.

The `## When a Ticket is implemented` section is in both files word for word, pinned in
`test/ship.test.ts`, near the top on purpose: before `## Workspace` in the reference, before
`## What a skill asks for` in the short file. It stays at most 80 words, pinned there too, and covers a
session without the server. An agent that stops unfinished releases its claim in the call that says what
is left and where the work is. A released Ticket that nothing blocks is on the Frontier again, so one that
waits for anyone also gets `ready-for-human`: with `wontfix` it is the only role `list_efforts` says to
ask the user about, and `needs-info` holds nothing back. That wording was counted with the server, in the
short file: `frontier-v1.release-unfinished` has the counts and the method. "If a person must act" in
place of "if it waits for anyone" left the role unset in 8 of 10 sessions waiting for a provider. The
example of `answer_gist` is quoted because an unquoted gist with a colon excludes the file, and the
README's short file says so nowhere else. The sentence for a session without the server names `triage`
because a list of edits without it left such a Ticket takeable unasked; five sessions with unfinishable
work were counted there, none with finished work. `frontier-v1.completion-paragraph` holds the stock-file
variant. A change of the wording or the place is unmeasured until it is counted again.

The README's `With the engineering skills` section carries that section word for word, pinned in
`test/ship.test.ts`, inside a short tracker file for other repositories. That file stays short and names
tools, never the schema: a copy has no update path (T39). So it tells an agent without the server to
create no Tickets, where the reference describes publishing by hand: that agent has neither the
schema nor the reference, and would write the skills' own format, which the server does not show. The three
typed lines under `First use`, that file and the lines pointing to it were run on published 4.2.0, not
on the 4.5.0 the README installs. In a repository without Tickets 4.5.0 sends an agent the same
instructions as 4.2.0 and six of the eight tool entries unchanged. The other two differ: the descriptions
of `create_tickets` and `update_ticket` end with a sentence about `git commit`, and `update_ticket` also
has `edit_text` and names it in its description. Those sessions were not repeated on 4.5.0, nor with
`edit_spec` in the file where it said `spec`. The counts are
in `frontier-v1.release-pins`, those on 4.1.0 in `frontier-v1.readme-quick-start`, and changed wording is
unmeasured. The example under the second line is a Board: in the session that created the Effort the
server's instructions predate it and still name
`get_board`. Two wordings failed on 4.1.0: a first
line without FrontierMCP in it, and a file that did not say a "Blocked by" line in the body blocks
nothing.

`test/read-path-cost.test.ts` asserts the spec's token measurements on `legacy/`, what a Board costs
on `marked/`, and what a Board of named Tickets costs against the same Board rendered in ids. They are the argument for the project
existing, so they are checked rather than restated.

## Agent skills

Matt Pocock's skills are installed for Codex in `.agents/skills/`; `skills-lock.json` records their
upstream source and hashes. See [.agents/skills/AGENTS.md](./.agents/skills/AGENTS.md) for maintenance.
The repository-specific configuration stays in `docs/agents/` below.

### Issue tracker

Use **FrontierMCP** (server `frontier`) as this repository's issue tracker. Before tracker work, read
[docs/agents/issue-tracker.md](./docs/agents/issue-tracker.md) for tool usage and the file fallback;
[docs/agents/issue-tracker-reference.md](./docs/agents/issue-tracker-reference.md) holds the rest.

### Triage labels

The five canonical roles, unchanged. See [docs/agents/triage-labels.md](./docs/agents/triage-labels.md).

### Domain docs

Single-context — root `CONTEXT.md` + `docs/adr/`. See [docs/agents/domain.md](./docs/agents/domain.md).

### Friction

FrontierMCP call awkward, wrong-shaped, or costly mid-work — file consumer signal.
See [docs/agents/frontier-consumer.md](./docs/agents/frontier-consumer.md).

## User Preferences

When the user requests a durable behavior change, record it here or in the relevant child AGENTS.md.

- Overnight auto shipping processes takeable `ready-for-agent` Tickets sequentially, using builders,
  reviewers, required checks, and commits. Re-evaluate the Frontier after each Ticket; leave existing
  claims and human decisions pending. The coordinator resumes a stopped worker of its own if it can.
  Only when the user says so for that night does it hand the Ticket of a stopped worker to a new one,
  under the same claim: a worker it launched itself in a worktree made for that worker alone, once the
  environment reports that it has ended and cannot be resumed. Both go by
  [the tracker reference](./docs/agents/issue-tracker-reference.md#replacing-a-stopped-worker). With
  any doubt the claim stays for the morning, and the final report names it.
- Runtime setup must preserve the consumer project's Node version, discover existing version
  managers, and recommend fnm when no manager or suitable Node is available. Prefer a project's
  Bun or Deno only after FrontierMCP compatibility is verified. Recommend automated setup in the
  installation guide and retain complete manual instructions. T88 verifies the emitted package on
  the 20.x, 22.x, and 24.x release lines from floors 20.20.2, 22.17.1, and 24.15.0; T89–T92 build
  the installation flow around that contract.

Orchestrated work, where an orchestrator delegates to implementer and reviewer agents, follows these
rules:

- **Worktree per Ticket.** Each Ticket is built in an isolated worktree off `master`. Every
  FrontierMCP tool call passes that worktree as `root`, and the code and the tracker changes that
  belong to it land in the same commit.
- **Dirty main checkout.** It does not stop work by itself. The orchestrator assesses the origin,
  relevance and risk of the changes itself and proceeds with isolated work when they are harmless; it
  may use limited discretion for minor safe changes. It asks the maintainer when there is a risk of
  conflict, of losing someone else's work, of stale state, or meaningful ambiguity. It never
  discards someone else's changes on its own.
- **Decisions and holds.** An answered decision is recorded in the relevant Ticket before the turn
  ends. A hold is an Edge or a Triage role, never a chat message or a Map note.
- **Questions for the human.** They come first in a message, one decision per item. A material or
  blocking question is also recorded in FrontierMCP, preferably on an existing relevant Ticket; a
  separate `ready-for-human` Ticket only when the decision has independent significance or blocks
  several tasks. Minor questions get no Ticket.
- **Review verdicts and fixes.** A major or blocker finding is a FAIL. Fixes go back to the original
  implementer by default; the orchestrator may replace an implementer that is stuck or fails
  repeatedly. A narrow re-review of the fix is mandatory. The orchestrator and the reviewer do not
  implement fixes.
- **Independent initial review.** The reviewer gets the Ticket and the diff, and neither the
  orchestrator's hypothesis nor a prescribed fix.
- **Briefs.** Factual premises and measurements are verified with the appropriate tools before they
  go into a brief. Architectural decisions are resolved before implementation, optionally by
  delegating research or discussion to an architect subagent. Local implementation choices are left
  to the implementer.
- **Environment knowledge.** Reusable environment knowledge and reproducible infrastructure fixes
  are documented, not rediscovered. This covers a Docker context preflight (`docker context ls`,
  not only the default daemon) and a reusable Linux testing script; `scripts/linux-test.sh` is that
  script and makes that preflight itself.
- **Session closeout.** Research is preserved and completed work integrated. Merged branches and
  worktrees are cleaned up only after checking that no unique or uncommitted work would be lost.
  Material untracked findings are filed in FrontierMCP.

- **Platform acceptance.** Ordinary tests relevant to a change run in the normal development
  environment. A per-Ticket runtime test in an additional operating-system environment, Linux,
  Windows or any other, is required only for a change that affects that platform's behavior or
  materially risks its compatibility: paths, the filesystem or watchers, process handling, shell or
  permissions, or a platform-specific dependency. No Ticket gets a blanket Linux and Windows run;
  an unrelated change needs none. Code inspection is not a runtime test: a relevant platform
  acceptance criterion that could not be run on that platform stays unticked and is stated as
  unverified. Resolving a Ticket with such a criterion unverified needs an explicit exception
  documented on the Ticket, never a ticked criterion. Linux runs use `scripts/linux-test.sh` and
  cite the Node version it prints; Windows runs come from CI, since no local Windows machine is
  available.

## Child DOX Index

- [.agents/skills/AGENTS.md](./.agents/skills/AGENTS.md) covers installed upstream skills and their
  maintenance. Root retains ownership of `.agents/mcp.json`, `skills-lock.json`, and `docs/agents/`.
- `src/` and `test/` remain root-owned; Work Guidance above covers them. `src/storage/` earns its own
  doc the day a second driver lands.
- [scripts/AGENTS.md](./scripts/AGENTS.md) covers runtime compatibility and setup scripts,
  and the Linux test script.
- Root-owned files: [CONTEXT.md](./CONTEXT.md) (glossary), [docs/adr/](./docs/adr/) (decision records),
  [docs/agents/](./docs/agents/) (skill configuration — tracker conventions, triage labels, domain docs,
  FrontierMCP consumer friction), [docs/research/](./docs/research/) (dated findings behind a decision
  — see the rule below), [README.md](./README.md) (the package's public face — install, pinning,
  first use, and the tracker file for the engineering skills),
  [docs/upgrading.md](./docs/upgrading.md) (what a major asks of existing Tickets; shipped in the
  package), [CONTRIBUTING.md](./CONTRIBUTING.md) (development commands and how a release is cut),
  [docs/installation.md](./docs/installation.md) (the detailed public setup guide — automatic and manual runtime selection, client configuration, and recovery),
  [CHANGELOG.md](./CHANGELOG.md) (package release notes, generated by
  release-it; not tracker vocabulary), [LICENSE](./LICENSE) (the MIT grant itself — `package.json`'s
  SPDX string and the README's License section are declarations, not the grant, and npm ships this
  file whatever `files` says), [.release-it.json](./.release-it.json) and
  [.github/workflows/](./.github/workflows/) (release and runtime CI — read the
  release-it bullet in Work Guidance before editing either), [bench/](./bench/) (throwaway harnesses
  behind a measured claim — typechecked and linted with everything else, deliberately absent from
  `package.json`'s `files`, and never a place results are committed).
- `pnpm run bench:scan --group=create` compares current driver creation with an independent
  single scan on disposable copies. Its difference of medians is arithmetic, not a measurement of
  another allocation strategy. Dated create-path findings live in `docs/research/`; the scan
  measurements in Work Guidance remain their original snapshot.
- **`docs/research/` is dated snapshots, not contracts.** `docs/adr/` and `docs/agents/` are current
  by construction — an ADR holds until superseded, and the agent docs are the shipped contract. A
  research document is neither. It records what primary sources said on a stated date, as the
  evidence behind a decision that has already been taken elsewhere. Never update one in place and
  never cite one as authority against a live source; re-fetch, and add a new dated document that
  supersedes it. Every file here opens with its date and the Ticket it answered.
- `.scratch/` holds this repo's own Efforts, in the same layout FrontierMCP serves —
  [frontier-v1](./.scratch/frontier-v1/spec.md) (the server itself),
  [frontier-web](./.scratch/frontier-web/map.md) (serving the tracker to a browser),
  [frontier-hive](./.scratch/frontier-hive/map.md) (whether processes share one driver),
  [frontier-ids](./.scratch/frontier-ids/map.md) and [ids-patterns](./.scratch/ids-patterns/map.md)
  (the 1.x minted id and its pattern, both superseded by ADR 0008),
  [ticket-names](./.scratch/ticket-names/map.md) (naming a Ticket by its path, 2.0),
  [ticket-contract](./.scratch/ticket-contract/map.md) (a Ticket recognized by an explicit marker,
  validated, in a supported location; replaces the prose parser and migration),
  [frontier-search](./.scratch/frontier-search/map.md) (finding and filtering Tickets by Status,
  tags and text; its builds stay in `frontier-v1`),
  [frontier-onboarding](./.scratch/frontier-onboarding/map.md) (how a consumer adopts the product),
  [frontier-launch](./.scratch/frontier-launch/map.md) (the go-to-market plan), and
  [migration-field-report](./.scratch/migration-field-report/spec.md) (findings from migrating a
  real repository). It is work tracking, not source; no child AGENTS.md.
