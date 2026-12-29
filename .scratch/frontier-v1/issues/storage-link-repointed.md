---
frontier: ticket
title: A storage directory symlink repointed elsewhere keeps the old target watched
kind: build
status: open
triage: needs-triage
blocked_by: []
---

Found by the review of T109, 2026-11-21. Predates that change.

## What happens

When `.scratch` is a symlink (the one link the driver follows) and is repointed with `ln -sfn`, the old target emits no self event and can still be listed. So every watch stays on the old target, and changes under the new one never invalidate the scan. On Linux this applies to the per-directory watcher in `src/storage/markdown/watcher.ts`. The recursive watch on macOS and Windows is unverified.

## Not yet weighed

Whether it matters: AGENTS.md already accepts that link checks are not atomic against a concurrent swap (T59). Possible routes are a re-sync that compares the link's resolved target with the one it attached to, or calling it out of scope beside T59.

## Acceptance criteria

- [ ] Decide whether a repointed storage link must be followed, and record why
