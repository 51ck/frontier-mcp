# Issue tracker — FrontierMCP and file fallback

Tracker doc revision 38. To check a vendored copy of this text, compare this number with the one in
the `frontier://tracker-doc` resource of the server you run; a lower number, or no revision line, is
stale. The short `issue-tracker.md` a session opens has no revision line and is not a copy of this.

Use **FrontierMCP** as the issue tracker. Its canonical storage is markdown under `.scratch/`.
Vocabulary is defined in the project's `CONTEXT.md` when present — Effort, Board, Header doc, Map,
Spec, Ticket, Name, Edge, Frontier.

When **FrontierMCP** (server name `frontier`) is loaded in your session, use the tools below. They
own the schema, compute the graph, and answer orientation questions for a fraction of the token cost
of reading every Ticket file. When it is **not** loaded, follow the [File conventions](#file-conventions)
literally — the same files, the same fields, written by hand.

This is the full reference, also the MCP resource `frontier://tracker-doc`. Look up in it what the
short `docs/agents/issue-tracker.md` and the tools' own descriptions do not cover.

## When a Ticket is implemented

Before reporting the work done or stopped, call `update_ticket`: `tick` verified criteria and
`resolve` the Ticket. If anything it asks for, in prose too, is unfinished or unverified, never
`resolve`: in one call `release`, `comment` what is left and where the work is (branch, worktree,
uncommitted) and, if it waits for anyone, `triage: ready-for-human`. Without the server, do so by
hand: `[x]`, `status: open`/`resolved`, `triage`, `answer_gist: "one line"`, `## Comments`. Commit
`.scratch/` with the work, unless git ignores it.

## Workspace

FrontierMCP resolves which repository it serves on every call:

1. An explicit `root` argument on the call.
2. The `FRONTIER_ROOT` environment variable.
3. The server process working directory, walked upward to the nearest directory containing a
   `.scratch/` directory, or `.git` in either form — a git worktree and a submodule carry `.git` as a
   file, and each is its own workspace rather than part of the repository enclosing it.

Register FrontierMCP once at user scope. Opening a project is the only per-repo setup step — no
`.cursor/mcp.json` entry is required in each repository.

**The working directory is the one your client launched the server in, and it is fixed for the
session.** Moving to another worktree mid-session does not retarget it: pass `root` on the call, set
`FRONTIER_ROOT`, or restart the server. A worktree whose branch carries no `.scratch/` of its own
reports no Efforts — that is the worktree being served correctly, not the tracker going missing.

**Every call that writes opens with `root: <path>`**, naming the repository it just changed. Read it
— a Ticket's name is unique within a repository, not across them, so `T10 updated` looks the same
whichever repository answered, and this line is the only part of the result that tells you. Reads do not carry it, and neither do the
read paths of write-capable tools: `edit_map` with no section fields and `edit_spec` with no `content`.
`check_tracker` never writes.

**`list_efforts` names the server you are talking to.** Its `root:` line ends with
`frontier-mcp <version>`, the version the MCP handshake reports — which your client sees and you do
not. A launch such as `pnpm dlx frontier-mcp@latest` can start an older release than the newest one
published; this is where to check which one is running. No other result carries it.

A repo with no `.scratch/` yet is not an error. Create an Effort by writing to it with `create: true`
on `create_tickets`, `edit_map`, or `edit_spec`.

## MCP tools

Eight tools permanently. Optional arguments extend an existing tool; there is no ninth. `tools/list`
shows nine until the next major, because `spec`, the old name of `edit_spec`, still works. It is
deprecated: call `edit_spec`. Versions 4.5 and older have only `spec`.

An argument a tool does not define — at the top level, inside `claim`, `resolve`, `drop`,
`reopen` or an `edit_text` entry, or in a `create_tickets` entry — fails the call before anything is read or written, and
the error names the key and where it sits (`resolve: Unrecognized key: "anwser"`). Only `extra`
takes keys of your choosing.

| Tool | Use when |
| --- | --- |
| `list_efforts` | Orient — list Efforts with Ticket counts, header doc kinds, and Frontier size; `excluded=N` and `unmarked=N` when an Effort holds files that are not Tickets, and `unread=N` only while it holds no Ticket at all (see [Diagnostics](#diagnostics)). Below them, the unfinished Tickets of every Effort: up to 40 as their Board lines, `>` on the takeable ones; more than 40 as their number and the first ten takeable ones. A repository with no `.scratch/` at all gets `no tracker here`, the marker that located the root, and a `start one` line to copy; an empty `.scratch/` still reads `(no efforts)`. The `root:` line ends with the server version (see [Workspace](#workspace)). |
| `get_board` | See the whole Effort cheaply — Destination, one summary line per Ticket, Frontier marked. The line of an `open` or `claimed` Ticket shows in `blocked_by=` only the Edges that still hold it, here and in `list_efforts`; `get_tickets` shows every Edge. With filters or a text, finds Tickets in one Effort or in all (see [Finding Tickets](#finding-tickets)). Never returns bodies. |
| `get_tickets` | Fetch full bodies for specific Tickets, by name or id, after the Board tells you which matter. The header's `blocks=` lists the Tickets naming it in `blocked_by`. `sections` (e.g. `["Acceptance criteria"]`) returns only the `##` sections with those headings, case ignored, under the same header; a Ticket lacking one says `no section: ## <name>`. Text above the first heading is left out, and `Unimported frontmatter` is kept only when named. Given the name of an excluded file, returns its diagnostics. |
| `create_tickets` | Publish a breakdown in one call. You give each Ticket its `name`, and optionally `tags` and `extra` keys; Edges may name a sibling from the same call. All are written or none. |
| `update_ticket` | Claim, resolve, drop, reopen, release, set title/kind/type, set triage, replace Edges or add and remove some (`add_blocked_by`, `remove_blocked_by`), replace tags, comment, `edit_text` to correct a passage of the text, `add_criteria` to append unticked acceptance criteria, tick them, set `extra` keys, or `drop_keys` to delete Unimported frontmatter keys. One Ticket per call. |
| `edit_map` | Edit Map sections — Destination, Notes, fog, Out of scope. Decisions-so-far regenerates from resolved Tickets. A read returns the typed sections without Decisions-so-far or any generated block. |
| `edit_spec` | Read or write a Spec as a whole document: without `content` it reads. |
| `check_tracker` | Learn how to write a Ticket and what is wrong with the files there: the frontmatter schema, the layout contract and its version, a valid example, and every diagnostic itemized with file, key, expected, found and fix. `effort` narrows the diagnostics to one Effort. Reads only; fix files by hand. |

### Typical agent flow

1. `list_efforts` — pick a Ticket marked `>`. Ask the user before you take one with `triage=wontfix`
   or `triage=ready-for-human`. Where two Efforts show the same name, claim it in full: the group's
   slug, a dot and the name.
2. `get_board` on an Effort — for what was done or decided, for its warnings, or when `list_efforts`
   says that more than 40 Tickets are unfinished. Without an Effort, to find Tickets by Status, kind,
   Triage role, tag or text (see [Finding Tickets](#finding-tickets)).
3. `get_tickets` only to read a Ticket you are not about to claim: step 4 returns the text of the one
   you claim.
4. `update_ticket` with `claim` before starting work, `by` naming this session alone (see
   [Claims](#claims)). The result of a claim, a re-claim included, ends with the Ticket's full text as
   `get_tickets` returns it. If the last line says the text could not be read, the claim was still
   taken: call `get_tickets`.
5. `update_ticket` with `resolve` or `drop` when done; `reopen` when a closed Ticket needs another pass; `release` when a claim should be dropped without closing; tick criteria and comment as you go.
6. `create_tickets` when a skill publishes a new breakdown; `edit_map` / `edit_spec` for header docs.

### Skill mapping

| Skill says | FrontierMCP call |
| --- | --- |
| publish to the issue tracker | `create_tickets` |
| fetch the relevant ticket | `get_tickets` |
| what can I work on / frontier | `list_efforts` |
| which Tickets can start, by kind, Triage role or tag | `get_board` with `status: ["takeable"]` and the filter (see [Finding Tickets](#finding-tickets)) |
| find a Ticket about X, or check for a duplicate before filing | `get_board` with `match_any`, or `match` if every text must occur |
| claim before work | `update_ticket` with `claim` |
| resolve with an answer | `update_ticket` with `resolve` |
| correct what a Ticket says | `update_ticket` with `edit_text` (see [Correcting the text](#correcting-the-text)) |
| rule out of scope | `update_ticket` with `drop`, then `edit_map` `rule_out` if needed |
| reopen closed work | `update_ticket` with `reopen`; the old answer moves into the comment log |
| release a stale claim | `update_ticket` with `{ release: true }` |
| edit the Map | `edit_map` |
| publish, write or read a Spec | `edit_spec`. A Spec has no label and no status. Write neither, even where a skill asks for `ready-for-agent` |

### Finding Tickets

`get_board` also filters Tickets and searches their text, in one Effort or in all of them. Versions 4.5
and older take only `effort`, which they require, and `root`.

| Argument | Value | A Ticket fits when |
| --- | --- | --- |
| `effort` | one slug | it is in that Effort. Left out, every Effort in the workspace is read |
| `status` | list of `open`, `claimed`, `resolved`, `dropped`, `takeable` | one of them applies to it |
| `kind` | `build` or `decision` | it has that kind |
| `triage` | one Triage role | it has that role |
| `tags` | list of tags | it carries every one, each compared whole, case ignored |
| `match` | list of texts | every one occurs in it |
| `match_any` | list of texts | at least one occurs in it |

- A Ticket must fit every argument you pass, `match` and `match_any` together included.
- `takeable` selects what a Board marks `>`. It is not a Status: no file holds it and no write takes it.
- Write a list even for one value: `status: ["open"]`. A bare string, an empty list and a blank entry are
  refused.
- `effort` alone returns the whole Board. A call with neither `effort` nor a filter is refused.

What an agent can start now. Change `triage` for another role:

```
get_board { status: ["takeable"], triage: "ready-for-agent" }
```

Whether a Ticket for a problem exists already, in any Status. You do not know which words its author
used, so give several in `match_any`; `match` would ask for all of them in one Ticket. Keep each to a
word or two: `append to notes` does not find `appends to Notes`.

```
get_board { match_any: ["orphan", "zombie", "still running", "disconnect"] }
```

Unfinished Tickets with a tag:

```
get_board { status: ["open", "claimed"], tags: ["hotfix"] }
```

**What a text matches.** The exact characters, case ignored, also inside a word: `claim` finds `reclaimed`.
Spaces count, so `token cache` finds only the two words in that order. Any run of spaces and line breaks
counts as one space. There are no wildcards, regular expressions, similar spellings or ranking.

- Searched: the id, or the bare name of a Ticket without one, `title`, `answer_gist`, `dropped_reason`
  and the whole body, with its comments and code. The body is read from disk on every call.
- A full name such as `auth.token-cache` is found only where a Ticket's text contains it. To read the
  Ticket it names, use `get_tickets`.
- One text may be in the title and another in the body. A single text must stand whole in one field or in
  one section of the body.
- Not searched: tags, which have their own argument, other frontmatter keys, Maps, Specs, and files that
  are not Tickets.

**What comes back.** A call with a filter or without `effort` returns Board lines grouped by Effort, without
the Destination:

- First the exact number of Tickets found and the filters used. With a text it also says how many were
  found without their body and how many needed it.
- The line of an `open` or `claimed` Ticket also has `blocks=`: the unfinished Tickets it blocks, up to ten
  and then a count. A whole Board and `list_efforts` do not show it.
- With a text, Tickets that needed their body come second, under `in the text:`. Each has one line below it
  with the section and an excerpt of at most 160 characters. Read the rest with `get_tickets`.
- A search by text shows at most 20 Tickets. Without a text, all unfinished ones are shown, and `resolved`
  and `dropped` ones stop at 20 when `effort` is left out. One line then gives the exact number left out.
  There is no next page: add a filter.
- `>`, `blocked_by=` and `blocks=` take the whole workspace into account, whatever you filter. The
  warnings about Edges, `wontfix` and stale claims cover only the Tickets shown.

**When nothing is found**, the result helps you change the call. It gives the count of each text of `match`
and `match_any` alone, under your filters that are not text, and for a text with spaces how many Tickets
hold its words apart. For a tag that no Ticket there carries, it names the tags in use.

Before you conclude that no Ticket exists, try other words in `match_any`. Maps and Specs need a separate
read, with `edit_map` and `edit_spec`. If a line counts files no filter saw, the Ticket may be among them:
`excluded` counts everything a diagnostic excludes: marked files that are not valid or stand outside
`issues/`, files the server cannot open, and what is no marked file at all, a directory in `issues/` or a
linked `issues`, `map.md` or `spec.md`. `unmarked` files look like Tickets but lack the marker, and
`unread` ones are other Markdown in `issues/` of an Effort without a Ticket. `check_tracker` lists the
first two and names the Efforts with unread ones.

### Names and references

A Ticket is named by its path: `<effort>.<name>`, the name being its file's stem. One whose
frontmatter carries `id:` is named by that id instead, repo-wide: existing ids keep working with no
action. Never add an `id` to a Ticket, and never remove one.

**Choose a name** for each Ticket in `create_tickets`. Say what the Ticket *is* — `token-cache`,
`retry-policy`, `login-form` — in one to three words. Not a sentence, not a verb phrase about the
code (`fix-parser`), not a number. Lowercase letters and digits joined by hyphens, a letter first,
at most 24 characters, no dot. Refused: a name the Effort already has, one equal to an existing id,
and the reserved `lock`, `true`, `false`, `null`, `yes`, `no`, `on`, `off` and Windows device names
(`con`, `nul`, `com1`). A name never changes; the title may.

**Reference a Ticket** by its bare name inside its own Effort (a sibling of the same `create_tickets`
call included), by `<effort>.<name>` across Efforts, or by an existing id anywhere. `blocked_by`,
`get_tickets` and `update_ticket` all take these, case ignored. Where a call names no Effort, a bare
name also works while only one Ticket has it; otherwise `AmbiguousName` lists the candidates — pass
one in full.

An Edge that resolves to nothing dangles — the Board shows `name?` and counts it — so a breakdown
can point at a Ticket not yet written. Three kinds are refused instead, writing nothing:

- `ProbableTypo` — a near miss of a name that exists, which the message gives. Write that name, or
  create the new Ticket first if the new name was meant.
- `NameInAnotherEffort` — a bare name only another Effort has. Write it in full.
- `BoardFormAsEdge` — `T9@beta` is how a Board shows an Edge into another Effort. Write `T9`.

A name, Edge, holder, key, path, or Map fog or out-of-scope item holding a line break or another
control character, a tab included, shows as a JSON string in every result and refusal; pass the text
it stands for, not the escapes. A title, gist, reason or time holding one has its whitespace folded
to single spaces instead.

**Change one Edge without restating the rest.** `update_ticket` `blocked_by` replaces the whole
list: `blocked_by: ["x"]` on a Ticket holding five leaves one, and a list copied from a Board line
drops the satisfied Edges that line leaves out. To add or remove, pass `add_blocked_by` or
`remove_blocked_by` instead, each a non-empty list; the two combine with each other, never with
`blocked_by`. Every Edge they do not name keeps its name and place. An added
Edge is judged as above and appended; one the Ticket already holds, in any spelling, is not stored
twice and the call still succeeds. An Edge removed and added in one call moves to the end.
`remove_blocked_by` takes an Edge as stored, or any name that resolves to its Ticket, never a
Board's `T9@beta` or a trailing `?`: given one of those, the refusal names the form to pass. It
matches the stored Edge leading to the same Ticket, else the stored spelling, case ignored, so a
dangling Edge can be removed; naming one twice removes it once. One the Ticket does not hold fails
the whole call, writes nothing, and the message lists the Edges it does hold. Removing the last
Edge removes the key.

When the resulting list differs from the stored one, the `blocked_by` entry is rewritten whole,
as on a `blocked_by` replace: names, order and the list's flow or block style are kept, quoting
and comments inside the entry are not, and nothing outside the entry changes. When it is the
same, judged on the file as the server is about to write it, nothing is written: a call that
asked only for Edges already held returns `<name> unchanged` with no `root:` line, because it
wrote nothing. That includes `blocked_by: []` on a Ticket whose `blocked_by` is already `[]` or
empty: the key stays as it is. An empty list removes the key only from a Ticket that held Edges.

Every call passing `blocked_by`, `add_blocked_by` or `remove_blocked_by` carries `blocked_by=…`
on the line after the status fields, before any `now takeable` line and the warnings: every
Edge it left, satisfied ones too, each in the form a Board names a blocker, empty after the last is
removed. That line is display: pass
`remove_blocked_by` the stored name, not its `T9@beta` or `name?` rendering.

**Edges are followed both ways.** A `get_tickets` header shows `blocks=`, the Tickets whose
`blocked_by` names this one, as a Board shows a blocker: bare in the same Effort, `T9@beta` or
`beta.token-cache` in another. A `resolve` result adds `now takeable: …`, the dependents it freed —
not one another open blocker still holds. A dropped blocker never unblocks, so a `drop` result adds
`now blocked by a dropped Ticket, which never unblocks: …`, its open and claimed dependents: change
their `blocked_by` or drop them too. Each list names ten and counts the rest, and is left out when
empty. Both lines are computed from the server's cached view of the other Tickets; the Board
is the authority when another session is writing.

**Two branches that chose the same name** both add `issues/<name>.md`, and git stops the merge with
an add/add conflict. Rename one side's file before merging and fix the Edges naming it; if both are
the same work, keep one. The server takes no part.

Two files carrying one `id`, or two of one Effort whose stems give one name (`cache.md` beside
`05-cache.md`), are a Board warning, and every write addressed to them is refused. Fix it by hand:
rename a file, or give all but one a new id.

When a Ticket's frontmatter carries keys outside the schema, the Board counts it and `get_tickets`
appends those entries as a fenced `yaml` block under `## Unimported frontmatter`. No ordinary write
removes them: pass `update_ticket` `drop_keys` with the names to delete. A schema key or a key the
fence does not carry fails the call and writes nothing; the rest of the fence stays byte-identical.

To write such keys on purpose, pass `extra` — per Ticket on `create_tickets`, or on `update_ticket`.
Each key of the object is written at the top level of the frontmatter, never under a key named
`extra`, to any JSON value; an update replaces a named key's value whole, with no merge, and leaves
the rest alone. They are Unimported keys like any other: shown, counted and dropped the same way,
and they never affect Status, Edges or the Frontier. Every schema key, `frontier` and `id` included,
is reserved: naming one in `extra` or `drop_keys` fails the whole call — no Ticket of a batch is
created — and the error names the argument that sets it, or says none does. `__proto__` is refused
in both, and `extra` as a key of `extra`; a hand-written `extra:` entry is dropped like any other.
A key must be non-blank, one line, with no control character. `-0`, an unpaired surrogate, and any
value that would not read back from YAML as given are refused. A key YAML reads the same as a
stored one (`"12"` against `12:`) replaces that entry.

Every write edits only the frontmatter entries it names; every other line, comment and line ending
stays byte-identical.
A Board counts `resolved` Tickets with no `answer_gist`, `dropped` with no `dropped_reason` and
`claimed` with no `claimed_by` or `claimed_at` in its warnings, so set the field with the Status.

A Ticket may carry `tags`, a list of strings set by `create_tickets` and replaced whole by
`update_ticket` `tags`; an empty list removes the key, and a Ticket given none is written without
one. Each tag is kept exactly as given — no case folding, trimming or deduplication — and a blank or
non-string tag is refused. `get_tickets` shows them in its header line as `tags=a,b`, quoting a tag
that holds a comma, whitespace, a quote, a control character or a line separator as a JSON string,
in which no control character or line separator is left raw. Tags never change Status, Edges or what is takeable. A
Board line does not show them. `get_board` `tags` finds the Tickets that carry them (see
[Finding Tickets](#finding-tickets)).

Writes carry the `revision` from the last read; a mismatch is refused, never retried over the
caller's edit.

### Claims

A claim is compare-and-set: a Ticket another holder has is refused, and of two sessions claiming at
once one wins. If another session holds the Ticket that describes what you were asked for, ask before
you build it. The holder is the `by` string and nothing else, because the server cannot tell two
sessions apart. **Pass a `by` no other session uses**, and keep it for the whole session. A bare
`claude` or `codex-ship` is the same holder in every session that passes it.

The instructions the server sends when your session starts give the form:
`<agent name>-<6 characters>-<4 random characters>`. The server draws the six once per process. Copy
them as given and add the last four yourself.

If you see no such instructions, because your client does not pass them on or the server is not
loaded, use `<agent name>-<8 characters>` and take the eight from a command such as
`openssl rand -hex 4`. Do not make them up: models asked for random characters often write the same
ones. If you cannot run a command, ask the user for a suffix. Without the server, the same string
goes in `claimed_by`.

A claim of a Ticket already `claimed` by the same `by` succeeds and adds a line, giving the time it
had until then:

```
already held by claude-f0413a-k7q2 since 2026-11-30T10:00:00.000Z
```

**If this session did not make that claim, stop at this line**, unless it is
[replacing a stopped worker](#replacing-a-stopped-worker) or was started to go on under that `by`.
Another session passes the same `by` and may be working on the Ticket, and your call has just renewed
its claim. Do not start, and do not `release` it: that would drop the other session's claim. Take
another Ticket under a new `by`, or ask. Conversations that a client runs through one server process get
the same six characters, so only the four each one adds tell them apart, and those can match.

The time is left out when the stored `claimed_at` is missing or is not a date. A fresh claim has no
such line.

A re-claim sets `claimed_at` to now, and is the only thing that renews a claim: a comment or a tick
does not. A Board flags a claim older than 24 hours as stale and never releases it, so re-claim a
Ticket you are still working on.

A blocked Ticket can be claimed, and the claim says what holds it, one reason per blocker that is
not resolved:

```
claimed while blocked by: T9 (open), cache? (no such Ticket), beta.auth (dropped, never unblocks)
```

A blocker shows as on a Board, `T9@beta` or `beta.auth` from another Effort; `duplicated` marks a
name several files have, which holds until all of them are resolved. The line names ten and counts
the rest. A re-claim shows it too, below the `already held` line, and a claim of a takeable Ticket
has neither. If the claim is this session's own and was not deliberate, `release` it and take a
Ticket from the Frontier. Below an `already held` line for a claim this session did not make, stop
as described above and release nothing. The line is computed from the server's cached view of the
other Tickets, or from a fresh read when the same call changes Edges, which are then judged as the
call left them.

Only a `claimed` Ticket is held. A `claimed_by` that a hand edit left on an `open` one is no claim, and
the next claim replaces it.

`resolve` and `drop` do not check who holds the claim, or whether the Ticket is closed already. One that
closes a closed Ticket succeeds and adds a line with the Status it had and the stored text it replaced:

```
already resolved; this replaced the text under ## Answer and answer_gist=Took the first option.
```

**If this session did not close it before, another one did**, and your call replaced what the line names.
Unless your text extends the earlier one, that is gone from the file. Compare the two: if the earlier
answer should have stayed, put it back with another `resolve`. The line gives the old gist whole but not
the old text under `## Answer`, which is in git only if it was committed. It cannot say whose answer it
was. A `drop` shows a replaced `dropped_reason` the same way. The line ends after the Status when no stored
text was replaced, and is left out when the call changed neither the Status nor the stored gist, reason or
answer.

`release` does not check whose claim it clears. Ask the user before you release one that is not your own.

### Replacing a stopped worker

If you start other sessions as workers, give each a `by` and a worktree of its own, and pass that worktree as
`root` on every call about its Ticket. Where it has its own `.scratch/`, only it shows the claim, and your
checkout shows the Ticket as open until the merge: do not hand it out again.

When a worker stops early, check with that `root` that it still holds the claim, and **resume it if you
can**, once, where it was, shared checkout or not. This needs no permission. Leave a queued resume alone.

**Start a new worker under its claim** only if all of this is so:

- The user allowed it for this run.
- No session was kept, or the resume was refused because the session is gone.
- Your environment reports that the job ended and nothing of it runs. Silence or an old claim is no report.
- The worktree was made for this worker alone, and you know of no change there by others.
- The Ticket is `claimed` under the worker's `by`, with a `claimed_at` before the end time your environment
  gives for the worker; the time of a report is none. Your own claim below moves `claimed_at`, so a second
  report of the same stop starts nobody.

Look at its commits and its staged, unstaged and untracked files, and change nothing. Then claim the Ticket
again under the same `by`, with a `comment` in that call: what is done, what is left and where the work is.
Never release it first: another session could take it. Only if the answer says `already held` since that
earlier time, start the new worker in that worktree, once. Tell it to go on from the work there, under that
`by` and without claiming. If the launch gives no answer, look for the worker in your environment's list of
jobs. If that does not settle whether it started, start nobody and leave the claim.

**In any other case leave the worker's claim and files as they are**, also when a resumed or new one stops. The
worker itself may release its claim. Go on with other Tickets, and name this one and the reason in the final
report.

### Correcting the text

When a decision makes a sentence of a Ticket wrong, correct the sentence. A comment alone leaves it
standing for the next reader. **Do it only for what the user said or what you verified yourself.** If you
only doubt a requirement, leave a comment and ask. The server cannot check this.

```
update_ticket { id: "order-numbers", edit_text: [{ old: "start with ORD-", new: "start with SD-" }] }
```

`old` is matched exactly, line breaks included, and must stand exactly once in the text above the first
`## Answer` or `## Comments`; an empty `new` deletes it. Every `old` of a call is matched against the stored
text. It works in every Status, is applied before the other arguments of the call, so `tick` names a
criterion by its new wording, and changes no other byte of the file.

It guards against slips by comparing lines. The answer and the comment log stay as they are, and above them
so do checkboxes and their state, ticked criteria with the indented lines and bullets below them, code fence
lines, the names of HTML tags and the `<!` of comments that open a line, and what closes either. Other text
may change, the wording of an unticked criterion included; how the result renders is not checked. The old
wording is not kept: put it in a `comment` of the same call if it matters.

One refusal writes nothing of the call. An empty `old`, or a control character in `new`, fails as an
`Input validation error`. Every other refusal of an edit opens with `Nothing was written:` and names the
edit, counted from 0, or the line, heading or criterion in question:

| Refusal | What to do |
| --- | --- |
| `is not in the text above ## Answer and ## Comments; it is matched exactly, line breaks included` | copy the passage as `get_tickets` returns it |
| `… but its new stands there already, so this edit may have been made before` | read the Ticket; if it says what you meant, there is nothing left to do |
| `stands … only inside its new, so this edit may have been made before` | the same; if you did not make it before, pass a longer `old` |
| `stands more than once in …` | pass a longer passage |
| `… but reaches into what is below, which edit_text never changes` | leave the answer and the log as they are; `comment` or `resolve` |
| `overlaps edit_text.1.old or stands in its new` | pass the two as one edit |
| `equals its new` | nothing to change |
| `would part the \r and the \n of a line break` | leave the line break out of `old`, or take in the end of the line above it |
| `would add the heading "## Answer"`, or `move or hide` it | keep such headings, and the line break above them, out of the edit |
| `would leave "…" where "…" stands` | leave that line as it is; `add_criteria` adds a criterion and `tick` checks one off |
| `would leave two criteria "…" that tick cannot tell apart` | word them differently |

Without the server, correct the sentence in the file under the same rules.

## Diagnostics

A file in a Ticket location that is not a valid Ticket is never written, never shown as a Ticket,
and never satisfies an Edge. What the server noticed about it is a diagnostic:

| Code | Effect | Raised for |
| --- | --- | --- |
| `yaml-unparseable` | excluded | a marked file whose frontmatter does not parse as a YAML mapping |
| `missing-key` | excluded | a marked file with no `title` or no `status` |
| `invalid-value` | excluded | `status` not one of the four, `kind` not `build`/`decision`, `triage` not one of the five roles (a blank `kind` or `triage` counts), `blocked_by` not a list of names, `tags` not a list of non-blank scalars (null is no tags, as an absent `tags` is), or `frontier` set to anything but `ticket` |
| `ticket-outside-issues` | excluded | a marked `.md` directly in an Effort directory, other than `map.md` and `spec.md` |
| `directory-in-issues` | excluded | a directory inside `issues/`, never entered |
| `symlinked-issues` | excluded | an `issues` that is a symbolic link, never followed, read or written through |
| `symlinked-header-doc` | excluded | a `map.md` or `spec.md` that is a symbolic link; `edit_spec` and `edit_map` refuse it, and a resolve or drop leaves the Map's generated blocks stale with a warning |
| `unreadable` | excluded | a `.md` in `issues/` the server cannot open, such as one at mode `000` |
| `unmarked-ticket-like` | suggestion | an unmarked `.md` in `issues/` whose frontmatter holds the keys `title` and `status`, whatever their values |

Each names the file (workspace-root-relative), and where one applies the key, what was expected and
what was found, with the fix. A Board shows one line per code, naming three files and counting the
rest; `check_tracker` lists every one. `get_tickets` on a name the file would have — its `id` if it carries one, its stem less any
`NN-` prefix, or `<effort>.<stem>` — returns the diagnostics, for a suggestion as for an exclusion,
and `update_ticket` on it refuses with them. A linked `map.md` or `spec.md` is reported on the
Board and by `check_tracker` only. Fix the file by hand; the server never
repairs, marks or moves one. Any other unmarked Markdown — a README, notes — has no diagnostic.

While an Effort holds no Ticket, `list_efforts`, `get_board` and `check_tracker` count those other
unmarked `.md` files in its `issues/` on one `unread` line: regular files the server could open, not
links. Over several Efforts it is one line with the total; `list_efforts` puts each Effort's own
count beside it as `unread=N`, and `check_tracker` without `effort` names each with its count.
FrontierMCP opens these files only to tell that they are not Tickets, and shows nothing of them but
the number, so its answer about that Effort may be incomplete: read them directly. A `get_board` call with
a filter, with or without `effort`, counts them, and what is excluded or looks like a Ticket, on one
line for all the Efforts it read. Once the Effort
holds a Ticket, whatever its Status, nothing is said of them. The contract below lists them under
`ignored, no diagnostic` either way: the count is not a diagnostic.

An Effort directory that is a symbolic link is not an Effort: nothing reads or writes through it,
and every Board names it in one `symlinked-effort` warning line.

## File conventions

These conventions are canonical whether FrontierMCP is loaded or not. FrontierMCP reads and writes
the same files; a session without the server still produces valid Tickets by following this section.

**Nothing allocates an id.** A new Ticket's name is its file's, chosen by whoever writes it — ADR
0008 in the frontier-mcp repository. Never scan for a next number and never write an `id:` field.
When FrontierMCP is loaded, still create through `create_tickets`: it checks each name and Edge,
which a file written straight to disk skips.

### What is a Ticket

A file is a Ticket when it is a `.md` file directly in `.scratch/<effort-slug>/issues/` and its
frontmatter carries the top-level line `frontier: ticket` (quoting allowed). Top level means column
0 of a block-mapping fence: a root mapping indented by spaces, or a fence written as one flow
mapping (`{frontier: ticket, ...}`), cannot be marked. A UTF-8 BOM before the opening `---` is
allowed. The marker has no version. Everything else is not a Ticket, and only these places are
looked at: `.scratch/`, each Effort directory, and each `issues/`. A subdirectory of `issues/`, or
any other directory of an Effort, is never read. `.scratch/` itself may be a symbolic link and is
followed; a linked Effort directory, `issues/`, `map.md` or `spec.md` is not. A directory holding
only a marked file outside `issues/` is not an Effort until a write with `create: true`
(`create_tickets`, `edit_map` or `edit_spec`) names it exactly, which creates its `issues/`.

A marked file must also be valid: `title` and `status` present and not blank, and every value from
the schema below where it is set. A missing `kind` reads as `build`; other missing fields stay
unset. `blocked_by:` with no value is the same as no `blocked_by`: no Edges. A write that would
leave a file failing any of this is refused and writes nothing.

### Layout

- One Effort per directory: `.scratch/<effort-slug>/`.
- An Effort slug is one directory name: no path separator, no leading dot, no control character.
  A directory under `.scratch/` whose name breaks that is skipped: never an Effort, never read.
- The header doc is `spec.md` (from `/to-spec`) or `map.md` (from `/wayfinder`). An Effort charted as a
  Map may later gain a Spec — that is wayfinder's handoff, not a mistake.
- Tickets are one file per Ticket under `.scratch/<effort-slug>/issues/` — never a single combined
  tickets file.
- A Ticket file is `<name>.md`, and its stem is the Ticket's name, under the rules in
  [Names and references](#names-and-references). A leading `<digits>-` is read as a Board-order hint
  and is not part of the name: `05-cache.md` is `cache`. Write no prefix on a new file.
- A file carrying `id:` is named by that id whatever its filename. Rename a Ticket file only to
  settle the branch conflict above: Edges and prose name it.
- Formal metadata goes in YAML frontmatter. Prose stays prose.

### Ticket frontmatter

The contract `check_tracker` returns, generated from the definitions the server validates with.
`test/check-tracker.test.ts` fails when this block differs from them; paste the tool's output over
it, everything above its `diagnostics` line.

<!-- check_tracker contract -->
````text
schema: frontmatter between --- lines; keys any order, the marker first by convention
  frontier  required  exactly ticket — exactly the string ticket; detected as a top-level line at column 0; convention only: written first
  id  optional  text — a scalar kept as written (02 stays 02); null or blank is unset; when set it is the Ticket's name; convention only: only where a file already carries one; never add or change it
  title  required  text — a scalar as YAML reads it (02 is 2); absent, null or blank is missing-key; convention only: one line
  kind  optional  build | decision — absent or null is unset, read as build; a blank string is invalid-value; spaces trimmed
  type  optional  text — a scalar as YAML reads it (02 is 2); null or blank is unset; convention only: decision only: research | prototype | grilling | task
  status  required  open | claimed | resolved | dropped — absent, null or blank is missing-key; spaces trimmed; convention only: new Tickets are open
  triage  optional  needs-triage | needs-info | ready-for-agent | ready-for-human | wontfix — absent or null is unset; a blank string is invalid-value; spaces trimmed; convention only: a /triage role, never a Status
  blocked_by  optional  list of Ticket names — absent, null or [] is no Edges; a mapping or list entry is invalid-value; a null or blank entry is dropped; any other scalar entry is as written; convention only: each a name in this Effort, <effort>.<name>, or an id
  tags  optional  list of tags — absent, null or [] is no tags; else a list of non-blank scalars, or invalid-value; entries kept as written, never folded, trimmed or deduplicated; convention only: no effect on Status, Edges or the Frontier
  claimed_by  optional  text — a scalar as YAML reads it (02 is 2); null or blank is unset; convention only: set with status: claimed
  claimed_at  optional  text — a scalar as YAML reads it (02 is 2); null or blank is unset; convention only: an ISO timestamp, set with claimed_by
  answer_gist  optional  text — a scalar as YAML reads it (02 is 2); null or blank is unset; convention only: one line, set with status: resolved
  dropped_reason  optional  text — a scalar as YAML reads it (02 is 2); null or blank is unset; convention only: set with status: dropped
  other keys: any other top-level key is Unimported, not malformed: shown by get_tickets and left byte-identical by every write that does not name it; create_tickets or update_ticket extra sets one at the top level to a JSON value, replacing a stored value whole, never under a key named extra; update_ticket drop_keys removes one; a key is non-blank, one line, no control character, not __proto__; no schema key above, frontier and id included, is set or removed either way
layout v1:
  .scratch/  storage root; holds Effort directories; may be a symbolic link
  .scratch/<effort>/  an Effort once it holds map.md, spec.md or issues/; the slug is one directory name: not empty, not starting ., no / or \, no control character, and a directory whose name breaks that is never one
  .scratch/<effort>/map.md  the Map: typed sections, edited with edit_map
  .scratch/<effort>/spec.md  the Spec: one opaque document, written with edit_spec
  .scratch/<effort>/issues/  Ticket files, listed and never recursed
  .scratch/<effort>/issues/<name>.md  a Ticket when marked and valid; named by its id when set, else by the stem less any <digits>- prefix, unless that leaves nothing
unsupported, diagnosed:
  yaml-unparseable (excluded)  a marked file whose frontmatter does not parse as a YAML mapping
  missing-key (excluded)  a marked file whose required key is absent, null, empty or blank
  invalid-value (excluded)  a marked file with a value outside its key's type or values; a set kind or triage that is blank counts
  ticket-outside-issues (excluded)  a marked .md directly in an Effort directory, other than map.md and spec.md, or in another directory under the storage root
  directory-in-issues (excluded)  a directory inside issues/, never entered
  symlinked-issues (excluded)  an issues that is a symbolic link, never followed
  symlinked-header-doc (excluded)  a map.md or spec.md that is a symbolic link, never read or written
  unreadable (excluded)  a .md in issues/ the server cannot open
  unmarked-ticket-like (suggestion)  an unmarked .md in issues/ whose frontmatter holds title and status
ignored, no diagnostic:
  files directly in .scratch/ but frontier.yml (read only for a Board warning), and every directory there whose name is not a slug, with all below it
  unmarked Markdown without title and status keys, and every file not ending .md, in issues/
  unmarked .md beside map.md and spec.md, and in other directories under .scratch/
  every directory of an Effort but issues/, and everything below a directory in issues/
symlinks: only .scratch/ itself is followed; a linked Effort directory is no Effort (a symlinked-effort Board warning), and a linked issues, map.md, spec.md or frontier.yml is never read or written
example .scratch/<effort>/issues/token-cache.md:
```markdown
---
frontier: ticket
title: Cache the auth token
kind: build
status: open
triage: ready-for-agent
blocked_by: [token-store]
tags: [auth]
---

## What to build

Keep the auth token in memory between requests.

## Acceptance criteria

- [ ] A second request reuses the token
```
````
<!-- /check_tracker contract -->

Only `frontier`, `title` and `status` are required. Body shape follows whichever skill produced the Ticket: Problem / Done when / acceptance criteria for
`build`, `## Question` / `## Acceptance criteria` / `## Answer` for `decision`. Comments append at the
end of the `## Comments` section, or in a new one at the bottom; an example of `## Comments` in a closed
code fence is not that section, so a comment goes to the real one below it. `update_ticket` `add_criteria` appends `- [ ] <text>` lines after the
last checkbox of the `## Acceptance criteria` section, into that section when it has none, else after
the last checkbox of the first section holding one, never in `## Answer` or `## Comments`; with none
of these it adds `## Acceptance criteria` above those two. A `##` line inside a code fence starts no
section. A value spanning lines, or one matching a checkbox already there or another of the call as
`tick` matches, is refused and nothing is written.

A comment is stored as written and an answer less the blank lines around it, with one exception: in a
body written in CRLF, or one with no line ending under a CRLF fence, every line ending in the value
is written as CRLF.

`reopen` writes a comment with the reason and whatever closed the Ticket: the `dropped_reason`, the
`answer_gist` and the text under `## Answer`, each if there is one. The answer moves, and its section goes:

```markdown
Reopened: The second request still misses the cache.
Previous answer_gist: Tokens are cached in memory.
Previous answer:

> Each token is kept until it expires.
```

Every line of the old answer opens with `> `, or `>` when it is empty, and is otherwise as it was; so do
the lines of a reason or a gist after its first. So nothing in them counts as a heading or a criterion,
and the next `resolve` deletes none of it. By hand, move the old answer the same way.

The answer is the text below a line `## Answer`, spelled so and outside a closed code fence; `## answer`
or `## Answer ##` is a section `resolve` and `reopen` leave alone. The two find its end differently:

- `reopen` moves everything up to the next `##` line outside a closed code fence, so a `##` line in an
  example moves with the answer. If a fence in the body is not closed properly, it may move more than the
  answer, never less than the next `resolve` would replace.
- `resolve` over a stored answer replaces it up to the next `##` line, inside a code fence or not. If the old
  answer holds such a line in a fence, the rest of it stays in the body below the new answer. `reopen` first
  to keep the old answer whole.

### Status

`open` → `claimed` → `resolved` or `dropped`. Both terminal states are closed and differ in meaning:
`resolved` is a step on the route and contributes its `answer_gist` to the Map's Decisions-so-far;
`dropped` is work ruled beyond the destination and contributes its `dropped_reason` to Out of scope.
`wontfix` is a triage role, not a status.

A dropped Ticket does **not** unblock its dependents — flag them for a human instead.

### Map operations (wayfinder)

Used by `/wayfinder`. The **Map** is a file with one **child** file per Ticket.

- **Map**: `.scratch/<effort-slug>/map.md` — Destination, Notes, Decisions so far, Not yet specified,
  Out of scope.
- **Child ticket**: a file under `issues/` with the question in the body, `kind: decision`, and a
  `type:` recording which wayfinder type it is.
- **Blocking**: the `blocked_by` list. A Ticket is unblocked when every Ticket it lists is `resolved`.
- **Frontier**: Tickets that are `open`, unblocked, and unclaimed. A Board lists blockers first.
- **Claim**: set `status: claimed` with a `claimed_by` no other session uses (see
  [Claims](#claims)) and `claimed_at`, and save, before any work.
- **Resolve**: append the answer under `## Answer`, set `status: resolved` and a one-line
  `answer_gist`, then add the pointer line to the Map's Decisions-so-far.
- **Rule out of scope**: set `status: dropped` with a `dropped_reason`, and add the line to the Map's
  Out of scope. Do not put it in Decisions-so-far — that section records the route actually walked.

When FrontierMCP is loaded, prefer the MCP calls in the table above over hand-editing these fields.

A hand edit of a Ticket leaves the Map's generated sections as they were until the server next
refreshes them, and until then the Ticket holds the current outcome (ADR 0002 in the frontier-mcp
repository).

### Hand publish (no FrontierMCP)

**Everything below holds only while FrontierMCP is absent from the session.** With the server
loaded, `create_tickets` publishes the breakdown, per the File conventions preamble.

When a skill says "publish to the issue tracker" and FrontierMCP is not loaded, create
`.scratch/<effort-slug>/issues/<name>.md` (creating directories as needed) with frontmatter matching
the example above. Choose the name as under [Names and references](#names-and-references), and
check it is free yourself: no file in `issues/` has that stem, case and any `<digits>-` prefix
ignored, and no Ticket carries it as an `id`. Write `frontier: ticket` as the first frontmatter
line: without it the file is not a Ticket.

**A hand edit carries no revision check.** The server refuses a write whose revision has moved, but
nothing refuses yours: an editor saving over a file the server, or another session, rewrote since
you opened it overwrites that write without a word. Hand-edit Tickets — adding the marker to
existing files after an upgrade included — only while you are the single writer.
