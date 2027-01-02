# Install FrontierMCP

FrontierMCP is installed once in an MCP client's user configuration. That one server can serve every
repository you open. Pin the package to an exact version: a major release may contain breaking
changes, and pins never update themselves.

## Current release and verified server pin

npm's current release is `frontier-mcp@4.5.0`. [Automatic setup](#automatic-setup), the direct client
entries and the manual Node recipe below all pin the server to it, and its tarball supplies the setup
bootstrap (revision 3). A simple manual Cursor configuration is:

```json
{
  "mcpServers": {
    "frontier": {
      "command": "npx",
      "args": ["-y", "frontier-mcp@4.5.0"]
    }
  }
}
```

Save it as `~/.cursor/mcp.json`, preserving any other entries under `mcpServers`, then restart
Cursor. Other MCP clients use the same command and arguments in their user-level server list.

Claude Code and Codex register servers through their own CLIs, which write their user scope:

```sh
claude mcp add --scope user frontier -- npx -y frontier-mcp@4.5.0
codex mcp add frontier -- npx -y frontier-mcp@4.5.0
```

Claude Code stores user and local scope in `~/.claude.json`; Codex stores user scope in
`~/.codex/config.toml`. `enabledMcpjsonServers` in Claude Code settings only approves a server
already defined in `.mcp.json`; it never defines one.

### Tools Claude Code loads at session start

This section applies with tool search on, which is Claude Code's default. With it off, for example by
`ENABLE_TOOL_SEARCH=false`, every schema loads at session start whatever you set here.

Claude Code loads an MCP tool's schema only when the agent looks the tool up. The server asks it
to load four of its tools at session start instead, `list_efforts`, `get_tickets`, `update_ticket` and
`create_tickets`, where a Ticket is open or claimed by then. That saves requests while an agent works on
Tickets, and adds about 3,400 input tokens to the first request of every session that starts so. To keep
every tool deferred, add `"alwaysLoad": false` to the `frontier` entry in the file Claude Code reads. This
needs Claude Code 2.1.287 or later:

```json
{
  "mcpServers": {
    "frontier": {
      "command": "npx",
      "args": ["-y", "frontier-mcp@<version>"],
      "alwaysLoad": false
    }
  }
}
```

### Per-repository configuration

User scope is recommended. A team that wants one pin committed per repository can instead put the
`frontier` entry in the file each client reads at the repository root:

| Client | Per-repository file |
| --- | --- |
| Claude Code | `.mcp.json`, which each user approves once |
| Cursor | `.cursor/mcp.json` |
| Codex | `.codex/config.toml`, as a `[mcp_servers.frontier]` table; read only once the project is trusted (checked with Codex CLI 0.180.0) |

Neither Claude Code nor Cursor reads `.agents/mcp.json`; it reaches them only when one of their
paths is a symlink to it. A server declared where a client does not read it gives that client no
tools and no error.

This direct `npx` form uses the Node and `npx` on the client's `PATH`. Desktop applications often
start with a smaller `PATH` than a terminal and do not load shell-managed runtimes. Use an absolute
executable or the setup bootstrap when that applies.

## Runtime requirements

The published 4.5.0 package supports Node 20.20.2+ on 20.x, 22.17.1+ on 22.x, and 24.15.0+ on
24.x. Node 24 LTS is the recommendation for a new installation. Node 20 is compatible but
end-of-life.

