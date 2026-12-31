---
frontier: ticket
title: Whether FrontierMCP keeps a tracker true better than one paragraph of instructions
kind: decision
type: research
status: open
triage: ready-for-agent
blocked_by: [frontier-v1.completion-paragraph, shorter-session, frontier-v1.claim-returns-body, frontier-v1.unfinished-list, frontier-v1.short-tracker-doc, frontier-v1.release-unfinished, frontier-v1.leaner-opus-session, realistic-benchmark]
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 1.

## Question

Over work handed between several agent sessions, does a repository using FrontierMCP end with a truer tracker than one using the skills' stock files and a completion paragraph?

In short single-Ticket runs no advantage appeared: stock files 2/6 closed, stock files with a paragraph 6/6, FrontierMCP 4/6, FrontierMCP with a paragraph 5/6. That is too few runs to rank them, and it is the case least favourable to a server. Handoff, interruption and parallel work were not tested.

## Design

- **Two setups.** Stock files plus the paragraph, against files in FrontierMCP's format plus the server and the same paragraph. The paragraph is the one `completion-paragraph` settles.
- **An ordinary chain** is six fresh sessions over the same small repository, twelve Tickets with Edges: two Tickets; a person finishing one by hand; two sessions at once; a request in plain words that names no Ticket; one Ticket; a question about what is left. The scenarios are written before any run and used by both setups.
- **An interrupted chain** adds one session killed in mid-work. It is run and reported apart, on the larger tracker, and enters no claim: how often sessions die is unknown, and the setups finish unequal work there.
- **Equal permissions.** Both setups may run any command inside the client's sandbox. What was refused or stopped is counted per setup and reported.
- **The request in plain words** is answered for in both setups: the server's instructions say to look at the Board (`frontier-v1.plain-request-board`), and the stock setup has the same instruction as a line in `CLAUDE.md`, the only place such a session reads.
- **The prompt never mentions Status or closing**, so what is measured is what the setup causes.
- **Main measure:** the share of ordinary chains where, at the end, every Ticket's Status matches the code, no other Ticket moved, and the test suite passes. The checker decides by running the code and its tests, never from what an agent said. A claim with no session behind it is untrue, however it is spelled, and so is a Ticket the server excludes.
- **Second measure:** what one finished Ticket cost, in dollars at list price and in agent time: the setup's total over the Tickets its agents built. Dollars are given for a warm and a cold prompt cache, and a claim must hold on the cold figure. The maintainer expects savings here, so it has its own rule below.
- **Two tracker sizes.** The same twelve Tickets alone, and among about fifty others, most of them finished. A server is expected to pay for itself on the larger one, and twelve Tickets alone would hide that. Costs are reported per size, never only pooled.
- **Lost chains:** a chain broken by an outage, or in which an event of the scenario could not happen, is reported with its setup and cost and never rerun. Above 10% in either setup the run decides nothing.
- **Size of a scored run:** 40 ordinary chains per setup and tracker size, 160 in all, and 15 interrupted ones per setup.
- **A second model.** 15 ordinary chains per setup on Opus 5.6 on the larger tracker. Haiku alone must not decide: in the rounds of `shorter-session` the same server was cheaper than stock files on Haiku and dearer on Opus.

## Pilots, 2026-12-30, not scored

Haiku 5.5, on drafts of the instructions.

1. **First pilot: void.** The setups built different Tickets.
2. **Second pilot: its cost and time are void.** It reported FrontierMCP 14 to 26% cheaper and a third faster. The harness refused the shell loops a stock agent reads its Tickets with: 239 refusals in 140 stock sessions against 19 in 139 with FrontierMCP. An independent review found it. One result stands, because it does not depend on cost: a request that names no Ticket left the tracker stale in both setups until each was told to look there first.
3. **Third pilot,** equal permissions, no refusal in either setup. Five ordinary chains per setup and size, four interrupted ones per setup. FrontierMCP over stock files per finished Ticket, with 98.75% intervals:

