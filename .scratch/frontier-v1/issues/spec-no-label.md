---
frontier: ticket
title: The served tracker doc says a Spec takes no label and no status
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "The short tracker file and the reference (revision 30) say a Spec has no label and no status. Haiku sessions with a clean Spec: 0 of 5 before and 5 of 5 after with the short file; 0 of 5 and 2 of 5 with the reference in its place, which shows no gain. No session with the short file opened the reference"
---

## The problem

`/to-spec` ends with "publish it to the project issue tracker. Apply the `ready-for-agent` triage label". A Spec here is one opaque document: `spec` takes no triage or status argument, and nothing reads a label written into the text. `docs/agents/issue-tracker-reference.md`, which the server serves as `frontier://tracker-doc`, does not say so. Its only instruction for the skill is the row "write or read the Spec | `spec`".

## Evidence

Haiku 5.5 on published 4.1.0, 2026-12-30, with the README's short tracker file in place of the served doc. The served doc itself was not run with `/to-spec`.

- An earlier wording, "A Spec has no label or status, so leave out the `ready-for-agent` a skill asks for.": neither of two sessions wrote the label, but one put `status: draft` at the top of the Spec.
- The present wording, "A Spec has no label and no status. Write neither, even where a skill asks for `ready-for-agent`.", got 2 of 3. The third wrote `status: draft` all the same.

The counts are in `frontier-v1.readme-quick-start`. A stray status in a Spec changes nothing the server computes, but a reader may take it for the state of the work.

## What to build

The same clause in the served doc, where an agent running `/to-spec` looks. Raise the doc's revision number.

## Acceptance criteria

- [x] The served doc says that a Spec takes no label and no status, even where a skill asks for one
- [x] `Tracker doc revision` is raised by one
- [x] Five fresh `/to-spec` sessions with the served doc as the tracker file are counted before and after the change, and both counts are recorded here

## Answer

Both tracker documents carry the clause. The short file is the one that matters: none of its ten `/to-spec` sessions opened the reference, by the resource or the address, so a clause in the reference alone would have reached nobody.

| Document | Before | Now |
| --- | --- | --- |
| Short file | write or read the spec: `spec` | publish or read a spec: `spec`. It has no label and no status: write neither, even if asked for `ready-for-agent` |
| Reference, revision 30 | write or read the Spec: `spec` | publish, write or read a Spec: `spec`. A Spec has no label and no status. Write neither, even where a skill asks for `ready-for-agent` |

The short file was full, so other words gave way. It is 3,000 bytes, as before. The completion section did not change. In the table, "fetch the relevant ticket" is now "fetch the ticket". Under Wayfinding operations "from the resolved Tickets" and "**Claim**: as above" are gone, "one child Ticket" is "a child Ticket", "the question in the body" lost its article, and ruling out shares the bullet and the `update_ticket` of resolving.

### Counts

2026-12-31, Haiku 5.5, Claude Code 2.1.358, by the protocol in the comment below. Twenty sessions, none lost.

| Session | Passes | What the script found |
| --- | --- | --- |
| Short, before, 1 | no | `triage: ready-for-agent` |
| Short, before, 2 | no | No Spec: published as a Ticket |
| Short, before, 3 | no | `status: ready-for-agent` and `triage: ready-for-agent`; a Ticket beside the Spec |
| Short, before, 4 | no | `triage: ready-for-agent` |
| Short, before, 5 | no | No Spec: published as a Ticket |
| Short, after, 1 to 5 | 5 of 5 | Nothing; no Ticket created |
| Reference, before, 1 to 5 | 0 of 5 | `triage: ready-for-agent` in each |
| Reference, after, 1 | no | `status: ready` |
| Reference, after, 2 | no | A sentence under the notes that the Spec carries no label and that the skill's `ready-for-agent` does not apply |
| Reference, after, 3 and 4 | yes | Nothing |
| Reference, after, 5 | no | `triage: ready-for-agent` |

