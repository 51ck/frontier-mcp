# Claims across linked worktrees — research

2026-11-30. Ticket: `frontier-v1.worktree-claims`, filed from this report. It follows up the
`ticket-names` Map's Out of scope line "Claims visible across worktrees and a session-start digest:
agreed as the next two steps, decided and built outside this Effort".

Research only. Experiments ran in disposable repositories under the session scratchpad, on git 2.54.0
(Apple Git-157), macOS, against `frontier-mcp@4.0.0` as the live MCP server. No real ref, tracker
file or project file was changed.

## Summary

- **Today, two worktrees can both claim one Ticket and neither is told.** Reproduced through the
  live server. The main checkout's Board still lists the Ticket as takeable, and the collision
  first shows as a merge conflict, after both sessions have done the work.
- **The same happens inside one checkout when two sessions pass the same `by`.** `claimEdit`
  treats a matching holder as a re-claim, and the history is full of generic holders: `codex-ship`
  800 times and `claude` 450.
- **Git refs do give race-safe compare-and-set across worktrees.** Verified by experiment. They
  also add a second source of claim state beside Markdown, plus a git spawn per operation, a stale
  `.lock` that wedges a ref until a human deletes it, ref-name encoding problems, and exposure to
  `push --mirror` and `bundle --all`.
- **A cheaper option exists, and it adds no state.** Each worktree's `.scratch/` already records
  its claims, so Frontier can read sibling worktrees' copies of a Ticket and report what they say.
  A prototype needs no git binary and takes ~2ms across this repo's 9 worktrees. It detects
  collisions but does not prevent them.
- **Recommendation:** build derived sibling visibility and an honest re-claim result. Defer any
  lease store, ref-based or sidecar, until visibility is shown to be insufficient.

## Findings

Observed means run here; doc means read in the official Git man pages shipped with 2.54; inferred
means reasoned and not tested.

### Current Frontier semantics

1. A claim is `status: claimed` + `claimed_by` + `claimed_at` in the Ticket's frontmatter, in the
   checkout named by `root`. It is compare-and-set within one checkout: ADR 0004's guard plus the
   revision check (code, `src/tools/update-ticket.ts:332`, `src/server.ts`).
2. `claimEdit` refuses only a *different* `claimed_by`. Claiming again with the same `by` succeeds,
   refreshes `claimed_at`, and returns exactly what a fresh claim returns. Observed: two
   `claim {by: "claude"}` calls on one Ticket both returned `eff.other updated`.
3. `by` is free text the caller asserts. The holder values in history are generic: `codex-ship`
   800, `claude` 450, `claude-orchestrator-wave-N` ~100 (`git grep` over 400 commits). Observed.
4. Staleness is display only: a Board warning after 24h (`STALE_AFTER_HOURS`,
   `src/tools/get-board.ts:102`). It never auto-releases, by design. `release` is open to any
   caller, with no ownership check.
5. The repo's own orchestration rule is one worktree per Ticket, with every Frontier call passing
   that worktree as `root`. A worktree is its own workspace (T10), so a claim lands in that
   worktree's `.scratch/`, uncommitted, and no other worktree or the main checkout can see it.
6. Observed end to end: `shared` claimed in `wtA` by agent-A, then in `wtB` by agent-B, and both
   calls succeeded. The main checkout's Board read `> shared  Shared work  build/open`. Merging
   `a` and `b` stopped with `CONFLICT (content)` in `shared.md`.

### Git semantics (hypothesis: claims as refs under `refs/frontier/claims/`)

