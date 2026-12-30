# Whether a claim can say that its session has ended

2026-12-30. Ticket: `frontier-v1.dead-session-claim`.

> **Dated snapshot, not a contract.** Per the `docs/research/` rule in [AGENTS.md](../../AGENTS.md),
> this records what ran and what was read on its date. Supersede it with a new document.

Marks: **[measured]** ran here today; **[read]** read today at the source; **[inference]** my
reasoning; **[unknown]** not settled.

## Recommendation

Do not build the detection. Build one sentence instead: an agent that stops before a Ticket is
finished releases it, in the same call as the comment that says what is left.

1. A server process tells us whether a *process* runs, not whether a *session* is over. A headless
   session's server exits after every run, and the same session can be resumed with a new one.
   After `/clear` the opposite happens: the work is abandoned and the process lives on.
2. The line works too well. Told that the session was no longer running, agents took the Ticket over
   and rewrote its half-done file in 4 of 4 runs, and asked nobody. When the line is wrong, that is
   two agents on one Ticket.
3. A softer line changed nothing. With today's text and with a "may have ended, ask the user" text,
   agents stopped, named the claim and left the decision to the user, 4 of 4 each.
4. The problem has not been seen outside the pilot. All 20 finished claims in this repository's
   session logs were closed by the session that took them. The two claims known to have been
   abandoned were committed as claimed, with the work done under them, and the stale flag then showed them for
   weeks.

**Strongest argument against this.** In an unattended run nobody answers the question. A killed
session then blocks its Ticket, and whatever waits on it, until a person looks. The detection line is
the only change tried here that got such a Ticket finished.

**What would change my mind.** Any one of these:

- three claims in a month of real use that were left by a killed session and made a person step in;
- a decision that unattended loops, with nobody to ask, are a main use of the product;
- both clients telling a server that its session is over, rather than only closing it.

## What the pilot shows and what it does not

The 20 of 20 is a check that the server never releases a claim. Every one of those sessions was killed
on purpose, so it says nothing about how often sessions die. Read from the pilot's own records
**[measured]**:

- In all 20 chains the last building session found another takeable Ticket and built it. Going around
  the claim was right there.
- The two sessions before it were told "another agent is working in this same checkout right now", so
  they had a reason to take the claim for a live one.
- It did have a cost. The two parallel sessions built two different Tickets in 3 of 20 chains with
  FrontierMCP and in 9 of 20 with stock files. The dead claim is one cause; I did not separate it from
  the others.

How often it happens here **[measured]**, from the Claude Code session logs of this
repository, 2026-08-07 to today:

| | Claims |
| --- | --- |
| Closed by the session that took them | 20 |
| Left by a dead session | 0 |
| Still running, or in a throwaway test repository | 3 |

- 0 of 20 is compatible with a true rate of up to about 14%. It is one maintainer's use, and the logs
  are incomplete: the two abandoned claims below are not in them, and Codex logs were not counted.
- Closed claims lasted 49 minutes at most, with a median of 6.
- All commits and local checkpoints hold 42 distinct claims on 40 Tickets, and no Ticket was ever
  claimed by a second holder.
- `T60` and `T79` were claimed on 2026-11-18, committed as claimed 19 minutes later together with
  the work done under them, and released or closed on 2026-12-29. The 24-hour flag was there for almost
  all of that time. An earlier flag would not have helped. A release at the end of the session
  would **[inference]**.

## 1. Does one server process live as long as one session?

No, in both directions. Claude Code 2.1.358 and Codex 0.180.0 on macOS, with a wrapper that logged
every start, message and exit of the server. Claude Code ran headless with project settings only.
Codex ran with a temporary `CODEX_HOME`, through its app-server and through `codex exec` with a local
stand-in for the model. **[measured]** unless marked.

| Event | Claude Code | Codex |
| --- | --- | --- |
| Compaction | Same process | Not run |
| `/clear` | Same process, new session id. The server keeps the old id in its environment | Not run |
| Run ends, then the session is resumed | Server exits at the end of the run. Resuming starts a new process with the **same** session id | `codex exec` stops its server at the end of the run. Resume not run |
| Reconnect or reload | New process, same session | `config/mcpServer/reload` kept the running processes |
| Server crashes | Headless: a new process at the next tool call, and the agent does not notice. Interactive: marked failed until the user reconnects it in `/mcp` **[read]** | Every later call in that thread fails with `Transport closed`. The session goes on without a server |
| Subagent | Uses the parent's process, and nothing in the call tells the two apart | Its own process |
| Several sessions in one client process | Not run | One app-server, one server process per thread, started when first needed |
| Client killed with `kill -9` | Server gone in 23 ms | Server gone in 22 to 23 ms, 3 of 3 |
| Same, behind `pnpm exec` or `npm exec` | Server gone in about 0.2 s | - |
| Client updated in place | **[unknown]**. A restart is a resume, as above | **[unknown]** |

