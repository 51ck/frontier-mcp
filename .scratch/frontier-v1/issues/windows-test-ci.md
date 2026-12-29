---
frontier: ticket
title: "How a change gets a runtime test on an additional platform: selective Windows CI and a reusable Linux script"
kind: decision
type: research
status: open
triage: ready-for-human
blocked_by: []
---

## Context

Maintainer decision, 2026-11-30, relayed to the orchestrator thread and recorded in `AGENTS.md`
User Preferences (Windows acceptance): a Windows runtime test is required only for a change that
affects platform-specific behavior or materially risks Windows compatibility. Code inspection is
not a runtime test, an unrun Windows criterion stays unticked and unverified, and resolving with
one needs a documented exception. No local Windows machine exists, so the runs come from CI.

This Ticket decides how. Nothing here is built; no workflow has been changed.

## What runs on Windows today

Read from `.github/workflows/runtime.yml` and run history on 2026-11-30:

- `pnpm test` never runs on Windows. The `development` job is `ubuntu-latest` only.
- Seven `windows-latest` jobs run per workflow run: `package-runtime` on Node 20.20.2, 22.17.1 and
  24.15.0 (`scripts/runtime-check.mjs` against the packed binary: the tool surface, watcher
  invalidation through the recursive watch, a cross-process claim, a cross-process create) and
  `setup-runtime` with real fnm.
- Runner access is demonstrated: Windows legs passed on runs 45408573262, 45405292249, 44623057512
  and 43753854704, at 33 to 59 seconds each. The repository is public. Billing and limits were not
  visible to the investigator.
- `master` has no branch protection and no rulesets, so there are no required checks.
- Windows-only source with no real runtime coverage: the `EPERM` rename retry in
  `src/storage/markdown/write.ts` (fault-injected on Linux only), the win32 native-recursive branch
  in `watcher.ts` (two package-check scenarios only), the `EPERM` classification in `driver.ts`.

## Proposal to weigh

A path-filtered `windows-tests` job inside `runtime.yml` (so the single-gate rule holds), plus a
`workflow_dispatch` input to force it and a weekly scheduled full run as the backstop. Whole suite
on Node 24.15.0, POSIX-only tests gated; no tagged subset.

- Paths: `src/storage/**`, `src/workspace.ts`, `src/driver-registry.ts`, `src/bin.ts`,
  `src/server.ts`, `scripts/**`, `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`,
  `test/support/**`, the watcher, cross-process and exit tests, and `runtime.yml` itself.
- Filter at the job level, not with a workflow `paths:` key, so a later required check always
  reports.
- Evidence for a criterion is the run URL, in the Answer or a comment.
- An agent that cannot dispatch leaves the criterion unticked and says so.

Alternatives considered: on-demand only (someone forgets to fire it); scheduled only (a regression
is found days late).

## Unknowns, to measure before relying on it

The smallest first step is a dispatch-only `windows-tests` job fired once against `master`. Its
failure list replaces these estimates:

- 5 to 8 of 43 test files probably need a `skipIf(win32)` or a fix: `chmod`-based unreadable-file
  tests in four files, `symlink` calls in five (may work on hosted runners, unknown).
- There is no `.gitattributes`; a checkout with `core.autocrlf=true` would give the byte-exact
  fixtures CRLF.
- Real duration (estimated 2 to 4 minutes), flake rate over about five reruns, `EBUSY` on fixture
  teardown while watchers close.

## Two resolved Tickets the policy touches

- `T107` (`frontier-onboarding`): its Windows criterion is unticked and the Answer says so. It
  lacks only the explicit exception. No CI leg installs Claude Code, so CI cannot settle it.
- `T109`: `macOS and Windows behaviour is unchanged` is ticked while the Answer says Windows was
  held by inspection. Under the policy that tick does not stand. Partial evidence: run 45405292249
  at head `7108254` passed all three Windows `package-runtime` legs, which exercise basic
  invalidation, not the swap scenarios. No tool unticks a criterion; the options are a comment
  stating it unverified with an exception, a reopen, or a follow-up Ticket for a Windows run of
  `test/watcher.test.ts`.

## To decide

- [ ] The approach: path filter plus dispatch plus weekly, or another
- [ ] Whether the dispatch-only first step may be built
- [ ] What is recorded on `T107` and `T109`
- [ ] Part A, the reusable Linux testing script, is approved to build or declined
- [ ] Part B step 1, a dispatch-only Windows job, is approved to build or declined
- [ ] A scheduled full-matrix backstop is approved or declined; it is not part of the plan until then

## Comments

2026-11-30, orchestrator, recording a maintainer clarification relayed to the orchestrator thread: the selective policy is not Windows-only. It applies to Linux and to any additional OS environment. Ordinary relevant tests run in the normal development environment; a run in a particular additional environment is required only where the change affects or materially risks that platform's behavior. No blanket Linux and Windows matrix on every Ticket. `AGENTS.md` User Preferences now states it as **Platform acceptance**.

What that changes for this decision:

- Scope widens from "a Windows run" to "a per-platform run chosen by what the change touches". The same path categories decide Linux: `src/storage/markdown/watcher.ts` has a Linux-only per-directory mode, and the per-Ticket Linux run is a local one, through the reusable Linux testing script the Environment knowledge rule requires. That script does not exist yet; during T109 the container setup (non-root user, pnpm 10 through corepack, no tar xattrs, the `kiri` Docker context found with `docker context ls`) was worked out three separate times.
- The existing gate is unaffected: `runtime.yml` already runs `check`, `test` and `build` on Ubuntu for every push and pull request, so Linux has CI coverage of the suite and Windows has none. The policy governs the extra per-Ticket runs, not that gate.
- The proposal therefore has two parts to decide: the selective Windows job in CI as written above, and a committed Linux test script under `scripts/` (owned by `scripts/AGENTS.md`) with a Docker context preflight, so a Linux-relevant Ticket can be run locally before push. Neither is built.

