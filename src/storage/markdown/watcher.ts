import { existsSync, readdirSync, watch, type FSWatcher } from 'node:fs';
import { basename, join, sep } from 'node:path';

import { isEffortSlug, ISSUES_DIR } from './schema.ts';

export interface StorageWatcher {
  close(): void;
}

export interface WatchStorageOptions {
  // Explicitly `| undefined` under exactOptionalPropertyTypes, so the driver can
  // hand its own optional knobs straight through rather than assembling the
  // object one present key at a time.
  readonly debounceMs?: number | undefined;
  readonly settleMs?: readonly number[] | undefined;
  /**
   * Watch the scanned directories one by one even where a native recursive
   * watch exists, so the per-directory set Linux uses can be exercised on any
   * platform. Only `true` exists: nothing may choose the recursive watch where
   * it is not native, which on Linux kills the process (T99).
   */
  readonly perDirectory?: true | undefined;
}

/**
 * Long enough to coalesce the burst a branch switch makes, short enough that a
 * hand edit is live by the time the next call arrives.
 */
const DEFAULT_DEBOUNCE_MS = 50;

/**
 * When to re-drop the scan after a watch attaches, because an event may have
 * been lost while that watch was still warming up.
 *
 * Measured on macOS with twelve probe processes writing in parallel, 180
 * samples per bucket: a write 0ms after `watch()` returned lost the event 14%
 * of the time, 1ms lost 7%, 5ms lost 1%, and 25ms lost none. Under this
 * repository's whole test suite the window is wider: 3 first watches in 15
 * lost every write for 206ms, 257ms and 345ms, which only the last of these
 * three outlasts. What they cost is bounded by three re-scans — 13ms each at
 * this repo's size on a fast core and 18ms on a slow one, per the scan-cost
 * paragraph in AGENTS.md, which is where the hardware spread is recorded — but
 * only a caller reading between every pair of them pays all three. An
 * invalidation drops the scan rather than taking one, so two firing with no
 * read between them cost one re-scan, not two, and a session that first reads
 * after the schedule has run out pays exactly one. Either way it is per
 * attach, not per event.
 */
const DEFAULT_SETTLE_MS: readonly number[] = [50, 250, 1000];

/**
 * Where `{ recursive: true }` is Node's own watch. Elsewhere — Linux — it is
 * `lib/internal/fs/recursive_watch.js`, which from 24.22.0 throws inside its
 * own event callback when a watched directory is replaced by a same-named
 * file (`ENOTDIR`, nodejs/node#66791). No `error` listener sees that throw,
 * so it kills the process; there we watch each directory ourselves instead.
 */
const NATIVE_RECURSIVE = process.platform === 'darwin' || process.platform === 'win32';

/**
 * One non-recursive watch per directory the scan lists under `dir` (ADR 0009):
 * `dir` itself, each Effort directory in it, and each Effort's `issues/` —
 * nothing deeper, and no link followed below `dir`. The set of directories is
 * re-synced on `resync()`, which the caller runs before each invalidation, so a
 * directory created during a debounce is watched before the scan that reads
 * it. Every filesystem call is caught: this runs in our own event callback,
 * which is the whole point. Returns undefined when `dir` cannot be watched,
 * and `resync()` returns false once it cannot be listed.
 *
 * A watch follows an inode, not a path. So a watch whose directory is removed
 * or moved is dropped, with every watch below its path, and the next re-sync
 * watches whatever directory holds the path by then. Linux reports that event
 * under the watched directory's own name, provided no watch on another path
 * held the inode when this one attached, which closing before attaching
 * ensures; an entry of the same name inside it reads the same, and costs only
 * a re-attach and the settle that follows one. Comparing inodes at re-sync
 * instead would miss an `rm -rf` and `mkdir` that reuses the inode number.
 *
 * `onAttach` is called after a re-sync that attached any watch, never for the
 * first set: that one is settled by the caller, which attached it.
 */