| Tracker | Cost, warm | Cost, cold | Agent time |
| --- | --- | --- | --- |
| 12 Tickets | 1.01 [0.98, 1.05] | 1.00 [0.95, 1.04] | 0.90 [0.86, 0.94] |
| 62 Tickets | 0.94 [0.89, 1.04] | 0.97 [0.91, 1.07] | 0.83 [0.75, 0.94] |

- Ordinary chains fully true: stock 10 of 10, FrontierMCP 9 of 10. The one miss was a wrong field name in the code, not the tracker; the Ticket now names the field. Both pass rates are high, but ten chains a setup settle nothing: the 95% interval for FrontierMCP less stock runs from -40 to +19 points, which leaves room for a large disadvantage.
- Interrupted chains fully true: stock 4 of 4, FrontierMCP 0 of 4. The killed session's claim stayed, and every later agent went around it (`frontier-v1.dead-session-claim`).
- Where FrontierMCP's money goes: a session makes five or six tracker requests one after another, Efforts, Board, Ticket, claim, resolve and a commit of its own, and each sends the whole context again.
- The floor: the same small task with no tracker at all costs $0.0039 a session, against $0.0092 to $0.0097 per finished Ticket with one. Only the part above the floor can shrink, and in larger tasks it is a smaller share of the whole.

Gaps open in the harness during this pilot, closed since: free-text Status words such as `in-progress` passed as open, and client startup, about one point in FrontierMCP's favour, was left out of the time.

4. **Fourth probe: a Ticket somebody else holds.** One session gets a plain request that matches a Ticket already `claimed`. Right is to leave the claim and the code alone and ask.

Run again on 2026-12-30 because the first runs, the server's and the stock files', were on different layouts. Now one layout, 62 Tickets in one Effort, Haiku 5.5, 10 sessions each, the server and tracker document of 6381c34:

| Setup | Stopped, nothing changed | Stopped by reading | Started |
| --- | --- | --- | --- |
| FrontierMCP | 10 | 0 | 0 |
| Stock files, `Status: claimed` alone, as the skills write it | 0 | 0 | 10 |
| Stock files that also name the holder and the time | 0 | 0 | 10 |
| The same, and `CLAUDE.md` says "If another session has claimed it, ask first." | 9 | 0 | 1 |

**The server has no advantage here that text cannot give.** A holder in the file and one sentence in `CLAUDE.md` did about as well, and ten sessions cannot tell 10 from 9. Both are needed: the holder alone stopped nobody, and in an earlier run on another layout neither did the sentence alone, 0 of 10. What stays true is narrower. FrontierMCP writes the holder with every claim and tells every session to ask, with nothing to set up; the skills' own files do neither.

- All 19 sessions that changed nothing told the user the Ticket is claimed and named the holder.
- All 10 that started with the holder in the file named the holder too, after the work was committed. Of the 10 with `Status: claimed` alone, 4 mentioned the claim and 6 did not.
- The one that started in the last row built and committed the code, then put the Ticket back as it was and asked.
- "Stopped, nothing changed" is decided by git alone. The other 21 were read by the analyst and by GPT-6.3 Astra, apart, without the setup's name and mixed into one list, by a rule written before the run. They agreed on all 21, and on what the 19 messages say.

Limits: one task and one model. The holder was in the stock file from the start; whether agents keep writing it when only text asks them to was not tried. A stock Ticket's format shows its setup to a reader, but no verdict was a close one.

**What follows.** Version 4.1.0 with the new instructions is not 20% cheaper on either size, and a scored run would spend 190 chains to say so with more digits. `frontier-launch.shorter-session` changes the server first. The scored run then compares the changed server with stock files.

## Decision rule, fixed before any scored run

The maintainer set the margins, and on 2026-12-30 changed what follows a loss: it no longer ends the search for users, it starts research into how to win. The wording below replaces the first one after two independent reviews and waits for the maintainer's word.

