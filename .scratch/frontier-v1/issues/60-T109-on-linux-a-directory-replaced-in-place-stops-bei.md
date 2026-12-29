---
frontier: ticket
id: T109
title: On Linux a directory replaced in place stops being watched
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: On Linux a watch whose directory is removed or moved drops itself and those below it; re-sync lists, closes off-list watches, then attaches; an unlistable storage dir hands back to the root watch (7108254).
---

Found 2026-11-12 by the review of T99's fix. Both gaps predate that fix: the same probes against master's watcher on Linux, Node 24.15.0, give the same results. macOS passes all of them.

## What happens

Reproduced by calling `watchStorage` directly on Linux, Node 24.22.3.

1. **A directory swapped for another directory.** `rm -rf alpha/issues && mkdir alpha/issues` inside one debounce window, then a write to `alpha/issues/02.md`: no invalidation. Likewise `mv alpha old && mv other alpha`, then a write to `alpha/issues/03.md`. A `git checkout` or a restore from backup does exactly this.
2. **The storage directory removed and recreated.** After `.scratch/` is removed and made again, no later change is seen.

In both cases the Board stays stale until the server restarts.

## Why

1. `resync` in `src/storage/markdown/watcher.ts` keys watchers by path, and `watchers.has(path)` keeps the old `FSWatcher`. That watcher points at an inode the kernel has already dropped the watch for.
2. `visit(dir)` always marks the root as seen, so the root's stale watcher is never closed and `resync()` keeps returning true. Even if it returned false, nothing re-attaches the root watch, so the storage directory reappearing would go unseen.

## What to build

On Linux, a write under a directory that replaced a watched one invalidates the scan, and so does a write under a storage directory that was removed and recreated.

The reviewer's suggested routes, not yet weighed: close and drop a per-directory watcher when an event names the watched directory itself or is a `rename`, so the next resync re-adds it, or key watchers by inode. For the root, return false from the resync when reading the root fails, and re-run the root-watch setup when the storage watch is torn down.

## Acceptance criteria

- [x] A test through the harness fails on Linux before the change for the directory-for-directory swap, and passes after
- [x] A test through the harness fails on Linux before the change for the storage directory removed and recreated, and passes after
- [x] inotify watch counts stay flat across repeated swaps and reach zero after close
- [x] macOS and Windows behaviour is unchanged

## Also noted by the same review

The second half of T99's test waits `DEBOUNCE_MS * 4` before writing into the new directory. On a slow runner the write can land before the resync and still be picked up by the scan that follows, so the test can pass without exercising the new directory's watch. Waiting for the Board to show a marker file first would close that.

## Answer

Landed in 7108254 (`src/storage/markdown/watcher.ts`, `test/watcher.test.ts`, the `node:fs.watch` bullet in AGENTS.md).

**Route.** When a watched directory is itself removed or moved, Linux reports `rename` under its own name. On that event the watch closes, with every watch below its path (after `mv other alpha` nothing fires on `alpha/issues` itself), and the next re-sync watches whatever holds the path. Inode keying was rejected: `rm -rf` then `mkdir` can reuse the inode number on ext4 and overlayfs. A re-sync now lists the directory set first, closes every watch off the list, and only then attaches. The review found why the order matters: libuv shares one inotify watch per inode and names events after the path that registered it first, so a moved directory attached before its old watch closed reported its own removal under the old name and stayed stale. It lists again while a pass attached anything, for a directory made between a listing and its parent's attach. A storage directory that cannot be listed makes the re-sync return false, and the torn-down watch hands back to the root watch (`watchRoot()`, which runs at start and again here, with its settle).

**Evidence.** Docker (`kiri`, aarch64), non-root, Node v24.15.0 and v24.22.3:
- The four builder tests (issues/ removed and made again, Effort moved into a watched path, storage directory removed and recreated, watch counts) fail 5/5 against the previous watcher and pass with this one.
- The review's race test (Effort replaced after a move the re-sync ran ahead of) fails 3/3 against the builder's first version and passes 3/3 with the final one, on both versions.
- The full suite passes 783/783 on both versions. On macOS `check`, `pnpm test` and `taskpolicy -b pnpm test` pass, 783/783.

**Watch counts.** Read from Node's active `FSEventWrap` handles and, on Linux, the `inotify wd:` lines under `/proc/self/fdinfo`, which is process state rather than an entry point below the tool layer. Five watches are held across three rounds of three swap kinds, and the count is back at baseline after close. The previous watcher shows `{node:5, inotify:4}`: a handle the kernel had already dropped.

**T99's test** now writes the new directory and a marker Ticket in one turn and waits for the marker on the Board, instead of sleeping `DEBOUNCE_MS * 4`.

**Not verified.** Windows at runtime (the recursive branch is unchanged code, so it is held by inspection), Node 20 and 22, and Linux outside Docker. A storage symlink repointed with `ln -sfn` is still not followed; it predates this change and is filed as `storage-link-repointed`.

## Comments

> *This was generated by AI during triage.*

## Agent Brief

**Category:** bug
**Summary:** On Linux, a write under a directory that replaced a watched one invalidates the scan, and so does a write after the storage directory is removed and recreated.

**Current behavior:**
As the body records, reproduced by the T99 reviewer on Linux, Node 24.22.3 and on master's watcher at 24.15.0. Not re-run at triage. The per-directory watcher set is keyed by path, so a replaced directory keeps a watcher bound to a dead inode; the root is always marked as seen, so a recreated storage directory is never re-attached. The Board stays stale until restart.

**Desired behavior:**
Both swaps are noticed and the next read reflects the new files. Watch counts do not grow with repeated swaps.

**Key interfaces:**
- `watchStorage` and its Linux resync of the per-directory watcher set
- The root watch setup, which must be able to run again after the storage watch is torn down

**Acceptance criteria:**
The four in the body stand. Add:
- [x] The second half of T99's test waits for the Board to show a marker file before writing into the new directory, not for `DEBOUNCE_MS * 4`

**Environment:** needs Linux. T99 was reproduced and verified in Docker across Node versions; do the same and report which versions ran.

**Out of scope:**
- macOS and Windows watching
- Replacing `node:fs.watch` or adding a dependency
- A process-wide `uncaughtException` handler