function watchDirectories(
  dir: string,
  onEvent: () => void,
  onAttach: () => void,
): (StorageWatcher & { resync(): boolean }) | undefined {
  const watchers = new Map<string, FSWatcher>();
  const drop = (path: string) => {
    for (const [watched, watcher] of watchers) {
      if (watched !== path && !watched.startsWith(path + sep)) continue;
      watcher.close();
      watchers.delete(watched);
    }
  };
  /** The directories the scan lists, parents first; undefined when `dir` cannot be listed. */
  const list = (): string[] | undefined => {
    const found: string[] = [];
    const visit = (path: string, depth: number): boolean => {
      found.push(path);
      if (depth === 2) return true;
      let entries;
      try {
        entries = readdirSync(path, { withFileTypes: true });
      } catch {
        return depth !== 0;
      }
      for (const entry of entries) {
        // A Dirent does not follow links, so a linked Effort or issues/ is not entered.
        if (!entry.isDirectory()) continue;
        if (depth === 0 && !isEffortSlug(entry.name)) continue;
        if (depth === 1 && entry.name !== ISSUES_DIR) continue;
        visit(join(path, entry.name), depth + 1);
      }
      return true;
    };
    return visit(dir, 0) ? found : undefined;
  };
  const attach = (path: string): boolean => {
    try {
      const name = basename(path);
      const watcher = watch(path, (_event, filename) => {
        if (filename === name && watchers.get(path) === watcher) drop(path);
        onEvent();
      });
      watcher.on('error', () => {
        watcher.close();
        if (watchers.get(path) === watcher) watchers.delete(path);
      });
      watchers.set(path, watcher);
      return true;
    } catch {
      return false;
    }
  };
  let started = false;
  const resync = (): boolean => {
    let attachedAny = false;
    // A directory can appear between a listing and its parent's attach, unseen
    // by any watch, so list again while the last pass attached anything.
    for (let pass = 0; pass < 4; pass++) {
      const wanted = list();
      if (wanted === undefined) {
        drop(dir);
        return false;
      }
      const keep = new Set(wanted);
      // Close before attaching: libuv shares one inotify watch per inode and
      // names its events after the path that registered it first, so a moved
      // directory's old watch, closed after the new one opened, would leave the
      // new one reporting itself under the old name.
      for (const [path, watcher] of watchers) {
        if (keep.has(path)) continue;
        watcher.close();
        watchers.delete(path);
      }
      let attached = false;
      for (const path of wanted) {
        if (!watchers.has(path) && attach(path)) attached = true;
      }
      if (!attached) break;
      attachedAny = true;
    }
    if (attachedAny && started) onAttach();
    return watchers.has(dir);
  };
  const close = () => {
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear();
  };
  const live = resync();
  started = true;
  return live ? { close, resync } : (close(), undefined);
}

/**
 * Watch `storageDir` under a resolved workspace and call `invalidate` when it
 * changes. Never writes — only schedules invalidation after debouncing.
 *
 * It lives below the seam because what it does is markdown-driver policy: it
 * watches a directory of files with `node:fs`, at a granularity chosen because
 * a full markdown re-scan is ~13ms at these volumes — measured, see the
 * scan-cost paragraph in AGENTS.md — so nothing is bought by tracking which
 * file moved rather than dropping the scan. A driver over a database
 * would learn that its workspace moved some entirely different way. It names no
 * directory of its own for the same reason — which one to watch is the driver's
 * answer, handed down.
 *
 * If the storage directory does not exist yet, the workspace root is watched
 * until it appears, then the storage watch is attached.
 *
 * **A watch is not live the moment `watch()` returns.** On macOS libuv
 * registers the FSEvents stream off-thread, and multiplexes every watch in the
 * process onto one stream that it tears down and rebuilds whenever a handle is
 * added or removed. A change landing in that gap is dropped outright, never
 * replayed — so waiting longer can never recover it, and a server started and
 * hand-edited immediately would serve a stale Board until the *next* edit. So
 * every successful attach, a re-sync's included, schedules an unconditional
 * invalidation at each delay in the settle schedule: the watcher assumes it
 * missed an event while warming up, rather than trusting a window it cannot
 * observe.
 */