Add to the decisions: whether the Linux script is built as its own Ticket, and whether the Ticket's title should be widened to platform runs.

2026-11-30, orchestrator: a Linux run of the suite worked today during the `watcher-move-flaky` investigation, and the commands are recorded here because they lived only in the session scratchpad. They are the starting point for the reusable Linux testing script; no script was added to the repository.

- Preflight: `docker context ls`; the working context is `kiri` (aarch64, 2 CPUs), not the default daemon.
- Copy the tree into the container rather than bind-mounting it, so nothing writes back: `COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata -C <tree> --exclude ./node_modules --exclude ./dist --exclude ./.git -cf - .` piped to `docker --context kiri run --rm -i --user node -w /home/node <node image> bash -c '…'`, unpacked with `tar -xf - -C app`.
- Run as the non-root `node` user (two tests break as root).
- pnpm 10 through corepack, installed into a user directory: `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, `COREPACK_HOME=/home/node/.corepack`, `corepack enable --install-directory /home/node/bin pnpm`, `corepack prepare pnpm@10 --activate`, then `pnpm install --frozen-lockfile`.
- Then `pnpm test`, or `pnpm vitest run <file>`.
- Verified on Node 24.15.0 and 24.22.3 images: full suite 5 of 5, `test/watcher.test.ts` 20 of 20, on each.

2026-11-30, orchestrator, recording a maintainer decision relayed to the orchestrator thread: Windows and Linux testing are one platform-testing decision, and it is this Ticket, retitled rather than duplicated. Scope: selective Windows CI and the reusable Linux testing script. The agreed policy is unchanged: an extra OS runtime test only when a change touches platform-specific behavior or materially risks compatibility; ordinary tests and the existing baseline CI are unaffected. The file keeps the name `windows-test-ci`, since a Ticket is named by its path and nothing renames one; the title carries the scope.

Not approved, and not to be inferred from this Ticket: a weekly or scheduled full matrix, and any change to `.github/workflows/`. Each CI change below needs its own go-ahead.

## Proposed implementation plan

Nothing here is started. Subtasks become Tickets only when their part is approved.

### Part A: reusable Linux testing script (local, no CI change)

Why first: it changes no workflow, and `watcher-move-flaky` needs a cited Linux run to resolve.

1. One script under `scripts/`, owned by `scripts/AGENTS.md`, taking a Node image tag and an optional test target (default: the whole suite).
2. Preflight: `docker context ls`, choose a usable context (an argument or environment variable overrides; never only the default daemon), and fail with a plain message naming what was tried when none works.
3. Run: copy the tree into the container without `node_modules`, `dist`, `.git` or extended attributes; no bind mount, so nothing writes back; non-root user; pnpm 10 through corepack in a user directory; `pnpm install --frozen-lockfile`; then the target. The commands that worked on 2026-11-30 are in the comment above.
4. Output a short evidence block to paste into a Ticket: context, architecture, Node and pnpm versions, command, totals.
5. Docs: `scripts/AGENTS.md` gains the script and its check; the root Verification section names it; the Environment knowledge and Platform acceptance rules already point at it.
6. Acceptance: the full suite and one named file pass on Node 24.15.0 and the newest 24.x through the script, from a clean clone and from a worktree; a missing or broken Docker context produces the stated message; no file in the source tree is modified by a run.

To weigh: whether the script is zsh or Node (the setup scripts in `scripts/` run from Node 16; a test runner need not), and whether it runs an image per Node version or one image with a version manager.

### Part B: selective Windows runs in CI

Facts already established above: the vitest suite never runs on Windows; seven Windows legs run per workflow today for package and setup checks; runner access is demonstrated; `master` has no required checks.

1. Step 1, the smallest CI change, needs its own approval: a `windows-tests` job inside `runtime.yml` that runs only on `workflow_dispatch` with an explicit input, on `windows-latest`, Node 24.15.0, `core.autocrlf` off, the whole suite. It runs on no push and no pull request, so the baseline is untouched. Fire it once against `master`.
2. Step 2, from that run's real failure list (estimated at 5 to 8 of 43 files): gate the POSIX-only tests by platform, add `.gitattributes` if a CRLF checkout breaks the byte-exact fixtures, fix anything that is a real Windows defect, and re-run until green. Measure duration and flake rate over about five runs.
3. Step 3, only after step 2 is green and separately approved: trigger the job automatically when a change touches the platform-relevant paths (`src/storage/**`, `src/workspace.ts`, `src/driver-registry.ts`, `src/bin.ts`, `src/server.ts`, `scripts/**`, `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`, `test/support/**`, the watcher, cross-process and exit tests, `runtime.yml`), filtered at the job level so the job always reports. The dispatch input stays for a Ticket whose criteria name Windows but whose paths do not match.
4. Evidence convention: a platform criterion is ticked with the run URL in the Answer. An agent that cannot dispatch leaves it unticked and says so, per the policy.

Not in the plan: a scheduled full run. The investigation proposed a weekly one as a backstop for a platform regression introduced by a change the path filter missed. The alternative that needs no schedule is a manual dispatch before each release. This is the maintainer's to decide and is listed in the criteria.

### Order and dependencies

Part A, then `watcher-move-flaky` can cite a scripted Linux run. Part B step 1 is independent of Part A and can run in parallel once approved. Steps 2 and 3 follow in order.

### Still open on this Ticket

- What is recorded on `T107` and `T109` (above).
- Approvals for Part A, for Part B step 1, and the backstop question.