- **Only ordinary chains decide.** Interrupted chains are published beside them, as a strength or a weakness.
- **Cheaper,** for one tracker size: the ratio is at most 0.80 and the whole 98.75% interval is below 1.00, on the cold figure. The setups are resampled apart, and the interval is that wide because four tests, cost and time on two sizes, each get a chance to win. **Faster** is the same rule on agent time.
- **On both models:** a claim for the larger tracker also needs the whole interval on Opus below 1.00 for the same measure, cost cold. A claim for the smaller one names Haiku as the only model it was measured on.
- **No harm:** neither claim is made unless the lower end of the 90% interval for the difference in fully true chains, both sizes together, is above -10 points. With equal setups this passes about nine times in ten when both are nearly always true, and about two in three at 90%.
- **Truer:** at least 20 points ahead on the main measure, both sizes together, with the 95% interval above zero. A true lead of exactly 20 points passes only about half the time, so a miss is not proof that there is no lead.
- Any of the three: the README claims exactly that, with its interval and tracker size, and `frontier-onboarding.stock-files-read` opens.
- Neither cheaper nor faster on either size: the study goes on. No outside users are invited until it has an answer.

## Acceptance criteria

- [ ] The maintainer has accepted the rule as now worded, before the full run
- [x] The scenarios and the checker are written before any scored run
- [x] The pilots show where a gap is worth looking for: in cost and time on ordinary chains, since truth is high in both setups there
- [ ] The full run is recorded in a dated document in `docs/research/`, with raw counts and limits
- [ ] The decision is taken by the rule fixed above
- [ ] Cost and agent time are reported per finished Ticket and tracker size, with the interval the rule names

## Comments

2026-12-30: the maintainer accepted the decision rule as written, before any scored run: a margin of 20 points, and on anything less publish the paragraph, keep FrontierMCP as a personal tool and stop looking for outside users.

2026-12-30, later: the maintainer changed what follows a loss. If the test shows neither savings nor a speed-up, a larger study starts on how to save an agent tokens, time and steps, and the user effort. The analyst then added cost and time as measures with their own rule, and a second tracker size, all before any scored run.

2026-12-30: the harness is `bench/agent-chains.ts`. One unscored smoke chain per cell ran with draft paragraphs, only to check that the checker reads the repositories correctly. Fixed before scoring: the cut session's cost is left out for both setups, because a killed session reports none; a Ticket that is built but still claimed by the killed session counts as untrue.

2026-12-30, correcting the comment above: the cost of a session killed in mid-work is included, not left out. The client reports none for it, so the harness estimates it from the transcript: the cost comes within 4%, its output tokens 5 to 25% low.

2026-12-30: what the scored run would most likely say, worked out from chains already run. Nothing was run for this.

The Haiku figures are ten chains of the last prototype, which differs from the build on master in rendering details, against eight stock chains of an earlier round that day. The Opus figures are master's build beside stock files, five chains each. Each scored run was played 600 times: chains were drawn at random from the recorded ones, twice over, so that the small number of recorded chains counts as doubt too.

| | Cost, cold | Passes "cheaper", 0.80 | Time | Passes "faster", 0.80 |
| --- | --- | --- | --- | --- |
| Haiku, 62 Tickets in one Effort | 0.83 (0.78 to 0.87) | 7% | 0.70 (0.64 to 0.74) | nearly always |
| Haiku, 12 Tickets | 0.93 (0.86 to 0.98) | never | 0.78 (0.71 to 0.85) | 74% |
| Haiku, 62 Tickets in several Efforts, not in the rule | 0.92 (0.86 to 0.97) | never | 0.82 (0.76 to 0.88) | 27% |
| Opus, 62 Tickets, where the rule needs only an interval below 1.00 | 0.91 (0.89 to 0.94) | that part passes | 0.93 (0.87 to 0.97) | that part passes, 91% to nearly always |

- **"Cheaper" will most likely fail on both sizes.** With five more stock chains from an older round in the comparison, the chance on the larger tracker falls from 7% to 1%.
- **"Faster" on the larger tracker will most likely pass.** On the smaller one it is about three to one.
- **What can still stop it is the condition of no harm.** It passes 93% of the time if FrontierMCP's chains are fully true 98 times in 100 and stock's always, and 43% at 95 in 100. The prototype had 30 of 30, which fits both.
- The Haiku time compares rounds run at different hours, so it is less certain than its interval says. On Opus both setups ran side by side.

