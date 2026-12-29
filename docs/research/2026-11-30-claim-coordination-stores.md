# Claim coordination across worktrees without reading them — research

2026-11-30. Ticket: `frontier-v1.worktree-claims`.

This follows [2026-11-30-worktree-claims.md](./2026-11-30-worktree-claims.md), which recommended
that FrontierMCP read sibling worktrees' Ticket files. The maintainer did not approve that, for two
reasons recorded on the Ticket: reading a sibling's working files breaks worktree isolation and the
rule that only known locations are inspected, and its cost grows with worktrees and Tickets, which
that report's 2ms figure (one Ticket in each of nine worktrees) does not establish for a Board. This
document compares three opt-in approaches that read no other worktree's working files. Its
recommendation supersedes that report's; the earlier document is left as written.

Research only. No ADR text and no implementation is proposed.

## Summary

- **Recommendation: C now, B on evidence, A not at all.** Make the convention concrete (pick and
  claim in the main checkout before creating the worktree) and build `reclaim-says-held`. Build B, a
  one-file-per-claim advisory store in the git common directory, only if a double start is observed
  despite the convention. Rule A, refs under `refs/frontier/claims/`, out unless claim state must
  leave the machine.
- **C already gives real compare-and-set for every session that claims in the main checkout**,
  because that is one checkout and ADR 0004's guard applies. Verified by a simulated run that it
  also keeps the merge honest: a claim left uncommitted in the main checkout makes `git merge`
  refuse the worktree's branch until it is released, and a claim committed on `master` merges clean
  and is inherited by every later worktree.
- **B is cheap and safe, and still amends the boundary contracts.** A per-Ticket lookup costs
  0.10–0.18ms on a fast core. A Board of 100 Tickets costs 0.4ms with 10 live records and 2.5ms
  in the worst case, every Board Ticket recorded among 1000 (slow-core figures below). Its
  exclusive create had exactly one winner in 25 rounds of 20 processes, and a `kill -9` at any
  step leaves at most the intended record and an orphan staged file that nothing reads. It reads
  `<root>/.git`, the worktree's admin directory and `<git-common-dir>/frontier/`, all outside
  `.scratch/`.
- **A costs a `git` spawn per Board and two per claim, and can wedge the repository.** A Board
  enumeration is 7–47ms on a fast core, where a warm Board read is 0.01ms, and 29–152ms of CPU
  on an efficiency core. Under the reftable backend a crash-left `tables.list.lock` blocks every ref
  update, the user's own `git commit` included. `push --mirror`, `clone --mirror` and
  `bundle create --all` carry every claim ref.
- **Nothing on the wire identifies a session, and neither store changes that.** Both designs key a
  record on the worktree, which is a fact on disk, and show ages and whether the worktree still
  exists. Neither infers that an agent is gone.

## Method and limits

All experiments ran in disposable repositories under the session scratchpad on git 2.54.0 (Apple
Git-157), Node v24.15.0, macOS 27.2.1, Apple M4 Pro (12 cores, 24GB). Nothing in this repository's
`.git` was created or changed. Scripts (`setup.sh`, `bench.mjs`, `bench2.mjs`, `race-b.mjs`,
`crash-b.mjs`, `discover.mjs`) were throwaway and are not committed; their method is restated here.

- `setup.sh DIR BACKEND N W PACKED` builds a repository with `W` worktrees (the main one counted)
  and `N` claim records. Each record is written three ways: a blob under
  `refs/frontier/claims/<sha256 of the folded name>`, a file of the same name under
  `<common>/frontier/claims/`, and one entry of `<common>/frontier/claims.json`. Backends: `files`
  with loose refs, `files` after `git pack-refs --all`, and `reftable` (`git init
  --ref-format=reftable`).
- `bench.mjs` times each operation as the server would run it: `git` through an async `execFile`,
  B through `node:fs/promises`, reads issued in parallel. It runs from a linked worktree when there
  is one. Each cell is 3 warm-up runs, then 30 timed runs on default QoS, or 15–20 under
  `taskpolicy -b` (efficiency cores). The tables give median / p95 in milliseconds.
- One quirk: macOS `seq 1 0` counts down, so every cell meant to hold no records holds 2, and the
  tables label it N=2. The B lookup in those cells misses, which is the empty case for a lookup. A
  store with no records at all was not run; it can only be cheaper.
- The fast-core grid was 4 record counts × 3 worktree counts × 3 backends, all 36 cells. The
  slow-core pass was cut to five corners at 15–20 runs each, because one cell took about fifteen
  minutes there: each A operation spawns `git`, and a spawn on an efficiency core ran from tens of
  milliseconds to over five seconds.

Limits. One machine, one filesystem (APFS). No Linux or Windows run; hard links, `rename` and
`git` spawn cost all differ there. Other sessions were running on the machine, so treat the p95
column as noisy. Concurrency was tested with real processes; crashes were tested by `kill -9` at
named steps for B, and simulated for A by leaving the lock file a killed `update-ref` would leave,
since killing `git` between its lock and its rename cannot be timed reliably. "Verified" below means
run here; "inferred" means reasoned and not run.

## What opt-in means

