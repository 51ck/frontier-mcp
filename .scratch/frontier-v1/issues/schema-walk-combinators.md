---
frontier: ticket
title: The strict-schema test does not walk anyOf, oneOf or allOf
kind: build
status: open
triage: ready-for-agent
blocked_by: []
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

- [ ] The walker descends into `anyOf`, `oneOf` and `allOf` entries and into an object-valued `additionalProperties`, with a readable path for each
- [ ] Checked against a temporary non-strict object under a union, the test fails, and the result is recorded on this Ticket
- [ ] The two assertions pass unchanged against today's schemas

## Comments

2026-12-29, orchestrator, triaged after an audit against 4.1.0: a loose object under a union escapes today's walk; a loose intersection is already caught. Test only. Wanted before the search builds, whose match argument is specified as a string or an array.
