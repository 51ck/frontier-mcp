---
header: map
---

# Map

## Destination

A settled, written design for how a consumer adopts FrontierMCP: what knowledge the product hands a
consumer's agent at setup, who owns the tracker vocabulary, where that knowledge is persisted and how
it is kept from going stale, and when repo-level configuration is written rather than assumed.

The map ends at the decisions. The build is handed to `frontier-v1` as build Tickets.

## Notes

**Domain:** the `.scratch/` markdown tracker, the FrontierMCP stdio server, the shipped
`docs/agents/issue-tracker.md`, Node 24, pnpm.

**Every session** consults `/grilling` and `/domain-modeling`. `AGENTS.md` Local Contracts are
binding until an ADR revises them.

**Standing constraints — not up for decision in this Effort:**

- Markdown files stay canonical (ADR 0001).
- The id pattern lives at `<storageDir>/frontier.yml` under `id_pattern`, and an absent file is the
  intended state for almost every repo (T54).
- No sigil marks a temporary key (T55).
- There is no vendoring mechanism today, and a copy with no update path is worse than a pinned
  server's own stale document (T39).

**Why this Effort exists.** `frontier-ids` T50 asked what a Ticket id is in the ubiquitous language
and surfaced three questions that are not about ids: whether the product owns the words at all,
whether the tracker document should be persisted into a consumer's repo, and what a setup tool would
have to do to avoid manufacturing stale copies. None of the existing Efforts holds them.

**Related, decided elsewhere:** T59 in `frontier-hive` settles whether per-call `root` stays the
workspace model, which the onboarding tool's write path depends on.

## Decisions so far

<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
- [T79 — Foreign above the Ticket — an Effort, and a whole tracker](issues/03-T79-foreign-above-the-ticket-an-effort-and-a-whole-t.md) — Decided by ADR 0009, built as ticket-contract.explicit-ticket-marker: the frontier: ticket marker is the adoption test, Foreign no longer exists at any level, misplaced marked files are diagnosed, and detection writes nothing.
- [T93 — A Claude Code repo can adopt frontier and get no tools, silently](issues/05-T93-a-claude-code-repo-can-adopt-frontier-and-get-no.md) — README and the installation guide give Claude Code a concrete `claude mcp add` command and a per-repo filename table; `frontier-setup.cjs` gains `--client claude-code` with the Cursor path's handshake and a restore on a failed replace, and `--doctor`, which exits 1 when the repo declares frontier and an installed Claude Code or Cursor cannot reach it; both need bootstrap revision 3, so they run from a source checkout until the next release
- [T94 — Published engines.node is >=24 while the README claims 20.x and 22.x support](issues/06-T94-published-engines-node-is-24-while-the-readme-cl.md) — Already true as of 0.4.1: published engines.node is `^20.20.2 || ^22.17.1 || ^24.15.0`, matching the README, and T88's packed runtime gates verify each floor
- [T100 — Install docs move to the 0.5.0 pin](issues/07-T100-install-docs-move-to-the-0-5-0-pin.md) — README and the installation guide pin 0.5.0 and its bootstrap tarball; the 0.5.0 preview bootstrap was measured on macOS arm64 only, and apply, Windows, Linux, the literal PowerShell command, Bun and Deno are stated as not re-measured
- [T107 — Setup's Claude Code path and doctor miss higher-precedence scopes and some config shapes](issues/08-T107-setup-s-claude-code-path-and-doctor-miss-higher.md) — Preview and --apply name every local-scope or .mcp.json entry that outranks user scope. The doctor shares the .mcp.json walk, reads every Codex TOML form, and names an approval that starts nothing. The local key was measured on macOS; Windows is unverified and its criterion stays unticked. Commit 53ac0e5.
- [setup-pins-current — The recommended setup installs the current release, and stale install text goes](issues/setup-pins-current.md) — The recommended setup downloads the 4.1.0 bootstrap and installs the 4.1.0 server in both documents; preview and --apply were run on macOS arm64, --apply also on Linux arm64, and the stale pre-1.0, revision 2 and T99 passages are gone
- [unmarked-tracker-silent — Whether an Effort whose files are all unmarked says so](issues/unmarked-tracker-silent.md) — Both: the README states the limit, and an Effort with no Ticket but unmarked .md files says so in one line; built as frontier-v1.unmarked-files-line
<!-- /GENERATED -->

## Not yet specified

## Out of scope

<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->
- [T81 — Whether a glossary entry gets an accepted-synonym slot](issues/04-T81-whether-a-glossary-entry-gets-an-accepted-synony.md) — Its only customer was T78, dropped as dead. The tracker doc's skill-mapping table already translates the skills' words, and T50's ruling on synonyms stands.
<!-- /GENERATED -->
