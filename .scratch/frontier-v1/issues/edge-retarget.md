---
frontier: ticket
title: A stored Edge whose local target disappears silently retargets to an id elsewhere
kind: build
status: open
triage: needs-triage
blocked_by: []
---

First noted in thread `f1d8bbf3-5ee6-41dc-a19a-2b7e2c17ed21`, position 31: "a stored Edge takes the first
step that matches. If a local `cache` is deleted or excluded while some Ticket carries `id: cache`,
the Edge retargets silently instead of dangling." `graph-diagnostics` lists it as out of scope and
asks for it to be filed separately if it reproduces. It reproduces.

## Problem

`edge()` in `src/names.ts:308` resolves a stored Edge nearest first: `<effort>.<name>`, then a name
in the holding Ticket's own Effort, then an id anywhere. The first step that matches wins. When the
local Ticket an Edge was written against stops being a Ticket, the next step answers instead, and
the Edge now names a different Ticket in another Effort. Nothing on the Board says so: no `?`, no
dangling count, no warning.

Tool input does not behave this way. `input()` at `src/names.ts:315` raises `AmbiguousName`
(line 327) when a string is both an id and a bare name. A stored Edge never gets that check, and the
stored form makes the case reachable: `shortest()` at `src/names.ts:347` stores a local target bare
(`cache`) even while another Ticket carries `id: cache`, because the bare form resolves locally at
write time.

Only a hand edit, or a file becoming excluded, can remove the local Ticket. Both are legal here.

## Evidence

Reproduced on master `67428bf` in a throwaway workspace outside the repository, files written by
hand, read with `get_board`:

- `alpha/issues/cache.md` (resolved), `alpha/issues/user.md` with `blocked_by: [cache]`, and
  `beta/issues/other.md` carrying `id: cache` (open). The Board shows `user` takeable,
  `blocked_by=cache`.
- Delete `alpha/issues/cache.md`. The Board shows `user  build/open  blocked_by=cache@beta`, not
  takeable, with no warning. The Edge now points at an unrelated open Ticket.
- Restore `cache.md` with `status: finished`, so it is excluded as `invalid-value`. Same result:
  `blocked_by=cache@beta`; the only warning is the file's own Diagnostic.

The Frontier stays closed in this example only because the new target happens to be open. Had it
been resolved, `user` would have become takeable on the strength of a Ticket it never named.

## To weigh at triage

- What a stored Edge should do when its nearer step misses but a farther one hits: dangle, resolve
  with a warning, or resolve only when the stored form could not have meant a local name.
- Whether `shortest()` should store a form that cannot be shadowed this way, and what that costs on
  Boards and in existing files, which are never rewritten.
- Nearest-first is a binding Local Contract in `AGENTS.md`. A change to it is a contract change,
  and ADR 0008 states the order.

## Out of scope

- Itemizing graph problems in `check_tracker`. That is `graph-diagnostics`.
- Tool input resolution, which already refuses the collision.

## Acceptance criteria

- [ ] The chosen behavior for a stored Edge whose local target is deleted or excluded, while an id elsewhere matches, is decided and stated in `AGENTS.md`
- [ ] A harness test reproduces both the deleted and the excluded case and pins the chosen behavior
- [ ] A Board never shows such an Edge as resolving to the other Ticket without saying so
- [ ] An Edge whose local target still exists resolves exactly as today
- [ ] Boards of this repository's own `.scratch/` are unchanged, or each change is listed
- [ ] The tracker doc describes the behavior and its revision is raised, if the doc's contract changes
