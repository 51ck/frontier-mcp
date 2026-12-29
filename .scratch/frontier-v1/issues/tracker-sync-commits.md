---
frontier: ticket
title: The uncommitted tracker state lands as separate commits on one branch
kind: build
status: resolved
triage: ready-for-human
blocked_by: []
answer_gist: The held tracker state landed as separate commits in one PR from chore/tracker-sync, without the Cursor project-scope document, which names a private project.
---

## Context

The main checkout carries tracker state that was never committed, while the code it describes has
been in `master` since 4.0.0 (2026-11-24). Audited 2026-11-30: 148 modified files under `.scratch/`,
a modified `.agents/mcp.json`, five untracked files, and the orchestration rules added to
`AGENTS.md` the same day.

## Decision

Maintainer, 2026-11-30, relayed to the orchestrator thread: the changes are split into about eight
logically separate commits on one branch, with one PR. Not one tracker-sync commit, so the marker
sweep is reviewable apart from the resolutions.

**Held.** Triage stays `ready-for-human` until the maintainer says to execute; the remaining retro
questions are still being discussed. Nothing is committed, pushed or opened before that.

## The commits

1. The marker sweep: 132 files that gain only `frontier: ticket`, plus that line in the 14 files
   below that also change otherwise.
2. Tracker records for code already in `master`: T107, T109, T4pe7az, Tlgyn13, T6xju35, Tvndqat,
   Tb0znxz, Tgxfd8n and registry-real-path resolved, with the generated Decisions line for T107 in
   the `frontier-onboarding` Map.
3. T83 and T108 in `migration-field-report` dropped.
4. `watcher-silent-failure` triaged `ready-for-human`, with its triage comment.
5. Criteria added to Tik4z0t and Tiovvu9, with the `frontier-search` Map edit.
6. New Tickets: `body-indent-stripped`, `claim-blockers`, `graph-diagnostics`,
   `storage-link-repointed`, and this one.
7. `.agents/mcp.json` pinned to `frontier-mcp@4.0.0`.
8. `docs/research/frontier-architecture-discussion.md`, once it has the date and Ticket that folder
   requires. Where it belongs is an open question.

The orchestration rules in `AGENTS.md` User Preferences are a further commit of their own.

## Acceptance criteria

- [x] The maintainer has said to execute
- [x] Each group above is its own commit, staged by name, on one branch off `master`
- [x] A file in two groups (marker line plus another change) has its hunks split between them
- [x] `git status` in the main checkout is clean afterwards, with nothing discarded
- [x] One PR, opened only on the maintainer's word

## Comments

2026-11-30, orchestrator, recording a maintainer decision relayed to the orchestrator thread: both stranded research documents are preserved in `docs/research/`, with provenance and without losing unique work. Done as copies; the sources and their worktrees are untouched.

- `docs/research/2026-11-24-search-request-language.md`: byte-identical to the blob in commit `d933406` (branch `worktree-agent-a77eb8e1ab975e3c8`, unpushed), hash `76f9297d29ff39ffe19539ab17e99c3498ac2e54`. It already opens with its date and Ticket (`frontier-search.tag-filter-rules`).
- `docs/research/2026-08-20-cursor-project-scope.md`: byte-identical (`cmp`) to the untracked `docs/research/cursor-project-scope.md` in the `cursor-project-scope-feedback` worktree (branch `worktree-cursor-project-scope-feedback` at `c4ee99e`, v0.3.1), 42,638 bytes, renamed only to add its own stated date. It says "No Ticket owns this question"; none was found in `.scratch/` or the git log. No header was added, so its recovery provenance is this comment and should go in its commit message.

These two join the commit list: the search document as its own commit (credit `d933406`), the Cursor document as its own commit. Neither worktree may be removed before those commits are in `master`.

2026-11-30, orchestrator: the held commit set grew today. Still held; nothing committed.

- New Tickets, all untracked, joining the new-Tickets commit: `edge-retarget`, `gist-generated-marker`, `schema-walk-combinators`, `offline-check-ancestor`, `windows-test-ci` in `frontier-v1`, and `frontier-onboarding.skills-over-mcp`. The first five findings were filed on the maintainer's decision of 2026-11-30, each `needs-triage`.
- `Tik4z0t` gained an Edge to `frontier-search.tag-filter-rules` and a comment; `tag-filter-rules` gained a comment. These belong with the search commit (group 5).
- `AGENTS.md` now carries 42 added lines in User Preferences: the nine orchestration rules and the Windows acceptance policy. One commit of its own.

2026-11-30, orchestrator: further additions to the held set, all uncommitted in the main checkout.

- Research: `docs/research/2026-11-30-search-capabilities.md` and `docs/research/2026-11-30-worktree-claims.md`. The second was copied from a research thread's scratchpad; only its opening line was changed, to name its Ticket.
- New Tickets: `frontier-v1`: `map-revision-stale`, `watcher-move-flaky`, `reclaim-says-held`, `worktree-claims`, `sibling-claims`; `frontier-search.search-capabilities`.
- Comments or Edges on existing Tickets: `claim-blockers`, `tag-filter-rules` (now blocked by `search-capabilities`), `windows-test-ci` (retitled).
- Separate and not part of this set: commit `8918d18` on `worktree-agent-a0df0c78b5f7bd546` (the `tick-lists-criteria` build with its Ticket), local and unpushed.

2026-12-29, implementer: committed on `chore/tracker-sync`, rebased onto v4.1.0, after the maintainer's go-ahead of 2026-12-29 relayed by the orchestrator. Differences from the lists above:

- `.agents/mcp.json` is pinned to 4.1.0, not 4.0.0. The direct install pins in `README.md` and `docs/installation.md` move to 4.1.0 in the next commit. The setup bootstrap commands stay on 0.5.0: the published 0.5.0 bootstrap refuses a 4.1.0 server, because it expects `migrate_effort` among the eight tools.
- The architecture discussion is now `docs/research/2026-11-25-frontier-architecture-discussion.md`. The document already stated its date; no Ticket owns it, and its header says so.
- `docs/research/2026-11-30-claim-coordination-stores.md` was on no list. It is committed with `2026-11-30-worktree-claims.md`.
- An untracked draft of `edge-add-remove` was deleted. The version on `master` holds all of it, apart from the Status and the ticks the build changed.

The PR is still open work.

2026-12-29, orchestrator: the Cursor project-scope document is not in the PR. This repository is public, and the document names a private project with local paths and quoted logs. It is kept whole on the local branch `keep/cursor-project-scope` until the maintainer says whether to redact it, publish it or leave it out. The backlog audit's tracker changes of the same day join the PR as one commit of their own.
