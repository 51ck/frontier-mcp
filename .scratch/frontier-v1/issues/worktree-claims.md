---
frontier: ticket
title: How FrontierMCP sees claims made in other worktrees of one repository
kind: decision
type: grilling
status: open
triage: ready-for-human
blocked_by: []
---

## Context

The `ticket-names` Map lists "Claims visible across worktrees and a session-start digest" as agreed
next steps, decided and built outside that Effort; no Ticket existed for it. Research:
`docs/research/2026-11-30-worktree-claims.md` (research thread, 2026-11-30), handed to the
orchestrator on the maintainer's relayed instruction. This Ticket decides; nothing is built here.

## What the research observed

- Two worktrees can both claim one Ticket and neither is told. Reproduced through
  `frontier-mcp@4.0.0` in a disposable repository with `root` set to each worktree: both returned
  `updated`, the main checkout's Board still showed the Ticket takeable, and the collision surfaced
  only as a merge conflict after both had worked. The repository's own rule, one worktree per
  Ticket with `root` set to it, produces exactly this.
- Git refs under `refs/frontier/claims/` do give race-safe compare-and-set across worktrees: 20
  rounds of 50 concurrent creates and 30 concurrent takeovers each had exactly one winner. The
  costs: a `git` spawn per operation (16 to 29ms median, up to seconds on a throttled core); a
  crash-left `.lock` wedges a ref until a human removes it; ref-name encoding problems (spaces,
  case collisions on APFS, directory/file conflicts); exposure through `push --mirror` and
  `bundle --all`; a second source of claim state beside Markdown.
- MCP on stdio carries no session identity, so a lease or owner field would look authoritative
  without being so.
- Each worktree's `.scratch/` already records its claims. A throwaway prototype read
  `<git common dir>/worktrees/*/gitdir` and one Ticket file per worktree with no `git` binary, in
  about 2ms across this repository's 9 worktrees.

## Research recommendation

Report sibling-worktree state derived from their files: no new state, no lease, no TTL, no `git`
spawn. Defer any lease store until double-starts are observed despite visibility. This is detection,
not exclusion, and covers linked worktrees only, never independent clones or other machines.

## Decisions

- D1. Approach: derived sibling visibility (recommended), a lease store (a git-common-dir sidecar
  reusing the ADR 0004 guard, or refs), or nothing.
- D2. Does a Ticket claimed in a sibling worktree stay on the Frontier, annotated (recommended: the
  Frontier stays computed from this checkout), or leave it, which fails closed but lets an
  abandoned worktree hide a Ticket?
- D3. Does a claim that finds a sibling claim warn (recommended, since the sibling may be dead) or
  refuse?
- D4. Reading `.git` and sibling worktrees widens two Local Contracts, "Only known locations are
  inspected" and "Scope stops at `.scratch/`", and `src/workspace.ts` is today the only module
  above the driver that reads a served repository. It needs ADR 0010.
- D5. Read worktree metadata from files (recommended) or spawn `git worktree list --porcelain`?
- D6. A lease store is deferred, and refs are ruled out unless remote sync becomes a goal.

## Non-goals

Mutual exclusion across worktrees. Independent clones or machines. Pushing or fetching claim state.
Agent or session identity. Auto-release or takeover. Any guarantee about Markdown or code in
another worktree. A ninth tool.

## Acceptance criteria

- [ ] D1 to D6 are answered on this Ticket, with the research document linked as evidence
- [ ] ADR 0010 is written if D1 is derived visibility

## Comments

2026-11-30, orchestrator, recording maintainer feedback relayed to the orchestrator thread.

