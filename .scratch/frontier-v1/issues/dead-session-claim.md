---
frontier: ticket
title: A claim whose session has ended says so, instead of blocking the Ticket for a day
kind: build
status: open
triage: ready-for-agent
blocked_by: []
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