**The switch is one key in `.scratch/frontier.yml`**, for example `claims: shared`. The driver
already reads that file once at construction, so the off case adds no system call, no spawn and no
line to any result: every result stays byte-identical. The file is committed, so every worktree
branched from a commit that carries it agrees, and a session cannot be on while its neighbour is
off by accident. Inferred from the driver's current read of the file (`ignoredConfigWarning` in
`src/storage/markdown/driver.ts`); it does mean the file regains a meaning after 2.0 declared it
ignored.

Rejected switches:

- A per-call argument costs tokens in every session's schema, and a session that forgets it misses
  every record silently.
- An environment variable or server flag is per process. Two sessions on one repository could
  disagree, and the one that is off neither writes nor reads.
- The presence of the store would cost a stat of `.git` and up to two reads on every driver
  construction while off, and a store left behind would turn the feature on unasked.

**When it is on but cannot work**, the Board carries one grouped warning and nothing else changes.
That is the case when `<root>/.git` does not exist, including a workspace whose `.scratch/` sits
in a subdirectory of a repository; the design consults `<root>/.git` only and never walks upward.
A bare main repository has no `.scratch/` to serve, but its linked worktrees resolve to it as their
common directory and work normally (verified). A submodule's `.git` file names
`.git/modules/<name>` with no `commondir`, so the submodule's own directory is the common one and
the store is shared only among that submodule's worktrees (verified). An independent clone has its
own common directory and sees nothing from another clone; nothing synchronizes between clones,
and nothing should.

## What advisory means

The record is the minimum needed to say who else is on a Ticket:

| Field | Source |
| --- | --- |
| `ticket` | the Ticket's id, or its full name `<effort>.<name>`, as stored |
| `worktree` | the admin id from the worktree's own `.git` file (`<common>/worktrees/<id>`), or `main` |
| `path` | the workspace root as the server resolved it |
| `by` | the claim's `by`, as given |
| `at` | FrontierMCP's clock when the record was written |

No branch is recorded. Under reftable a worktree's `HEAD` file is the stub `ref:
refs/heads/.invalid` (verified), so reading a branch needs a ref reader or a spawn.

The Markdown still decides everything it decides today: Status, holder, the Frontier, Board order,
what a claim refuses. A record never refuses a claim, never takes a Ticket off the Frontier, and is
never read as a Ticket's Status. A claim that finds another worktree's record succeeds here and
says so. Disagreements resolve this way:

- A record from another worktree beside a Ticket open or claimed here is reported. That is the
  point of the store.
- A record beside a Ticket resolved or dropped here is not shown: this checkout's Markdown says the
  work is done.
- A record naming this worktree while this worktree's Markdown says the Ticket is not claimed is
  stale. A read ignores it, because reads never mutate files, and this worktree's next write to
  that Ticket removes it.
- A hand edit of the Markdown is never checked against the store.

What the reader is told: the word "advisory", the verb "recorded", the worktree, the holder string
as written and its age. Never "held", "locked" or "owned".

## The designs

The key in both stores is the SHA-256, in hex, of the Ticket's id or full name, case-folded with
the same `toLowerCase` `src/names.ts` uses. A fixed 64-character `[0-9a-f]` name disposes of every
encoding problem the earlier report found: spaces and other characters in an Effort slug, the
ref-format rules, case folding on APFS, a name that collides as a directory against a file, and
Windows device names. The readable name lives in the record. Two worktrees whose branches name one
Ticket differently, after a rename, produce two keys and are not matched; that is stated, not
fixed.

### A. Refs under `refs/frontier/claims/`

- **Claim.** After the Markdown claim lands, `git hash-object -w --stdin` writes the record blob and
  `git update-ref refs/frontier/claims/<key> <blob> ""` creates the ref only if it is absent. On
  failure, `git for-each-ref --format=%(raw) <ref>` reads the holder. If it names this worktree,
  the record is refreshed with `update-ref <ref> <new> <old>`. If its worktree's admin directory is
  gone, it is replaced the same way. Otherwise the claim result carries the advisory line. That is
  two spawns on a fresh claim and up to four on a collision.
- **Release, resolve, drop.** After the Markdown write, read the ref, and if it names this
  worktree, `update-ref -d <ref> <old>`. Two spawns.
- **Reopen.** Nothing. A reopened Ticket is open, and its next claim records it.
- **Per-Ticket read** (`get_tickets` header, or the collision check). One `for-each-ref` spawn.
- **Board.** One `git for-each-ref --format=%(refname)%00%(raw)%00 refs/frontier/claims/` spawn,
  plus worktree liveness, either from the files in `<common>/worktrees/` or a second spawn of
  `git worktree list --porcelain`.
- **Cleanup.** Nothing automatic. A human runs `git update-ref -d`. Superseded blobs become
  unreachable and `git gc` prunes them after `gc.pruneExpire` (two weeks by default).
- **Needs** a `git` binary on `PATH`, `node:child_process` in the driver (no module under `src/`
  imports it today, verified by grep), and handling for git missing, git failing, and a ref left
  locked.

**Reading refs without a spawn is a trap.** Verified: after `git gc` the loose ref file is gone and
the ref is a line in `packed-refs` (with a `# pack-refs with: peeled fully-peeled sorted` header),
and its blob has moved from `objects/xx/` into a pack, so reading a record means parsing pack
indexes and resolving deltas. Under reftable the refs are in a binary table format. The spawn-free
reader in `bench.mjs`, which reads loose refs and loose objects only, found 0 of 1000 records in
every packed and reftable cell. Writing without a spawn is worse: it would have to reimplement git's
locking. A spawn-free A is a second git implementation, and it would break on the next storage
change git makes.