**Derived sibling visibility (the research's recommended D1) is not approved and is not to be implemented yet.** Two objections:

1. **Isolation and the known-location boundary.** Reading sibling worktrees' Ticket files breaks worktree isolation and FrontierMCP's rule that only known locations are inspected.
2. **Cost and scaling.** Board and query costs can grow substantially with the number of worktrees and Tickets. The roughly 2ms figure measured one Ticket in each of nine worktrees; it does not establish scaling for a real Board query.

The research document is kept as written. `sibling-claims` stays blocked by this Ticket and is not to be triaged for build while this stands.

**Next step, delegated:** a focused comparison of opt-in coordination approaches that do not read sibling working files: custom refs with explicitly advisory semantics and a bounded namespace; a small shared metadata store in the git common directory; and no integration. To be judged on end-to-end complexity, stale-claim handling without reliable MCP session identity, cost and scaling on realistic workloads, privacy and Git boundaries, and behavior without Git, distinguishing a per-Ticket lookup from Board-wide enumeration, and without creating an authoritative second tracker.

No implementation and no ADR is authorized. D1 is reopened; D2 to D6 wait on it.

2026-11-30, orchestrator: the focused comparison is delivered as `docs/research/2026-11-30-claim-coordination-stores.md` (Opus researcher; uncommitted). It supersedes the first report's recommendation without editing it. Findings as reported; not independently reviewed, and the orchestrator has not checked the document against this summary. Nothing is approved or built.

Compared: A, advisory git refs in a bounded namespace; B, small plain files in the git common directory; C, no integration. None reads a sibling worktree's working files. Setup: git 2.54.0, Node 24.15.0, M4 Pro; macOS only.

**Recommendation:** C now, together with `reclaim-says-held`. Build B only if a double start is seen despite C. Rule A out unless claim state must leave the machine.

C is a convention, not code: claim in the main checkout before creating the worktree, then release it in the same step as the merge (or commit the claim). Every session claiming there is covered by ADR 0004's compare-and-set, which neither store can match without becoming an authoritative second tracker. An uncommitted claim in the main checkout makes `git merge` refuse the worktree's branch until released (verified by simulation with hand-edited frontmatter, not the live server). No double start shows in this repository's history, which bounds the problem only from below.

**Measured cost, fast cores, wall median:**

| | A, refs | B, common-dir files |
|---|---|---|
| Per-Ticket lookup | 7.0 to 8.7ms (24 with 1000 loose refs) | 0.10 to 0.18ms |
| Board, 10 records | 7.2 to 7.4ms plus an 8.6ms liveness spawn | 0.40ms plus 0.3 |
| Board, 1000 records | 30 to 47ms | 2.45ms plus 1.2 |
| Claim write | 14 to 17ms | 0.36 to 0.39ms |

Efficiency cores, CPU time: A 28 to 44ms per lookup and 107 to 152ms for a Board at 1000 records; B 0.48ms and 9.1ms. Beside the budget of a 12.94ms re-scan and a 0.01ms warm Board read, A at 10 records costs about a re-scan on every Board and B about a twentieth of one. Off, both cost nothing (inferred; nothing is built). Slow-core wall times were unusable under load from other sessions, and only the grid's corners were run there.

**Concurrency and crashes:** 25 rounds of 20 processes each had exactly one winner for B's hard-link create and for A on both ref backends. A `kill -9` at each step of B leaves at most the record and an orphan staged file; nothing wedges. For A, a stale `tables.list.lock` under reftable makes the user's own `git commit` fail.

**Stale claims without session identity:** records keyed on the worktree, a fact on disk. Available facts: whether `<common>/worktrees/<id>` exists, and the record's own timestamp. Never inferred: that an agent is dead, that a `by` names one session, that age or a merged branch means abandonment. Cleared only by the recording worktree's own release, resolve or drop, by the next claim when the recorded worktree's admin directory is gone, or by a human. A spawn-free ref reader found 0 of 1000 records after `gc`, with packed refs and under reftable.

**Contract cost:** C touches only the orchestration rule that every call passes the worktree as `root`, and the tracker doc. A and B both widen "Only known locations are inspected" to `.git`, the worktree's `commondir`, `<common>/worktrees/` and `<common>/frontier/`, end "Scope stops at `.scratch/`" as worded, give `frontier.yml` a meaning again, and add two members to the seam; A also brings `child_process` and git's lock files. About 300 to 350 lines for B, 400 for A (estimated).

**Risks:** C misses a session that skips the main checkout, and a worktree created before a committed claim. B detects, never prevents; a worktree removed with `rm -rf` and not pruned looks live. A leaves the machine through `push --mirror`, `clone --mirror` and `bundle --all`.

**Not measured:** Linux, Windows, exact slow-core wall times, where historical claims were made.

**Open for the maintainer** (researcher's recommendation in brackets):
1. May claiming be the one exception to "every FrontierMCP call passes the worktree as `root`"? [yes] Note this amends the Worktree-per-Ticket rule adopted in AGENTS.md today, including "code and tracker changes land in the same commit".
2. Under C, is the claim committed on `master` or released at merge time? [released with the merge]
3. Does `reclaim-says-held` ship first, on its own? [yes]
4. If B is ever built, may the server read `.git` and write under the git common directory? [only then, by ADR]
5. If B is built, is a `frontier.yml` key the switch? [yes]
6. May a claim replace a record whose worktree is gone? [yes]
7. Is A ruled out unless claim state must leave the machine? [yes]
