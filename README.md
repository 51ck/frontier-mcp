# FrontierMCP

**An issue tracker that lives in your repo.** Tickets are markdown files on your branch. They work
offline, need no account, and merge like code. FrontierMCP serves them to your coding agent as a
graph, so it asks "what can I work on?" and gets an answer instead of reading every file.

- One call returns what is open, what is blocked and by what, and what is takeable right now. The
  takeable Tickets are the *frontier* the name refers to.
- Tickets are plain markdown: readable on GitHub and editable by hand.

## Trade-offs

The tracker has no server because the tracker is your repo, and the price is that Tickets branch and
merge like everything else.

**Existing trackers show as empty.** A file is a Ticket only if its frontmatter has the line
`frontier: ticket`. Trackers written by [Matt Pocock's skills](https://github.com/mattpocock/skills)
lack it and show 0 Tickets and a count of unread files until you convert each to
[this format](docs/agents/issue-tracker-reference.md#what-is-a-ticket). There is no converter.

Another worktree sees a new or claimed Ticket only once its own branch contains the commit. In one
checkout, an uncommitted Ticket follows you between branches. Every committed Ticket also stays in
your repository's history.

## Install

```sh
claude mcp add --scope user frontier -- npx -y frontier-mcp@4.5.0
```

```sh
codex mcp add frontier -- npx -y frontier-mcp@4.5.0
```

Both need Node 20.20.2+ on 20.x, 22.17.1+ on 22.x or 24.15.0+ on 24.x, on the `PATH` your client starts
with. If yours is older or the client does not find it, use the [setup script](#setup-script). Start a
new session afterwards. The pin is the version you get; updates remain manual.

For Cursor, add the `frontier` entry to `~/.cursor/mcp.json`, keep any other servers, and restart
Cursor:

```json
{
  "mcpServers": {
    "another-server": {
      "command": "/absolute/path/to/another-server"
    },
    "frontier": {
      "command": "npx",
      "args": ["-y", "frontier-mcp@4.5.0"]
    }
  }
}
```

## First use

Open a repository in your client and type these three lines, with your own work in the first one:

```text
Break this into Tickets and create them with FrontierMCP: a command-line expense log in Node that adds an expense, lists them and totals them by month, saved in expenses.json in the current folder.
```

The agent writes one markdown file per Ticket and records which Tickets block which. Together they are
an *Effort*, one directory under `.scratch/`. Nothing needs setting up first. If the agent only lists the
Tickets in the chat, answer "Create them with FrontierMCP."

```text
What can I work on next?
```

The server answers this with one line per Ticket. This answer is from a Claude Code session given exactly
these lines:

```
effort: expense-log
frontier: 1 marked >

> scaffold  Scaffold Node CLI project  build/open  triage=ready-for-agent
expense-store  Read and write expenses.json  build/open  triage=ready-for-agent  blocked_by=scaffold
add-expense  Add an expense command  build/open  triage=ready-for-agent  blocked_by=expense-store
list-expenses  List expenses command  build/open  triage=ready-for-agent  blocked_by=expense-store
monthly-totals  Totals by month command  build/open  triage=ready-for-agent  blocked_by=expense-store
cli-dispatch  Wire CLI argument dispatch and help  build/open  triage=ready-for-agent  blocked_by=add-expense,list-expenses,monthly-totals
```

`>` marks a Ticket that can start now: open, claimed by nobody, blocked by nothing unfinished.

```text
Implement the next one, resolve its Ticket and commit both.
```

The agent builds the Ticket, marks it resolved and commits. Check that nothing under `.scratch/` is left
uncommitted: the Tickets live on your branch like the code. Whatever waited only for this Ticket is now
ready, so ask for the next one.

## With the engineering skills

[Matt Pocock's skills](https://github.com/mattpocock/skills) read `docs/agents/issue-tracker.md` to
learn where Tickets live. The one their setup writes for local markdown describes a format this server
does not show. Replace that file, or create it, with this:

```markdown
# Issue tracker: FrontierMCP

Tickets for this repository are served by FrontierMCP, the MCP server `frontier`. Use its tools. Do
not write Ticket files yourself, even where a skill gives a file template.

- Publish Tickets: `create_tickets`, all in one call. Name each Ticket's blockers in its `blocked_by`
  argument: a "Blocked by" line in the body blocks nothing.
- Publish a spec: `edit_spec`. A Spec has no label and no status. Write neither, even where a skill asks for
  `ready-for-agent`.
- Find what to work on: `list_efforts`. See what is done or decided: `get_board`.
- Claim a Ticket before you start: `update_ticket` with `claim`. The result is the Ticket's text. `by` is
  a name no other session uses, in the form the server's instructions give. If you see no such form, take
  your agent name and the output of `openssl rand -hex 4`. Without `openssl`, use another command that
  gives random characters; never invent them, and ask the user if you can run none.
- Read a Ticket you do not claim: `get_tickets`.
- Comment, triage or resolve: `update_ticket`.
- Wayfinding operations: `edit_map` for the map, `create_tickets` with `kind: decision` for its
  tickets.

The full conventions are the MCP resource `frontier://tracker-doc`. Read it when this page does not
answer your question. If the tools are missing from your session, say so and create no Tickets.

## When a Ticket is implemented

Before reporting the work done or stopped, call `update_ticket`: `tick` verified criteria and
`resolve` the Ticket. If anything it asks for, in prose too, is unfinished or unverified, never
`resolve`: in one call `release`, `comment` what is left and where the work is (branch, worktree,
uncommitted) and, if it waits for anyone, `triage: ready-for-human`. Without the server, do so by
hand: `[x]`, `status: open`/`resolved`, `triage`, `answer_gist: "one line"`, `## Comments`. Commit
`.scratch/` with the work, unless git ignores it.
```

Then point to it from `AGENTS.md`. Codex reads that file and not `CLAUDE.md`. Claude Code skips it when
the repository or a directory above it has a `CLAUDE.md` or `CLAUDE.local.md`; if so, put the lines in
the repository's `CLAUDE.md` too. Replace the `### Issue tracker` section if the file has one, else add
this under an `## Agent skills` heading:

```markdown
### Issue tracker

Tickets are in FrontierMCP, the MCP server `frontier`. Read `docs/agents/issue-tracker.md` before you
publish or implement one.
```

Versions 4.5 and older know the tool `edit_spec` only by its old name, `spec`. With one of them, write
`spec` in that file.

The file is short on purpose. The server you installed serves the full conventions for its own version,
and a copy of them in your repository would go stale. Tickets the skills wrote earlier still need
[converting](#trade-offs).

## Requirements

- Node 20.20.2+ on 20.x, 22.17.1+ on 22.x, or 24.15.0+ on 24.x for `frontier-mcp@4.5.0`
- Node 16.20.2+ to run the setup bootstrap

Node 24 LTS is recommended for new installations. The package floors passed on macOS, Linux, and Windows in
[runtime CI](https://github.com/51ck/frontier-mcp/actions/runs/53216914393), on a commit whose package files
are those of 4.5.0 except the version number and one line of this README.

## Setup script

Use the script when the default Node is too old for the server, or when a desktop client starts with a
`PATH` that lacks it. It finds a compatible Node you already have, installs the exact 4.5.0 server
outside your project, verifies its MCP handshake, prints the Cursor user-scope entry, and writes it:

```sh
SETUP_DIR="$(mktemp -d)"
curl -fsSL https://registry.npmjs.org/frontier-mcp/-/frontier-mcp-4.5.0.tgz \
  -o "$SETUP_DIR/frontier-mcp-4.5.0.tgz"
tar -xzf "$SETUP_DIR/frontier-mcp-4.5.0.tgz" -C "$SETUP_DIR" \
  package/scripts/frontier-setup.cjs
node "$SETUP_DIR/package/scripts/frontier-setup.cjs" --version 4.5.0 --apply
```

It may run from a project pinned to Node 16; project runtime markers are evaluated later from the
client's working directory when the saved launcher starts. Omit `--apply` for a preview. Add
`--client claude-code` to register Claude Code's user scope instead of Cursor's. The
[installation guide](docs/installation.md) states what was measured for 4.5.0 and on which platform.

## Where clients read the entry

Claude Code keeps user and local scope in `~/.claude.json` and reads project scope from
`.mcp.json` in the directory it starts in and every directory above it. `codex mcp add` writes
`~/.codex/config.toml`.

User scope is the recommendation: one entry serves every repository. To pin a version per
repository and commit it for a team instead, put the same `frontier` entry in the file each client
reads from the repository root:

| Client | Per-repository file |
| --- | --- |
| Claude Code | `.mcp.json` (each user approves it once; `claude mcp list` shows it pending until then) |
| Cursor | `.cursor/mcp.json` |
| Codex | `.codex/config.toml`, as a `[mcp_servers.frontier]` table; read only once the project is trusted (checked with Codex CLI 0.180.0) |

Neither Claude Code nor Cursor reads `.agents/mcp.json`. This repository keeps its entry there and
makes it reachable by committing `.mcp.json` and `.cursor/mcp.json` as symlinks to it; copying
only `.agents/mcp.json` leaves Claude Code and Cursor without the server, and neither reports an
error. To see which files declare `frontier` and which installed clients read them, run the doctor of
the bootstrap downloaded [above](#setup-script) from the repository, in the same shell. It lists a
project's `.codex/config.toml` and says whether the project is trusted or that trust is not determined,
but never judges Codex:

```sh
node "$SETUP_DIR/package/scripts/frontier-setup.cjs" --doctor --project .
```

The [installation guide](docs/installation.md) covers Node 16 projects, a PowerShell bootstrap,
runtime managers, absolute desktop paths, Bun and Deno (enabled only for older pins), other
clients, updates, recovery, and removal.

## Workspace

FrontierMCP resolves the workspace from the session working directory, walking upward to the nearest
`.scratch/`, or `.git` in either form, so opening the project is the only setup step. A git worktree is
its own workspace: it carries `.git` as a file, and it is served instead of the repository it was made
from. A repository with no `.scratch/` directory is not an error: `create_tickets`, `edit_map` or
`edit_spec` with `create: true` starts the first Effort.

To serve another directory, per call or per session:

- Pass `root` on any tool call to read another directory.
- Set `FRONTIER_ROOT` in the server environment for a non-standard layout.

The working directory is the one your client launched the server in, and it is fixed for the session.
Moving to another worktree mid-session does not retarget it — use `root`, `FRONTIER_ROOT`, or restart
the server.

## Ticket names

A Ticket is named by its path: `<effort>.<name>`, the name being its file's stem, so
`.scratch/auth/issues/token-cache.md` is `auth.token-cache`. Whoever creates a Ticket chooses the
name — one to three words for what it is — and Edges use it: bare inside the Effort, in full across
Efforts. A `create_tickets` call; `create` starts the Effort when it does not exist yet:

```json
{
  "effort": "auth",
  "create": true,
  "tickets": [
    { "name": "token-cache", "title": "Cache the access token" },
    { "name": "refresh-flow", "title": "Refresh an expired token", "blocked_by": ["token-cache"] }
  ]
}
```

A Ticket whose frontmatter carries an `id` is named by that id instead. The naming rules, the
references a call accepts and the hand-written file conventions are in
[the tracker reference](docs/agents/issue-tracker-reference.md); the reasoning is in
[ADR 0008](docs/adr/0008-a-ticket-is-named-by-its-path.md).

## Tools

Eight tools: `list_efforts`, `get_board`, `get_tickets`, `create_tickets`, `update_ticket`,
`edit_map`, `edit_spec`, `check_tracker`. A ninth, `spec`, is the old name of `edit_spec`. It is
deprecated and goes with the next major. Versions 4.5 and older have only `spec`.

An agent calls `list_efforts` to see the unfinished Tickets of every Effort and which can start. Past 40
it shows only their number and up to ten that can start. The agent claims the one it will work on with
`update_ticket`, which returns the Ticket's text. `get_tickets` reads a Ticket it does not claim, and
`get_board` shows what an Effort has done or decided.

The tracker reference says when to use each. An agent reads it as the MCP resource
`frontier://tracker-doc`, which always matches the version you installed.
[The copy on `master`](docs/agents/issue-tracker-reference.md) can describe changes that are not
released yet. No repository needs a copy of its own. Nothing updates one that was made; compare its
revision number with the resource's.

## Token cost

On eleven Efforts of 3 to 75 Tickets, one Board call told an agent what is open, blocked and takeable
for 8 to 33 times fewer tokens than reading the Effort's Ticket files (median 12x). An Effort is one
directory of Tickets under `.scratch/`, and a Board is its listing. This was measured in November 2026
on version 2.0.0, and all eleven Efforts have one author.

A hand-written grep over the frontmatter returns the same fields for about the same tokens. What the
server gives over it is a computed answer, not fewer tokens, and it lengthens the first request of every
session. In Claude Code with
[tool search](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search) on, which is the default,
the server's instructions cost about 345 input tokens, or about 508 in all where a Ticket is open or
claimed at the start. Only then do four of the tool schemas add about 3,400, unless you
[turn that off](docs/installation.md#tools-claude-code-loads-at-session-start). Any other schema costs
tokens only once the agent looks the tool up.

## Stability

The package follows semver: since 1.0.0 a breaking change to the tools, their arguments and
results, or the on-disk conventions under `.scratch/` waits for a major. Majors have come often, and
`CHANGELOG.md` records every break. Pin an exact version (see [Install](#install)) and read the
changelog before moving the pin.

## Upgrading

[docs/upgrading.md](docs/upgrading.md) says what to do with existing Tickets when you come from 1.x or
2.x.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers development and releasing.

## License

MIT — see [LICENSE](./LICENSE).
