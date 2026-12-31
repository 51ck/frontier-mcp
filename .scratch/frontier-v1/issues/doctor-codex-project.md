---
frontier: ticket
title: The doctor reads a project's Codex config
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: --doctor lists .codex/config.toml from the start directory up to the Git root, reads each file's trust from the user's Codex config, on Windows by the rule in Codex's source, and says not determined where the line scan cannot tell; Codex never changes the exit code.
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

- A linked worktree is trusted through its own entry or its main checkout's; its own `untrusted` wins. One moved without git no longer shares the main checkout's trust.
- A `.codex/config.toml` below the root is read from there and below, under its own trust or the root's.
- Through a symlink the project is still found, but the entry must hold the real path.
- Trust given to a parent directory does not count.
- A `.git` directory without `HEAD` is passed over, and the search goes on above it.

The doctor and Codex were run on the same 80 cases, and 65 gave the same answer. In none of the other 15 does the doctor count a file Codex does not read:

- Codex refuses the config in 11. The doctor says `not determined` in five (an unterminated string in three forms, a missing value, an invalid `trust_level`) and does not count the file in six (`frontier` without a command in the user or the project file, a `command` or `url` that is no string, two project files that are invalid TOML).
- Codex reads the file in four where the doctor says `not determined`: three with `project_root_markers`, and a triple-quoted `trust_level`.

The scan does not validate TOML, so a user file Codex refuses for a reason outside these, such as a wrong type, can still read as trusting.

Windows is taken from Codex's source and was not run there: `codex-rs/config/src/loader/mod.rs` at tag `rust-v0.180.0`, functions `normalized_project_trust_keys` and `project_trust_for_lookup_key`. The key is the real path, then the path as given, compared with ASCII case folded, a lower-case key first. The real path comes from `dunce` 1.0.5, which keeps the `\\?\` form for a network share, a path too long, and a name DOS reserves or that ends in a dot or a space. For those the doctor says `not determined`.

Not measured: Linux, Windows, a live session.

The doctor also follows `CODEX_HOME`, a relative one from the directory it inspects, since it would otherwise read trust from the wrong file. The README and `docs/installation.md` are unchanged; step 5 under Releasing in `CONTRIBUTING.md` says what they need after the next release.