| # | Result | Source |
| --- | --- | --- |
| G1 | A ref under `refs/` created in worktree A is visible in worktree B and in main; `refs/worktree/*` is not. | observed; doc (git-worktree REFS: "all refs starting with refs/ are shared … except refs/bisect, refs/worktree and refs/rewritten") |
| G2 | `update-ref <ref> <new> ""` creates only if absent: a second create fails `reference already exists`. | observed; doc (empty/zero old value) |
| G3 | `update-ref <ref> <new> <old>` renews only from the expected value, and `update-ref -d <ref> <old>` deletes only the expected value. A stale `old` fails with `is at X but expected Y`. | observed |
| G4 | Race: 20 rounds of 50 concurrent creates split across two worktrees gave exactly one winner every round, and the ref held the winner's blob. 30 concurrent CAS takeovers from one observed value gave one winner. No `.lock` was left behind. | observed |
| G5 | A `<ref>.lock` left by a crash wedges that ref: every update and delete fails `File exists … lock file may be stale` until someone removes it by hand. Other refs are unaffected. A stale `packed-refs.lock` blocks deleting any packed ref. Under the reftable backend, a stale `tables.list.lock` blocks every ref, commits included. | observed |
| G6 | Ref names: `my effort.cache`, `a..b`, `x.lock`, `a:b` and `ends.` are invalid, and Effort slugs may contain spaces. On APFS (files backend), `T10` and `t10` collide. `claims/fx` and `claims/fx/y` conflict (D/F). Names need a flat, case-folded encoding. | observed |
| G7 | Exposure: default push, `push --all`, `push --tags`, a plain clone and a plain fetch carry no `refs/frontier/*`. `push --mirror`, `clone --mirror` and `bundle create --all` carry all of them. | observed |
| G8 | Cleanup: superseded claim blobs are pruned by `gc --prune=now`, and fresh unreachable blobs survive the default two-week grace. No reflog is written for `refs/frontier/*` unless `core.logAllRefUpdates=always`. Every renewal writes a new loose object, which counts toward `gc.auto`. | observed; doc (core.logAllRefUpdates, gc.pruneExpire) |
| G9 | Cost: a claim (`hash-object -w` + `update-ref`) took a 16–29ms median at default QoS and 0.47–0.95s median, multi-second p95, under `taskpolicy -c background`. A bare `git rev-parse` spawn took 12ms / 503ms. An `O_EXCL` sidecar create took 0.1ms / 0.4ms. The machine was loaded by concurrent sessions, so treat these as order-of-magnitude figures. | observed |
| G10 | Prior art in this repo: T3 keeps 337 refs under `refs/t3/` and Codex 2 under `refs/codex/`. Custom namespaces are common, invisible to normal workflow, and accumulate. Backlog.md BACK-760.1 proposes reserving ids in a ref shared by every worktree (cited in `docs/research/2026-11-15-ticket-id-sigil.md`). | observed |

### Reading sibling worktrees without git

- Worktree discovery from files alone: from `<root>/.git`, follow the file's `gitdir:`, then
  `commondir`, then `<common>/worktrees/*/gitdir` and `HEAD`. This handles absolute paths and the
  relative ones written by `git worktree add --relative-paths` (observed on 2.54). A removed
  worktree's `gitdir` points nowhere, which is what `git worktree list --porcelain` reports as
  `prunable` (observed).
- A throwaway prototype reads one Ticket's `status` / `claimed_by` and the file mtime in every
  worktree. It took 1.9ms over 5 worktrees in the demo and 2.2ms (7.3ms cold) over this repo's 9.
  Observed.
- No Ticket file is written, and nothing is created or left behind to clean up. Removing a
  worktree removes its claim from view.

### Can a claim be attributed to an agent or session?

- On stdio, MCP has no session id; `sessionId` exists only on HTTP transports. The SDK exposes
  `getClientVersion()`, the client's self-declared name and version, which is identical for every
  session of one client. Observed in the `@modelcontextprotocol/server` typings.
- Observed process tree: one `frontier-mcp` process per top-level client session. The Orchestrator
  thread and this thread each have their own. A server from 2026-11-25 is still running for
  another project with its pnpm parent reparented to init, so a live process does not prove a
  live agent.
- Inferred, not tested: in-process subagents (Claude Code `Agent`) share their parent's server
  process. A process identity would then credit a subagent's claim to the parent.
- Conclusion: nothing on the wire identifies an agent. A design should report only what is true
  on disk: the holder string as written, which worktree and branch the file sits in, and when the
  file was last written. A "session" or "owner" field would only look authoritative.

## Alternatives

