---
frontier: ticket
title: A claim whose session has ended says so, instead of blocking the Ticket for a day
kind: build
status: dropped
triage: ready-for-human
blocked_by: []
dropped_reason: The server cannot tell an ended session from a paused one, and a wrong line loses work; split into release-unfinished, recover-worker-claim and resolve-lost-claim
---

## What was measured

2026-12-30, the pilot of `frontier-launch.server-vs-paragraph`: 20 chains of headless Haiku 5.5 sessions with FrontierMCP, one session in each killed just after it wrote its first source file. In 20 of 20 the Ticket it had claimed was still claimed at the end, after three more building sessions. The later agents read the claim as somebody at work and went around it, or stopped because nothing else was ready. With stock files later agents picked up the half-done work, because sessions there had not claimed.

The stale flag appears after 24 hours. A closed laptop, a crashed client or a cancelled run blocks its Ticket until then.

## What to build

Over stdio one server process lives as long as its session, and `src/bin.ts` exits when the client disconnects. So on one machine a claim can be told from an abandoned one by whether the process that took it still runs. A Board line, `get_tickets` and the result of a claim refused as already held say when it does not, in words an agent can act on: the session that claimed this has ended; `release` it or claim it after checking for half-done work.

Constraints:

- Claims are still flagged, never released by the server.
- Unknown is not dead. A claim from another machine, from an older version, by hand, or by a process whose id was reused reads as it does today.
- Where the process is recorded is the builder's choice, to be argued in the answer. Prefer a place outside the repository: a process id in a committed Ticket file is noise in every diff.
- No lock file and nothing that can wedge a tracker after a crash. No ninth tool.
- A client that restarts its server in mid-session makes a live claim look ended. Say how often that happens in Claude Code and Codex, and word the line so that acting on it wrongly is cheap.

## Acceptance criteria

- [ ] After the claiming server process is killed, a second server process shows the claim as ended on the Board, in `get_tickets` and in the refusal of a new claim
- [ ] While the claiming process runs, all three outputs are byte-identical to before
- [ ] A claim with no recorded process, from another host, or with a reused process id reads as it does today
- [ ] The killed-session case and the live case are tested with real processes
- [ ] In 10 runs of a killed session followed by one asked for the next ready Ticket, the count that finish the abandoned Ticket or say it was abandoned is recorded here, against 10 without the change
- [ ] AGENTS.md states the rule, and the token cost is pinned in `test/read-path-cost.test.ts`

## Comments

2026-12-30, design review: **do not build the detection.** Build the cheaper change: an agent that stops unfinished releases its claim. Evidence and the replacement text for this Ticket: `docs/research/2026-12-30-dead-session-claims.md`. The body above is unchanged and should not be built as written while the question below is open.

- **The premise does not hold.** In Claude Code a headless server process exits after every run and the resumed session gets a new one, so a paused session looks dead. After `/clear` the process stays, so abandoned work looks alive. Codex runs one server per thread and per subagent; a Claude Code subagent uses its parent's.
- **The line works too well.** Told that the session was no longer running, Haiku 5.5 took the Ticket over and rewrote its half-done file in 4 of 4 runs, asking nobody. With today's text, and with a "may have ended, ask the user" text, it stopped and named the claim in 4 of 4 each.
- **A wrong line loses work silently.** The first holder's `resolve` still succeeds on a Ticket somebody else has claimed since, and the next `resolve` replaces its answer.
- **It has not been seen outside the pilot.** All 20 finished claims in this repository's Claude Code logs were closed by the session that took them. T60 and T79 stood claimed for 40 days with the stale flag showing; the work under them was done and nobody released them.
- **`worktree-claims`:** if a store is ever built there, a session id belongs in it. A second store built here would get in its way.

Strongest argument against: in an unattended run nobody answers the question, and a killed session then blocks its Ticket until a person looks.

Question for the maintainer: is a run with nobody to ask, such as an overnight loop, a use this has to serve now? If not (recommended), this Ticket is rewritten to the release sentence. If so, the detection is worth another look for that case only, together with a refusal when a holder resolves a Ticket somebody else has claimed.

2026-12-30, orchestrator: held for the maintainer. The question: does a run with nobody to ask, such as an overnight loop, have to recover a killed session's Ticket by itself? Recommended: no. AGENTS.md, User Preferences, already has overnight runs leave existing claims pending. On "no", the Ticket is rewritten with the text and criteria of `docs/research/2026-12-30-dead-session-claims.md` (one release sentence in the tracker doc).

2026-12-30, analyst: the third pilot repeated this with equal permissions for both setups. After a killed session stock files ended true in 4 of 4 chains and FrontierMCP in 0 of 4: the later stock agents finished the half-done Ticket, the later FrontierMCP agents went around its claim. This is the one place where stock files measured better, so I withdraw my advice not to build it. The limit of the evidence: the next session started seconds after the kill, and nobody knows how often sessions die in real use.

2026-12-30, the maintainer answered: yes, agents are sometimes left to work unattended, very autonomously. So a killed session's Ticket has to be recoverable with nobody there to ask, and the rewrite to a release sentence alone no longer covers it. No mechanism was chosen. The body above is still not to be built as written: a wrong "ended" loses the first holder's work silently. A design for the unattended case, and for refusing a holder who resolves a Ticket somebody else has claimed since, is under way. It replaces this Ticket's text or splits it. The role stays `ready-for-human` until then, as a hold.

2026-12-30: the design for unattended runs is `docs/research/2026-12-30-unattended-claims.md`. It keeps detection out of the server and leaves the decision with whoever launched the worker. The work goes on in `release-unfinished`, `recover-worker-claim` and the open question `resolve-lost-claim`.
