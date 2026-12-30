---
frontier: ticket
title: A storage driver written for 4.1.0 still type-checks and never shows unread (NaN)
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: "Effort.unread, and ticketCount and unread on DirectoryDiagnostics, are optional: a driver that leaves them out type-checks and nothing is said about unread files"
---

A late review of `unmarked-files-line`, which is not released yet, found that it breaks a driver somebody else wrote. The package exports `StorageDriver` and `Effort`, and `createFrontierMCP({ createDriver })` takes a caller's driver. One written for 4.1.0 returns Efforts without `unread`, so `list_efforts` and `get_board` print `unread (NaN)` for an empty Effort. The fields added as required, `Effort.unread` and `ticketCount` and `unread` on `DirectoryDiagnostics`, also stop it from type-checking, in what will be a minor release.

## What to build

A driver that does not count unread files may leave those fields out, and then nothing is said about them. The smallest change to the types and to `src/tools/unread.ts`.

The prose about the unread line is also broader than the code in ADR 0009 and the tracker reference: over a whole workspace the line is one total and not one per Effort, only regular `.md` files the server could open are counted, and nothing is said once the Effort holds a Ticket.

## Acceptance criteria

- [x] With a driver of the 4.1.0 shape, `list_efforts`, `get_board` and `check_tracker` answer as 4.1.0 did and say nothing about unread files
- [x] That driver type-checks against the exported `StorageDriver`, and no other field was added as required since `v4.1.0`
- [x] ADR 0009 and the tracker reference say what the code counts and when it says so
- [x] The `check_tracker` contract text is judged against the unread line, and changed only if it is false

## Answer

`Effort.unread`, and `ticketCount` and `unread` on `DirectoryDiagnostics`, are optional. `unreadIn` in `src/tools/unread.ts` reads a missing count as none, so all three tools stay silent. `check_tracker` needs `ticketCount` as well as `unread` to say anything, since without it nobody knows whether the Effort holds a Ticket.

The test in `test/unread-files.test.ts` strips the markdown driver's answers down to the 4.1.0 fields over a workspace that does hold an unmarked file. Before the fix it printed `unread (NaN)` and failed the typecheck.

### Other fields since 4.1.0

None. The declarations emitted from `v4.1.0` and from this change were compared, and the compiler was asked whether each exported type of the old build can be used where the new one expects it: `StorageDriver`, `CreateServerOptions`, `Effort` and `HeaderDoc`. Before the fix it refused over `unread`; after it, it accepts all four. The remaining differences in `src/domain.ts` and `src/storage/driver.ts` are comments, error messages and one optional constructor argument.

### The contract text stays

`check_tracker` lists these files under `ignored, no diagnostic`. Both halves hold: such a file is never served as a Ticket, and the count is not a diagnostic. The contract is the same text whatever the workspace holds, and the unread line below it says what applies to this one. A qualification would cost tokens on every call to say it twice, so the tracker reference says it instead, outside the pinned block.

The tracker doc revision stays 27: the prose now describes what the server already did, and no rule changed.