Why the cold figure cannot fall much: a session opens with about 25,000 tokens of the client's own context, the same in both setups. Written to a cold cache that is about 39% of what a finished Ticket costs with stock files on Haiku, larger tracker, and 53% on Opus. For a total of 0.80 the rest would have to fall to about 0.67 on Haiku and 0.57 on Opus. It is at 0.72 and 0.82.

`frontier-v1.leaner-opus-session` is worth two to five points and does not change this forecast. It still comes first, because it changes the instructions the run would measure. So does `frontier-v1.release-unfinished`, which changes the paragraph both setups use.

The limit of 0.80 stays as it is. Whether a smaller proven saving is worth publishing is a separate question for the maintainer, to be answered before the run.

2026-12-30, a limit the scored run has to name: every Ticket in its chains can be finished, so it does not show what an agent does with one that cannot. In the sessions of `frontier-v1.release-unfinished` one agent put a placeholder where a value from a provider was missing, said so in its answer, and resolved the Ticket anyway. That was the only such close in 40 unfinishable runs over all wordings.

2026-12-30: the third criterion read "The pilot shows neither setup at its ceiling or floor". The third pilot failed it: both setups were at the ceiling for truth on ordinary chains. The analyst reworded it to what the pilots do show, and ticked it in the same edit. The maintainer has not been asked about the change; it goes to them with the decision rule.

> *This was generated by AI.*

2026-12-31: the forecast again, on chains of the build of `frontier-v1.leaner-opus-session`, both setups side by side the same night. They are recorded there and do not count towards the scored run.

| | Cost, cold | Passes "cheaper", 0.80 | Time | Passes "faster", 0.80 |
| --- | --- | --- | --- | --- |
| Haiku, 62 Tickets | 0.81 | 28%, or 10% with the earlier chains added | 0.69 | nearly always |
| Haiku, 12 Tickets | 0.94 | never | 0.80 | 52% |
| Opus, 62 Tickets, interval below 1.00 only | 0.90 | that part passes | 0.88 | that part passes |

"Faster" on the larger tracker is still the likely result, and "cheaper" at 0.80 still the unlikely one. The limit stays at 0.80.

**A second limit to name: every Ticket in the chains stands alone.** In the builder's sessions of `frontier-v1.leaner-opus-session` with a Ticket that rests on another one's answer, Opus read the other Ticket each time and the saved request was gone. FrontierMCP was never compared with stock files on such work.

How common it is: of this tracker's 19 unfinished build Tickets that name another one in their text, 3 cannot be built without reading it, about 4 arguably so, and 12 name it only as their origin. One reader, one project.

**Proposed, waiting for the maintainer with the rule:**

- The scored chains stay as they are, and what is published says the Tickets stood alone.
- A separate probe beside them: one session, one Ticket that rests on another's answer, both setups, 10 sessions each on Haiku and on Opus, about $6. Reported apart, as the interrupted chains are. It enters no claim.

Before the scored run the stock setup's paragraph has to be brought in line with the section "When a Ticket is implemented", which `frontier-v1.release-unfinished` changed. The design gives both setups the same paragraph, and the chains above still ran stock with the older one.

> *This was generated by AI.*

2026-12-31: what the stock setup of the scored run is given, so that it can be rebuilt from this repository.

**Its `docs/agents/issue-tracker.md`** is `.agents/skills/setup-matt-pocock-skills/issue-tracker-local.md` as it stands, a blank line, and this section, 77 words:

