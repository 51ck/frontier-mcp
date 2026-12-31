---
frontier: ticket
title: The doctor reads a project's Codex config
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: --doctor lists .codex/config.toml from the start directory up to the Git root, reads each file's trust from the user's Codex config, and says not determined where the line scan cannot tell; Codex never changes the exit code.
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

- [x] For a trusted project whose `.codex/config.toml` declares `frontier`, the doctor lists the file and counts it as Codex project scope in the summary
- [x] For a project that is not trusted, the doctor names the file and says Codex ignores it until the project is trusted
- [x] An absent, unreadable or commandless `.codex/config.toml` is reported as the user file is, and the exit code does not depend on Codex
- [x] The doctor's output and code comments, and `scripts/AGENTS.md`, no longer call Codex project scope unverified, and state what was measured and with which Codex version
- [x] `frontier-setup-offline-check.cjs` covers the trusted, untrusted and absent cases

## Answer

Codex's project files are listed with their trust, and only a trusted one counts in the summary. The rule and the list of what was and was not measured are in `scripts/AGENTS.md`, under Codex project scope.

Measured 2026-12-31 on macOS arm64 with Codex CLI 0.180.0, `codex mcp list`, a temporary `CODEX_HOME` and temporary repositories. The gaps named above, on macOS:

- A linked worktree is trusted through its own entry or its main checkout's; its own `untrusted` wins.
- A `.codex/config.toml` below the root is read from there and below, under its own trust or the root's.
- Through a symlink the project is still found, but the entry must hold the real path.
- Trust given to a parent directory does not count.

The doctor and Codex were run on the same 68 cases: 59 gave the same answer. In five the doctor said `not determined` where Codex read the file or refused the config: three with `project_root_markers`, a triple-quoted `trust_level`, an invalid one. In three Codex refused a commandless or invalid file, which the doctor does not count. One is a wrong answer: a `.git` directory without `HEAD`, which Codex does not take for the root and the doctor does.

Not measured: Linux, Windows, the form of a Windows path in a `[projects."..."]` key, a live session. On Windows the doctor says trust is not determined as soon as the user file holds any project's trust.

The doctor also follows `CODEX_HOME`, since it would otherwise read trust from the wrong file. The README and `docs/installation.md` are unchanged; step 5 under Releasing in `CONTRIBUTING.md` says what they need after the next release.
