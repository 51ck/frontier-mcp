---
frontier: ticket
id: T69
title: migrate_effort mints under both strategies, drops rename, previews by handle
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [T65, T62, T58]
answer_gist: "`migrate_effort` mints through the pattern's own strategy on a real run and predicts nothing in a preview: unminted Tickets are named by unpadded handle, lines are labelled reference-style against one definition block of workspace-root-relative paths, two previews are identical, `rename` is gone, and guards stay held until every write has settled"
---

**What to build:** the mechanical floor of [[T40]], as reconciled by [[T62]].

**Minting.** `migrateEffortFiles` computes `used` from `request.allTickets`
(`src/storage/markdown/migrate.ts:50`) before it plans a change, so under a random pattern it mints
inline against a scan it already takes. Under a derived pattern it does not — migration is the
largest batch mint the product performs, and T62 settles what it holds and for how long. Do not write
this Ticket from T40's text alone; T40 is written under the assumption that the guards are gone.

**An existing id is preserved, never re-minted.** `parseLegacyBody` reads it out of the heading
(`legacy.ts:14-15`). Re-minting would break every prose reference in another Effort's Map, in commit
messages and in merged PR bodies, none of which the server can rewrite. If the inferred id already
exists elsewhere in the repo, migration refuses and names both files — [[T38]]'s rule, reused.

**`rename: true` is deleted.** Renaming a Ticket in one Effort breaks a path link held in another
Effort's hand-written prose, outside any GENERATED marker, and the first Effort's migration never
reads the second. `test/fixtures/legacy/tag-customizer-ship-0-5-0/map.md` links
`../three-app-backlog/issues/17-...md` — the server cannot see it, fix it, or warn about it.
`migrate-effort.ts:11-16` already defaults the flag off for that reason; this removes the way to turn
it on. `fromName`/`toName` go with it, and `MigrationChange` gains a plain `filename`.

**Preview names an unminted Ticket by its handle, not by a predicted id.** Under randomness the two
id sources stop agreeing: preview writes nothing, so every id it draws is discarded — run it twice
against unchanged files and read two different reports. `remapEdges` (`migrate.ts:211`) points a
sibling's Edge at a predicted id, so the graph is provisional in every position, not just the column
the reader was checking. `beforeHandle` is already on the change record (`domain.ts:228`).

The report links every Ticket reference-style from one definition block — inline `[handle](path)`
collapses inside `blocked_by=`, where three Edges would put three full paths on one line. Paths are
workspace-root-relative: the tool takes `root`, and the reader's working directory is not knowable.
The `minted` flag survives, because "this Ticket will get an id" is knowable while *which* is not.

**One defect to fix while here:** T40's worked example prints handles zero-padded as
`ship-0-5-0#01`, but `handleFor` (`ticket.ts:106-108`) emits no padding — the filename pads
(`create.ts:379-380`), the handle does not. A builder copying that example renders a handle nothing
resolves.

**Blocked by:** the minting strategy; T62, which decides what T40 still means under a derived
pattern; and T58, which decides the handle separator this report is written in.


- [x] Migration mints correctly under both strategies, per T62
- [x] An existing id is always preserved; a collision with an id elsewhere refuses and names both
      files
- [x] `rename` is gone, with `fromName`/`toName`; `MigrationChange` carries `filename`
- [x] Preview names unminted Tickets by handle, inside `blocked_by=` too, with one reference-style
      definition block and workspace-root-relative paths
- [x] Preview run twice against unchanged files produces the same report
- [x] Handles render unpadded, matching `handleFor`

## Comments

[[T57]] changed the shape of migration around this Ticket. The minting analysis it builds from is untouched; two things in its surroundings are not.

`migrate_effort` narrows to minting and prose-Edge remapping, and writes nothing else. It no longer quarantines a foreign fence and no longer writes `awaits_migration` — T70 is dropped and was never built, so there is nothing to remove, but do not add either behaviour while working here.

Conversion is otherwise lazy and already ships: a write to a Foreign Ticket normalizes that file (`test/normalize-and-stale.test.ts:28-51`). Migration is not the operation that converts an Effort — it is the operation that mints ids Effort-wide, which is the one thing that cannot be done a Ticket at a time, because `Blocked by: 01, 02` names sort orders that only a whole-Effort batch can resolve.

Read [[T40]] with its amended gist: its minting half stands, its migration-shape half is superseded.

[[T58]] resolved: the handle separator stays `#`, so nothing in this Ticket's preview changes shape.

One correction it hands over. [[T40]]'s worked example prints handles zero-padded — `ship-0-5-0#01` — and `handleFor` emits no padding (`src/storage/markdown/ticket.ts:106-108`); the filename pads (`pad`, `src/storage/markdown/create.ts:379-380`), the handle does not. A builder following T40's example verbatim renders a handle nothing resolves. The existing criterion "Handles render unpadded, matching `handleFor`" is the one that catches this — take the form from `handleFor`, not from T40's example.

From the T65 review (2026-11-12): under a random pattern `randomPlan.peek` is `draw`, so a `migrate_effort` preview prints ids the real run will not reuse. T53's "What the build inherits" says the preview should say so rather than show candidates it will not honour. T65 left this here because preview-by-handle is this Ticket's criterion. Also: under a broken `frontier.yml` the preview shows default-pattern ids.

Left untested at resolve, 2026-11-12: nothing pins that guards stay held when one write fails mid-batch. Reverting `applyPlan` to a raced `Promise.all` passes the suite. The reviewer read the code as correct; a test needs one write in a batch to fail, which the harness has no clean way to force.
