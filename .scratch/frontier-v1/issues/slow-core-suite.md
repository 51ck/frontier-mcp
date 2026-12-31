---
frontier: ticket
title: The suite fails intermittently on efficiency cores at the 5s test timeout
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "Too many workers for the cores: 11 shared the 1.5 to 2.6 efficiency cores the suite could get while macOS's malware scan ran. The in-process group now runs two files at a time. taskpolicy -b pnpm test passed ten runs in a row at 89-94s, was 153s with 4 timeouts; ordinary cores stay at 22s. No timeout raised."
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

*What was unknown when this Ticket was filed on 2026-12-29. The Answer below settles it.*

What takes the time. The tags test has roughly ten times its solo duration before it times out, so either the pool starves it or something stalls it. How long it takes inside a passing full run was not measured.

## Acceptance criteria

- [x] The cause is stated with evidence, including how long the tags test takes inside a full run on these cores
- [x] `taskpolicy -b pnpm test` passes ten consecutive runs on this machine, with the load reported
- [x] No timeout is raised without the cause being named

## Answer

Measured 2026-12-31 on `95c7f61`, 1,079 tests, Apple M4 Pro (8 performance and 4 efficiency cores), Node 24.15.0.

**Cause: the pool starves its own tests.** vitest started 11 workers, one per core less one, and `taskpolicy -b` leaves them only the efficiency cores. macOS runs its own background jobs there too, and its malware scan (`XProtectRemediator`) was running throughout. More workers then finish no more work; each test only takes longer on the wall clock, and the timeout is wall-clock.

- CPU probe, 1 / 2 / 4 / 11 processes under `taskpolicy -b`. Beside two scan processes they got 0.86 / 1.42 / 1.50 / 1.67 cores, beside one 0.96 / 1.77 / 2.53 / 2.65. One such process does about a seventh of the work of one on a performance core.
- The scan is why the load average predicts nothing: it takes one or two of the four cores at a load of 7.
- Not disk throttling, which `-b` also sets: four files took 0.85s with throttled I/O on ordinary cores against 0.83s without, and 14.9s with the background CPU class alone against 15.8s with `-b`.
- Eleven in-process files (382 tests) under `taskpolicy -b`, one run each:

| Workers | Time | Slowest test | Tags test |
|---|---|---|---|
| 11 | 40s | 5.7s, timed out | 4.4s |
| 4 | 30s | 2.1s | 1.5s |
| 2 | 23s | 0.7s | under 0.7s |

The tags test takes 0.5s alone on these cores. Inside a full run with 11 workers it was cut off at 5.2s. Inside the ten full runs below it took 0.44 to 0.89s.

**Change:** `maxWorkers: 2` on the in-process group in `vitest.config.ts`. No test, assertion or timeout changed, and nothing in `src/`.

**Ordinary cores:** 23.3s before, 22s after in two runs. `watcher.test.ts` takes 13.5s, mostly waiting, and every other in-process file together 7s, so the second worker has them done before it ends.

**`taskpolicy -b pnpm test`, ten in a row.** Before the change: 153s, 4 timeouts, load 3.5 at the start.

| Run | Load at start, 1 min | Scan, % of a core at start | Time | Result |
|---|---|---|---|---|
| 1 | 6.2 | 76 | 91s | 1,079 passed |
| 2 | 6.9 | 89 | 92s | 1,079 passed |
| 3 | 7.3 | 84 | 90s | 1,079 passed |
| 4 | 7.0 | 84 | 94s | 1,079 passed |
| 5 | 7.0 | 87 | 91s | 1,079 passed |
| 6 | 6.9 | 88 | 93s | 1,079 passed |
| 7 | 6.4 | 90 | 94s | 1,079 passed |
| 8 | 8.6 | 85 | 90s | 1,079 passed |
| 9 | 8.0 | 93 | 89s | 1,079 passed |
| 10 | 7.0 | 104 | 93s | 1,079 passed |

The slowest test with the 5s timeout was in the watcher file, 3.4s in each run, the same as on ordinary cores because it waits rather than computes. Outside that file none passed 0.95s.

**Decided against:** a longer timeout, which would hide the starvation and leave the suite slower; splitting the tags test, because the timeouts hit whichever long test was unlucky; four workers, slower here with less margin and no faster on ordinary cores.

**Open:** the T109 watcher failure in the comments, seen once at a load of 219, did not recur, and its cause is still unknown. The ten runs had about one core's worth of scan beside them at each start; none was made at the loads of 10 to 79 in the table above. CI was not run with two workers.

## Comments

2026-12-29, implementer-opus-watcher, relaying the re-review of `77a24f7`:

- The reviewer reproduced this in 1 of 4 `taskpolicy -b pnpm test` runs. That run also failed "is Ticket, Map and Spec files and nothing else" in `test/id-pattern-removed.test.ts`.
- One failure the reviewer could not explain, not known to share this cause: "in per-directory mode hears a storage directory removed and recreated (T109)" in `test/watcher.test.ts` failed once in 78 runs of the watcher file, at a load average of 219. Its output was not saved, so which wait failed is unknown.
