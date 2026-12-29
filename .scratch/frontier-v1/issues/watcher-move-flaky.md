---
frontier: ticket
title: The per-directory watcher test for a moved Effort times out under full-suite load
kind: build
status: open
triage: ready-for-agent
blocked_by: []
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

- [ ] The cause is stated with evidence: test budget, or a missed event in the watcher
- [ ] `pnpm test` passes ten consecutive runs on this machine, and `taskpolicy -b pnpm test` passes
- [ ] If the watcher was at fault, the fix is run on Linux and that run is cited
- [ ] No timeout is raised without the cause being named

## Comments

2026-11-30, orchestrator: investigated on the maintainer's direction (prioritised ahead of routine builds). Opus investigator, throwaway worktree off `67428bf`, left clean. Nothing is built; a prototype exists only as a patch. Triage is `ready-for-human` for the decisions at the end.

Decision, maintainer, 2026-12-29: build the settle-on-re-sync correction as prototyped, with the three sibling tests in the same build. Orchestrator's choice on question 2, open to the maintainer's veto: where inotify runs (Linux) the test waits for quiet before the write and so proves the moved-in directory is watched; on macOS it accepts the weaker proof, stated in the test. New measurements the same day: at 4.1.0 the full suite on this machine fails in most runs (9 of 10 by one agent's count, 3 of 4 by another's), always in the per-directory T109 tests and once in a T99 one, so the scope is every per-directory watcher test, not the one in the title.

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
