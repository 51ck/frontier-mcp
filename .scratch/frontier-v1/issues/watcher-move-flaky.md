---
frontier: ticket
title: The per-directory watcher test for a moved Effort times out under full-suite load
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "Lost events, two causes: a re-sync that attaches a watch now settles like the first attach, and the watcher tests no longer assume a macOS watch is live after 100ms."
---

## Observed

`test/watcher.test.ts > filesystem watcher > in per-directory mode hears an Effort moved into a
watched path (T109)` fails intermittently when the whole suite runs, with `waitFor timed out` after
about 5.2 seconds (`test/watcher.test.ts:281`); the last value shows the Board before the move.
Run alone, the file passes 16 of 16 every time.

## Evidence, 2026-11-30, macOS, Apple M4 Pro, default pool

- Unmodified `master` source at `67428bf`: failed in 1 of 3 consecutive `pnpm test` runs, 783 tests.
- A worktree off the same commit carrying only an unrelated change to `serialize.ts` and two test
  files: failed in 3 of 4 full runs across two agents (two by the implementer, one by the
  reviewer), passed once.
- Each time it was the only failure, and the same test.

So the suite does not reliably pass on this machine at the fast end, which is the gate every Ticket
is asked to meet. Not checked: `taskpolicy -b pnpm test`, Linux, CI history for the same test.

## To weigh at triage

- Whether this is the test's wait budget under load, or a real window in the per-directory watcher
  (T109, `7108254`) where a directory moved into a watched path is missed until the next event. The
  settle schedule covers a fresh attach; whether it covers a re-sync is the thing to read.
- AGENTS.md puts tests that hold a race window open with volume in the second vitest group, and
  forbids fixing a timing failure by raising a timeout without a cause (Tgxfd8n raised none).
- Per-directory mode is the Linux mode run on macOS through `watcherPerDirectory`, so a real defect
  here is a Linux defect and falls under Platform acceptance.

## Acceptance criteria

- [x] The cause is stated with evidence: test budget, or a missed event in the watcher
- [ ] `pnpm test` passes ten consecutive runs on this machine, and `taskpolicy -b pnpm test` passes
- [x] If the watcher was at fault, the fix is run on Linux and that run is cited
- [x] No timeout is raised without the cause being named
- [x] The watcher file passes 20 of 20 runs on macOS under the file write/delete churn, which fails the unfixed source
- [x] Full `pnpm test` passes 20 consecutive runs on macOS
- [x] Linux, Node 24.15.0 and the newest 24.x: the full suite passes 5 runs and the watcher file 20 runs on each, cited
- [x] On Linux the moved-Effort test fails when a moved or replaced directory is left unwatched, so the settle does not stand in for the watch
- [x] The cause of the T99 failure is established separately from the T109 ones
- [ ] No test or wait budget is raised and no vitest group is added
  (Held when resolved, no longer: the settle test's waits were raised on 2026-12-29, see the
  Answer. No vitest group was added.)
- [x] `taskpolicy -b pnpm test`: no watcher test fails

## Answer

Built as prototyped, plus a second correction in the tests. The failures had two causes, both an event lost for good rather than a slow one.

**1. A re-sync attach was not settled** (watcher). As the investigation says; `resync()` now calls `settle()` whenever a later pass attached a watch. It accounts for the waits after a re-sync: the second write in "issues/ removed and made again", "an Effort moved into a watched path" and "storage directory removed and recreated", and the swap rounds of "holds one watch per scanned directory".

**2. The tests took a first watch to be live after 100ms** (tests, macOS only). `quiesce` outwaited a 50ms settle and then made the change under test. Measured while the full suite ran, 3 first watches in 15 lost every write for 206, 257 and 345ms. No re-sync comes before these waits, so the first correction cannot reach them. This is the T99 failure (its Marker wait), which runs the recursive mode on macOS and has no re-sync at all, and also the first wait of the T109 tests, "an Effort replaced after a move the re-sync ran ahead of" included. With the first correction alone and the old tests, 6 of 6 full runs under heavy load still failed, T99 among them. Production's last settle, at 1000ms, outlasts the measured window, so its schedule is unchanged. In the tests the settle now reaches 500ms, and off Linux `quiesce` rewrites a probe Ticket until the Board has shown more of its rewrites than one attach can leave invalidations pending. So a watch heard at least one, unless the watches were attached again more than once meanwhile.