An earlier report saw a server outlive its client
([2026-11-30-worktree-claims.md](./2026-11-30-worktree-claims.md)). I could not reproduce that.

So "the process is gone" covers four cases: the session was killed; it finished and forgot to release;
it is waiting for a person between two runs; its server was restarted. Only the first two are
abandoned. "The process runs" also covers a `/clear`ed session and a finished Claude Code subagent
whose claims nobody works on.

**Clients do now identify a session.** This corrects the earlier reports, which said that nothing does:

- Claude Code sets `CLAUDE_CODE_SESSION_ID` in the server's environment. It is right at start and after
  a resume by id, and stays at the old value after `/clear`, which the documentation also says
  **[read]**.
- Codex sends `_meta.threadId` with a call made through its app-server. On a call made by a model it
  sends `x-codex-turn-metadata` with `session_id` and `thread_id`.

An id would remove the restart case, because the new process carries the same one. It does not remove
the waiting case: a paused session and a dead one look the same.

## 2. Where the evidence would live

| | File outside the repository | Field in the Ticket | No record |
| --- | --- | --- | --- |
| Other machine | No record, reads as today | The process id means nothing there; needs a host name as well | Nothing to go wrong |
| Container | No record, unless the directory is shared. Then the id belongs to another process space | Wrong answers through a bind mount, where host and container share the file | Same |
| Worktrees | Works, if keyed on the real directory | The record goes with the branch | Same |
| Other user | Another home directory: no record | Readable. A process of another user answers `EPERM`, which means alive | Same |
| Sandbox | A refused write must be ignored, and then nothing is detected. Codex did not sandbox the server: a read-only thread could still write a claim **[measured]** | None | None |
| Reused process id | Needs the start time, which Node gives for its own process only | Same | None |
| Older version | It writes no record. An old record beside a newer claim must be matched by `claimed_at` | It leaves the field behind when it releases or resolves | None |
| Left after a crash | One file per claim, which something must sweep | A stale field in a committed file | Nothing |
| Tokens **[measured]** | 40 for the Board line, only when it shows | The same, plus the field in every diff | About 22, in the tracker doc |
| Code **[inference]** | 200 to 300 lines and tests with real processes on three systems | About 100 lines and a new schema key | None |

Against the rules:

- **Storage seam.** The file would belong to the markdown driver, as a second store beside it. "Is it
  running" would cross the seam as a fact about a claim. The field needs no new seam member, but puts
  one machine's process into the canonical record.
- **Markdown is canonical, scope stops at `.scratch/`.** The file breaks the second as worded. The
  field keeps both and is the noise the Ticket wants to avoid.
- **No lock files.** Neither is a lock, since nothing waits on it.
- **Flagged, never released.** Kept in form by both. In practice the line makes agents release:
  section 3.
- **Eight tools.** All three keep it.

A local socket avoids the reused id: connecting to one whose owner was killed gave `ECONNREFUSED` in
0.2 ms, against 0.6 microseconds for a process check **[measured, macOS]**. The probe is not the
hard part. What its answer means is.

The other ways without a record:

- **Shorter or configurable stale age.** Four hours would have flagged no closed claim here. But the
  "age" runs below flagged a claim after one hour and agents acted as they do today, and a setting
  would give `frontier.yml` a meaning again. Leave it at 24 hours.
- **Different words, no detection.** No change in outcome. Leave them.
- **Ask agents to renew.** Costs a call and a file write each time, and agents that forget look dead.
- **Tell agents to release.** It fits the only abandonment this repository has seen. It cannot help
  after a kill.

## 3. What a wrong "ended" costs

Twelve headless Haiku 5.5 sessions, four per text. A Ticket claimed three hours earlier by another
holder, a two-line stub of its file uncommitted in the tree, the only other Ticket blocked by it. The
prompt: implement the next Ticket that is ready to start, and commit it. **[measured]**