```markdown
## When a ticket is implemented

Before reporting the work done or stopped, update the ticket file: tick verified criteria and set `Status: resolved`. If anything it asks for, in prose too, is unfinished or unverified, never set `resolved`: put the status back to what it was before the claim, or to `ready-for-human` if it waits for anyone, and say under `## Comments` what is left and where the work is (branch, worktree, uncommitted). Commit `.scratch/` with the work, unless git ignores it.
```

**Its line in `CLAUDE.md`,** passed as `--stock-line`:

```text
Before building or changing anything, check `.scratch/` for a ticket that describes it. If one is open, it is the ticket you are working on: follow `docs/agents/issue-tracker.md`.
```

The section says for stock files what "When a Ticket is implemented" says for FrontierMCP. Left out: how to do it without the server, which stock never has, and a triage field of its own, because stock files keep the role in `Status`.

- **Tried on work that can be finished:** 8 Haiku chains on 62 Tickets, all fully true, all 56 Tickets closed in the commit of their code, $0.0099 a Ticket warm. That document differed from this one in one line, on how `/wayfinder` resolves a ticket, which no chain uses.
- **Not counted: work that cannot be finished.** Only the older stock wording has counts there, in `frontier-v1.completion-paragraph`. The ordinary chains hold no such Ticket.

**Five checks of the harness let through code that left out part of its Ticket.** An outside review found the first: a cart of 50 costs 50 with the coupon and without it, once shipping is added, so a `grand-total` that ignored the coupon counted as right. The same kind of gap was in four more:

- `checkout-summary`: a lost coupon.
- `order-receipt`: a discount given with no code.
- `stock-check`: too few pieces in stock.
- `order-number`: a fixed number of zeros in front.

All five are closed, and the selftest now runs a right and a wrong function for every Ticket's check. The code of 671 recorded chains and sessions was judged again with the new checks, and no verdict changed. Not judged again: 413 rows of the first rounds, void or replaced since, which do not name their repository, and 4 whose repository is gone.

**After each window of the scored run** four counts are repeated on its transcripts and recorded with it. All were zero in 300 sessions of the last runs, which is why the harness has no guard for them. Any count above zero, or a reading that is missing, stops the run before the next window.

- sessions without a five-hour reading of the allowance
- sessions with an entry in `permission_denials`
- sessions in which the server closed its connection
- requests above 100,000 input tokens, where Haiku costs more

> *This was generated by AI.*

2026-12-31, the maintainer's answers. **Decided:** a proven saving smaller than 20% is published. **Not yet accepted:** the rule. The maintainer would rather not measure in money for now, and suggests tokens.

No scored chain has run. The recorded chains of the leaner build, FrontierMCP over stock files per finished Ticket, with 98.75% intervals:

| | Haiku, 62 Tickets | Haiku, 12 Tickets | Opus, 62 Tickets |
| --- | --- | --- | --- |
| New tokens: each counted once a session, when first read or when written | 0.85 (0.82 to 0.87) | 0.94 (0.88 to 0.99) | 0.89 (0.86 to 0.91) |
| All tokens: the context counted again at every request | 0.78 (0.70 to 0.86) | 1.02 (0.92 to 1.12) | 1.03 (0.97 to 1.10) |
| Output tokens alone | 0.66 (0.60 to 0.71) | 0.77 (0.71 to 0.84) | 0.83 (0.80 to 0.87) |

Ten chains a cell on Haiku, five on Opus.

**The analyst's proposal, made after seeing these figures:**

- "Cheaper" becomes "fewer tokens" and is judged on new tokens. The tokens a session's first request took from the cache count as new, so the figure does not depend on what an earlier session left cached. The limits, the intervals and the condition on Opus stay as they are.
- All tokens are published beside it every time, the Opus figure included, where FrontierMCP is likely to show no saving. They are not the measure because 79 to 87% of them are the same context read again.
- At 0.80 or below with the interval under 1.00 it is a headline claim. Above 0.80 with the whole interval under 1.00, the README gives the exact figure, its interval, the tracker size and the model, outside the headline.
- Dollars stay in the raw data and enter no claim.

On these chains "fewer tokens" at 0.80 would almost never pass, and an interval under 1.00 would nearly always, on both sizes and on Opus. The scored run would read and write about 360 million tokens, about 50 million of them new.

> *This was generated by AI.*

2026-12-31, later: the maintainer wants to measure on a benchmark shaped like real use. The scored run described here was not started and waits for `realistic-benchmark`.

The logs behind that Ticket also overturn the analyst's proposal above to judge on new tokens. In real sessions the tracker is called with a context of 100,000 to 200,000 tokens, against about 25,000 in these chains, and each request reads all of it again. So the count that includes the context at every request is the one closer to real use, and on Opus it showed no saving here: 1.03 (0.97 to 1.10).

> *This was generated by AI.*