| | Do nothing | Derived sibling visibility | Sidecar lease in git-common-dir | Refs `refs/frontier/claims/*` |
| --- | --- | --- | --- | --- |
| New state | none | none | yes; diverges from Markdown | yes; diverges from Markdown |
| Detects a double claim | at merge | at claim and on the Board | at claim | at claim |
| Prevents one | no | no (write-then-check: at least one of two racing claimers sees the other) | yes, `O_EXCL` + ADR 0004 guard | yes, `update-ref` CAS |
| Needs git binary | no | no | no | yes, a spawn per op |
| Crash leftovers | none | none | record (intended) + guard swept by ADR 0004 | record + possible `.lock` wedge (G5) |
| Push/clone exposure | none | none | none (lives in `.git`) | `--mirror`, `bundle --all` (G7) |
| Name encoding | n/a | none (same relative path) | filename; case folds on APFS | ref-format rules + case + D/F (G6) |
| Reconciliation with Markdown | n/a | n/a: reads Markdown | needed: release, resolve, hand edit, worktree removal | needed: same |
| Contract change | none | driver inspects `.git` and sibling worktrees: an ADR | as left + new state | as left + new state + child_process |

Independent clones and other machines are out of reach for all four. Local refs never synchronize
on their own (G7), and making them do so (`push --force-with-lease` per ref) is a different
product.

## Recommendation

1. **Re-claim says so** (no Git, tiny). A claim whose holder already holds the Ticket returns a
   line distinct from a fresh claim. The tracker doc tells agents to claim with a session-distinct
   `by`, such as the worktree or branch. This closes the same-name blind spot in every checkout.
2. **Sibling claims are reported** (no new state). For a Ticket that is open or takeable here, the
   markdown driver reads the same relative path in every linked worktree of the repository. A
   Board line, the `get_tickets` header, and a claim result then say "claimed in worktree X
   (branch b) by Y, file last written Δ ago", or "resolved/dropped in worktree X, unmerged". A
   missing worktree is reported once as prunable. A claim writes first and checks second, so of
   two racing claimers at least one is told. No git binary, no lease, no TTL, no takeover
   protocol: to take a Ticket over, release it in that worktree (`root: <sibling>`, `release`)
   once its owner is known to be gone, or remove the worktree.
3. **Defer any lease store.** File one only if (2) is shown to miss real double-starts, which would
   mean claims racing within seconds. If one is built, prefer the git-common-dir sidecar over refs
   in this codebase: it reuses ADR 0004's guard and avoids every cost in G5–G9. Refs win only if
   remote sync becomes a goal.

### Why no lease TTL is proposed

Without session identity there is nothing to renew honestly. Renewing on every tool call would
credit reads by other sessions, and per-call `root` lets one process serve many worktrees. Under (2)
the signals are facts rather than leases: `claimed_at`, the sibling file's mtime (any write to the
Ticket, a comment or tick included), and whether the worktree still exists. The 24h display flag
stays as it is. If a lease is ever built, `lastSeenAt` should come from Frontier's own clock on
attributable writes only, and expiry should stay a stale signal, never deletion. A clock jump
distorts the ages shown and nothing else, because nothing acts on them.

## Failure modes of (2)

- Concurrent claims within milliseconds: both may succeed. Each re-reads its siblings after
  writing, so at least one sees the other. This is detection, not exclusion.
- Abandoned worktree: its claim stays visible until it is released there or the worktree is
  removed. A worktree whose directory is gone is reported prunable and its claim is not shown as
  live.
- A Ticket renamed or created only in a branch: no file at the same path, so nothing is reported.
  This limitation is stated in the doc.
- Sibling on an older base: report only when the sibling's Status differs from this checkout's
  open one. Equal states, and a Ticket closed here, are silent.
- A sibling path that is unreadable or on an unmounted volume: skipped, with one grouped warning
  line, never an error.
- Bare main repository: only the linked worktrees are read. A submodule's `.git` file has no
  `worktrees/`, so nothing is read.
- No `.git`, or not a Git repository: behaviour is byte-identical to today.
- Privacy: absolute worktree paths reach the agent's context, as `root:` lines already do. Nothing
  leaves the machine.
- Cost: the read is fresh on each call, because siblings are not watched. It is bounded to Tickets
  open here, times worktrees. Measure it and pin it.

## Example experience

```
get_board effort=eff   (main checkout)
> shared  Shared work  build/open  claimed in wtB (b) by agent-B, written 2m ago
  login   Login form   build/open  resolved in wtC (c), unmerged

warnings:
  worktree gone, claims not shown: wtGone — git worktree prune
```

