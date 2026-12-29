---
frontier: ticket
title: The recommended setup installs the current release, and stale install text goes
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: The recommended setup downloads the 4.1.0 bootstrap and installs the 4.1.0 server in both documents; preview and --apply were run on macOS arm64, --apply also on Linux arm64, and the stale pre-1.0, revision 2 and T99 passages are gone
---

Found by the backlog audit of 2026-12-29, against 4.1.0.

## Problem

The recommended setup commands in `README.md` and `docs/installation.md` still use the 0.5.0 bootstrap and install a 0.5.0 server. On 0.5.0 the README's own `create_tickets` example fails ("neither a Ticket id nor a key declared in this call") and `check_tracker` does not exist. The direct pins moved to 4.1.0 with `frontier-v1.tracker-sync-commits`; the setup commands could not, because the published 0.5.0 bootstrap refuses a 4.1.0 server: it expects `migrate_effort` among the eight tools.

The 4.1.0 tarball carries its own bootstrap, and a preview run of it passed on macOS arm64, Node 24.15.0.

Stale beside it: the "Pre-1.0" notes, "until a release carries revision 3" and "through 0.6.0 ship bootstrap revision 2" (4.1.0 ships revision 3), and the T99 "known defect" paragraph.

## Acceptance criteria

- [x] The recommended setup commands use the current release's bootstrap and install the current server, in both documents
- [x] The published bootstrap is run in preview and with `--apply` against a throwaway client configuration, and the README's `create_tickets` example works on the server it installs
- [x] Statements about what was measured name the version and platform actually measured; nothing not re-run is claimed
- [x] The stale passages named above are corrected or removed, each checked against the code
- [x] Whether the release steps can keep these pins from going stale again is stated in the Answer, without changing CI

## Answer

Evidence: `docs/research/2026-12-29-4.1.0-install-verification.md`. The command blocks were extracted from the edited documents and executed as written with the published 4.1.0 tarball, against throwaway home directories. Setup with a 4.1.0 server was not run on Windows or on x64, the PowerShell commands were not run at all, and Bun and Deno were not run with a 4.1.0 server. The guide says so. CI did run the 4.1.0 code on Windows, in the package matrix.

**The example.** The README's `create_tickets` example failed in a new repository because it lacked `create: true`. It carries it now, and the same call is accepted when the Effort already exists.

**Stale passages.** Every published tarball from 1.0.0 on carries bootstrap revision 3, so the doctor runs from the downloaded bootstrap instead of a source checkout. The T99 paragraph is removed: the fix, `fe2cb0d`, is in every release from 1.0.0, and CI runs the suite on the newest Node 24. The Stability section states semver as it has held since 1.0.0.

**Can the release keep the pins current?** Yes, for the pins. No, for the statements about what was measured. Nothing here was changed; this is the recommendation:

1. Add a release-it `after:bump` hook running a small script that rewrites the version in the direct pins, the tarball URLs and file names, and `--version`, in `README.md` and `docs/installation.md`. release-it bumps, publishes, then commits with `git add . --update`, so both rewritten files would enter the release commit, and `README.md` the npm tarball too; `docs/installation.md` does not ship. The README inside the published 4.1.0 tarball still pins 0.5.0, which a later edit on `master` cannot fix. This was read from release-it's source, not run.
2. The script must leave alone the Bun and Deno pins, the CI run links and every sentence naming what was measured. Those need a run, so they stay manual. It should fail when an expected pin is missing.
3. Add a test that those pins equal `package.json`'s version. Without the hook that test would turn `master` red after every release, so the two go together.
4. Run the setup job against the tarball the gate just packed. It installs 0.4.0 today (`FRONTIER_SETUP_RELEASE`), so CI could not notice that the documented 0.5.0 bootstrap refuses servers from 3.0 on. Without this step the hook could publish setup commands nobody has run.

**Left open.** CI has never run setup with a 4.1.0 server, since that job still installs 0.4.0. The manual recipe did not complete on this host with pnpm 12.31.0, which Corepack had just downloaded; it passed with 10.34.10 and 12.15.0. The cause is not established; an outbound firewall on this host is one possibility.
