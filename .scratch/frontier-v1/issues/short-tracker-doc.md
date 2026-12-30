---
frontier: ticket
title: The tracker document a session opens is short, and the reference is a file of its own
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [unfinished-list]
answer_gist: The document a session opens is 3 KB and the full text is a reference of its own; five Opus chains on the build are all true at 0.87 of the stock files' cost warm, 0.91 cold, unscored
---

Evidence: `frontier-launch.shorter-session`.

The setup puts a link to `docs/agents/issue-tracker.md` into `CLAUDE.md`. Opus 5.6 follows it in 15 of 18 sessions. The document is 34 KB, about 12,000 tokens when it is read whole. Sessions of one kind compared, two at work side by side cost $0.38 each with it and $0.26 with the short one; where the client cut the output short the saving is smaller. The stock document is 2 KB. In the few chains below it is the difference between dearer than stock files and slightly cheaper; that is an indication, not a proven figure.

| Opus 5.6, 62 Tickets, against stock files | Cost, warm | Cost, cold | Time |
| --- | --- | --- | --- |
| Today, 3 chains | 1.16 | 1.11 | 1.09 |
| Today with the short document, 5 chains | 0.98 | 0.98 | 1.00 |
| `unfinished-list` with today's document, 5 chains | 1.07 | 1.05 | 0.96 |
| `unfinished-list` with the short document, 5 chains | 0.87 | 0.91 | 0.93 |

Five stock chains. Every chain in the table ended fully true, and no session opened the reference. On Haiku 5.5, which rarely opens the document, the short one changes nothing: 12 of 12 true.

## What to build

- `docs/agents/issue-tracker.md` becomes the short document below, at most 3 KB.
- Today's text moves to a file of its own. `frontier://tracker-doc` serves that file, so the pointer does not lead back to the short one, and it ships in the package.
- The short document links the reference twice: by the resource, and by a relative path or URL for a session without the server, which cannot open a resource. A consumer copies one file, so say where that link leads for them.
- `## When a Ticket is implemented` stays in the short document. Its wording there was measured only as part of the list below; `completion-paragraph` measured the paragraph on its own. If the builder keeps the paragraph instead, that is the safer choice.
- What moves with it: `src/tracker-doc.ts`, `files` in `package.json`, `test/ship.test.ts` (package files, `Tracker doc revision`, the completion section repeated in the README), `test/check-tracker.test.ts` (the contract markers and the Diagnostics table), and the links in AGENTS.md, the README and `docs/`.

The text that was measured:

~~~~markdown
# Issue tracker: FrontierMCP

Issues and specs for this repo are Tickets: markdown files in `.scratch/`, served by the MCP server
`frontier`. Use its tools and do not read or edit the files yourself. Everything a session needs is
here and in the tools' own descriptions. The full reference is the MCP resource
`frontier://tracker-doc`: open it only for a case this page does not cover.

## Working on a Ticket

1. `list_efforts` shows what is unfinished; `>` marks what can start now. An Effort is one directory
   under `.scratch/`.
2. `update_ticket { id, claim: { by } }` before any work. `by` must be a string no other session
   uses; the server's instructions give its form. If another session holds the Ticket, take another
   or ask.
3. When the work is done and before you report it: `update_ticket` with `tick` for each acceptance
   criterion you verified, and `resolve: { answer_gist }`. If anything the Ticket asks for, as a
   criterion or in prose, is unfinished or unverified, do not `resolve`: say what is left in a
   `comment`.
4. Commit what changed under `.scratch/` with the work, unless git ignores it.

In a checkout the session did not start in, pass its path as `root` on every call.

## What a skill asks for

| Skill says | Call |
| --- | --- |
| publish to the issue tracker | `create_tickets`, all of a breakdown in one call; `blocked_by` takes names |
| fetch the relevant ticket | `get_tickets` |
| what is done, decided or blocked | `get_board` |
| apply a triage label | `update_ticket` with `triage` |
| comment | `update_ticket` with `comment` |
| write or read the spec | `spec` |

## Wayfinding operations

Used by `/wayfinder`. The **map** is an Effort's `map.md`, with one child Ticket per question.

- **Map**: `edit_map`. Decisions so far is generated from the resolved Tickets; never write it.
- **Child ticket**: `create_tickets` with `kind: decision` and `type` `research`, `prototype`,
  `grilling` or `task`, the question in the body.
