---
frontier: ticket
title: CI checks a pull request once, not twice
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

`.github/workflows/runtime.yml` runs on `push` to any branch and on `pull_request`, so each commit of a pull request is checked twice, and once more on `master` after the merge. Each run asks for four macOS jobs. On 2026-12-30 GitHub was short of macOS machines and cancelled jobs it never started, so nearly every pull request and most runs on `master` ended red without one failed test. The maintainer approved this change on 2026-12-31.

## What to build

`push` runs on `master` alone. `pull_request` and `workflow_dispatch` stay as they are, and no job, matrix leg or check changes.

A branch pushed without a pull request is then not checked until it has one; `workflow_dispatch` covers the case where somebody wants that.

## Acceptance criteria

- [ ] A push to a branch with an open pull request starts one run, the `pull_request` one
- [ ] The jobs of that run are the same 14 as before
- [ ] AGENTS.md and CONTRIBUTING.md say when CI runs
- [ ] After the merge, the push to `master` starts a run
