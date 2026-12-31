---
frontier: ticket
title: CI checks a pull request once, not twice
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: CI runs on pull requests, on pushes to master and by hand; a pull request's commit is checked once
---

`.github/workflows/runtime.yml` runs on `push` to any branch and on `pull_request`, so each commit of a pull request is checked twice, and once more on `master` after the merge. Each run asks for four macOS jobs. On 2026-12-30 GitHub was short of macOS machines and cancelled jobs it never started, so nearly every pull request and most runs on `master` ended red without one failed test. The maintainer approved this change on 2026-12-30.

## What to build

`push` runs on `master` alone. `pull_request` and `workflow_dispatch` stay as they are, and no job, matrix leg or check changes.

A branch pushed without a pull request is then not checked until it has one; `workflow_dispatch` covers the case where somebody wants that.

## Acceptance criteria

- [x] A push to a branch with an open pull request starts one run, the `pull_request` one
- [x] The jobs of that run are the same 14 as before
- [x] AGENTS.md and CONTRIBUTING.md say when CI runs
- [x] After the merge, the push to `master` starts a run

## Answer

`push` in `.github/workflows/runtime.yml` is limited to `master`. `pull_request` and `workflow_dispatch` are unchanged, and so are the 14 jobs. A branch without a pull request is checked only by a manual dispatch; `AGENTS.md` and `CONTRIBUTING.md` say so.

Seen on GitHub, 2026-12-31: the second push to the open pull request #83 started one run, 52860788994, by `pull_request`, with 14 jobs. The merge of #82 started run 52860608226 on `master`, by `push`.

## Comments

Built: `push` in `runtime.yml` is limited to `master`; `pull_request`, `workflow_dispatch` and every job are unchanged. AGENTS.md and CONTRIBUTING.md say when CI runs.

The 14 jobs are ticked from the file, not from a run: the diff touches only the trigger, and the matrices still give 2 development, 9 package and 3 setup jobs.

Two criteria stay unticked because only GitHub can show them: one run per push to a branch with an open pull request (after the push), and a run on `master` (after the merge). The Ticket stays claimed until both are seen; the orchestrator finishes it.