**Budgets.** The two corrections raised none. The follow-up of 2026-12-29 raised two waits, both in the settle test that the first review added: it waits up to `2 * WAIT_MS` (10s) for the re-sync's watches, where it waited `WAIT_MS` (5s) for the Board, because a lost `mkdir` event has to be provoked again after 3s; and its last wait went from 1000 to 1500ms, with the debounce going from 1500 to 2500ms, so it still ends a second before a debounce could answer. The whole-test timeout and `WAIT_MS` are unchanged. **Exception: the criterion that no budget is raised is therefore unticked.**

After a re-sync, on Linux the tests outwait the settle before writing, which proves the new watch heard the write. On macOS they write at once and prove only that the write surfaces, as decided; that immediate write is also what pins correction 1.

Failing runs / runs, 2026-12-29, Apple M4 Pro, macOS Node 24.15.0; load is the 1-minute average:

| Configuration | Unfixed | Fixed |
|---|---|---|
| macOS, watcher file, 4 churn loops | 5/6 (load 31-74) | 0/20 (load 14-34) |
| macOS, full suite, consecutive | 10/10 (load 35-72), 2/6 (load 12-14) | 0/20 (load 10-20) |
| macOS, full suite, both trees side by side | 7/8 | 0/8 (load 13-22) |
| macOS, full suite, three suites and 6 churn loops at once | 6/6 | 0/6 (load 25-82) |
| macOS, new tests on the unfixed source, churn | 5/5 | |
| Linux, Node 24.15.0, full / watcher file | not run | 0/5, 0/20 |
| Linux, Node 24.24.0, full / watcher file | not run | 0/5, 0/20 |
| macOS, `taskpolicy -b`, full suite | 1/1 | 3/5, no watcher test |

Linux is `scripts/linux-test.sh`, written for this Ticket: Docker context `kiri`, aarch64, 2 CPUs.

Mutation on Linux, Node 24.15.0: with the drop of a removed or moved directory's watch taken out, all five T109 tests fail. Take out the quiet wait too and the moved-Effort test passes, so that wait is what keeps it proving the watch.

**Exception: the criterion pairing ten consecutive runs with `taskpolicy -b` stays unticked.** Its first half holds. `taskpolicy -b pnpm test` does not pass reliably: 2 of 4 runs passed at load 10-16, and one started at load 79 failed 58 tests. Every failure is in other files, at vitest's 5s default. The unfixed source, run once at load 14, failed on the same test as the fixed one, "round-trip through update_ticket on a Ticket with an empty list" in `test/tags.test.ts`. That is a separate problem and no budget was raised for it here.

Not verified: Linux under file churn; Windows, where the suite does not run and the watch is one native recursive one, so the source change is not reached.

## Comments

2026-11-30, orchestrator: investigated on the maintainer's direction (prioritised ahead of routine builds). Opus investigator, throwaway worktree off `67428bf`, left clean. Nothing is built; a prototype exists only as a patch. Triage is `ready-for-human` for the decisions at the end.

Decision, maintainer, 2026-12-29: build the settle-on-re-sync correction as prototyped, with the three sibling tests in the same build. Orchestrator's choice on question 2, open to the maintainer's veto: where inotify runs (Linux) the test waits for quiet before the write and so proves the moved-in directory is watched; on macOS it accepts the weaker proof, stated in the test. New measurements the same day: at 4.1.0 the full suite on this machine fails in most runs (9 of 10 by one agent's count, 3 of 4 by another's), always in the per-directory T109 tests and once in a T99 one, so the scope is every per-directory watcher test, not the one in the title.

2026-12-29, implementer-opus-watcher: the runs in the Answer were made before one last change to the tests. On Linux the T99 test writes into a directory a re-sync has just started watching, so the new settle could carry that write and hide a missing watch. It now waits for quiet there too. Mutation on Linux, Node 24.15.0, new directories never watched: the T99 test passed without that wait and fails with it.

The matrix was run again on the final tree, failing runs / runs: macOS watcher file under 4 churn loops 0/20 (load 5-18); macOS full suite 0/20 consecutive (load 7-20); Linux Node 24.15.0 full 0/5 and watcher file 0/20; Linux Node 24.24.0 full 0/5 and watcher file 0/20; `taskpolicy -b pnpm test` 1/1 at load 8, the same `test/tags.test.ts` test and nothing else. So on the fixed source `-b` failed 4 of 6 runs in all, never in a watcher test.

