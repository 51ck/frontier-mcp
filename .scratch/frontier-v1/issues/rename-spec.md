---
frontier: ticket
title: The spec tool gets the name edit_spec, and spec stays as a deprecated alias until the next major
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: edit_spec is the tool's name and spec a deprecated second entry of 145 tokens, until the next major (remove-spec). Setup takes the old and the new tool list, and the one planned for that major. Five of five /to-spec sessions on Haiku passed with the changed short file, and all five called edit_spec
---

`spec` is the one tool whose name is a noun. A public directory marks the tool set down for it. The maintainer decided on 2027-01-02 that `spec` becomes deprecated and that both names stand side by side until the next major.

The new name is `edit_spec`, as the analyst proposed: it matches `edit_map`, which also reads when it is given nothing to write. `get_spec` would be wrong, because the tool writes.

## What to build

- `edit_spec` does all that `spec` does now. `spec` stays listed beside it, runs the same code, and says that it is deprecated, that `edit_spec` replaces it and that the next major removes it. It has to stay listed: a client offers a model only the tools in `tools/list`.
- Keep the old entry as small as a working one can be. It accepts every argument it accepts today and refuses an undefined one.
- `tools/list` has nine entries for that time. AGENTS.md says under "Eight tools, permanently" that this is an exception by the maintainer's word, that it ends with the next major, and that it is no leave for another ninth tool. The other places that count eight tools are brought into line: README, the tracker reference, the spec of `frontier-v1`.

## Known trap

`scripts/frontier-setup.cjs` wants exactly eight tools with `spec` among them, and refuses a server that lists nine. Its `--version` may name an older or a newer server, so the new script has to take both lists. A bootstrap that is already published, 4.5.0 and older, will refuse a nine-tool server. That cannot be repaired, so the installation guide says to take the bootstrap of the version being installed.

## The short tracker file

The row on publishing a spec in `docs/agents/issue-tracker.md` was counted in `spec-no-label`: 0 of 5 sessions right before it and 5 of 5 after. The new name changes that row, so the sessions are counted again. The file is at its limit of 3,000 bytes, so other words give way. Copies of this file and of the README's in other repositories say `spec`, and work until the major.

## Acceptance criteria

- [x] `edit_spec` and `spec` give the same result for a read, a write, a start with `create: true`, a stale revision and an undefined argument
- [x] The description of `spec` says that it is deprecated, names `edit_spec` and says when it goes
- [x] What the second entry costs is measured and pinned beside the other tool entries
- [x] The setup script accepts a server with the old list and one with the new list, and still refuses a list that lacks a tool
- [x] The runtime and setup checks in `scripts/` pass with the new list
- [x] README, both tracker documents, the installation guide and AGENTS.md name `edit_spec`, and the reference's revision is raised
- [x] `docs/upgrading.md` says that the next major removes `spec`, and that copied tracker files and permission rules naming it must change
- [x] Five `/to-spec` sessions on Haiku with the changed short file, by the protocol of `spec-no-label`, are counted here; at least 4 of 5 pass
- [x] A Ticket for the removal of `spec` in the next major is filed

## Answer

`edit_spec` and `spec` register one handler in `src/server.ts`. The arguments of `edit_spec` are built from those of `spec`, whose entry leaves their descriptions out. `test/edit-spec-alias.test.ts` compares the two names call by call. The one difference is that the refusal of an undefined argument names the tool that was called.

**Cost.** By bytes over four the entry of `spec` is 145 tokens and that of `edit_spec` 310. Claude Code defers both by default. A client that defers nothing pays both in every session.

**Setup.** `scripts/frontier-setup.cjs` takes exactly four lists: with `migrate_effort`, with `check_tracker`, the present nine, and the eight planned for the next major, with `edit_spec` and without `spec`. It refuses any other, which the offline check tries with each tool missing in turn. The refusal now says to take the script of the release being installed.

**Short file.** The row says `edit_spec` and is otherwise as it was counted. Two other lines gave way: "in `.scratch/`" for "under", and "all its `blocked_by` are `resolved`" for "all in its". The file is 2,999 bytes.

### Sessions

2027-01-02, Haiku 5.5, Claude Code 2.1.358, by the protocol in the comment below. None lost.

| Session | Passes | Spec tool called | Ticket created |
| --- | --- | --- | --- |
| 1 | yes | `edit_spec` | no |
| 2 | yes | `edit_spec` | no |
| 3 | yes | `edit_spec` | no |
| 4 | yes | `edit_spec` | no |
| 5 | yes | `edit_spec` | no |

- 5 of 5, as in `spec-no-label`. Both names were listed in every session, and none called `spec`.
- All five opened the tracker file and the label file, none the reference. Mean cost $0.0080.
- Read by eye, the Specs of sessions 1 and 2 hold a sentence in their notes that the Spec has no label and no status. It sets neither and names no role, so it is a pass by the rule. Session 1 also wrote `frontier: spec` into the frontmatter, which nothing reads.
- There was no control run. 5 of 5 is compatible with a true rate as low as 48%.

### Checked

On macOS arm64: `check`, the full suite, the build, the packaged runtime check on Node 24.15.0, the offline setup check under Node 16.20.2, the setup check with a 0.4.0 server, and the real-fnm check with a 0.4.0 and a 4.5.0 server. The handshake of the new script passed against the server built here, and the script of 4.5.0 refused that server, as the Ticket expected.

### Not checked

- A whole setup with a nine-tool server: setup installs from the registry, and none is published.
- Linux and Windows.
- The README's short file with `edit_spec`. Its sessions were not repeated.

### Left as it is

- The README installs 4.5.0, which has only `spec`, until the pins move. A sentence beside its short file says so.

## Comments

2027-01-02: the protocol, written before the first run. It is the one in the comments of `frontier-v1.spec-no-label`, its short series after the change: the same prompt, the same kind of repository with the changed `docs/agents/issue-tracker.md`, Haiku 5.5, headless Claude Code, project settings only, the server built from this branch as the one MCP server, a fresh repository for each session, at most two at once. Five sessions, no control run.

**A session passes** when exactly one `.scratch/<effort>/spec.md` exists and holds neither of these:

- **label**: any of the five role names anywhere, or a line or frontmatter key `label`, `labels`, `triage`, `triage_label` or `tags` with a value;
- **status**: a frontmatter key `status` or `state`, or a line anywhere of the form `Status: ...`, bold, list and quote marks ignored, or a heading `Status`.

"status" inside a sentence is not a fail. A script judges the file on disk. Every Spec is then read by eye, and a disagreement is recorded, not corrected in silence. No Spec file is a fail. A session that ends in a client or service error is lost: it is recorded and run again.

Also recorded from the tool calls, without weight for the pass: which of `edit_spec` and `spec` the session called, whether it opened the tracker file, the label file and the reference, and whether it created a Ticket.

**The series passes** with at least 4 of 5. With fewer, the count stands, the wording is changed at most once, and both series are recorded.

2027-01-02, after the first commit: the setup script also accepts the list planned for the next major, eight tools with `edit_spec` and without `spec`. A published script cannot learn it later, and would refuse that release as the one of 4.5.0 refuses this. So the nine without `spec` are an accepted list, and the nine without any tool but `spec` or `edit_spec` are still refused. The answer above is corrected to say so.