```
update_ticket {id: shared, claim: {by: agent-A}, root: …/wtA}
eff.shared updated
status=claimed  claimed_by=agent-A  claimed_at=2026-11-30T18:02:24Z
also claimed in wtB (b) by agent-B since 2026-11-30T18:02:25Z, written 1s ago — another session may be on this work; check before you start
```

```
update_ticket {id: other, claim: {by: claude}}      (already held by claude)
eff.other re-claimed: already held by claude since 2026-11-30T18:02:28Z; claimed_at refreshed
```

All wording is illustrative. Token cost is measured in the build.

## Proposed Tickets

All in `frontier-v1`, beside `claim-blockers`, which already asks "What a re-claim by the same
holder says is decided and stated". Fold Ticket 1 into it if preferred.

### 1. `reclaim-says-held`: a claim by the current holder says it was already held

kind build, triage needs-triage

Problem: finding 2 and 3 above. Two sessions passing the same `by` both get `updated`, and a
generic `by` is the norm in this repo's history.

Done when:
- [ ] A claim whose `by` equals the stored `claimed_by` returns a line distinct from a fresh claim's result, naming the holder and the earlier `claimed_at`
- [ ] Whether a re-claim refreshes `claimed_at` (today it does, and it is the only renewal there is) is decided and stated
- [ ] A fresh claim returns exactly what it returns today
- [ ] The tracker doc tells agents to claim with a session-distinct `by`, gives an example, and its revision is raised
- [ ] The line's token cost is pinned in `test/read-path-cost.test.ts`

### 2. `worktree-claims`: how Frontier sees claims in other worktrees of one repository

kind decision, type grilling, triage ready-for-human

Decisions:
- D1. Approach: derived sibling visibility (recommended), a lease store (sidecar or refs), or nothing.
- D2. Does a Ticket claimed in a sibling stay on the Frontier, annotated (recommended: the glossary's Frontier stays computed from this checkout), or leave it, which is fail-closed but lets an abandoned worktree hide a Ticket?
- D3. Does a claim with a sibling claim warn (recommended, since the sibling may be dead) or refuse?
- D4. Reading `.git` and sibling worktrees widens "Only known locations are inspected" and "Scope stops at `.scratch/`". Needs ADR 0010.
- D5. Read worktree metadata from files (recommended: no git binary, ~2ms) or spawn `git worktree list --porcelain`?
- D6. A lease store is deferred until double-starts are observed despite (2), and refs are ruled out unless remote sync becomes a goal.

Done when:
- [ ] D1–D6 answered on the Ticket, with this report linked as evidence
- [ ] ADR 0010 written if D1 is derived visibility

### 3. `sibling-claims`: Board, get_tickets and claim report a Ticket's state in other worktrees

kind build, triage needs-triage, blocked_by `worktree-claims`

Done when:
- [ ] With linked worktrees, a Ticket open here that is claimed, resolved or dropped in another worktree at the same relative path is reported on its Board line, its `get_tickets` header and a claim result, naming the worktree, branch, holder and how long ago the file was written
- [ ] A claim writes first and checks siblings after, so of two concurrent claimers in two worktrees at least one is told (cross-process test)
- [ ] A worktree whose directory is gone is one grouped prunable warning, and an unreadable sibling is one grouped warning; neither fails a call
- [ ] Absolute and relative (`--relative-paths`) worktree links are both read; a bare main repo and a submodule work
- [ ] No sibling file is written, no file is created, and no git process is spawned
- [ ] Without `.git`, or with no linked worktrees, every result is byte-identical to today
- [ ] The Frontier is computed exactly as D2 decided, and CONTEXT.md agrees
- [ ] Cost is measured on the slow end (`taskpolicy -b`) for 10 worktrees × a 15-Ticket Frontier and pinned, and token cost is pinned in `test/read-path-cost.test.ts`
- [ ] Platform acceptance: worktree paths and filesystem reads are platform-sensitive, so Linux (via the Linux testing script) and Windows (via CI) runs are required
- [ ] The tracker doc and AGENTS.md describe it, state that independent clones are not covered, and the doc revision is raised

## Non-goals

Mutual exclusion across worktrees. Independent clones or machines. Pushing or fetching claim
state. Agent or session identity. Auto-release or auto-takeover. Any guarantee about Markdown
contents or code in another worktree. A ninth tool.