For the 4.5.0 code, the package-runtime matrix passed the three stated floors on macOS, Linux, and
Windows in [runtime CI run 53216914393](https://github.com/51ck/frontier-mcp/actions/runs/53216914393),
on commit `798fe2e`. Its package files are those of 4.5.0 except the version number and one line of the
README. The same run's real-fnm setup job passed on all three operating systems with the bootstrap 4.5.0
ships, but it installs the published 0.4.0 server, so it is not evidence of setup with a 4.5.0 server.

The bootstrap's minimum is Node 16.20.2. Older Node 16 releases are not supported. The bootstrap
selects a separate supported Node for the server and stores that Node's absolute path. It does not
change the project's `.nvmrc`, `package.json`, lockfile, manager default, or shell profile. A project
pinned to Node 16 can therefore use FrontierMCP without changing its own runtime.

Developing FrontierMCP itself requires Node 24 because the source runs through Node's native
TypeScript support. Consumers run the compiled `dist/bin.js` and follow the published package's
engine range instead.

## Automatic setup

Automated setup is the recommended installation path. Download the dependency-free bootstrap from
the published 4.5.0 tarball, then use it to install the exact 4.5.0 server:

```sh
SETUP_DIR="$(mktemp -d)"
curl -fsSL https://registry.npmjs.org/frontier-mcp/-/frontier-mcp-4.5.0.tgz \
  -o "$SETUP_DIR/frontier-mcp-4.5.0.tgz"
tar -xzf "$SETUP_DIR/frontier-mcp-4.5.0.tgz" -C "$SETUP_DIR" \
  package/scripts/frontier-setup.cjs
node "$SETUP_DIR/package/scripts/frontier-setup.cjs" --version 4.5.0 --apply
```

PowerShell uses the same published artifact:

```powershell
$SetupDir = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid())
New-Item -ItemType Directory -Path $SetupDir | Out-Null
$Archive = Join-Path $SetupDir "frontier-mcp-4.5.0.tgz"
Invoke-WebRequest https://registry.npmjs.org/frontier-mcp/-/frontier-mcp-4.5.0.tgz -OutFile $Archive
tar -xzf $Archive -C $SetupDir package/scripts/frontier-setup.cjs
node (Join-Path $SetupDir "package/scripts/frontier-setup.cjs") --version 4.5.0 --apply
```

Setup may run from a consumer project pinned to Node 16; its checks do not change that project's
files or bind its runtime markers into the saved entry. Bun and Deno markers are evaluated later,
from the MCP client's working directory each time the saved launcher starts. Omit `--apply` to
preview the change. Omit `--node` to let setup search installed versions from fnm, nvm, nvm-windows,
Volta, asdf, and mise. It keeps a compatible current Node; otherwise it prefers Node 24 LTS and
then the highest compatible managed version. Discovery never installs Node. If no suitable version
exists, setup prints the relevant installation command. If no manager exists, install fnm and run
`fnm install 24`.

Setup reads the pinned release's engine declaration, installs that exact package in an immutable
user-data directory, and verifies MCP initialization plus `tools/list`. It then prints the proposed
entry. `--apply` writes Cursor user scope. `--client claude-code` verifies the same launcher and
`--apply` registers it with `claude mcp add-json --scope user`, using `claude` from `PATH` or
`--claude PATH`; setup reads `~/.claude.json` to compare entries and leaves the write to that CLI,
backing the file up first. A local-scope `frontier` entry for the current directory, or a
`frontier` entry in a `.mcp.json` there or in any directory above it, outranks user scope (a
`.mcp.json` entry once approved); the preview and `--apply` name each such file and scope, since
Claude Code started there keeps using it. With `--replace`, if `add-json` fails after the old entry was removed,
setup re-registers the old entry and reports whether that worked and where the backup is. On
Windows, setup refuses a `claude.cmd` or `claude.bat` shim, because it cannot pass the JSON
argument through `cmd.exe` safely; pass `--claude` pointing at `claude.exe`, or run the
`claude mcp add --scope user frontier -- ...` command it prints (a form with no JSON, since
Windows PowerShell 5.1 mangles quoted JSON passed to native programs). For another client, use `--client manual` and copy the printed
`frontier` entry into that client's user configuration. Use `--replace` only after reviewing
a different existing `frontier` entry; setup creates a backup first.

`--doctor`, run from inside a repository (or with `--project DIR`), needs no version and never
writes. It lists the Claude Code, Cursor and Codex configuration files for that repository and
user, says which declare `frontier`, flags any that are unreadable, invalid JSON or broken
symlinks, names a server that runs `frontier-mcp` under a key other than `frontier`, and says
whether each client is on `PATH`. It also names an `enabledMcpjsonServers` setting that approves
`frontier` when no `.mcp.json` it checks defines it, since that approval starts nothing. It exits 1 when the repository declares `frontier` (or a file
Claude Code or Cursor reads cannot be parsed) and an installed Claude Code or Cursor would still
start without it. Codex is reported, never judged: the doctor lists the
project's `.codex/config.toml` and, where the file exists, says whether the project is trusted or that
trust is not determined, but no Codex file changes the exit code. In the shell that ran the POSIX
commands above:

```sh
node "$SETUP_DIR/package/scripts/frontier-setup.cjs" --doctor --project .
```

**Take the bootstrap of the version you install.** Setup checks that the server lists the tools it knows.
The bootstrap of 4.5.0 and older refuses a server that has `edit_spec`, with the message
`MCP tools/list did not return FrontierMCP’s eight tools`. A newer bootstrap also installs the older
versions.

`--doctor` and `--client claude-code` need bootstrap revision 3, which every release from 1.0.0
ships; the 0.5.0 and 0.6.0 bootstraps reject them. The revision number did not change when the doctor
learned to read a project's Codex file, which it does from 4.3.0.

The POSIX commands above were run as written, `--apply` and `--doctor` included, with the published
4.5.0 tarball on macOS arm64, on Node 24.15.0 and against throwaway home directories. The preview also
passed there with Node 16.20.2 running the bootstrap, and `--client claude-code --apply` registered the
launcher through Claude Code 2.1.358. On Linux they were last run with 4.1.0, whose bootstrap has an
older doctor, in an arm64 container. Setup with a 4.5.0 server has not been run on Linux, on Windows or
on x64. The PowerShell form uses the same archive path, extraction target, script and version pin, but it
has not been run literally on Windows for any release. Windows script behavior remains covered by the
setup fixtures and runtime CI. The
[4.5.0 verification record](research/2027-01-02-4.5.0-install-verification.md) has the tarball digest
and the exact evidence boundary.

The generated launcher stores absolute paths, including paths with spaces, and needs no arguments in
the client configuration:

```json
{
  "mcpServers": {
    "another-server": {
      "command": "/absolute/path/to/another-server"
    },
    "frontier": {
      "command": "/absolute/path/to/generated/frontier-launcher",
      "args": []
    }
  }
}
```

On Windows, setup creates a `.cmd` launcher and tests it through the system `cmd.exe`. The client
must support batch-file commands. Setup refuses malformed Cursor JSON and a file changed since its
preview. A separate editor can still write between setup's final read and rename; close concurrent
configuration editors before applying or restoring a backup.

## Select Node manually

Use an exact installed Node release and resolve its real executable before configuring a desktop
client. First open a shell under a compatible Node selected by your manager and install the package
outside the consumer project. This POSIX recipe gives the exact pin a stable directory and prints
the absolute `ENTRY` used below:

```sh
INSTALL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/frontier-mcp/4.5.0"
mkdir -p "$INSTALL_DIR"
pnpm --dir "$INSTALL_DIR" add --save-exact frontier-mcp@4.5.0
ENTRY="$INSTALL_DIR/node_modules/frontier-mcp/dist/bin.js"
test -f "$ENTRY" && printf '%s\n' "$ENTRY"
```

The PowerShell equivalent is:

```powershell
$InstallDir = Join-Path $env:LOCALAPPDATA "frontier-mcp\4.5.0"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
pnpm --dir "$InstallDir" add --save-exact frontier-mcp@4.5.0
$Entry = Join-Path $InstallDir "node_modules\frontier-mcp\dist\bin.js"
if (-not (Test-Path -LiteralPath $Entry)) { throw "FrontierMCP entry was not installed" }
$Entry
```

Both commands require pnpm in that compatible Node shell and may access the npm registry. They do
not add files to the consumer project. The examples below use 24.15.0, the supported 24.x floor for
the 4.5.0 server pin. Commands in the last column run the absolute `ENTRY`; quotes protect
paths with spaces.

| Manager | Discover and install | Resolve or run 24.15.0 |
| --- | --- | --- |
| fnm | `fnm list`; if missing, `fnm install 24.15.0` | `fnm exec --using 24.15.0 node -p "process.execPath"`; `fnm exec --using 24.15.0 node "ENTRY"` |
| nvm (macOS/Linux) | `. "$NVM_DIR/nvm.sh" --no-use`; `nvm ls --no-colors`; if missing, `nvm install 24.15.0` | `nvm exec 24.15.0 node -p "process.execPath"`; `nvm exec 24.15.0 node "ENTRY"` |
| nvm-windows (`cmd.exe`) | `nvm list`; `nvm root`; if missing, `nvm install 24.15.0` | Use `ROOT\v24.15.0\node.exe`; run `"ROOT\v24.15.0\node.exe" "ENTRY"` |
| Volta | `volta list all`; if missing, `volta fetch node@24.15.0` | `volta run --node 24.15.0 node -p "process.execPath"`; `volta run --node 24.15.0 node "ENTRY"` |
| asdf | `asdf list nodejs`; if missing, `asdf install nodejs 24.15.0` | `ASDF_NODEJS_VERSION=24.15.0 asdf which node`; `ASDF_NODEJS_VERSION=24.15.0 asdf exec node "ENTRY"` |
| mise | `mise ls --installed --no-header node`; if missing, `mise install node@24.15.0` | `mise which node --tool node@24.15.0`; `mise exec node@24.15.0 -- node "ENTRY"` |

For nvm, set `NVM_DIR` to the actual installation directory. Avoid `nvm use` in nvm-windows: it
changes a shared symlink used by other consoles. For a desktop client, store the resolved absolute
Node path and the absolute JavaScript entry rather than a manager command or shim:

```json
{
  "mcpServers": {
    "another-server": {
      "command": "/absolute/path/to/another-server"
    },
    "frontier": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/frontier-mcp/dist/bin.js"]
    }
  }
}
```

The bootstrap has direct fixture coverage for discovery, layout fallback, absolute-path selection,
and repair instructions for all six managers. Real fnm setup has passed on macOS, Linux, and Windows
in [runtime CI run 53216914393](https://github.com/51ck/frontier-mcp/actions/runs/53216914393), with
the 0.4.0 server.
The other manager integrations use representative fixtures; treat them as recipes with automated
contract coverage rather than measurements of every manager and operating-system release. For
4.5.0 the POSIX install recipe above passed on macOS arm64 with Node 24.15.0 and pnpm 10.34.10,
12.15.0 and 12.31.0. The PowerShell recipe and the manager commands in the table were not run.

## Bun and Deno projects

The saved launcher chooses a runtime when the MCP server starts. It walks upward from the launch
directory to the nearest `.scratch/` directory or `.git` file or directory, then checks markers from
the launch directory through that workspace root. It does not inspect siblings or ancestors above
the root.

- Bun markers are `packageManager: "bun@..."` in `package.json`, `bun.lock`, and `bun.lockb`.
- Deno markers are `deno.json`, `deno.jsonc`, and `deno.lock`.
- Mixed Bun and Deno markers use the configured Node and report the conflict on stderr.
- No workspace marker or no runtime marker also uses Node with an stderr explanation.

Set `FRONTIER_RUNTIME` to `node`, `bun`, or `deno` in the MCP server's environment to override marker
selection. The override still has to pass the compatibility allowlist. Runtime selection happens
once at server startup; changing a tool's `root` argument does not restart or retarget that process.

On macOS arm64, Bun 1.3.14 is measured with exact `frontier-mcp@0.3.1` and `0.4.0` pins. Deno 2.9.6
remains enabled only for 0.3.1. When tested about 3.5 hours after publication, the unchanged 0.4.0
Deno command was blocked by Deno's default minimum dependency age; a one-time override proved the
server itself passes, but the saved launcher deliberately does not weaken that registry policy.
The 4.5.0 bootstrap therefore selects Bun for a 0.4.0 server and visibly falls back to Node for Deno.

Neither Bun nor Deno is enabled for a 4.5.0 server, and neither was measured with one. A saved 4.5.0
launcher started from a Bun-marked project prints `Bun is not verified for frontier-mcp@4.5.0` and
runs Node. Every other unmeasured package version, runtime version, platform, or architecture also
falls back to Node. To run Bun or Deno today, use the older pins below and accept their older server
behavior.

The Bun command is measured for both pins; this Deno command remains the verified 0.3.1 recipe:

```sh
bun x --bun frontier-mcp@0.4.0
deno run --no-config --no-lock --node-modules-dir=none --no-prompt \
  --allow-read --allow-write --allow-env npm:frontier-mcp@0.3.1
```

For a manual user-scope MCP configuration, map those commands to `command` and `args`. Use one
`frontier` entry and retain every unrelated server. Bun:

```json
{
  "mcpServers": {
    "another-server": {
      "command": "/absolute/path/to/another-server"
    },
    "frontier": {
      "command": "/absolute/path/to/bun",
      "args": ["x", "--bun", "frontier-mcp@0.4.0"]
    }
  }
}
```

Deno:

```json
{
  "mcpServers": {
    "another-server": {
      "command": "/absolute/path/to/another-server"
    },
    "frontier": {
      "command": "/absolute/path/to/deno",
      "args": [
        "run",
        "--no-config",
        "--no-lock",
        "--node-modules-dir=none",
        "--no-prompt",
        "--allow-read",
        "--allow-write",
        "--allow-env",
        "npm:frontier-mcp@0.3.1"
      ]
    }
  }
}
```

`--bun` overrides the package's Node shebang. The Deno command ignores project configuration and
lockfiles, creates no project `node_modules`, grants only filesystem and environment access, and
cannot prompt for more permissions. Either package runner may contact the registry when its cache
lacks its exact pin. If an allowed alternate runtime starts and package resolution then fails, the
launcher exits with that error instead of starting Node after a partial launch.

On the enabled tuples, Bun and Deno passed MCP initialization, tool and resource calls, filesystem
watcher invalidation after the settle period, and real cross-process claim and id-allocation checks.
Deno 0.4.0 passed the same server probe with the one-time registry-age override, but its unchanged
saved command did not start during the release verification window. That tuple is not allowlisted;
Node is its supported path. Equivalent Windows, Linux, and other-architecture behavior remains
unverified. Node is also the supported fallback for those cases.

## Update, recover, or remove

To update, choose an exact published version after reading `CHANGELOG.md`, then download that version's
bootstrap and run it with that pin. Setup installs versions in separate directories and prints a new
launcher entry; it does not move an existing pin. Restart the MCP client after applying the new entry.

For the direct `npx` configuration, replace the `frontier-mcp@` version with the exact released pin and
restart. For an absolute Node/`ENTRY` configuration, repeat the manual install recipe with the new
pin in a new versioned directory. Change the `frontier` entry's first `args` value to that new
absolute `dist/bin.js` path. If the new package requires a different Node executable, change
`command` to its new absolute path too. Keep the prior directory until the new entry has completed an
MCP restart successfully. Bun and Deno pins are version-coupled to their measured allowlist; use Node
until the new package/runtime tuple has been verified.

If setup replaced a Claude Code entry, `~/.claude.json` was backed up the same way; to undo it, run
`claude mcp remove --scope user frontier` and add the previous entry again. If setup replaced a
Cursor configuration, it prints `Backup: PATH`. Close other configuration
editors, copy that file over `~/.cursor/mcp.json`, and restart Cursor. The backup contains the file as
it existed before setup; it cannot recover an unrelated edit written after setup's final check.

To remove FrontierMCP, delete only the `frontier` property from `mcpServers`, leave the other server
entries in place, save valid JSON, and restart the client. Installed version directories are inert
after the entry is removed. You may delete them later from the user-data location printed by setup.

If a manager later removes the saved Node executable, the launcher exits with a manager-specific
repair command. Install that runtime again and rerun setup so the saved command is verified before
the client uses it.

## Open a repository

Open the repository in the client and restart its MCP servers if needed. FrontierMCP resolves the
workspace by walking upward from the server's working directory to the nearest `.scratch/` directory
or `.git` file or directory. A Git worktree's `.git` file makes that worktree its own workspace.

Pass `root` on a tool call to serve another directory, or set `FRONTIER_ROOT` in the server
environment for a fixed non-standard layout. The launch working directory is fixed for the process;
opening a different worktree requires `root`, `FRONTIER_ROOT`, or a server restart.

What to type to the agent is under [First use](../README.md#first-use) in the README, and
[With the engineering skills](../README.md#with-the-engineering-skills) has the tracker file those
skills need.