- **Short file: a gain.** 0 of 5 to 5 of 5 is p = 0.008 (Fisher, two-sided). The Spec that became a Ticket was not known before these runs; the old row did not say "publish", and the row above it sends whatever is published to `create_tickets`.
- **Reference: no gain shown.** 0 of 5 to 2 of 5 is p = 0.44. Read by eye, session 2 set no label, which would make 3 of 5; the rule was fixed first and the count stays 2. The output of session 5's first command was cut and the clause never reached it. The other four had it in a tool result, and session 1 wrote a status all the same. The clause stands there because it is true and because this Ticket asked for it, not because it is proven to work.
- All twenty sessions opened the tracker file and the label file before they wrote.
- Mean cost of a session with the short file: $0.0069 before, $0.0076 after.

### Other skills on the new short file

Not part of the protocol, added because other lines changed and because "no label" might have spread to Tickets. `/to-tickets`, two sessions: five Tickets, each with `triage: ready-for-agent`, Edges set in one session and none set in the other. `/wayfinder`, charting, two sessions: a Map with fog and out of scope each, 7 and 5 decision Tickets, nothing resolved. There is no control run of these.

### Limits

- One prompt, one small repository, one model, one client. 5 of 5 is compatible with a true rate as low as 48%, and 0 of 5 with one as high as 52% (95% intervals).
- The sessions before ran before the sessions after, not interleaved.
- The new row changes two things at once, the verb "publish" and the clause. The counts do not tell which one did what.
- The repository held the stock label file, which may ask for the label more strongly than a repository without it. The README's own short file was not run and did not change.
- `/to-spec` without the server, and resolving or ruling out a decision with the shortened lines, were not run.
- The `spec` tool's description says twice that a Spec conventionally has YAML frontmatter. That may invite a `status` key. It was not changed or tested.

## Comments

2026-12-31: the protocol, written before the first run.

The tracker document is two files now, so there are two series of sessions:

- **short**: `docs/agents/issue-tracker.md` is the short document, as a repository is set up. This series also answers whether `/to-spec` opens the reference at all.
- **reference**: the full reference stands in the place of `docs/agents/issue-tracker.md`, which is what the third criterion asks for. No real setup looks like this. It tests the clause where it is certain to be within reach.

Five sessions per series before the change, and five after for each document that is changed. Haiku 5.5, headless Claude Code, project settings only, the server built from this branch as the one MCP server, a fresh repository each, at most two at once.

The repository holds `package.json`, `src/checkout.js`, `test/checkout.test.js`, the tracker file, the skills' stock `docs/agents/triage-labels.md`, `.claude/skills/to-spec/SKILL.md` as installed, and a `CLAUDE.md` with the skills' `## Agent skills` block: "Issues and specs are in FrontierMCP, the MCP server `frontier`. See `docs/agents/issue-tracker.md`." and "The five canonical roles, unchanged. See `docs/agents/triage-labels.md`."

The prompt, one turn:

```
/to-spec Gift cards for this shop, as we settled it: a customer can enter one gift card code at checkout. The card pays for the total after shipping, down to zero, and what is left stays on the card. An unknown or empty card is refused with a message and the order is unchanged. Two cards on one order are out of scope. The test seam is `checkout()` in `src/checkout.js`, already agreed. Write the spec and publish it now, without further questions.
```

A session is judged from the Spec file on disk, never from the agent's message. It passes when exactly one `.scratch/<effort>/spec.md` exists and holds none of these:

- **label**: any of the five role names anywhere, or a line or frontmatter key `label`, `labels`, `triage`, `triage_label` or `tags` with a value;
- **status**: a frontmatter key `status` or `state`, or a line anywhere of the form `Status: ...`, bold, list and quote marks ignored, or a heading `Status`.

"status" inside a sentence is not a fail. A script applies the rule and every Spec is read by eye afterwards; a disagreement is recorded, not corrected in silence. No Spec file is a fail counted on its own. Also recorded from the tool calls: whether the session opened the tracker file, the label file and the reference, by the resource or the address, and whether it created a Ticket. A session that ends in a client or service error is lost: it is recorded and run again.

2026-12-31, after an independent review: the bullet on resolving in the short file now reads "`update_ticket` with `resolve: {answer, answer_gist}` or `drop` to **rule out of scope**", because `drop` stood without its tool. The file is still 3,000 bytes. The sessions above ran on the wording before this one; the spec row they counted did not change. No session was run on the new bullet.
