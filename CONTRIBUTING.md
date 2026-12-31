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
5. With the first release after 4.3.0, make these edits together with the pins, then delete this step.
   The measurements are in `frontier-v1.load-main-tools`.
   - `README.md`, token cost: the instructions cost a session about 508 input tokens instead of 540 where a
     Ticket is open or claimed at the start. In such a session Claude Code also loads four of the eight
     schemas at once, about 3,100 input tokens more, so "a schema costs tokens only once the agent looks
     the tool up" stays true only of the other four and of a workspace without such a Ticket. Name the
     switch, `"alwaysLoad": false`, and link to its section in `docs/installation.md`.
   - `docs/installation.md`, "Tools Claude Code loads at session start": "Releases after 4.3.0 ask it"
     becomes "The server asks it".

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