### B. A store in the git common directory

Layout: `<common>/frontier/claims/<key>`, one small text file per record, and
`<common>/frontier/tmp/` for staged files. No lock file of any kind.

- **Finding the common directory, without git.** Read `<root>/.git`. A directory is the common
  directory. A file holds `gitdir: <admin>`, absolute or relative (`--relative-paths`); if
  `<admin>/commondir` exists, it names the common directory relative to `<admin>`, and otherwise
  `<admin>` itself is the common directory (a submodule, or `--separate-git-dir`). Verified on a
  main checkout, absolute and relative linked worktrees, a bare repository's worktree, a submodule,
  a directory with no `.git`, and a subdirectory with its own `.scratch/`. `GIT_DIR` and
  `GIT_COMMON_DIR` are not honoured.
- **Claim.** After the Markdown claim lands: unlink the staged name, then create it with `wx`
  (the rule for staged files already in AGENTS.md), then `link()` it to `claims/<key>`. A link
  refuses an existing target and publishes the file whole: the same exclusive create
  `create_tickets` uses. On `EEXIST`, read the record. If it names this worktree, refresh it by
  `rename`. If the worktree it names has no admin directory any more, rename the record aside into
  `tmp/`, check that the aside copy is the record that was judged, and link the new one. Otherwise
  report it. Unlink the staged name.
- **Release, resolve, drop.** After the Markdown write: read the record; only if it names this
  worktree, rename it aside and unlink it. A record that names another worktree is never touched by
  this worktree's writes.
- **Reopen.** Nothing.
- **Per-Ticket read.** One `readFile` of `claims/<key>`; `ENOENT` is the common answer.
- **Board.** `readdir(claims/)`, hash the Board's own Ticket names, read only the records whose
  names match. Cost follows the Board, not the store.
- **Cleanup.** A staged or aside file older than 30 seconds is unlinked on sight by a write, as
  ADR 0004's guard is. A record whose worktree is gone is replaced by the next claim of that Ticket.
  A human may delete any file in `<common>/frontier/` at any time and loses nothing the Markdown
  does not hold.
- **The single-file alternative** (`claims.json`, all records in one file) reads faster at 1000
  records (0.5ms against 18ms for reading every file), but every write is a read-modify-write of
  one shared file. It would need ADR 0004's revision-keyed guard, and every claim in the repository
  would contend on it. One file per record makes each claim independent and needs no guard. The
  single file's read advantage over the Board read (0.5ms against 2.5ms) exists only at a
  thousand records; at ten, both are a few tenths of a millisecond.

### C. No integration

FrontierMCP stays unaware of other worktrees. The convention, written into the tracker doc and the
orchestration rules:

1. Choose work from the main checkout's Board, and claim it there, with a session-distinct `by`.
   ADR 0004's guard makes that claim compare-and-set against every other session claiming there.
