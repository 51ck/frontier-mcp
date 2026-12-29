---
frontier: ticket
title: The suite fails intermittently on efficiency cores at the 5s test timeout
kind: build
status: open
triage: needs-triage
blocked_by: []
---

## Observed

AGENTS.md requires `taskpolicy -b pnpm test` to pass. It passes only sometimes. Every failure seen is `Test timed out in 5000ms`, vitest's default, in in-process files that have nothing to do with the watcher. Tgxfd8n made the suite pass on these cores at 697 tests in about 40s; it is now 809 tests in about 95s.

## Evidence, 2026-12-29, Apple M4 Pro, 4 efficiency cores, Node 24.15.0

Found while building `watcher-move-flaky`. Load is the 1-minute average when the run started; other applications were running.

| Source | Load | Result |
|---|---|---|
| `975522c`, unfixed watcher | 14 | 1 failed of 808: the tags test |
| fixed watcher | 10 | 1 failed: the tags test |
| fixed watcher | 13 | passed |
| fixed watcher | 15 | passed |
| fixed watcher | 16 | 2 failed: the tags test, the id_pattern test |
| fixed watcher | 8 | 1 failed: the tags test |
| fixed watcher | 9 | passed, 809 tests |
| fixed watcher | 21 | passed, 809 tests |
| fixed watcher, right after a stress batch | 79 | 58 failed, in 15 files |

That is 4 failures in 8 runs on the fixed source. The reviewer of `watcher-move-flaky` ran it once and it passed, 808 of 808.

- The tags test: `test/tags.test.ts`, "round-trip through update_ticket on a Ticket with an empty list". It failed in every failing run. It makes two tool calls in turn for each entry of a long list of awkward tags. Alone on the same cores it took 496ms.
- The id_pattern test: `test/id-pattern-removed.test.ts`, "accepts every write and shows the one warning for a valid id_pattern".

Load alone does not predict it: a run at 8 failed and one at 21 passed.

## Not determined

What takes the time. The tags test has roughly ten times its solo duration before it times out, so either the pool starves it or something stalls it. How long it takes inside a passing full run was not measured.

## Acceptance criteria

- [ ] The cause is stated with evidence, including how long the tags test takes inside a full run on these cores
- [ ] `taskpolicy -b pnpm test` passes ten consecutive runs on this machine, with the load reported
- [ ] No timeout is raised without the cause being named

## Comments

2026-12-29, implementer-opus-watcher, relaying the re-review of `77a24f7`:

- The reviewer reproduced this in 1 of 4 `taskpolicy -b pnpm test` runs. That run also failed "is Ticket, Map and Spec files and nothing else" in `test/id-pattern-removed.test.ts`.
- One failure the reviewer could not explain, not known to share this cause: "in per-directory mode hears a storage directory removed and recreated (T109)" in `test/watcher.test.ts` failed once in 78 runs of the watcher file, at a load average of 219. Its output was not saved, so which wait failed is unknown.