export function watchStorage(
  root: string,
  storageDir: string,
  invalidate: () => void,
  {
    debounceMs = DEFAULT_DEBOUNCE_MS,
    settleMs = DEFAULT_SETTLE_MS,
    perDirectory: forcePerDirectory,
  }: WatchStorageOptions = {},
): StorageWatcher {
  const perDirectory = forcePerDirectory === true || !NATIVE_RECURSIVE;
  const storagePath = join(root, storageDir);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let storageWatcher: StorageWatcher | undefined;
  let resyncDirectories: (() => boolean) | undefined;
  let rootWatcher: FSWatcher | undefined;
  // Held so close() can clear them: a settle timer that outlives the driver
  // keeps a test worker's event loop alive long after the workspace is gone.
  const settleTimers = new Set<ReturnType<typeof setTimeout>>();

  const scheduleInvalidate = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (resyncDirectories?.() === false) {
        storageWatcher?.close();
        storageWatcher = undefined;
        resyncDirectories = undefined;
        watchRoot();
      }
      invalidate();
    }, debounceMs);
  };

  /**
   * Deliberately neither debounced nor conditional on an event having arrived.
   * The whole point is that an event may have been dropped, so there is nothing
   * to react to and nothing to coalesce with.
   *
   * Each pass retries the attach before dropping the scan, because the event a
   * root watch is warming up to miss is "the storage directory appeared" — and
   * losing that one costs more than a stale scan. Nothing would ever call
   * {@link attachStorageWatcher} again, so the storage watch would never take
   * over and every later change would go unseen. Re-attaching here is idempotent:
   * a watch already in place returns immediately.
   */
  const settle = () => {
    for (const delay of settleMs) {
      const settleTimer = setTimeout(() => {
        settleTimers.delete(settleTimer);
        attachStorageWatcher();
        invalidate();
      }, delay);
      settleTimers.add(settleTimer);
    }
  };

  const attachStorageWatcher = () => {
    if (storageWatcher !== undefined || !existsSync(storagePath)) return;
    try {
      if (!perDirectory) {
        const watcher = watch(storagePath, { recursive: true }, () => {
          scheduleInvalidate();
        });
        watcher.on('error', () => {
          watcher.close();
          storageWatcher = undefined;
        });
        storageWatcher = watcher;
      } else {
        const tree = watchDirectories(storagePath, scheduleInvalidate, settle);
        if (tree === undefined) return;
        storageWatcher = tree;
        resyncDirectories = tree.resync;
      }
      rootWatcher?.close();
      rootWatcher = undefined;
      settle();
    } catch {
      // The storage directory may have disappeared between the exists check
      // and the watch.
    }
  };

  /**
   * Waits at the workspace root for the storage directory to appear: at start,
   * and again whenever the per-directory watch finds it gone.
   */
  const watchRoot = () => {
    if (rootWatcher !== undefined) return;
    try {
      rootWatcher = watch(root, (_event, filename) => {
        // One segment deep, so the name a root watch reports can match it
        // whole. A nested path would never match, and the watch would never
        // hand over to the storage one.
        if (filename !== storageDir) return;
        attachStorageWatcher();
        scheduleInvalidate();
      });
      rootWatcher.on('error', () => {
        rootWatcher?.close();
        rootWatcher = undefined;
      });
      // The root watch has the same warm-up gap, and the event it waits for
      // arrives exactly once. Missing "the storage directory appeared" would
      // strand the driver on a scan of a workspace that has since grown one.
      settle();
    } catch {
      // Unusual, but a missing workspace root should not wedge the server.
    }
  };

  attachStorageWatcher();
  if (storageWatcher === undefined) watchRoot();

  return {
    close() {
      if (timer !== undefined) clearTimeout(timer);
      for (const settleTimer of settleTimers) clearTimeout(settleTimer);
      settleTimers.clear();
      storageWatcher?.close();
      rootWatcher?.close();
      storageWatcher = undefined;
      resyncDirectories = undefined;
      rootWatcher = undefined;
    },
  };
}