2026-12-29, implementer-opus-watcher, after the independent review of `6666dc3` (PASS, four minors):

- Correction to the Answer: the immediate macOS write pins correction 1 only while something else is busy on the filesystem. With the settle on re-sync removed, the file passed on Linux and on an idle macOS. A new test, "in per-directory mode settles after a re-sync that attached a watch", now pins it on every platform: its debounce is 1500ms and its settle 400ms, so a write made just after the re-sync can reach the Board within a second only through that settle. With the settle removed it failed 5 of 5 runs on macOS at load 7 and 1 of 1 on Linux, Node 24.15.0.
- `scripts/linux-test.sh` stops on Ctrl-C and removes its container. Sent through a pty at six points from before the container exists to after the first run, each exited 130 and left no container. The old script ran on for 36s after the same signal.
- The unticked `taskpolicy -b` criterion is now tracked as `slow-core-suite`. Two more `-b` runs passed, so the fixed source failed 4 of 8.

**Follow-up: the settle test was itself flaky on macOS (tests only, `src/` unchanged).** This replaces the earlier description of that test with a 1500ms debounce and a 400ms settle.

Cause: three tests took a change shown on the Board as proof that a re-sync had run or that a watch was live. A settle shows a change too, without either.

- "settles after a re-sync that attached a watch": macOS can report the new fixture directory late (19 of 24 traced runs by the implementer, 2 of 14 by the reviewer), so the first watches are dropped and attached again. The settle of that attach showed `beta` before any re-sync had watched it, and the deadline ended before the debounce that would have. The test now waits for the number of watches held, and its deadline still ends before any debounce can answer. With the settle after a re-sync removed it fails 10 of 10.
- "holds one watch per scanned directory across swaps": the Board advanced on settles alone, the next swap came about 15ms after the last one, and a watch still deaf lost it. Off Linux the write that ends each swap is now repeated until it shows. The watch counts are asserted as before.
- "an Effort replaced after a move the re-sync ran ahead of": `quiesce` returned on a probe a settle had shown. It now needs `SETTLE_MS.length + 2` probes shown, one more than one attach can leave invalidations pending.

Counts at `14c2843`: watcher file alone 0 of 30 failed; full suite 0 of 8; full suite beside a second full suite 0 of 12. The earlier tests beside it failed 2 of 6.

Limits: the last two failures were seen only while macOS's `fseventsd` was saturated (about 120% CPU), when watches stayed deaf past 500ms. A settle does not re-sync, so in per-directory mode on macOS, which only tests use, an Effort whose creation event is lost stays unwatched until the next event.

Linux, Node 24.15.0, on the branch merged with master (`973850d`), run by the orchestrator: watcher file 0 of 10 failed, full suite 0 of 2 (1005 tests).

After the review of `14c2843` (PASS, four minors), "starts watching a storage directory that appeared after the driver did" also goes through `quiesce` instead of a fixed 40ms wait. With the handover from the root watch removed it fails 5 of 5. On macOS after that change the watcher file failed 0 of 15; that one test has not been run on Linux since.

## Verdict

A real lost event, not a wait-budget problem, but only in the per-directory mode forced on macOS (`watcherPerDirectory`), which exists for tests. In all 9 traced failures the test then waited 10 more seconds with no filesystem activity and the Board never recovered. On Linux, the one platform that runs per-directory mode in production, the losing window was not observed: measured, not inferred.

## Reproduction (failing runs / runs)

| Configuration | Platform | Result |
|---|---|---|
| full `pnpm test`, `master` | macOS | 4/11 (3 this test, 1 the sibling "issues/ removed and made again") |
| `test/watcher.test.ts` alone | macOS | 0/30 |
| the one test alone | macOS | 0/30 |
| file alone, `taskpolicy -b` | macOS | 2/20, other tests hitting the 15s whole-test timeout, not root-caused |
| file alone, 12 busy CPU loops | macOS | 0/20 |
| file alone, 4 file write/delete churn loops | macOS | 20/20 (this test in 11) |
| full / file / single, Node 24.15.0 | Linux, Docker context `kiri`, aarch64, 2 CPUs | 0/5, 0/20, 0/20 |
| full / file / single, Node 24.22.3 | Linux | 0/5, 0/20, 0/20 |

