---
frontier: ticket
title: The recommended setup installs the current release, and stale install text goes
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Found by the backlog audit of 2026-12-29, against 4.1.0.

## Problem

The recommended setup commands in `README.md` and `docs/installation.md` still use the 0.5.0 bootstrap and install a 0.5.0 server. On 0.5.0 the README's own `create_tickets` example fails ("neither a Ticket id nor a key declared in this call") and `check_tracker` does not exist. The direct pins moved to 4.1.0 with `frontier-v1.tracker-sync-commits`; the setup commands could not, because the published 0.5.0 bootstrap refuses a 4.1.0 server: it expects `migrate_effort` among the eight tools.

The 4.1.0 tarball carries its own bootstrap, and a preview run of it passed on macOS arm64, Node 24.15.0.

Stale beside it: the "Pre-1.0" notes, "until a release carries revision 3" and "through 0.6.0 ship bootstrap revision 2" (4.1.0 ships revision 3), and the T99 "known defect" paragraph.

## Acceptance criteria

- [ ] The recommended setup commands use the current release's bootstrap and install the current server, in both documents
- [ ] The published bootstrap is run in preview and with `--apply` against a throwaway client configuration, and the README's `create_tickets` example works on the server it installs
- [ ] Statements about what was measured name the version and platform actually measured; nothing not re-run is claimed
- [ ] The stale passages named above are corrected or removed, each checked against the code
- [ ] Whether the release steps can keep these pins from going stale again is stated in the Answer, without changing CI
