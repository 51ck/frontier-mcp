---
frontier: ticket
title: The doctor reads a project's Codex config
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Found by the review of `readme-first-screen`. The README and `docs/installation.md` name `.codex/config.toml` as Codex's per-repository file, but `frontier-setup.cjs --doctor` does not look at it and reports `Codex project scope: not verified`.

## Measured

2026-12-30, macOS arm64, Codex CLI 0.180.0, a temporary `CODEX_HOME` and a temporary git repository whose root `.codex/config.toml` held a `[mcp_servers.frontier]` table. Read with `codex mcp list`, not in a live Codex session:

- With `trust_level = "trusted"` under `[projects."<real path of the repository>"]` in the user config, Codex listed `frontier`, from the root and from a subdirectory.
- Without that entry it listed no server, and gave no reason.
- In a trusted repository holding only `.agents/mcp.json`, it listed no server.

Not measured: a linked worktree, a `.codex/config.toml` below the repository root, a project reached through a symlink, trust given to a parent directory, Linux and Windows.

## What to build

`--doctor` lists the repository's `.codex/config.toml` under Codex project scope, using the TOML line scan it already has for the user file. It reads the project's trust from the user's Codex config. When the file declares `frontier` and the project is not trusted, it says that Codex ignores the file until the project is trusted.

Codex stays reported and never judged: the doctor's exit code does not change because of it.

The README and `docs/installation.md` say the doctor does not check this file. They describe the
published bootstrap, so leave them until the pins move to a release that has this change.

## Acceptance criteria

- [ ] For a trusted project whose `.codex/config.toml` declares `frontier`, the doctor lists the file and counts it as Codex project scope in the summary
- [ ] For a project that is not trusted, the doctor names the file and says Codex ignores it until the project is trusted
- [ ] An absent, unreadable or commandless `.codex/config.toml` is reported as the user file is, and the exit code does not depend on Codex
- [ ] The doctor's output and code comments, and `scripts/AGENTS.md`, no longer call Codex project scope unverified, and state what was measured and with which Codex version
- [ ] `frontier-setup-offline-check.cjs` covers the trusted, untrusted and absent cases