CPU load does not trigger it; concurrent filesystem activity does, which is what the other test workers produce in a full run. CI: both Ubuntu development jobs passed on the three runtime runs since 2026-11-21.

## Mechanism

When an Effort is moved into the path, the re-sync (`src/storage/markdown/watcher.ts` 130 to 156) closes and attaches watches. On macOS every directory watch in the process shares one FSEvents stream, rebuilt off-thread on each add or close, and a change landing in that gap is dropped for good (the stream detail is inferred from the repository's own notes and libuv's design, not read from this Node's source). Only the first attach is followed by the catch-up invalidations (`settle()`, lines 236 to 245, called at 267); a re-sync attach is not. The test writes its new file (`test/watcher.test.ts:277`) right after the Board shows the move, inside the gap: 1.4 to 10.2ms after the last attach in failing runs. On Linux adding an inotify watch is synchronous and the watch follows the inode; a write 36ms after the re-sync was heard 0.9ms after it landed. Not at fault: no event was delivered and then dropped by the code, the re-sync's listing was correct, no stale scan was cached.

## Proposed correction, prototyped, not applied

A re-sync after the first that attaches any watch calls `settle()`, as an initial attach already does. The module's rule is that every attach schedules the catch-up invalidations; the re-sync attach was the exception.

```diff
--- a/src/storage/markdown/watcher.ts
+++ b/src/storage/markdown/watcher.ts
@@ -78,6 +78,7 @@ function watchDirectories(
   dir: string,
   onEvent: () => void,
+  onAttach: () => void,
 ): (StorageWatcher & { resync(): boolean }) | undefined {
@@ -127,7 +128,11 @@
+  // The first pass is settled by the caller's attach. A later pass that adds
+  // a watch opens a warm-up window of its own, so it settles too.
+  let started = false;
   const resync = (): boolean => {
+    let attachedAny = false;
@@ -151,14 +156,18 @@
       if (!attached) break;
+      attachedAny = true;
     }
+    if (attachedAny && started) onAttach();
     return watchers.has(dir);
@@
-  return resync() ? { close, resync } : (close(), undefined);
+  const live = resync();
+  started = true;
+  return live ? { close, resync } : (close(), undefined);
@@ -257,7 +266,7 @@
-        const tree = watchDirectories(storagePath, scheduleInvalidate);
+        const tree = watchDirectories(storagePath, scheduleInvalidate, settle);
```

Measured with it: macOS full suite 0/20 against 4/11 (chance of that at the base rate about 1.3e-4); macOS under churn 0/20 against 20/20; Linux full 0/5 and file 0/20 on each Node version.

Risks:
- Cost: up to three extra invalidations per directory-structure change that attaches a watch, on Linux in production; at most three re-scans of about 13ms at this repository's size, and only if a read falls between them.
- It weakens what the test proves. With settle in place the write after a move can be caught by settle, so the test no longer shows the moved-in directory is watched. Waiting for quiet before that write restores the proof on Linux but re-opens the window on macOS under churn.
- One residual failure in 15 traced macOS runs was different: a fresh driver's first watch heard nothing for 104ms, past the test's 100ms `quiesce`. Test-only, in the forced macOS mode.

Same weakness, verified failing under churn: "issues/ removed and made again" (write at `:256`), "storage directory removed and recreated" (`:356`), "holds one watch per scanned directory" (the Restored wait).

## Regression criteria proposed for the build

- The three T109 tests pass in the in-process group, and the watcher file passes 20 of 20 under the file-churn loop on macOS.
- Full `pnpm test` passes 20 consecutive runs on macOS.
- Linux: full suite 5 runs and the file 20 runs, on Node 24.15.0 and the newest 24.x, run cited.
- No timeout raised; no new vitest group.

## Not determined

Linux under file churn was not run. The two `taskpolicy -b` whole-test timeouts in recursive mode. Production macOS and Windows use one native recursive watch, so this path is not reached there: read from code, not run.

Prototype patch, traces, `repro.sh` and the working Linux commands are in the session scratchpad under `watcher-flake/`, which is not durable; the patch above is the copy to keep.

## For the maintainer

1. Build the settle-on-re-sync correction as written, through the normal worktree, review and Linux-run path?
2. How the test keeps proving watch coverage: assert it only where inotify runs (Linux), or accept the weaker proof on macOS.
3. Whether the three sibling tests are fixed in the same build.
