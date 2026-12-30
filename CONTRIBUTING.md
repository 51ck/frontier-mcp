# Contributing

For work on FrontierMCP itself. Using it is covered by the [README](README.md).

## Development

Needs pnpm and Node 24: `src/` runs on Node's native TypeScript support.

```bash
pnpm install
pnpm test
pnpm run check
pnpm run build
pnpm run test:runtime
FRONTIER_NODE16=/path/to/node16 FRONTIER_NODE24=/path/to/node24 pnpm run test:setup
node src/bin.ts
```

CI (`.github/workflows/runtime.yml`) runs on every pull request and on each push to `master`. A branch
without a pull request is not checked; to check one, use **Actions → Runtime compatibility → Run
workflow** and pick the branch.

## Releasing

Publishing is CI-only via [release-it](https://github.com/release-it/release-it). There is no local
publish script, and adding one would mean minting the long-lived npm token that the CI setup exists
to avoid.

1. Merge the work you want to ship to `master`.
2. On GitHub: **Actions → Release → Run workflow**, pick `auto` / `patch` / `minor` / `major`.
   `auto` is the default and derives the bump from the conventional commits since the last release —
   `feat:` gives a minor, `fix:` a patch. Pick an explicit one to override it. If nothing since the
   last tag is releasable, `auto` exits green having shipped nothing, so confirm a new tag appeared.
3. The workflow runs checks + tests, bumps `package.json`, updates `CHANGELOG.md`, publishes to npm
   with `pnpm`, and only then commits, tags `v*`, pushes, and creates a GitHub Release.
4. Move the pins by hand once the new version is on npm. A version is pinned in:
   - `README.md`: every command and JSON entry under Install and Setup script, the Node ranges under
     Install and Requirements, and the schema size under Token cost, which needs a new measurement.
   - `docs/installation.md`: the current release, the client entries, the Node ranges, both setup
     scripts (POSIX and PowerShell) and both manual install recipes. Sentences there and in the
     README that say what was tested on a version need a new run, not a new number.
   - `.agents/mcp.json`: this repository's own entry. `.mcp.json` and `.cursor/mcp.json` are symlinks
     to it.
   - Your own user MCP config, when you want the new build.

   `git grep -nF '<old version>' -- README.md docs/installation.md .agents/mcp.json` finds every one
   in the repository. release-it changes `package.json` and `CHANGELOG.md` itself. Leave the older
   pins in the Bun and Deno recipes and in `scripts/`: they name the versions those were verified
   with. The npm page shows the README as it was when the version was published, so it keeps the
   previous pin until the next release.
5. With the first release after 4.1.0, make these edits to `README.md` together with the pins, then
   delete this step. 4.1.0 lacks the instructions a later server sends when a session starts and the
   line counting files it did not read, its claim does not return the Ticket's text, and its
   `list_efforts` lists no Tickets.
   - Token cost: add what those instructions cost a session, about 345 input tokens in Claude Code,
     or 495 where a Ticket is `open` or `claimed` when the session starts (measured in
     `frontier-v1.server-instructions` and `frontier-v1.unfinished-list`). They are paid even where
     schemas are deferred, which the section's last sentences do not say.
   - First use: the advice to claim under a name no other session uses. The instructions now tell the
     agent to do that, so it can go. Keep the first typed line as it is unless a new wording is run:
     without FrontierMCP named in it, an agent on 4.1.0 sometimes only listed the Tickets.
     The answer to the second typed line is no longer a Board: `list_efforts` shows the unfinished
     Tickets itself. Replace the example with one from a session on the new version.
   - Tools: `list_efforts` shows the unfinished Tickets of every Effort, up to 40 in full, and
     `get_board` is for what was done or decided. The tracker file says "`list_efforts`, then
     `get_board`" under what to work on: `list_efforts` alone is enough there up to 40.
   - Tools: `get_tickets` "only for the ones it works" is no longer needed before a claim, which returns
     the Ticket's text. Say that an agent claims the Ticket it will work on, and calls `get_tickets` to
     read one it does not claim.
   - With the engineering skills: the claim line of the tracker file. It makes a name with `openssl`,
     while the instructions give the form `<agent name>-<6 characters>-<4 random characters>`. Point to
     that form first and keep the command for a client that does not pass the instructions on. This
     changes the copied file, so run `/to-tickets` and `/implement` with it again.
   - Trade-offs: a tracker without the marker still shows 0 Tickets, and the server now also counts the
     files it did not read. Add that if it stays short: the first screen was measured in
     `frontier-v1.readme-first-screen`.

The workflow is dispatchable from any branch but refuses to run off `master`: release-it commits,
tags and pushes as part of the run, so a release from a feature branch would rewrite that branch.

Local dry-run (no tag, no publish). It needs a clean working tree and an upstream branch, so commit
first:

```bash
pnpm run release:dry
```

npm publishing uses **Trusted Publishing** — GitHub Actions OIDC, configured for this repo on
npmjs.com, so there is no `NPM_TOKEN` to rotate.

Before changing `.release-it.json` or the workflow, read the release-it bullet in
[AGENTS.md](./AGENTS.md) Work Guidance. Several settings there look removable and are not — the
absent `registry-url`, `npm.skipChecks`, `npm.publishArgs`, and the pnpm 10 pin each exist for a
reason recorded in one place so it cannot drift.