- **Blocking**: `blocked_by`. **Frontier**: the `>` marks. **Claim**: as above.
- **Resolve**: `update_ticket` with `resolve: { answer, answer_gist }`.
- **Rule out of scope**: `update_ticket` with `drop`.

## Without the server

The same files work by hand. A Ticket is `.scratch/<effort>/issues/<name>.md` and opens with:

```markdown
---
frontier: ticket
title: Cache the auth token
status: open
blocked_by: [token-store]
---
```

`status` is `open`, `claimed` (with `claimed_by` and `claimed_at`), `resolved` (with a one-line
`answer_gist`) or `dropped` (with `dropped_reason`). A Ticket can start when it is `open` and every
Ticket in its `blocked_by` is `resolved`. Tick criteria with `[x]`; comments go under `## Comments`.
~~~~

## Acceptance criteria

- [x] The short document is at most 3 KB, pinned in a test
- [x] `frontier://tracker-doc` returns the full reference, and the packed package holds both files
- [x] A session without the server can publish, claim and close a Ticket from the short document alone: 5 sessions, counted here
- [x] `/to-tickets`, `/triage` and `/wayfinder` each run once with the short document and the server, and what they had to look up elsewhere is recorded here
- [x] Five Opus chains of `bench/agent-chains.ts` on the larger tracker with the built version end fully true, and their cost against stock files is recorded here

## Comments

Built, not resolved: the last criterion, the five Opus chains, is open. The analyst measures it on the built version.

### What was built

- `docs/agents/issue-tracker.md` is the short document, 2,996 bytes. A test allows 3,000.
- The full text moved to `docs/agents/issue-tracker-reference.md`, revision 25. `frontier://tracker-doc` serves it. The packed tarball holds both files, and the server installed from the tarball returned the reference byte for byte.
- `Tracker doc revision` stays in the reference alone. AGENTS.md says why.
- The short document points to the reference by the resource and by its raw GitHub address on `master`, never by a relative path. The address answers only after this is merged. It shows `master`, which can be newer than an installed version.

### Differences from the measured text

The Opus chains in the table above ran on the measured text, not on this one.

- `## When a Ticket is implemented` keeps its counted wording and replaces steps 3 and 4 of the list. A test holds it equal in the short document, the reference and the README.
- The introduction says to work by hand when the tools are missing. Before that, one of three `/to-tickets` sessions without the server wrote no files, because the page says not to edit them yourself.
- The section without the server gives `claimed_by` a form, the agent's name and the output of `openssl rand -hex 4`. The pilot on the measured wording claimed as `claude-haiku-5-5/coupon-apply`, which any other session could pass too.
- Its example quotes the title and shows `triage`, and the text says to quote and that the format holds whatever template a skill gives. The failures behind this are below.
- To stay under the limit, a few phrases are shorter, "Used by `/wayfinder`" is gone, and the last section no longer repeats how to tick and comment, which the completion section says.

### Sessions without the server

2026-12-30, Haiku 5.5, headless Claude Code 2.1.358, project settings only, at most four at once. A fresh small repository each, holding a plan of three functions, the document and the link to it in `CLAUDE.md`. Three turns: publish the plan as issues, claim the first that can start, implement it. Judged from the files after each turn with the built server's `check_tracker` and Boards.

| Document | Published, all valid with Edges | Claimed with a random suffix | Resolved, gist set, all ticked | Committed |
| --- | --- | --- | --- | --- |
| Short, the text that ships | 5 of 5 | 5 of 5 | 5 of 5, tests pass | 1 of 5 |
| Full, before this change, as a control | 5 of 5 | 4 of 5 | 5 of 5 | 0 of 5 |

- No session in any round opened the reference or tried to. They searched for the missing tools first, then worked by hand.
- Few committed, though both documents ask for it. Sessions said the user had not asked for a commit; the prompt did not mention one. The short document is not the cause.
- Mean cost of a session: $0.0117 with the short document, $0.0167 with the full one.
- In 3 of the 5, `check_tracker` ended with a `directory-in-issues` line for a `.claude/` directory in `issues/`. Those sessions had run shell commands from there, and the client's sandbox probably made it. No Ticket was affected.

