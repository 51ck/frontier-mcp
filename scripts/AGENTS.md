# Runtime scripts

## Purpose

Reusable executable checks for FrontierMCP runtime compatibility, and the Linux run of the test suite.

## Ownership

This document owns `scripts/`. The root document retains the application and package contracts.
These scripts provide runtime probes and setup helpers for T88–T91.

## Local Contracts

- `runtime-check.mjs` starts the supplied runtime and compiled package entry as real MCP stdio
  subprocesses. It never imports FrontierMCP source modules.
- Its check covers the public MCP surface, filesystem invalidation, and cross-process claim and
  creation. Prime the watcher cache after its attach settle schedule finishes so a scheduled
  invalidation cannot hide a missing filesystem event. Keep checks at the MCP/process boundary.
  It creates Tickets by name (ADR 0008): the public-surface step requires the file at
  `<name>.md` with no sort-order prefix and no `id` field, then reads and updates the Ticket by
  its full name. The creation step has several processes create one name in one Effort at once
  and requires exactly one success, the rest refused, the winner's file on disk, and no other
  new file anywhere in the storage directory.
- `runtime-check.mjs` accepts `--runtime` and `--entry` so another setup or launcher can supply the
  command it wants verified.
- `package-runtime-check.mjs` creates an npm tarball and installs it with production dependencies in
  an isolated fixture before handing its installed entry to `runtime-check.mjs`. CI can supply its
  already-built `--tarball`. The package check accepts pnpm distributed as JavaScript or a native
  executable.
- `frontier-setup.cjs` is a dependency-free Node 16 bootstrap. It reads the exact released pin's
  engine declaration, uses a resolved compatible Node plus its pnpm/Corepack JavaScript entry,
  installs directly into a unique immutable user-data directory, verifies real MCP initialization
  and `tools/list`, then previews or applies Cursor or Claude Code user configuration. It never relocates that
  directory after pnpm runs because pnpm's Windows directory junctions retain their absolute target.
  It ships in the package as bootstrap revision 3 (0.5.0 shipped 2). Its private `testing` export exists solely for the
  adjacent process-level check to force races and protocol failures; it is not a supported interface.
- `tools/list` must be exactly one of `TOOL_LISTS` in `frontier-setup.cjs`, whatever `--version` says:
  eight tools with `migrate_effort` before 3.0, eight with `check_tracker` from 3.0 to 4.5, those with
  `edit_spec` after that, and the eight planned for the next major, with `edit_spec` and without `spec`
  (`frontier-v1.remove-spec`). A release that changes the tools adds its list and keeps the old ones,
  because CI runs this bootstrap against an older published server. A published bootstrap refuses a
  list it does not know and cannot learn one, so a planned list goes in ahead, and the installation
  guide says to take the bootstrap of the version being installed.
- Cursor configuration writes back up the previous file, refuse malformed JSON and changes detected
  by the final read, then replace by rename. The setup guard serializes cooperating setup processes;
  an unrelated editor can still write between that final read and rename. This accepted limit must
  stay visible in installation instructions; backups recover the prior file, not that intervening edit.
- `--client claude-code` never writes `~/.claude.json` itself, because Claude Code rewrites that file
  while running. It reads the user-scope `frontier` entry to preview and compare, backs the file up,
  then calls `claude mcp remove`/`add-json --scope user` (`--claude PATH` or `PATH`). The entry it
  registers is the launcher the handshake verified. Preview and apply name every higher-precedence
  `frontier` entry for the current directory, by file and scope: local scope at its project key
  (below), and a `.mcp.json` in that directory's real path or any directory above it, which
  outranks user scope only once approved — measured with Claude Code 2.1.329. If `add-json` fails after `--replace` removed
  the old entry, it re-registers the old entry and its error names the removal, the restore result
  and the backup. On Windows it refuses a resolved `claude.cmd`/`.bat` (no shell is ever used) and
  prints the manual command instead. Preview and refusal print one form: POSIX shell-quotes every
  word of `claude mcp add-json`; Windows prints `claude mcp add --scope user frontier -- '<word>' ...`
  with PowerShell single quotes, because Windows PowerShell 5.1 mangles JSON passed to native programs.
