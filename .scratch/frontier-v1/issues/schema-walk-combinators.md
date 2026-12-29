---
frontier: ticket
title: The strict-schema test does not walk anyOf, oneOf or allOf
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: The strict-schema test walks anyOf, oneOf, allOf and object-valued additionalProperties, and fails on a loose object under each.
---

First noted in thread `43541d43-821f-40dc-95b1-fac2ab201fdc`, position 127, in the review of
`Tlgyn13`: "The schema walker only follows `properties` and `items`. An object later nested under
`anyOf`/`oneOf`/`additionalProperties` would get past both assertions. The current schemas emit no
combinators (checked), so nothing escapes today." `Tlgyn13` resolved with it judged optional.

## Problem

`test/ship.test.ts:333`, "declares no additional properties on any input object but extra", pins
the binding Local Contract that every input object is a `z.strictObject`. Its `walk` (lines
340-350) descends only into `properties` and `items`. An input object reached through `anyOf`,
`oneOf`, `allOf` or an object-valued `additionalProperties` is never collected, so it appears in
neither assertion. A future `z.union`, `z.discriminatedUnion` or `z.intersection` argument holding a
non-strict object would pass this test while accepting unknown keys.

`test/unknown-arguments.test.ts` checks refusal call by call and walks no schema, so it would catch
such an object only if a case were written for it.

## Evidence

Read from code on master `67428bf`. Listed the eight emitted input schemas through the harness: none
contains `anyOf`, `oneOf` or `allOf` today. `create_tickets` carries one `not` (`key: { not: {} }`),
which holds no object. So the gap is latent; nothing escapes now. Not reproduced with a deliberately
loose union.

## Out of scope

- Changing any tool schema.
- The token cost of the schemas.

## Acceptance criteria

- [x] The walker descends into `anyOf`, `oneOf` and `allOf` entries and into an object-valued `additionalProperties`, with a readable path for each
- [x] Checked against a temporary non-strict object under a union, the test fails, and the result is recorded on this Ticket
- [x] The two assertions pass unchanged against today's schemas

## Answer

The walk is now `objectsIn` in `test/ship.test.ts`. A branch reads `path(anyOf 0)` and the values of an open object `path{}`. Two permanent tests check the walk on hand-made schemas, since no shipped schema holds a combinator.

Checked by adding a temporary `match` argument to `get_board`, since removed, and running `test/ship.test.ts` with each walk:

| Temporary argument | New walk reports as open | Old walk |
| --- | --- | --- |
| `z.union` of a string and a loose object | `get_board.match(anyOf 1)` | passes |
| `z.discriminatedUnion` with one loose branch | `get_board.match(oneOf 0)` | passes |
| `z.intersection` of two arrays of loose objects | `get_board.match(allOf 0)[]`, `get_board.match(allOf 1)[]` | passes |
| `z.record` of loose objects | `get_board.match`, `get_board.match{}` | fails on `get_board.match` alone |

The installed zod merges an intersection of two plain objects into one object schema, which the old walk already caught. `allOf` appears when the sides cannot be merged.

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: a loose object under a union escapes today's walk; a loose intersection is already caught. Test only. Wanted before the search builds, whose match argument is specified as a string or an array.

2026-12-29, implementer-opus-small, after an independent review of `1ad59ad`: the walk skipped `prefixItems`, so a loose object in a tuple escaped. It now walks them, with paths such as `path[1]`, and a permanent test pins it. Checked with a temporary `z.tuple` of a string and a loose object on `get_board`, since removed: the new walk fails on `get_board.match[1]`, the walk of `1ad59ad` passes.
