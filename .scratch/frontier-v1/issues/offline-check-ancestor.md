---
frontier: ticket
title: The setup offline check fails on a machine with a declaring .mcp.json above the temp directory
kind: build
status: open
triage: needs-triage
blocked_by: []
---

First noted in thread `43541d43-821f-40dc-95b1-fac2ab201fdc`, position 101, during `T107`'s review
fixes: "the assertions would only break if an ancestor `/tmp/.mcp.json` declares frontier ... I'm
leaning toward accepting it as a documented limit, since it's rare." `T107` (`frontier-onboarding`,
resolved) records it as "one accepted limit" in its answer. Filed in `frontier-v1` because that
Effort's Map hands builds here.

## Problem

`scripts/frontier-setup-offline-check.cjs` builds its fixtures under `os.tmpdir()` (line 32). The
doctor and the Claude Code preview walk every `.mcp.json` from the start directory to the
filesystem root (`mcpJsonChain`, `scripts/frontier-setup.cjs:1645`), as Claude Code itself does. A
`.mcp.json` declaring `frontier` in any ancestor of the temp directory therefore counts as a
declaration for every fixture, and the check's "nothing declares it here" cases fail.

The limit is recorded only in `T107`'s answer. `scripts/AGENTS.md` does not mention it, and the
failure gives no hint of the cause.

## Evidence

Reproduced on master `67428bf`, macOS, Node 24, with `TMPDIR` pointed into a scratch directory:

- `TMPDIR` under a directory with no `.mcp.json`: "Frontier setup offline check passed on darwin."
- `TMPDIR` under a directory whose `.mcp.json` declares `frontier`: `AssertionError` at
  `doctorCheck` (`scripts/frontier-setup-offline-check.cjs:116`), `false !== true`. The doctor
  report lists the ancestor `.mcp.json` as `declares frontier; read by Claude Code (installed)`.

No default macOS, Linux or Windows temp path has such a file, so CI is not affected. A developer
with a `.mcp.json` high in their home tree and `TMPDIR` below it would be.

## To weigh at triage

- Make the fixtures independent of the machine (filter ancestor files, or root the fixtures where
  no ancestor can declare), fail early with a message naming the ancestor file, or only document
  it. The thread preferred documenting; it was never done.

## Out of scope

- What the doctor and the preview report on a real machine. Their walk is correct; only the check's
  fixtures depend on it.

## Acceptance criteria

- [ ] With a declaring `.mcp.json` above `TMPDIR`, the offline check either passes or fails at once with a message naming that file
- [ ] With no such file, the check's output is unchanged
- [ ] `scripts/AGENTS.md` states whichever behavior is chosen
- [ ] The check still runs under Node 16 as CI runs it