2. Then create the worktree and build in it, passing it as `root` for every other tracker call.
3. Either commit the claim on `master` before creating the worktree, or release it in the main
   checkout immediately before merging. If neither happens, `git merge` refuses ("Your local
   changes … would be overwritten"), which is the backstop rather than a failure.

Simulated here by hand-editing frontmatter as the server writes it (verified):

| Claim in main | A worktree created later sees | Main's Board | Merge of the worktree's resolve |
| --- | --- | --- | --- |
| uncommitted | `open` | `claimed` | refused until main's file is restored |
| committed on `master` | `claimed` | `claimed` | clean, ends `resolved` |

Where C fails: any session that creates its own worktree and claims inside it, without going
through the main checkout. T3 threads and harness-made agent worktrees are that kind of session
unless their prompts follow the rule. A worktree created before the claim was committed does not
see it. And the current orchestration rule ("every FrontierMCP tool call passes that worktree as
`root`") needs one stated exception, the claim.

## Measurements

Commands, per cell: `./setup.sh DIR BACKEND N W PACKED`; `node bench.mjs DIR LABEL 30`;
`node bench2.mjs DIR LABEL 30 100` for the Board read and `git worktree list`; and the same two
under `taskpolicy -b` with 15 or 20 runs. The packed cells are the loose repositories after
`git pack-refs --all`. The A operations are:

- lookup: `git for-each-ref --format=%(raw) refs/frontier/claims/<key>`
- enumerate: `git for-each-ref --format=%(refname)%00%(raw)%00 refs/frontier/claims/`
- write: `git hash-object -w --stdin` then `git update-ref <ref> <oid> ""`
- clear: `git update-ref -d <ref> <oid>`

The B operations are common-directory discovery plus, for a lookup, one `readFile`; for enumerate,
`readdir` and every record read in parallel; for the single file, one `readFile` and `JSON.parse`;
for the Board read, `readdir`, 100 hashes and the matching reads; for liveness, `readdir` of
`<common>/worktrees/`, each `gitdir` read and its target stat'ed; for a write, stage, link, unlink;
for a clear, one unlink. The liveness figure includes the stat of each target, which section 2
recommends leaving out, so the recommended check costs less than the column shows.

### Fast cores (default QoS), median / p95 ms

A, refs. W=1 unless stated. "Spawn-free" is the loose-only reader, with records found.

| Backend, N | Lookup | Enumerate | Write | Clear | Spawn-free |
| --- | --- | --- | --- | --- | --- |
| files loose, 2 | 7.6 / 8.0 | 7.7 / 8.1 | 14.0 / 14.8 | 6.7 / 7.1 | 0.26 (2 of 2) |
| files loose, 10 | 7.2 / 7.5 | 7.4 / 8.2 | 14.4 / 15.0 | 6.9 / 7.4 | 0.61 (10) |
| files loose, 100 | 8.7 / 9.9 | 10.8 / 11.6 | 16.3 / 19.1 | 7.8 / 9.5 | 4.0 (100) |
| files loose, 1000 | 24.0 / 26.6 | 47.2 / 49.9 | 14.1 / 15.2 | 6.8 / 7.5 | 37.1 (1000) |
| files loose, 1000, W=50 | 24.4 / 28.0 | 47.0 / 53.0 | 14.1 / 15.1 | 6.7 / 7.2 | 37.8 (1000) |
| files packed, 2 | 7.1 / 8.2 | 7.1 / 7.6 | 14.7 / 18.2 | 6.9 / 9.6 | 0 found |
| files packed, 10 | 7.3 / 8.2 | 7.2 / 7.7 | 14.3 / 15.6 | 6.8 / 7.3 | 0 found |
| files packed, 100 | 7.2 / 8.1 | 9.3 / 10.9 | 14.4 / 15.1 | 6.9 / 7.2 | 0 found |
| files packed, 1000 | 7.0 / 7.5 | 30.9 / 36.1 | 14.4 / 15.5 | 6.9 / 7.2 | 0 found |
| files packed, 1000, W=50 | 7.6 / 10.0 | 30.4 / 31.4 | 17.1 / 18.2 | 8.3 / 8.8 | 0 found |
| reftable, 2 | 6.7 / 8.0 | 6.8 / 7.2 | 15.0 / 16.6 | 7.9 / 8.8 | 0 found |
| reftable, 10 | 7.3 / 8.2 | 7.4 / 8.6 | 15.6 / 19.8 | 7.5 / 9.9 | 0 found |
| reftable, 100 | 7.2 / 8.1 | 9.3 / 10.3 | 15.4 / 15.9 | 7.7 / 8.2 | 0 found |
| reftable, 1000 | 7.0 / 7.6 | 30.0 / 31.9 | 15.4 / 16.7 | 7.7 / 8.5 | 0 found |
| reftable, 1000, W=50 | 8.5 / 9.5 | 30.6 / 32.5 | 16.4 / 17.9 | 8.3 / 10.1 | 0 found |

Worktree liveness for A by spawn, `git worktree list --porcelain`: 8.6 / 10.6 at W=10, 11.6 / 12.4
at W=50 (files) and 15.7 / 16.6 at W=50 (reftable). The full 36-cell grid ran; W moved no A
number by more than the run-to-run noise, so the other W rows are omitted.

B, common-directory store. Backend does not affect B; these are the files-backend repositories.
"Board" is a Board of 100 Tickets (`eff.t1`..`eff.t100`), reading only matching records.

| N, W | Lookup | Read every record | Single file | Board (hits) | Liveness | Write | Clear |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2, 1 | 0.10 / 0.16 (miss) | 0.21 / 0.31 | 0.13 / 0.16 | — | 0.18 / 0.24 | 0.36 / 0.48 | 0.04 / 0.06 |
| 10, 10 | 0.13 / 0.19 | 0.28 / 0.32 | 0.12 / 0.20 | 0.40 / 0.67 (10) | 0.32 / 0.41 | 0.36 / 0.41 | 0.04 / 0.06 |
| 100, 50 | 0.17 / 0.19 | 1.94 / 2.16 | 0.20 / 0.22 | 2.11 / 2.38 (100) | 1.17 / 1.32 | 0.36 / 0.39 | 0.05 / 0.06 |
| 1000, 1 | 0.17 / 0.18 | 17.7 / 18.8 | 0.47 / 0.51 | — | 0.17 / 0.23 | 0.36 / 0.38 | 0.05 / 0.06 |
| 1000, 50 | 0.17 / 0.19 | 17.7 / 18.8 | 0.50 / 0.53 | 2.45 / 2.61 (100) | 1.17 / 1.39 | 0.39 / 0.51 | 0.05 / 0.09 |

The Board column is the read a built B would do. "Read every record" is the naive enumeration,
kept to show why a Board must not do it: at 1000 records it exceeds the whole re-scan.

### Efficiency cores (`taskpolicy -b`), median / p95 ms

The machine's load average was 18 to 62 (12 cores) through every slow-core run, from other
sessions. Wall time on an efficiency core under that load measured the scheduler more than the
store: the same B Board read, repeated three times, gave medians of 1.4ms, 59ms and 224ms. So this
section gives CPU time first, which does not move with load, and wall time second, as observed.

CPU time, median / p95 ms. For A, the `git` child's user + system time from
`getrusage(RUSAGE_CHILDREN)` (`cpu-a.py`, 20 spawns); it leaves out the parent's fork, exec and
pipe work, so wall time is always higher. For B, `process.cpuUsage()` across the whole Node process,
libuv's threads included (`cpu-b.mjs`, 40 runs).

| Operation | Records, W | Fast cores | Efficiency cores |
| --- | --- | --- | --- |
| A lookup, packed | 10, 10 | 5.9 / 6.7 | 30.2 / 44.8 |
| A lookup, reftable | 10, 10 | 6.4 / 7.7 | 28.4 / 47.2 |
| A lookup, packed | 1000, 50 | 5.9 / 6.9 | 31.3 / 35.5 |
| A lookup, reftable | 1000, 50 | 6.0 / 7.1 | 44.2 / 49.4 |
| A lookup, loose | 1000, 50 | 20.6 / 31.9 | 86.4 / 146.3 |
| A enumerate, packed | 10, 10 | 6.0 / 6.5 | 28.9 / 34.7 |
| A enumerate, reftable | 10, 10 | 6.3 / 7.5 | 42.2 / 50.5 |
| A enumerate, packed | 1000, 50 | 26.6 / 31.5 | 110.1 / 205.6 |
| A enumerate, reftable | 1000, 50 | 26.1 / 38.4 | 107.5 / 230.5 |
| A enumerate, loose | 1000, 50 | 40.9 / 54.2 | 152.0 / 292.5 |
| B lookup | 10, 10 | 0.22 / 0.47 | 0.48 / 1.78 |
| B lookup | 1000, 50 | 0.21 / 0.56 | 0.49 / 1.05 |
| B Board of 100 | 10, 10 (10 hits) | 1.0 / 1.7 | 1.5 / 2.7 |
| B Board of 100 | 1000, 50 (100 hits) | 6.9 / 8.3 | 9.1 / 10.9 |

Wall time under load, `taskpolicy -b`, median / p95 ms, 15–20 runs, from `bench.mjs` and
`bench2.mjs`. Ranges span the cells run (N=2 at W=1, and N=1000 at W=50, across backends).

| Operation | Median | p95 |
| --- | --- | --- |
| A lookup | 51 – 787 | 2,200 – 14,100 |
| A enumerate, N=2 | 51 – 94 | 1,400 – 25,300 |
| A enumerate, N=1000 | 1,525 – 1,740 | 5,200 – 6,900 |
| A write (hash-object + update-ref) | 108 – 1,081 | 1,500 – 20,800 |
| A clear | 49 – 396 | 970 – 13,800 |
| `git worktree list --porcelain` | 38 – 62 | 710 – 2,990 |
| B lookup | 0.4 – 32 | 0.8 – 720 |
| B Board of 100, 10 hits | 1.3 – 224 | 2.9 – 764 |
| B Board of 100, 100 hits | 7.8 – 296 | 20 – 1,465 |
| B write | 1.3 – 16 | 3.3 – 239 |
| B clear | 0.16 – 1.3 | 0.2 – 44 |

Both designs suffer under load, but differently. B's worst wall times come from waiting for a
core, not from work: its CPU time stays at 0.5ms for a lookup and 1.5–9ms for a Board. A pays
30–45ms of CPU for a spawn before any waiting, and its p95 under load ran to seconds in every
cell.

### Against the budget

The repository's own numbers (AGENTS.md, scan-cost paragraph): a re-scan is 12.94ms median on a
fast core at the size measured there, about 0.08ms per Ticket on a fast core and 0.46ms on an
efficiency core; a warm Board read off the cache is 0.01ms. Today a Board after a quiet period is
that warm read. Either store adds a fresh read to every Board, because neither can be watched by
the existing watcher without widening what it watches.

| Board, 100 Tickets | Added on a fast core (wall) | As re-scans | Added on an efficiency core (CPU) | As Tickets of scan at 0.46ms |
| --- | --- | --- | --- | --- |
| A, 10 records, one spawn | 7.4 | 0.6 | 29 – 42 | 63 – 91 |
| A, 10 records, plus liveness spawn | 16 | 1.2 | 29 – 42 + a second spawn, not measured | more |
| A, 1000 records | 30 – 47 | 2.3 – 3.6 | 108 – 152 | 230 – 330 |
| B, 10 records, plus liveness | 0.7 | 0.05 | 1.5 + liveness | 3 + liveness |
| B, 1000 records, all 100 recorded, plus liveness | 3.6 | 0.3 | 9.1 + liveness | 20 + liveness |

Liveness for B is 0.2–1.2ms wall on a fast core from 1 to 50 worktrees and was not measured
separately as CPU time. Against a warm Board read of 0.01ms, every row is a large multiple; against
a re-scan, B is a small fraction and A at realistic volume is about a whole one, paid on every Board
whether or not anything changed.

A per-Ticket lookup, on a claim or one `get_tickets`, is 7ms (fast) to 30–45ms CPU (efficiency)
for A, and 0.1–0.5ms for B. A claim write adds 14–17ms fast for A, two spawns, and 0.4ms for B.

**Off, both designs cost nothing**: the switch is read in the same `frontier.yml` read the driver
already makes, and no other code runs. Inferred from the design, since nothing is built to measure.

## The eight points

### 1. End-to-end complexity

Code paths each store needs: discover the common directory; write on claim; refresh on re-claim;
clear on release, resolve and drop; nothing on reopen; read on claim; read on `get_tickets`; read on
the Board; judge worktree liveness; sweep staged files; render four lines; and the `frontier.yml`
switch with its warning when the switch cannot work. A adds a spawn wrapper, git-missing and
git-failing handling, and the lock-wedge message.

Placement. Both belong below the seam, as part of the markdown driver: a store of records keyed by
Ticket name is storage, and above the seam only three modules may import `node:fs`. The seam gains
two members, roughly `claimRecords(names)` and a record/clear step inside the claim, release,
resolve and drop writes, so a SQLite driver would implement the same pair. Records cross the seam as
data; the tool layer renders them.

Contracts amended, both designs:

- "Only known locations are inspected" gains `<root>/.git`, the worktree's admin `commondir`,
  `<common>/worktrees/` and `<common>/frontier/`.
- "Scope stops at `.scratch/`" stops being literally true.
- "Markdown is canonical" gains a sentence on advisory state that is not canonical.
- The `frontier.yml` bullet: the file has a meaning again.
- Board rendering rules: a suffix on a Board line and grouped warnings.
- The claim result: a new line, like `reclaim-says-held`'s.
- The tracker doc, with its revision raised; CONTEXT.md if "advisory record" becomes a term.

A also amends "No lock files, ever" in practice, since git's `.lock` files are now FrontierMCP's
too, and adds `child_process` to a project with none.

Rough size, inferred: B is about 300–350 lines of source (discovery 40, store 150, driver wiring
60, rendering 50, switch 20) and A about 400. Tests: B needs about 12 in-process cases through the
harness (every layout above, switch off byte-identical, collision line, stale-worktree line,
replacement, release clearing only its own record, staged-file sweep) and one cross-process test
for the exclusive create, which qualifies under the "genuine concurrency" exception and joins the
second vitest group. A needs the same, plus git on every CI runner. Both need Linux and Windows
platform acceptance: hard links, rename and the `.git` file format are platform-sensitive.

### 2. Stale claims without session identity

Facts available without reading another worktree's working files:

- Whether `<common>/worktrees/<id>` still exists. `git worktree remove` and `git worktree prune`
  delete it (verified). This is the strongest fact either design has.
- Where that admin directory's `gitdir` file points. Stat'ing that target answers what `git
  worktree list` calls prunable, but it touches the sibling's path. I would leave it out, and tell
  the reader to run `git worktree prune` instead.
- `at`, written by FrontierMCP's clock, and the record's age from it.
- For A only, within the same spawn, whether a branch exists (`refs/heads/` in the same
  `for-each-ref`). B cannot read a branch without parsing refs, which is the trap above.

Never to be inferred: that the agent is dead; that a `by` names one session (`claude` appears in
98 `claimed_by` lines added across every ref in this repository, T3's checkpoint snapshots
included, and `claude-orchestrator-wave-1` in 52); that an
old record is abandoned; that a merged or deleted branch means the work is done; that a live
process means a live agent.

Generic `by` matters less here than it seems. The record's identity is the worktree, so two
worktrees both claiming as `claude` are still two records with two worktrees named. Two sessions in
one checkout with one `by` is `reclaim-says-held`'s case, not the store's.

What clears a stale record:

- the recording worktree's own release, resolve or drop of that Ticket;
- the next claim of that Ticket from anywhere, but only when the recorded worktree's admin
  directory is gone, which is a fact rather than a judgement;
- a human, with `rm` (B) or `git update-ref -d` (A).

Never a read, and never age. A crashed agent in a worktree that still exists keeps its record until
someone releases it there or removes the worktree; the Board shows its age, as the 24h claim flag
does today. A merged branch's worktree is normally removed at session closeout, and from then on
its records are replaceable by the next claim.

### 3. Cost and scaling

See the tables. Live records are bounded by concurrent sessions, so 10 is realistic and 1000 is a
stress figure. On a fast core, for a Board at 1000 records, A costs 30ms (packed or reftable) to
47ms (loose) for the enumeration spawn alone, plus 12–16ms if liveness comes from a second spawn;
B costs 2.5ms with every Board Ticket recorded, plus 0.2–1.2ms of liveness from 1 to 50
worktrees. At 10 records A is still 7ms, the floor of one spawn, and B is 0.4ms. A single lookup
is 7–24ms for A and 0.10–0.18ms for B. A write is 14–17ms for A and 0.36–0.39ms for B.

Loose refs are the worst case for A because `for-each-ref` reads one file per ref, and even a
single-ref lookup at 1000 loose refs cost 24ms. `git pack-refs` or `gc` fixes that, but A writes
loose refs on every claim, so a store with many records drifts back toward the loose numbers until
the next `gc`. At ten records the backends are indistinguishable.

The Board number is the one that decides. A warm Board read is 0.01ms today; under A every Board
pays at least one spawn, about 7ms fast, because a ref store cannot be watched by the existing
watcher and caching it would be stale by construction. B reads fresh too, but its fresh read stays
under a re-scan at every size measured, on both kinds of core in CPU time, and on a realistic store
(10 records) it is under a millisecond on a fast core. Under heavy load neither store is fast in
wall time; B's delays were waiting for a core, A's were waiting plus 30–45ms of work.

### 4. Concurrency and crash safety

Race-safety of create, real concurrent processes (verified):

| Store | Rounds | Contenders per round | Rounds with exactly one winner |
| --- | --- | --- | --- |
| B, `link()` | 25 | 20 processes | 25; every loser read the winner's record |
| A, files backend | 25 | 20 processes in two worktrees | 25; no `.lock` left |
| A, reftable | 25 | 20 processes in two worktrees | 25; no `.lock` left |

Crash at each step, B (`kill -9` while the process is held at that step; verified):

| Killed after | Left behind | Next claim by another worktree |
| --- | --- | --- |
| unlink of staged name | nothing | records |
| staging (`wx`) | one staged file in `tmp/` | records |
| `link` | the record (intended) and the staged file | told "recorded in wtA" |
| staged-file unlink | the record (intended) | told |
| rename-aside of a gone worktree's record | two files in `tmp/`, no record | records |
| rename-aside during a clear | one file in `tmp/`, no record | records |

Nothing in `tmp/` is read by anything, and no file's existence blocks any later operation, so
nothing wedges. The order Markdown-first, record-second means a crash between them loses the record,
which degrades to today's behaviour, rather than leaving a record for a claim that never landed.

Crash, A (simulated by leaving the lock file; verified): a stale `refs/frontier/claims/a.lock`
under the files backend blocks updates and deletes of that ref only, with `Unable to create …
File exists`. A stale `reftable/tables.list.lock` blocks every ref update in the repository, and
`git commit` then fails with `fatal: cannot lock references`. A FrontierMCP crash at the wrong
moment would stop the user committing until someone deletes a file inside `.git`.

### 5. Privacy and git boundaries

Verified with a ref record and a store file side by side:

| Command | A (`refs/frontier/claims/*`) | B (`<common>/frontier/`) |
| --- | --- | --- |
| `git push`, `--all`, `--tags` | not sent | not sent |
| `git push --mirror` | sent | not sent |
| `git clone`, `clone --local` | not copied | not copied |
| `git clone --mirror` | copied | not copied |
| `git fetch` (default refspec, or `+refs/*:refs/*` into a non-bare clone) | not fetched | not fetched |
| `git fetch origin '+refs/frontier/*:refs/frontier/*'` | fetched | not fetched |
| `git bundle create --all` | included | not included |
| `git gc --prune=now`, `git prune`, `git maintenance run` | ref kept, blob kept | untouched |
| `git worktree prune`, `git worktree remove` | ref kept | untouched |
| `git status`, `status --ignored` | silent | silent |

A human sees A with `git for-each-ref` or `git show-ref` (verified) and can delete it with `git
update-ref -d`; B is visible only to someone listing `.git`. B leaves the machine only when a person
copies the `.git` directory itself (`cp -R`, a backup, a synced folder). A leaves it under the
mirror and bundle commands, which people do run to back up or move a repository.

Precedent for B. This repository's own common directory already holds other tools' state: Cursor
(`.git/cursor/`, 1.8MB), GitKraken (`.git/gk/`) and T3 (`.git/t3-checkpoint-indexes/`), all plain
files, all unknown to git (observed). T3 also keeps 337 refs under `refs/t3/` (the earlier report)
and Codex keeps refs under `refs/codex/`. Keeping private state in the common directory is common
practice, and git ignores unknown files there.

### 6. Paths outside `.scratch/`, and no git

Both designs read `<root>/.git` (a stat, and a read when it is a file) and `<admin>/commondir` when
the root is a linked worktree. B reads and writes under `<common>/frontier/` and lists
`<common>/worktrees/`. A writes into git's object store and ref store through `git`, and reads
whatever git reads. Neither reads any file in any other worktree's working tree.

With the switch off, none of this is inspected. With it on and no `.git` at the root, nothing is
inspected beyond the one stat, and the Board says the switch has no effect.

So "Only known locations are inspected" survives in its form, a fixed list, but the list grows past
`.scratch/`. "Scope stops at `.scratch/`" does not survive as worded. That is the cost the
maintainer named in the first objection, and no design that coordinates worktrees avoids it: the
only directory all worktrees of a repository share is the common directory.

### 7. Agent experience

Token counts are bytes / 4, rounded, the method of `test/support/tokens.ts`. Wording is
illustrative.

| When | Line | Tokens |
| --- | --- | --- |
| A claim finds another worktree's record | `advisory, not a lock: worktree wt-shared-b recorded a claim on eff.shared by agent-B at 2026-11-30T18:02:20Z. Check with whoever runs it before you start, or release here.` | 43 |
| A claim replaces a gone worktree's record | `advisory record replaced: it named worktree wt-old, which no longer exists.` | 19 |
| Board line suffix | `  also claimed in wt-shared-b 2h ago` | 9 |
| Board warning, gone worktrees | `advisory claim records: 3 name worktrees that no longer exist (wt-a, wt-b, wt-c); the next claim of each replaces it, or delete <git-common-dir>/frontier/claims/` | 40 |
| Board warning, switch on without git | `shared claims are on in frontier.yml, but this root has no .git; claims are not shared` | 22 |
| `reclaim-says-held` | `eff.other re-claimed: already held by claude since 2026-11-30T18:02:28Z` | 18 |

The lines are the same for A and B; only their cost differs. What the agent does next: on a
collision line, stop and ask, or pick another Ticket, and never treat the record as permission to
proceed or a reason to release someone else's claim. On a Board suffix, prefer another takeable
Ticket. On the gone-worktree warning, nothing; the next claim tidies it.

Under C the agent sees nothing new. The convention lives in the tracker doc and the orchestration
rules, and the failure surfaces as a refused merge, before any work is lost, when the claim was
left uncommitted in the main checkout.

Evidence from this repository on where claims are made. It is thin, and I say so:

- Claims rarely reach a commit, because a Ticket is claimed and resolved inside one worktree and
  committed resolved. Across every local and remote branch, one commit adds a `claimed_by` line.
  T3's checkpoint refs, which snapshot working trees, add 150 such lines, but they cannot be
  attributed to a checkout without more work than this report did.
- The main checkout holds two standing claims, on T60 and T79, by `claude` since 2026-11-18,
  committed on `master` in `d690439`. Decision Tickets are claimed in the main checkout.
- The orchestration rule in AGENTS.md puts the claim in the worktree, so build Tickets are claimed
  there by design.
- No double start appears in history. Across every local and remote branch, seven non-merge
  commit subjects occur twice (T21, T66, T69, T77, T85, T104 and one ids commit), and each pair
  shares its author timestamp to the minute: rebased copies, not two sessions doing one Ticket.
  Two sessions that collided and threw one result away would leave no trace here, so this bounds
  the problem from below only.

So most collisions C would have to prevent come from build work claimed inside worktrees, and
moving that one call to the main checkout removes them for every session that follows the rule.

### 8. Composition with `reclaim-says-held`

Independent, and it should come first under every option. It closes the case no store touches: two
sessions in one checkout passing one `by`. It needs no store, no new location and about 18 tokens.

It also strengthens C. Under C every claim happens in one checkout, so the only collisions left
are exactly the same-`by` ones `reclaim-says-held` reports. C plus `reclaim-says-held` covers
every session that claims in the main checkout, with compare-and-set rather than advice. A store
then only adds value for sessions that bypass the convention, which lowers the value of A and B.

## Failure modes

B:

- Concurrent claims in two worktrees within milliseconds: both Markdown claims land, one record
  wins, and the loser is told. Detection, not exclusion.
- A worktree deleted with `rm -rf` and never pruned keeps its admin directory, so its records look
  live with a growing age until `git worktree prune`.
- A Ticket renamed on one branch: two keys, no match.
- A volume without hard links (FAT, exFAT, some network mounts): the link fails. Treat it as
  `TicketStorageUnusable` already is, a named failure, but on an advisory write: warn and continue.
- A clock jump distorts ages and nothing else, because nothing acts on them.
- A user who deletes `<common>/frontier/` loses advice, never Tickets.
- Disk full or `EACCES` on the common directory: the Markdown claim has landed, the record write
  fails, the result says the record was not written.

A, in addition: `git` not on `PATH` (a GUI client's stripped environment, as the pre-commit hook
already shows) silences the feature; a stale `.lock` wedges one ref, or under reftable the whole
repository; spawn latency on a slow core lands on every Board; mirror and bundle commands carry the
records off the machine.

C: a session that ignores the convention is invisible until merge; a worktree created before the
claim was committed misses it; a claim left in the main checkout blocks the merge until released.

## Recommendation

Adopt C, with `reclaim-says-held`, now. Write the convention into the tracker doc and the
orchestration rules: claim in the main checkout before creating the worktree, then commit that
claim or release it at merge time.

The evidence that decides it:

1. C gives compare-and-set, not advice, to every session that follows it, at zero code, no
   contract change outside the orchestration rules and the tracker doc, and zero runtime cost.
   Neither store can do better than advice, because a store that refused claims would be the
   authoritative second tracker this research was told not to build.
2. No double start is visible in this repository's history, and the collision the earlier report
   reproduced is the one C's rule removes: two sessions claiming inside two worktrees.
3. If a store is ever needed, B dominates A on every measured axis: sub-millisecond lookups
   against a spawn, a Board read inside the re-scan budget against one at or above it, no lock to
   wedge, nothing carried by `--mirror` or `bundle`. A wins only if claim state must travel to
   another machine, which is a different product.

What would change this: an observed double start (two branches resolving one Ticket, or a merge
conflict on a Ticket file) among sessions that followed C; or regular use by sessions that cannot
claim in the main checkout, such as several humans or tools on one machine with their own worktree
habits. Either would justify B, opt-in, as specified here.

## Decisions for the maintainer

1. Is the convention, claim in the main checkout before the worktree, acceptable as the
   orchestration rule's one exception to "every call passes the worktree as `root`"? Recommended:
   yes.
2. Under C, is a claim committed on `master` before branching, or released at merge? Recommended:
   released at merge, because the main checkout is often dirty and a commit per claim is noise;
   commit only when worktrees outside the orchestrator's control will branch meanwhile. The
   release and the merge should be one step: between them, the main checkout's Board shows the
   Ticket open. The worktree needs no claim of its own, since `resolve` is accepted from `open`.
3. Does `reclaim-says-held` ship first, independent of this decision? Recommended: yes.
4. If B is ever built, may FrontierMCP read `<root>/.git` and write under
   `<git-common-dir>/frontier/`, amending "Scope stops at `.scratch/`"? Recommended: only then,
   and by ADR.
5. If B is built, is `frontier.yml` the switch? Recommended: yes, a committed key, so every
   worktree agrees.
6. If B is built, may a claim replace a record whose worktree's admin directory is gone?
   Recommended: yes. It is a fact on disk, and the Markdown still decides the claim.
7. Is A ruled out unless claim state must leave the machine? Recommended: yes.