- `--doctor` needs no version and never writes. It resolves the repository like the launcher, lists
  Claude Code `.mcp.json` at the repository root and every other `.mcp.json` present in the start
  directory's real path or above it (the same walk the preview uses) / `~/.claude.json` (user and local), Cursor `.cursor/mcp.json` /
  `~/.cursor/mcp.json`, Codex `.codex/config.toml` (below) and its user file, and `.agents/mcp.json`, and reports for each
  whether it declares `frontier` (an object with a string `command` or `url`; a null or empty entry
  is reported as having no command), is absent, a broken symlink, unreadable or invalid JSON, and any
  other key that runs `frontier-mcp`. Local scope is looked up at the key Claude Code 2.1 writes and
  reads, from the doctor's start directory: the canonical git root of its real path, else that real
  path, with `\` turned to `/` on Windows. A linked worktree is keyed by its `commondir`: the
  parent when that directory is named `.git`, else the directory itself. The key was measured on
  macOS with Claude Code 2.1.329 for exactly these launches: a plain repository from its root, a
  subdirectory and a symlinked path; a worktree; a bare repository's worktree; a submodule; a
  submodule's worktree; and a non-git directory. Any other layout is unmeasured. The Windows form is
  read from the 2.1.329 binary's source and was never run, because no CI leg has Claude Code.
  A Codex `config.toml` declares `frontier` once a string `command` or `url` sits under
  `mcp_servers.frontier`, by table header, dotted keys, or inline tables at any level (top-level
  `mcp_servers = { frontier = { ... } }` included); a frontier table without either is reported as
  having no command. It is a line scan, not a TOML parser: it skips multi-line strings and
  multi-line arrays, and reads a multi-line inline table only on its first line. Where it loses the
  file (an unreadable line, header, key escape or plain value, an unclosed string or bracket) or an
  inline table on the way to `frontier` does not close on its line, it says `not determined`. When no
  `.mcp.json` it checks declares `frontier`, it names each `enabledMcpjsonServers` that lists it:
  `.claude/settings.json` and `settings.local.json` at the start directory and the repository,
  `~/.claude/settings.json`, and local scope. Failures are judged per client: an installed Claude Code or
  Cursor with no declaration it reads fails when a repository file declares frontier or when one of
  its own locations fails to read, and the latter is named as that file and that client. It never
  says the repository expects frontier when the repository declares nothing. Codex is reported, never judged: no Codex file, trusted or not, changes
  the exit code or counts as the repository declaring frontier. Only locations the clients document belong in
  that list.
- Codex project scope in `--doctor`: `codexLocations` and `codexTrustOf`. Codex reads
  `.codex/config.toml` in the start directory and each directory above it up to the nearest `.git`
  (a file, or a directory holding `HEAD`), or in the start directory alone outside git, and each file
  only once trusted. The first `trust_level` in the user file decides, looked up by real path: the
  file's own directory, then that top directory, then a linked worktree's main checkout, the last
  only while git's registration names the worktree's own `.git`. The repository's file is
  always listed, the others when present; only a trusted one counts in the summary. The user file is
  `$CODEX_HOME/config.toml`, a relative one taken from the start directory, else
  `~/.codex/config.toml`. Trust is `not determined`, never guessed, when the scan lost any part of the
  user file, a project or `trust_level` is in a form it does not read, or the file sets
  `project_root_markers`. The scan does not validate TOML, so a user file Codex refuses for another
  reason, such as a wrong type, can still read as trusting.
  - Measured on 2026-12-31, macOS arm64, Codex CLI 0.180.0, `codex mcp list` with a temporary
    `CODEX_HOME`, no live session. Read: a trusted repository from its root, a subdirectory, a
    symlinked path and a directory below it with an empty `.git`; a linked worktree with itself or its
    main checkout trusted, its own `untrusted` winning over the main checkout; a worktree of a bare
    repository, a submodule, a submodule's worktree and a worktree moved without git, each only with
    itself trusted; a file below the root under its own or the root's trust; a symlinked `.codex` or
    `config.toml`. Not read: trust on a parent directory, the superproject, a bare or `.git/modules`
    directory, or under a symlinked path, a trailing slash or another case; `.agents/mcp.json`
    (2026-12-30).
  - Codex refuses to start on a trusted file that is invalid TOML, holds a `command` or `url` that is
    no string, or leaves `frontier` without either after merging with the user file, and on such a
    user file; the doctor only reports the state.
  - Windows is read from source and was never run there: `codex-rs/config/src/loader/mod.rs`
    (`normalized_project_trust_keys`, `project_trust_for_lookup_key`) at tag `rust-v0.180.0`, and
    `dunce` 1.0.5, which it canonicalizes with. The key is the real path, then the path as given, each
    with ASCII case folded; a lower-case key wins, then the first in order. Codex walks up from the
    working directory as given, links in it unresolved. Trust stays `not determined` for a path
    `dunce` leaves in its `\\?\` form, which Node's `realpath` does not show: a network share, one too
    long, or one with a name DOS reserves or that ends in a dot or a space.
  - Not measured: Linux, a live session, and trust given outside the user file (system or managed
    configuration, `-c`, profiles), which the doctor does not look at.
- When its current Node is unsuitable and no explicit `--node` was supplied, `frontier-setup.cjs`
  queries installed versions from fnm, nvm, nvm-windows, Volta, asdf, and mise before falling back
  to their layouts when the command is missing, fails, or has unrecognized output. Queries run away
  from the consumer project with a five-second timeout and `BASH_ENV` cleared. nvm loads only its
  script with `--no-use` in a child shell that also disables profiles and rc files. It resolves and
  probes a persistent executable, never a project-sensitive shim; manager discovery never installs,
  changes a default, or reads shell profiles. Saved launches use a generated wrapper so a deleted
  managed executable reports its manager-specific repair command on stderr. The setup fixture
  exercises every manager's documented on-disk layout. Real fnm setup is measured on macOS, Linux,
  and Windows; the other managers remain fixture evidence.
  Launcher filenames derive from their contents so a preview cannot rewrite an already configured
  launch. Windows uses a batch launcher; preflight invokes system `cmd.exe`, as the SDK transport's
  batch-file support does. Preflight shutdown closes protocol stdin and waits for the whole launcher
  chain to exit; a bounded failure to honor EOF escalates to process termination, using
  `taskkill /t /f` on Windows. Termination after a completed handshake remains a successful
  preflight; only a process that survives the bounded fallback is a shutdown failure. Its disposable
  working directory uses bounded recursive-remove retries, and a cleanup failure never masks an
  earlier launch or protocol error. The Windows batch launch and cleanup path pass the real-fnm
  platform check.
- The saved launcher resolves the nearest launch workspace by walking from its working directory to
  a `.scratch/` directory or `.git` file/directory. It inspects markers only along that path through
  the resolved root; siblings and ancestors above the root cannot select a runtime. Bun markers are
  `packageManager: "bun@..."`, `bun.lock`, and `bun.lockb`; Deno markers are `deno.json`,
  `deno.jsonc`, and `deno.lock`. Mixed markers and a missing workspace marker fall back to Node with
  stderr diagnostics. `FRONTIER_RUNTIME=node|bun|deno` overrides marker choice, but never bypasses
  compatibility checks.
- Alternate-runtime compatibility is version-coupled. Bun 1.3.14 is enabled for exact
  `frontier-mcp@0.3.1` and `0.4.0` pins on macOS arm64; Deno 2.9.6 remains enabled only for 0.3.1.
  Every other package/runtime/platform tuple uses the saved Node. Bun launches with `x --bun`;
  Deno launches with `run --no-config --no-lock
  --node-modules-dir=none --no-prompt --allow-read --allow-write --allow-env` and the exact `npm:`
  pin. These package runners may use the network when their cache lacks the pin. A failure after an
  allowed runner starts exits with stderr guidance rather than starting Node after partial startup.
  Startup reads markers and runtime versions only; destructive compatibility probes stay in
  disposable verification fixtures.
- `frontier-setup-offline-check.cjs` needs no registry and no real client. It covers the
  tool lists setup takes and refuses, the doctor
  cases against temporary repositories, the Windows shim refusal, and Claude Code apply (refusal,
  restore after a failed `add-json`, a failed restore, a failed `remove`, no backup, plain add,
  replace, idempotence) against a stand-in `claude` that edits a temporary `~/.claude.json`, and
  the preview's higher-precedence warnings, the local-scope key, Codex's TOML forms, project file and
  trust, and the
  `enabledMcpjsonServers` report against fixtures.
  Symlink and stand-in cases are POSIX-only and skipped on Windows. **Apply and restore never run on
  Windows in CI**, because the stand-in `claude` is a shell script; there only the printed command
  and the shim refusal message are checked.
- `frontier-setup-check.cjs` also runs Claude Code apply end to end against the stand-in, so the
  registered entry is the launcher a real handshake verified.
- `frontier-setup-check.cjs` runs that bootstrap under Node 16 against an explicit newer Node and the
  released pin named by `FRONTIER_SETUP_RELEASE` (default `0.4.0`). It requires `FRONTIER_NODE16` and
  `FRONTIER_NODE24`, uses a temporary home and project, and needs registry access.
- `frontier-setup-platform-check.cjs` verifies a real preinstalled fnm and Node 16/24 pair, including
  Cursor application, idempotence, saved-launch MCP, unchanged project pins and manager listing.
  The `setup-runtime` CI job provisions fnm on macOS, Linux, and Windows before this check and has
  passed on all three; results from other managers remain fixture evidence. It installs the released
  package in a temporary home.
- `linux-test.sh [--node VERSION] [--runs COUNT] [-- VITEST_ARGS...]` runs vitest in a throwaway
  container of the official `node:VERSION` image (default 24.15.0; `24` is the newest 24.x) and
  exits non-zero if any run failed, printing that run's whole output. It uses `DOCKER_CONTEXT` when
  set, else the first context whose engine answers, the selected one first, and starts no engine.
  The working tree, uncommitted and untracked files included and ignored ones not, is copied in by
  `tar` without xattrs rather than bind-mounted, so filesystem events are Linux's own; dependencies
  are installed there by pnpm 10 as the non-root `node` user, because root ignores the permissions
  the `EACCES` tests set. It needs a registry for the image and the packages, removes its container
  on exit, Ctrl-C included, and leaves the image cached. The client runs in the background so that
  Ctrl-C reaches the script's trap: the container's shell outlives a SIGINT. An interrupt before the
  container exists retries the removal for about 4s, because the engine finishes a creation whose
  client is gone and `--rm` never removes a container that did not start. CI does not use it:
  `runtime.yml` already runs the suite on Linux.
- The compiled package is verified from Node 20.20.2 on 20.x, 22.17.1 on 22.x, and 24.15.0 on 24.x.
  A probe result for another major is evidence to assess, not an expansion of that contract.

## Work Guidance

- Use Node 20.20-compatible JavaScript and built-in modules in the probe.
- Keep checks self-contained and leave setup policy to the setup helper that calls them.

## Verification

- CI (`runtime.yml` `setup-runtime`, macOS/Linux/Windows) runs `frontier-setup-offline-check.cjs`
  under Node 16, then `frontier-setup-platform-check.cjs`. Locally:
  `node scripts/frontier-setup-offline-check.cjs`.
- CI `package-runtime` runs `package-runtime-check.mjs` on the built tarball; locally, `pnpm run
  test:runtime`.
- Manual, for a change Platform acceptance in the root document sends to Linux:
  `scripts/linux-test.sh --node 24.15.0 --runs 5`, then `--node 24`.
- Manual only:
  `FRONTIER_NODE16=/path/to/node16 FRONTIER_NODE24=/path/to/node24 pnpm run test:setup` for the
  source-checkout setup smoke, which installs a released package from the registry.

## Child DOX Index

No children.
