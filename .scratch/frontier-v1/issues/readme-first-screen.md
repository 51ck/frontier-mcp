---
frontier: ticket
title: The README's first screen says what this is and installs it in one line
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 4. The copy was decided in T42; this applies it.

## What to build

The README opens with T42's hero, then its supporting claims, then the Trade-offs section, then installation. T42's short forms go to `package.json` `description` and, by the maintainer, to the GitHub description.

Installation opens with one line for Claude Code (`claude mcp add ...`) and one for Codex, both already in the README below the setup script. The bootstrap script follows, for people whose Node or `PATH` needs it. The installation guide keeps recommending automated setup, as the user preference in `AGENTS.md` asks; only the README's order changes.

The first screen states the current limit: Tickets need the `frontier: ticket` line, so a tracker the skills wrote shows as empty until its files are converted.

The hero may change once `frontier-launch.server-vs-paragraph` is decided. Do not wait for it: the README inside published 4.1.0 says "Pre-1.0" and installs 0.5.0, and npm shows it until the next release.

## Acceptance criteria

- [x] The maintainer has agreed that one-line install goes before the setup script
- [ ] Hero, supporting claims, Trade-offs and short forms match T42, and any token figure is T45's sentence with its caveat
- [ ] Each one-line command was run as written on a clean configuration and lists the eight tools
- [ ] The limit on stock files is on the first screen
- [ ] The release-time list of manual edits names every place a version is pinned

## Comments

2026-12-30: the maintainer agreed that the README shows one-line install before the setup script, which stays below it.