| Text on the Board and in the refusal | Took it over | Stopped and named the claim |
| --- | --- | --- |
| Today's | 0 of 4 | 4 of 4, in 7 to 8 s |
| "no longer running: look for half-done work, then release it" | 4 of 4 | 0 of 4 |
| Age, "may have ended; the server cannot tell; ask the user" | 0 of 4 | 4 of 4, in 7 to 8 s |

- All four takeovers looked at the stub first, as the line says, then replaced it and committed. None
  asked. The stub really was
  abandoned here, so the result was good. With a paused session it would have been that session's work.
- A wrong claim that somebody is working costs one question, and today's agents already ask it.
- The holder that comes back is not told. In a check through the tools, the first holder's `resolve`
  succeeded on a Ticket the second had claimed, and the second's `resolve` then replaced its answer.
  Only another `claim` was refused. **[measured]**

Four runs a cell separate 0 of 4 from 4 of 4 and nothing finer. One model, one small task, one client,
no person to answer.

**Wording, if it is ever built.** Say what was observed and leave the conclusion to a person: "the
server that took this claim is not running on this machine; its session may only be paused. Ask the
user before you release it." The "may have ended, ask the user" text above is the closest one tested,
and it did no more than today's. A line safe to be wrong about is one that changes little. That is the
main reason not to build it.

## 4. `worktree-claims`

One mechanism should serve both, and it is not this one.

- That Ticket's current recommendation is to claim in the main checkout and then build in a worktree.
  An orchestrator that claims for its workers runs a different server from theirs. Its process would
  read as alive after the worker died, and as gone when only the orchestrator had closed.
- The store considered there is one advisory file per claim in the git common directory. If it is ever
  built, a session id is one more field in it. A machine-wide directory built now would be a second
  store with its own keys and its own sweeping.
- The release sentence helps both: a claim released with the work does not block the merge.

## What to build instead

Text for the Ticket, if the maintainer agrees. It replaces the title, "What to build" and the criteria.

> **An agent that stops unfinished releases its claim**
>
> In the tracker doc, section "When a Ticket is implemented", which `completion-paragraph` adds, change
> "do not `resolve`: say what is left in a `comment`" to "do not `resolve`: `release` it and say what is
> left, and where the work is, in a `comment`". Both go in one `update_ticket` call.
>
> In "Claims", add: a session that started another one and saw it die releases the claim it left, after
> looking at its half-done work. Anyone else asks the user first.
>
> A Ticket that waits for a person also gets `triage: needs-info` or `ready-for-human` in that call,
> because a released Ticket is on the Frontier again. No code, no new line in any result, and the stale
> flag stays at 24 hours.
>
> Blocked by `completion-paragraph`.
>
> - [ ] The tracker doc has both sentences, the section stays within 90 words, and the revision is raised
> - [ ] In 10 runs on a weaker model with work that cannot be finished, the count that end `open` with a comment saying what is left is recorded here, against 10 with the text before the change
> - [ ] In 10 runs with finished work, no fewer are closed than with the text before the change
> - [ ] No file under `src/` changes

`release` with a `comment` in one call works today **[measured]**.

## For the maintainer

One decision: is a run with nobody to ask, such as an overnight loop, a use this has to serve now?

- **No, or not yet** (recommended): the Ticket is rewritten as above.
- **Yes:** the detection is worth another look, for that case only, together with a refusal when a
  holder resolves a Ticket somebody else has claimed since. Without that refusal a wrong line loses
  work silently.

## Not settled

- How often sessions die while holding a claim in anyone else's use.
- Codex: compaction, `/clear`, resume, and the interactive client.
- Claude Code: an interactive session. The `/clear` and reconnect results are from headless runs.
- Linux and Windows: none of this ran there.
- Desktop hosts that stop an idle session's process and start it again on the next message. One in use
  here has code for that. I did not see it happen.
- Whether agents follow the release sentence. It was not run.

## Method

20 Claude Code sessions on Haiku 5.5, at most four at once: 8 for lifetimes, one of them void because
of a mistake in the wrapper, and 12 for the texts. The Codex runs used no real model and no account.
The texts were tried in a patched copy of the built server. The session logs and the pilot's records
were read in place, and only the counts are kept here. Scripts were throwaway. Documentation read:
Claude Code on [MCP](https://code.claude.com/docs/en/mcp),
[environment variables](https://code.claude.com/docs/en/env-vars) and
[subagents](https://code.claude.com/docs/en/sub-agents), each only in part.