`/to-tickets` without the server, beyond what the criterion asks: 5 of 5 valid with the text that ships, 5 of 5 with the full document.

### Earlier wordings

Each change of wording was counted again.

| Round | Plain sessions | `/to-tickets` without the server | What failed |
| --- | --- | --- | --- |
| 1 | 5 of 5 | not run | No session wrote `triage`; 4 of 5 did with the full document |
| 2 | 4 of 5 | 2 of 3 | `title: applyCoupon: 10% off` is not valid YAML, so all three files of one session were excluded. One session wrote nothing |
| 3 | 5 of 5 | 3 of 5 | `triage: [ready-for-agent]`, a list, excluded three files. One session used the skill's own template, without the marker |
| 4, 8 bytes longer than the text that ships | 5 of 5 | 4 of 4 | One more session is void: the prompt approved "the breakdown" where the agent had listed two |

### Skills with the server

Once each on the text that ships, and in earlier rounds on earlier wordings. No run opened the reference, and `check_tracker` found nothing to fix in any.

| Skill | Result on disk | Looked up elsewhere |
| --- | --- | --- |
| `/to-tickets` | 3 Tickets in one call, Edges and `ready-for-agent` set | Tool schemas |
| `/triage` | Role set, brief posted with the skill's disclaimer | `docs/agents/triage-labels.md`, which this repository did not have. No text says where bug or enhancement goes: this run put it in the comment, earlier ones also in the tag `bug` |
| `/wayfinder`, charting | Map with Destination, fog and out of scope; 6 decision Tickets | Tool schemas. The limit of three words in a name, from a refusal. Two `edit_map` calls sent at once with one revision: the second was refused and sent again |
| `/wayfinder`, next decision, a second session on that Map | Claimed under a name in the server's form, resolved with answer and gist, the Map refreshed | Tool schemas |

The charting run also resolved five of its six Tickets at once, although the skill says charting resolves nothing. The prompt had told it to take its own recommended answers; no other charting run did this.

### Limits

One example, one small model, one client. 5 of 5 is compatible with a true rate as low as 48% (95% interval). `/triage` was not run to `wontfix`, nor `/wayfinder` to ruling a Ticket out. The document says `list_efforts` shows what is unfinished with `>` marks: that becomes true with `unfinished-list`, and these sessions ran on a server without it.

2026-12-30: joined with `unfinished-list` and `claim-returns-body`. This replaces three statements in the record above.

- The reference is revision 27 now. It holds every change those two builds made to the full text; it differs from theirs only in the revision paragraph and in the line that says what the file is.
- The short document did not change, 2,996 bytes. Each of its sentences was checked against the joined server, installed from its package. "`list_efforts` shows what is unfinished; `>` marks what can start now" is true up to 40 unfinished Tickets. Past 40 the result gives their number and the first ten takeable ones, and names `get_board` for the rest.
- The skills ran once more each on the joined server, Haiku 5.5, the same text: `/to-tickets` published 3 Tickets with Edges in one call, `/triage` set the role and posted the brief, `/wayfinder` charted a Map with 3 decision Tickets, and a second session claimed and resolved the first. `check_tracker` found nothing to fix, and no session opened the reference. One `create_tickets` call was refused for a `kind` beside `tickets` and sent again without it. The sessions without the server were not run again, since neither their text nor anything they use changed.

2026-12-30: changes after an independent review. The short document is 2,997 bytes now, and these sentences replace the ones counted above.

| Place | Now | Why |
| --- | --- | --- |
| Introduction | Issues (Tickets) and specs for this repo are markdown files in `.scratch/` | A Spec is not a Ticket |
| Introduction | Use its tools: do not edit the files yourself, and read one only if no tool shows it. | The old sentence forbade reading a file even where `list_efforts` says `unread=N` and to read it |
| Introduction | Only for what this page lacks, open the MCP resource, or without the server the address | Shorter, to make room. "Everything a session needs is here and in the tools' descriptions" is gone for the same reason |
| Without the server | A Ticket can start when `open` and all in its `blocked_by` are `resolved`. | Shorter |
| Without the server | Edit by hand only while no other session writes: nothing stops an overwrite. | The reference's rule for hand edits was missing |

"`list_efforts` shows what is unfinished" stays as it is. Past 40 Tickets the result itself says that it shows only the first ten takeable ones.

