---
frontier: ticket
title: A tick that matches no criterion lists the Ticket's criteria
kind: build
status: resolved
triage: ready-for-agent
blocked_by: []
answer_gist: A tick that matches nothing lists up to ten criteria as JSON strings and counts the rest; 436 tokens at ten 160-character criteria
---

## Context

`update_ticket` `tick` names acceptance criteria by their text. When a name matches nothing the call
fails with `No acceptance criterion matches "<text>".` and writes nothing. The caller then has to
read the Ticket again to see what the criteria actually say before retrying. Reported as GitHub
issue #42 (2026-11-08, against 0.3.1).

A fix was written on 2026-11-09 as commit `f901efa` on the local branch `t97-tick-lists-criteria`
and never pushed. It no longer applies: `master` moved 108 commits, the merge conflicts in
`serialize.ts` and `AGENTS.md`, its test fixtures lack the `frontier: ticket` marker, and its
tracker file reuses the id `T96`. This Ticket rebuilds it on `master`, with that commit as
reference only.

## Decided before the build

- The failure lists the criteria `tick` could have matched, in file order, each quoted, whitespace
  collapsed onto one line and case kept, so a listed criterion can be passed back to `tick` as is.
- The list names at most ten and counts the rest, as the other result lists do. The old commit
  listed every checkbox without a bound; on a long Ticket that costs more than the section read
  it saves.
- A Ticket with no criteria says so instead of listing nothing.
- The ambiguous-match failure quotes its candidates with their case kept.
- Nothing is written when a tick fails, as today.

## Out of scope

- GitHub issue #41 (`edit_map` `expected_revision` going stale after a Map refresh): its own
  decision Ticket.
- Any change to how `tick` or `add_criteria` match.

## Acceptance criteria

- [x] A tick naming no criterion fails with a message that quotes the Ticket's criteria, and the file is byte-identical afterwards
- [x] A criterion quoted in that message, passed back to tick unchanged, ticks it, including one that wraps across lines in the file
- [x] A Ticket with more than ten criteria names ten and counts the rest
- [x] A Ticket with no criteria says so
- [x] The ambiguous-match failure quotes its candidates with their case kept
- [ ] The worst-case size of the failure message is pinned by a test
- [x] AGENTS.md states the rule; the tracker doc is updated only if it described the old message
- [x] `pnpm run check`, `pnpm test` and `pnpm run build` pass

## Answer

## What changed

`resolveCriterion` in `src/storage/markdown/serialize.ts` now lists criteria in both of its failures, through `quoteCriteria`. Each `Criterion` carries `shown`: its prose with whitespace collapsed onto one line and case kept. The list names the first ten, in file order, and appends ` and N more`, as `renderNamedFrom` does. Each entry is a JSON string (C0, C1, DEL, U+2028 and U+2029 escaped as `\uXXXX`), so a criterion holding `"` or `", "` stays one entry, and an entry parsed back and passed to `tick` matches it exactly. The leading phrase `No acceptance criterion matches "<text>"` is unchanged. Matching is unchanged, and a failed tick still writes nothing. AGENTS.md states the rule under "Naming a criterion that does not exist fails". `docs/agents/issue-tracker.md` never described the tick failure message, so it and its revision number are unchanged.

## The messages, from a real run

- No match: `No acceptance criterion matches "Nothing like it" — the criteria are: "The first criterion", "The workflow authenticates through one path; an absent `NPM_TOKEN` does not leave an empty `_authToken` in `.npmrc`", "Already Done"`
- No match, capped: `No acceptance criterion matches "Nothing like it" — the criteria are: "Criterion 1", "Criterion 2", "Criterion 3", "Criterion 4", "Criterion 5", "Criterion 6", "Criterion 7", "Criterion 8", "Criterion 9", "Criterion 10" and 3 more`
- No criteria: `No acceptance criterion matches "Nothing like it" — this Ticket has none.`
- Quotes inside criteria: `No acceptance criterion matches "Nothing like it" — the criteria are: "Output says \"done\"", "A\", \"B", "Plain"`
- Ambiguous: `"output says" matches 2 criteria — name one exactly: "Output says \"done\"", "Output says A\", \"B"`

## Size

The message has no worst case by design. It quotes each criterion whole, so its size grows with criterion length without bound: cutting a criterion short would break passing it back to `tick`, which is the point of the list. What is bounded is count. `test/read-path-cost.test.ts` "the cost of a tick that matches nothing" pins 436 tokens for the no-match failure and 425 for the ambiguous one (bytes/4) at ten listed 160-character criteria, within 1 token whether the Ticket holds eleven criteria or forty. For scale, checkbox lines under this repo's `.scratch/` measured median 91, p90 132 and max 529 characters over 730 lines.

## Evidence

In `test/annotations.test.ts`: "quotes the criteria, in file order and case kept, when nothing matches" (file byte-identical afterwards); "quotes a wrapped criterion on one line, which tick then accepts as quoted"; "quotes a criterion holding a quote or a list separator as one entry that ticks it"; "names all ten criteria of a Ticket with ten, counting none"; "names ten criteria and counts the rest"; "says so when the Ticket has no criteria"; and under the ambiguous reference, "quotes its candidates with their case kept" and "quotes a candidate holding a quote or a list separator as one entry that ticks it". In `test/read-path-cost.test.ts`: the size pin above.

Before and after: with master's `serialize.ts` swapped in, the two files ran 9 failed and 46 passed (55), and all nine failures were the new tests. With this change: 55 passed.

Gate: `pnpm run check` clean; `pnpm run build` clean. `pnpm test`, three runs: 792 passed of 792; 792 passed of 792; 1 failed and 791 passed. The one failure was `test/watcher.test.ts` "in per-directory mode hears an Effort moved into a watched path (T109)", a `waitFor` timeout at about 5.2s. It also fails intermittently on unmodified master and is filed as `frontier-v1.watcher-move-flaky`.

## Known limits

- Two criteria equal apart from case are both listed. Passing either back fails with the existing exact-duplicate message (`"x" matches 2 criteria.`), which lists nothing. Changing matching is out of scope.
- An empty checkbox is listed as an empty entry (`""`), which `tick` refuses at input.
- Ticked criteria, and checkboxes in the Answer and Comments sections, are listed, because `tick` can match them.

Platform: string formatting only, no additional-platform run required.

## Comments

**2026-12-29, after the rebase onto 4.1.0: the "worst-case size" criterion is not met as worded, and is unticked by hand.**

The failure message has no worst case. It quotes each listed criterion whole, and criterion length is unbounded by design: a shortened criterion could not be passed back to `tick`. Only the count is bounded, at ten.

Re-measured on `4cdb7c5` plus this change, bytes/4, whole error text:

| Criteria on the Ticket | Length of each | No match | Ambiguous |
| --- | --- | --- | --- |
| 10 | 160 characters | 433 | 422 |
| 11 | 160 characters | 436 | 425 |
| 40 | 160 characters | 436 | 425 |
| 10 | 529 characters | 1356 | 1345 |
| 10 | 2000 characters | 5033 | 5022 |

`test/read-path-cost.test.ts` pins the 436 and 425 only: ten 160-character criteria listed and the rest counted. That is a representative size, not an upper bound, and longer criteria cost more, as the last two rows show. 529 characters is the longest checkbox line the Answer measured under `.scratch/`.
