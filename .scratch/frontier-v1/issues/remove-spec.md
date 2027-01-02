---
frontier: ticket
title: The next major removes the deprecated tool name spec
kind: build
status: open
triage: ready-for-human
blocked_by: [rename-spec]
---

`spec` is the old name of `edit_spec`. It stays listed until the next major, by the maintainer's decision in `frontier-v1.rename-spec`. Removing it is a break, so this Ticket waits for the release that is a major anyway. It is `ready-for-human` because the maintainer says when that is. Set `ready-for-agent` then.

## What to build

- Remove the registration of `spec` in `src/server.ts`, its description, and the argument schema of its own in `src/tools/edit-spec.ts`. `tools/list` has eight entries again.
- Take the exception out of AGENTS.md ("Eight tools, permanently"), the README, the tracker reference and the Spec of this Effort. Raise the reference's revision.
- `docs/upgrading.md`: the section on the next major becomes a break of that version.

## Known trap

`scripts/frontier-setup.cjs` takes only the tool lists it knows. It has known the list planned here, the eight tools with `edit_spec` and without `spec`, since the release that brought `edit_spec`. If this major changes the tools in any other way, that list has to be corrected, and a bootstrap published before refuses the new server. The bootstrap of 4.5.0 and older refuses it in any case, as the installation guide says.

## Acceptance criteria

- [ ] `tools/list` has eight entries, `edit_spec` among them and `spec` not
- [ ] A call of `spec` is refused as an unknown tool
- [ ] The setup script accepts the list this major has, and still every older one
- [ ] `test/edit-spec-alias.test.ts` and the pin of the second entry are gone
- [ ] README, both tracker documents, the installation guide, AGENTS.md and `docs/upgrading.md` no longer present `spec` as a tool that works
- [ ] The commit is marked as a breaking change, so that the release is a major