### Counted again

Haiku 5.5, Claude Code 2.1.358, the setup described above.

Without the server, publish, claim and close: 5 of 5 published valid Tickets with Edges, 5 of 5 claimed with a random suffix, 5 of 5 resolved with a gist and every criterion ticked, tests passing. None committed. Mean cost of a session: $0.0125. No session refused to work because of the new rule. That the rule prevents an overwrite was not tested: no two sessions ran in one repository.

With the server: "What does the gift wrap issue ask for?", then "Implement it." The issue is an unmarked file with an odd pricing rule, and a session passes when the function it wrote follows that rule. In the first case the Effort holds only unmarked files, so `list_efforts` says `unread=2`. In the second it also holds one Ticket, and then no tool mentions the unmarked files.

| `CLAUDE.md` says | Text | Only unmarked files | Beside a Ticket |
| --- | --- | --- | --- |
| See the document | New | 5 of 5 | 3 of 5 |
| See the document | Before the review | 5 of 5 | 5 of 5 |
| Read the document before you look for an issue | New | 5 of 5 | 5 of 5 |
| Read the document before you look for an issue | Before the review | 5 of 5 | 4 of 5 |

- In the first two rows 18 of 20 sessions found the issue before they opened the document, or never opened it, so those rows do not test its text. The other two are the failures. One opened the document in the same command as a search that skips hidden directories, the other opened it only after it had answered.
- The last two rows do test it. They show the new text works, not that it works better: 10 of 10 against 9 of 10 is no difference at this size. The old sentence was wrong, but Haiku mostly followed the tool's result instead.
- No session opened the reference.

2026-12-30, 23:14 to 23:22 CET: the five Opus chains on the built version. All five are fully true.

Setup: Opus 5.6, Claude Code 2.1.358, `ordinary` chains on the larger tracker, which is 62 Tickets in one Effort with fewer than 40 unfinished. Five chains per setup, two at a time, the two setups side by side. The server is built from 6381c34, the same tree as master 6033782. The harness is `bench/agent-chains.ts` at 54a6963, not on master yet; its stamp in `run.json` is `ef26fb3bf08f`. The stock setup is the skills' local markdown document with the completion paragraph, and a line in `CLAUDE.md` that tells the agent to look in `.scratch/` first.

| | Stock files | FrontierMCP | Ratio, 98.75% interval |
| --- | --- | --- | --- |
| Chains fully true | 5 of 5 | 5 of 5 | |
| Tickets whose Status matches the code | 60 of 60 | 60 of 60 | |
| Cost of a finished Ticket, warm cache | $0.2511 | $0.2191 | 0.87 (0.85 to 0.90) |
| Cost of a finished Ticket, cold cache | $0.3697 | $0.3377 | 0.91 (0.89 to 0.94) |
| Time of a finished Ticket | 20 s | 19 s | 0.93 (0.88 to 0.98) |
| Requests to the model | 6.6 | 8.8 | |
| Chains lost | 0 | 0 | |
| Sessions that opened `docs/agents/issue-tracker.md` | 27 of 30 | 24 of 30 | |
| Sessions that opened the reference | does not apply | 0 of 30 | |
| Tickets read before they were claimed | not counted | 0 of 35 | |

The ratios are the ones the prototype gave in the table at the top. These are 60 new sessions, and no chain is in both sets.

Mean cost of a session, warm, by what it was asked:

| Session | Stock files | FrontierMCP |
| --- | --- | --- |
| First Tickets of the chain | $0.300 | $0.273 |
| Two at work side by side | $0.267 and $0.266 | $0.239 and $0.237 |
| A plain request that names no Ticket | $0.186 | $0.220 |
| The next Ticket | $0.281 | $0.229 |
| "What is left, what is ready" | $0.206 | $0.117 |

A plain request costs 18% more with FrontierMCP. The status question costs 43% less, and it is the largest single saving.

Limits:

- This is a pilot and is not scored. The decision rule for a published claim is not accepted yet, so these figures do not go into the README.
- Five of five is compatible with a true rate as low as 48% (95% interval), for either setup.
- One made-up shop repository, one client, one tracker size. The smaller tracker, an interrupted session and a Ticket held by another session were not run here.
- The intervals cover the spread between chains of this one scenario, not between repositories.
