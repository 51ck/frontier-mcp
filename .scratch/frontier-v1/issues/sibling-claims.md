---
frontier: ticket
title: Board, get_tickets and claim report a Ticket's state in other worktrees
kind: build
status: dropped
triage: needs-triage
blocked_by: [worktree-claims]
dropped_reason: Every criterion describes reading sibling worktrees' files, which the maintainer rejected on isolation and scaling grounds (recorded on worktree-claims, 2026-11-30). A shared store, if one is ever wanted, needs a new Ticket.
---

## Context

The build that follows the decision `worktree-claims`, if it chooses derived sibling visibility.
Evidence and example output: `docs/research/2026-11-30-worktree-claims.md`. Blocked until that
decision resolves; its answers to D2, D3 and D5 set the behaviour below.

For a Ticket open here, the markdown driver reads the same relative path in every linked worktree
of the repository and reports what it finds. Example wording from the research, illustrative only:

```
> shared  Shared work  build/open  claimed in wtB (b) by agent-B, written 2m ago
```

## Known limits, to be stated in the docs

- Concurrent claims within milliseconds may both succeed; each re-reads its siblings after writing,
  so at least one is told. Detection, not exclusion.
- A Ticket renamed or created only on a branch has no file at the same path, so nothing is reported.
- An abandoned worktree's claim stays visible until it is released there or the worktree is removed.
- Absolute worktree paths reach the agent's context, as `root:` lines already do.

## Acceptance criteria

- [ ] With linked worktrees, a Ticket open here that is claimed, resolved or dropped in another worktree at the same relative path is reported on its Board line, its `get_tickets` header and a claim result, naming the worktree, branch, holder and how long ago the file was written
- [ ] A claim writes first and checks siblings after, so of two concurrent claimers in two worktrees at least one is told (cross-process test)
- [ ] A worktree whose directory is gone is one grouped prunable warning, and an unreadable sibling is one grouped warning; neither fails a call
- [ ] Absolute and relative (`--relative-paths`) worktree links are both read; a bare main repository and a submodule work
- [ ] No sibling file is written, no file is created, and no git process is spawned
- [ ] Without `.git`, or with no linked worktrees, every result is byte-identical to today
- [ ] The Frontier is computed exactly as `worktree-claims` D2 decided, and CONTEXT.md agrees
- [ ] Cost is measured on the slow end (`taskpolicy -b`) for 10 worktrees and a 15-Ticket Frontier and pinned, and token cost is pinned in `test/read-path-cost.test.ts`
- [ ] Platform acceptance: worktree paths and filesystem reads are platform-sensitive, so a Linux run and a Windows run are required and cited
- [ ] The tracker doc and AGENTS.md describe it, state that independent clones are not covered, and the doc revision is raised

## Comments

2026-11-30, orchestrator: the maintainer has not approved the approach this Ticket builds (reading sibling worktrees' Ticket files), on isolation and scaling grounds recorded on `worktree-claims`. It stays blocked by that decision. If the decision lands on a different mechanism, this Ticket is rewritten or dropped, not built as written.
