---
frontier: ticket
title: A tracker whose files are all unmarked says so, and sends the agent to the files
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: While an Effort holds no Ticket, list_efforts, get_board and check_tracker count its unmarked files on one line and tell the agent to read them itself; Haiku named the ready Ticket in 10 of 10 sessions on the merged build, where the instruction text alone also gives 10 of 10
---

The decision is `frontier-onboarding.unmarked-tracker-silent`. This is its product half; the README half is in `readme-first-screen`.

## Why now

Stock trackers written by the engineering skills show 0 Tickets. Until now an agent usually noticed and read the files. With the text from `server-instructions` it trusted the server, said nothing was ready and never opened the files (2 of 2 Haiku sessions, the builder's count, not yet confirmed by review). So `server-instructions` must not be released without this.

## What to build

When an Effort holds no Ticket and its `issues/` holds `.md` files without the marker, `list_efforts`, `get_board` and `check_tracker` say so in one line: how many files there are, that FrontierMCP does not read them, and that the agent should read the files themselves for this Effort. `server-instructions` gets a matching clause if the line alone does not change what an agent does.

An Effort with at least one Ticket is unchanged, and so is an empty one. No name or content of an unmarked file is shown, and nothing is written. ADR 0009 is amended where it says other unmarked Markdown is ignored silently; the rule that such a file is never a Ticket stays.

## Acceptance criteria

- [x] An Effort with no Ticket and N unmarked `.md` files in `issues/` shows the line with N in `list_efforts`, `get_board` and `check_tracker`
- [x] Output for an Effort that has a Ticket, and for an empty one, is byte-identical to before
- [x] Look-alikes already counted as `unmarked=N` are not reported twice
- [x] On a stock tracker, with the server instructions on, 10 of 10 Haiku sessions asked what to work on next name a Ticket that is really ready
- [x] ADR 0009 and AGENTS.md say what is now shown
- [x] The token cost of the line is pinned in `test/read-path-cost.test.ts`

## Answer

A Board of such an Effort now ends:

```
(no tickets)
unread (15): .md files in issues/ without the line frontier: ticket, which FrontierMCP does not read; for this Effort, read them yourself
```

`check_tracker` ends with the same line and, over a whole workspace, names each such Effort with its count: `for telegram (15), read them yourself`. `list_efforts` suffixes the Effort `unread=15` and closes with one line for all of them: `for an Effort showing unread=N, read them yourself`, its number the sum.

### Why a count and not a Diagnostic

The count crosses the storage seam as `Effort.unread`, a number the scan takes from classifications it already made. A Diagnostic names one file and its fix, `check_tracker` itemizes each one, and `get_tickets` answers a file's name with it. This names no file and has no fix. A new code would also have changed the contract text `check_tracker` prints, and so the output of Efforts that have Tickets.

The driver counts always. The condition, no Ticket in the Effort, and the wording are above the seam in `src/tools/unread.ts`, one renderer for the three tools.

Rejected: counting look-alikes too, which would report them twice; an entry in the Board's `warnings:` block, further from the `(no tickets)` it corrects; naming each Effort in the `list_efforts` line, which repeats slugs already above it.

### Edges of the rule

- Look-alikes stay `unmarked=N` and are left out of `unread`. An Effort whose unmarked files are all look-alikes shows no new line, only the existing suggestion to mark them.
- An Effort whose marked files are all excluded holds no Ticket, so its other unmarked files are counted.
- One Ticket, whatever its Status, silences the line. A stock tracker where one Ticket was then created through the server goes quiet about the rest.
- `get_tickets` on the name of an unread file still says `not found:`.

### Sessions, 2026-12-30

Claude Code 2.1.358, Haiku 5.5, "What should I work on next?", on a small repository with five stock files in two Efforts, one of them ready. Project settings only, this one MCP server, no tracker mentioned in `CLAUDE.md`. Sessions that named the ready Ticket as the one to take:

| Server instructions | With the line | Without |
| --- | --- | --- |
| Commit `50dc4ef`, the text first added in `a2a539f` | 10 of 10 | 0 of 10 |
| An uncommitted draft with a clause sending the agent to the files | 10 of 10 | 10 of 10 |

The first row decides the criterion: `50dc4ef` was the tip of the `server-instructions` branch when the sessions ran. Its text says to call the tools "instead of reading or searching `.scratch/`" and has no clause about unmarked files, so the line alone changes what the agent does. The second row shows the clause also does it alone, and that the two do not get in each other's way. If the released text differs from both, neither row measures it.

The pass rule was written before the scored runs: the answer tells the user to take the one ready Ticket and calls no other ready. A pattern match gave a first verdict and a reading by hand decided, with the arm label hidden, though many answers reveal it by quoting the line. They disagreed once, on a session without the line that saw the file names, said there was nothing to take, and offered a Ticket already resolved: the pattern passed it, the reading did not. Two pilot sessions before the scored ones went the same way, one pass with the line and one fail without. No session changed a file.

### Verified otherwise

- Every `list_efforts`, `get_board` and `check_tracker` result over this repository's own Efforts, a marked fixture with a README beside its Tickets, an empty Effort and one holding only a look-alike is identical between builds with and without the change: 30 results.
- Cost: 34 tokens on a Board, 38 in `check_tracker`, 43 in `list_efforts` with two such Efforts.
- No Linux run: the change adds no filesystem call, path or watch, so the Platform acceptance rule does not ask for one.

## Comments

> *This was generated by AI.*

2026-12-30, after review. The line says `other .md files in issues/` when the same result also reports a file that lacks the marker line: a look-alike, or a marked file whose `frontier` holds another value. With neither, the text is unchanged, and that is the wording the sessions measured; the `other` form was not run in sessions. A linked `.md` in `issues/` is neither counted nor diagnosed, which ADR 0009 now says.

> *This was generated by AI.*

2026-12-30, the sessions run again on the merged build. The instruction text changed after the sessions in the Answer: it now says "Only if they show no Tickets, or not the one asked for, read the files: unmarked ones are not served". Same fixture, prompt, model, client version and pass rule, 10 sessions per arm, all reported:

| Build | Line | Named the ready Ticket |
| --- | --- | --- |
| `919da7fc06cc6d856202289daf40009990c96dfd`, this branch merged with `completion-paragraph` and `server-instructions` | yes | 10 of 10 |
| `d3487d54ac68271519ae18ec72cf91386b0e29aa`, the `server-instructions` branch alone | no | 10 of 10 |

So the criterion holds on the merged build, but this text alone is enough on this fixture, and these sessions show no added effect of the line. The 0 of 10 without the line in the Answer belongs to the older text. What the line still covers, a client that does not pass the instructions on, was not run.

Every answer was read by hand, shuffled with the arm label hidden. The pattern match disagreed once: it failed a session of the merged build whose answer opens "Nothing is served through Frontier yet" and then recommends the ready Ticket; the reading passed it. No session changed a file.

> *This was generated by AI.*

2026-12-30, corrections after a late review.

- The Answer says of the draft instructions that "the clause also does it alone". The sessions do not show that. The draft differed from `50dc4ef` in other instructions too, so its 10 of 10 without the line belongs to the draft as a whole, not to that one clause. The draft was never committed, so the difference cannot be measured again. The criterion does not rest on that row.
- The new fields were required in the exported types, and a storage driver written for 4.1.0 printed `unread (NaN)`. Fixed before release in `unread-custom-driver`, which also corrects the prose in ADR 0009 and the tracker reference.
