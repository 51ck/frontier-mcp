# Upgrading

What to do with the Tickets you already have when you come from 1.x or 2.x. Read the
[changelog](https://github.com/51ck/frontier-mcp/blob/master/CHANGELOG.md) before moving the pin.

## Before the next major: `spec` becomes `edit_spec`

The tool `spec` is now called `edit_spec`. Both names work and do the same until the next major, which
removes `spec`.

First upgrade the server to a version that has `edit_spec`. Version 4.5.0 and older have only `spec`, and
there the new name is an unknown tool. Then, before you move to the next major, change what names the old
one:

- **Copied tracker files.** A `docs/agents/issue-tracker.md` in your repository, copied from the package or
  from the README, says `spec`. Write `edit_spec`, or replace the file with the one the installed version
  ships.
- **Permission rules.** In Claude Code, a rule for `mcp__frontier__spec` does not cover
  `mcp__frontier__edit_spec`. Add the new name now, because agents already call it, and remove the old one
  with the major. Other clients have allow lists of their own.

No Spec changes: the file is still `spec.md`.

## Upgrading from 2.x

**Existing Tickets stop being Tickets on upgrade.** In 3.0 a file is a Ticket only when its
frontmatter carries the line `frontier: ticket` and it sits directly in an Effort's `issues/`
([ADR 0009](adr/0009-a-ticket-is-recognized-by-an-explicit-marker.md)). Until the line is
added, a 2.x Ticket is an unmarked file: off every Board, off the Frontier, never written. Its id
and its name come back unchanged once it is marked.

**The server never adds the marker.** Nothing is migrated, normalized or moved, and
`migrate_effort` is gone. Add the line by hand, or have an agent add it, after upgrading:

```yaml
---
frontier: ticket
id: T12
title: Cache the access token
status: open
---
```

To find the files to mark:

- `list_efforts` suffixes an Effort `unmarked=N` while N of its `issues/` files have frontmatter
  holding `title` and `status` but no marker.
- `get_board` names them on an `unmarked-ticket-like` warning line, three at a time with a count.
- `check_tracker` lists every one, with the schema, the layout contract and a valid example.
- A file with no frontmatter at all, such as one 2.x read from prose, is not listed. Run 2.x's
  `migrate_effort` on its Effort before upgrading, or write its frontmatter by hand.

Once marked, a file must also validate. One that does not — an unknown `status`, a missing `title`,
YAML that does not parse — is counted `excluded=N` and named on the Board with its fault, and
`get_tickets` on its name gives the detail. A hand edit carries no revision check, so mark files
while no session is writing to the tracker. Replace a vendored copy of the tracker document with the
`docs/agents/issue-tracker.md` the installed package ships.

## Upgrading from 1.x

**Existing Tickets need no action.** Every id a file already carries keeps resolving, as an Edge and
as tool input, and no existing file is renamed or rewritten. There is no migration step.

One case needs a hand: two files of one Effort with no `id` whose names differ only in the `NN-`
prefix, such as `01-notes.md` and `02-notes.md`. Both are now called `notes`. The Board lists them
under `duplicate names`, and every write to either is refused until one file is renamed.

What breaks in 2.0:

- **`create_tickets` takes `name` and refuses `key`.** Every Ticket in the call needs a `name`, and
  siblings in one call name each other by it.
- **A created Ticket is `issues/<name>.md`** with no `id` field and no `NN-` sort-order prefix.
  Anything that read an id out of a new file or its filename finds none.
- **Nothing mints an id.** `id_pattern` in `.scratch/frontier.yml` is ignored; a file that still
  sets it draws one Board warning and can be deleted.
- **`<effort>#<order>` is gone**, and so is the Board's `no id` warning. A Ticket with no `id` is
  addressed by its name.
- **A fenced Ticket holding keys outside the schema** is counted on the Board as holding Unimported
  keys, and `update_ticket` `drop_keys` removes them.
- **A Board lists blockers above the Tickets they block.** An existing `NN-` prefix only breaks
  ties.
- **An Edge that looks like a slip is refused** rather than left dangling: a near miss of an
  existing name, a bare name only another Effort has, or the Board's `T9@beta` form.
- **Two branches adding the same name conflict in git** (add/add). Rename one side's file before
  merging.
- **Creating a Ticket needs a filesystem with hard links.**

An Effort slug that would step outside `.scratch/` is refused, as it has been since 1.0.1. Then read
[Upgrading from 2.x](#upgrading-from-2x), which also covers a vendored copy of the tracker document.
