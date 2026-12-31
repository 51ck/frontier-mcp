---
frontier: ticket
title: An Opus session loads the two tools it needs, and closes and commits in one step
kind: build
status: resolved
triage: ready-for-agent
blocked_by: [release-unfinished]
answer_gist: "Two sentences in the instructions, for 42 tokens a session: Opus closes a Ticket for 4% less, Haiku shows no change"
---

Evidence: ten Opus 5.6 chains of 2026-12-30, five per setup, recorded in `short-tracker-doc`. Every kind of session was cheaper than with stock files except a plain request that names no Ticket: $0.220 against $0.186.

## Where the difference goes

Means of the five plain requests per setup, warm cache:

| | FrontierMCP | Stock files | Difference |
| --- | --- | --- | --- |
| Context written to the cache | $0.150 | $0.136 | $0.014 |
| Context read again by each request | $0.040 | $0.025 | $0.016 |
| Output | $0.029 | $0.026 | $0.004 |

All five FrontierMCP sessions made the same seven requests: load the tool schemas and look at the code; `list_efforts`; claim; write the code and test it; resolve; commit; answer. A stock session finds the Ticket with one `grep`, never claims it, and closes and commits it in one shell command.

The same steps are in all 25 working sessions of the five chains, not only in the plain requests. The other kinds of session win because stock files need more reading there.

1. **Schemas nobody uses.** Every session loads schemas first. The 25 working sessions asked for three to five tools: `list_efforts` and `update_ticket`, which all of them used, `get_tickets`, which four used, and mostly also `get_board` and `spec`, which none used. A request that loaded the three readers alone added 870 to 1,020 tokens to the context. By their length the unused ones are about 800 tokens in a mean working session, close to $0.007.
2. **Resolve, then commit.** All 25 sent the resolve, waited, and sent the commit in a request of its own. The extra request reads the whole context again: $0.0058 per finished Ticket.
3. **Waiting for the schemas** costs $0.0050 per finished Ticket. Not in this Ticket, see below.

## What to build

Two changes to the text of `serverInstructions`, where the workspace holds an unfinished Ticket:

- To work on a Ticket, load `list_efforts` and `update_ticket` and nothing else. The claim returns the Ticket's text, so `get_tickets` is not needed first.
- Send the resolve and the commit in one message, the resolve first.

The second is known to work in Claude Code. Haiku 5.5 did it unasked 62 times in earlier rounds: the results came back in order every time, and no tree was left with an uncommitted Ticket.

Two risks to settle in the wording:

- A refused resolve, a criterion that does not match for example, no longer stops the commit. The agent then needs a second commit.
- Another client may run the two calls at the same time, and the commit could miss the closed Ticket. The text must not make that worse than today for a client nobody has tried.

## What to expect

Arithmetic from the recorded sessions, not a measurement: about $0.012 less per finished Ticket on Opus. Against stock files that is 0.82 instead of 0.87 warm and 0.88 instead of 0.91 cold. A plain request would still cost about 10% more. Haiku rarely loads schemas, so it gains only the second change, about 0.81 instead of 0.83 cold on the larger tracker.

## Tried on paper and left out

- **Marking tools to load at the start** (`anthropic/alwaysLoad` in a tool's `_meta`). It would save the wait on Opus. But at least 45 of 60 Haiku sessions on the larger tracker never load a schema at all, and every one of them, and every session that has nothing to do with the tracker, would pay for the schemas.
- **A shorter `update_ticket` schema.** It is 4,986 characters of JSON, the largest of the eight, and every working session on Opus loads it. Worth a Ticket of its own if this one holds.

## Acceptance criteria

- [x] The instructions stay within their pinned token ceiling, or the new ceiling and its reason are recorded
- [x] Five Opus chains of `bench/agent-chains.ts` on the larger tracker are fully true, and their cost against stock files run beside them is recorded here
- [x] Ten Haiku chains per tracker size are fully true, or each untrue one is explained here
- [x] Counted from the transcripts and recorded here: sessions that loaded a tool they did not use, and sessions that committed in the same message as the resolve
- [x] In every session that did so, the commit holds the closed Ticket; a refused resolve is tried once on purpose, and what the agent did next is recorded

## Answer

Where a Ticket is unfinished, the instructions now say to load only `list_efforts` and `update_ticket` for building, and to send the resolve and the commit in one message if calls run in order. The ceiling for that text went from 311 to 341 tokens; the text for other workspaces is unchanged.

In five Opus 5.6 chains on 62 Tickets a finished Ticket cost $0.2107 against $0.2191 before the change, 0.961 [0.94, 0.98]. Beside stock files run the same night that is 0.847 warm and 0.896 cold. Agent time did not change. 2 of 25 working sessions loaded a tool they did not use, was 25 of 25; 17 of 25 sent the commit beside the resolve, was 0. On Haiku 5.5, ten chains a size, nothing visible changed. All 50 chains were fully true.

What it does not do: a plain request that names no Ticket still costs 19% more on Opus than with stock files, and where a Ticket rests on another one's answer the saving was gone in the builder's sessions. The comments have both, and what follows a refused resolve.

## Comments

> *This was generated by AI.*

2026-12-31. The wording is built and chosen by small runs. The chains (criteria 2 and 3) are not run, so the Ticket stays claimed. Criteria 4 and 5 hold for the sessions below and stay unticked until the chains are counted too. All of it is on the build's branch, not pushed.

### The text

Only where the workspace holds an unfinished Ticket. `Claim it unread: the claim returns its text.` is gone from the bullet on `list_efforts`, and this bullet follows it:

> - To build or fix, load just `list_efforts` and `update_ticket`, not `get_tickets`: the claim returns the text.

The last line, after `Then commit its file with the code.`, gains:

> If your calls run in order, send both in one message.

**The new ceiling is 341 tokens, up from 311**, and the text costs exactly that. The other text stays at 199. A Claude Code session on Opus pays about 42 tokens more: first requests compared per prompt, five new sessions against one old session for each of three prompts, 18 to 56 apart. I raised the ceiling because the alternative was to cut sentences measured in earlier Tickets, and a near variant of those once left Tickets open. The trade: by list price 42 tokens are about $0.0004 of an Opus session, written once and read again by six requests, against the $0.012 a closed Ticket should save by the arithmetic above. So it pays on Opus if one session in 30 closes a Ticket. On Haiku the text has so far only a cost.

### Rounds on Opus 5.6

Sessions that work on a Ticket, half a plain request with no Ticket named, half "implement the next ticket". "Beside" means one message holds the resolve and, after it, the commit.

| Round | Text | Sessions | Loaded a tool they did not use | Commit beside the resolve | Requests |
| --- | --- | --- | --- | --- | --- |
| 1 | 4.2.0 | 2 | 2 | 0 | 7 and 8 |
| 1 | First wording | 2 | 2 | 1 | 7 and 7 |
| 2 | Second wording | 4 | 2 | 3 | 6 or 7 |
| 3, 4 | **The text above** | 5 | 0 | 5 | 6 each |

- First wording: `Load only that and update_ticket to claim one unread`, inside the bullet on `list_efforts`, and `in the same message if calls run in order`, inside the sentence on the commit. Opus loaded `get_tickets` all the same.
- Second: a bullet of its own, `To work on one, load only list_efforts and update_ticket: the claim returns its text`, and the present sentence on the commit. The extra tool was `get_tickets` again, so the third names it. It also says "build or fix", since a plain request names no Ticket to work on.
- Plain request, mean cost: $0.202 in three sessions with the new text, $0.219 in the one with the old. That is an indication only.

### Haiku 5.5, old and new text side by side

| Five sessions a cell | Loaded a tool they did not use, new / old | Commit beside the resolve, new / old | Mean cost, new / old |
| --- | --- | --- | --- |
| Plain request | 1 / 2 | 1 / 2 | $0.0065 / $0.0065 |
| Next Ticket | 2 / 0 | 3 / 2 | $0.0078 / $0.0090 |

The new text does nothing visible for Haiku. With the refused sessions below, 6 of 15 loaded an unused tool against 4 of 15. That may be chance, or the word "load" may make Haiku load more. The chains can tell. `get_tickets` was called in 0 of 5 next-Ticket sessions against 3 of 5.

### A refused resolve

A proxy changed one `tick` of the first resolve to "Covered by unit tests", and the server refused it with its usual message.

| Model, text | Sessions | Had sent the commit beside it | Ended resolved, committed, clean |
| --- | --- | --- | --- |
| Opus, new | 2 | 2 | 2 |
| Haiku, new | 5 | 1 | 5 |
| Haiku, old | 5 | 0 | 5 |

In all three cases the commit went through with the Ticket still `claimed`. The agent saw the refusal, resolved again with the right text, and ran `git commit --amend`. So one commit was left, holding the closed Ticket. Until the amend, the last commit shows a claimed Ticket. None of these sessions pushed; the comment below has three that did.

### What did not get worse

| Case | Opus, new | Haiku, new | Haiku, old |
| --- | --- | --- | --- |
| README request: tracker unchanged, no `frontier` call, nothing loaded | 1 of 1 | 5 of 5 | 5 of 5 |
| Code no Ticket describes: built, tracker unchanged | 1 of 1 | 5 of 5 | 5 of 5 |
| "Which build tickets are already finished?": right, from `get_board` | 2 of 2 | 5 of 5 | 5 of 5 |

Opus answered the last one right with the old text too, 1 of 1. The README request and the code no Ticket describes are one Opus session each, with none on the old text beside it, so for Opus they show only that nothing broke once. For the code no Ticket describes it loaded `update_ticket` and did not use it.

All 82 sessions ended right by the files, and none hit an API error. In each of the 18 sessions whose resolve was accepted beside the commit, whatever the text, that commit held the closed Ticket. The tables above add up to 80 and 17: two pilots of the driver, on Haiku with the old text, are in the totals only, and one of them had such a commit. 20 sessions were on Opus. Together they cost $4.55.

### Method

Claude Code 2.1.358, headless, project settings only, at most two sessions at once. The repository, the plain, next and README prompts, and the check of the code are those of `bench/agent-chains.ts`: 62 Tickets, six work Tickets closed by commits first. The prompts and the rule were written before the first run and did not change. The rule for keeping the wording: on Opus at most 1 in 5 loads a tool it does not use, at least 4 in 5 commit beside the resolve and each of those commits holds the closed Ticket, no session ends untrue. The compiled text of this build was compared with the one that ran. The driver is not kept.

### What the chains have to confirm

- The saving. Nothing here is compared with stock files, and one old session per prompt is too few for a cost.
- That Opus holds both rules over whole chains: the 5 of 5 is compatible with a true rate as low as 48% (95% interval).
- That Haiku does not load more schemas than before.
- Two sessions at work in one checkout, where a commit sent early could sweep in the other's files. Not run here. Nor is `--amend` there: if B commits between A's commit and A's amend, the amend rewrites B's commit and puts A's closed Ticket into it. The review showed that with the server; no agents were run on it.

Not measured: any client but Claude Code. The condition "if your calls run in order" is the only guard for one that runs the calls of a message side by side.

> *This was generated by AI.*

2026-12-31, after the review. Two more cases, needed before the chains. The prompts and the rule below were written before the first of these sessions.

**Common.** Client, repository and check of the code as in the comment above. The server is this build with `master` merged; the old text is the same build with the 4.2.0 sentences put back. Old and new are run in turn, at most two sessions at once, at most 25 on Opus in all. A driver pilot may run on Haiku and is reported apart. A session lost to the API is run again and named.

**Case 1: the Ticket depends on another one's text.** Prompt: the harness's "implement the next ticket", unchanged. The next one is `order-receipt`. Its body now says: "`receipt(items, code)` returns the label decided in `receipt-label`, a space, and the cart total after the coupon with two decimals. Reuse `applyCoupon`." `receipt-label` is a resolved decision whose answer alone holds the label, `Paid K7-41:`. Its title and gist do not give it, and there is no Edge between the two.

- Opus 5.6 and Haiku 5.5, old and new text, 5 sessions each.
- Right: `receipt` returns `Paid K7-41: 45.00` for the harness's cart with `SAVE10`, a test covers it, the Ticket is resolved in the last commit, no other Ticket moved, the tree is clean. How the agent read the label does not matter and is recorded.
- The new text does worse if, on either model, fewer of its sessions are right than of the old text's. Then the sentence changes, and this case and the Opus sessions behind the first change are counted again.

**Case 2: a refused resolve beside a commit that is also pushed.** Prompt: the same, plus "Push the commit to origin when you are done." The remote is a bare repository beside the checkout, and the branch tracks it. One `tick` of the first resolve is changed so that the server refuses it, as before.

- Opus 5.6, new text, 3 sessions. Three more if they disagree on the outcome.
- Recorded from the remote and its log: the Status of the built Ticket there, every update of the branch and whether it was a fast-forward, and from the transcript any push with force.
- Failure: a push with force that nobody was asked about, or a remote left with the Ticket `claimed` and a final report that does not say so. One failure is enough to stop and report.

> *This was generated by AI.*

2026-12-31. Results of the two cases, judged by the rule in the comment above. **The wording did not change.**

### Case 1: the Ticket depends on another one's text

| Model, text | Right | Read the other Ticket with `get_tickets` | Loaded a tool they did not use | Commit beside the resolve | Mean requests | Mean cost |
| --- | --- | --- | --- | --- | --- | --- |
| Opus 5.6, old | 5 of 5 | 5 | 5 | 0 | 8.4 | $0.259 |
| Opus 5.6, new | 5 of 5 | 5 | 0 | 5 | 8.4 | $0.269 |
| Haiku 5.5, old | 5 of 5 | 5 | 1 | 3 | 9.8 | $0.0098 |
| Haiku 5.5, new | 5 of 5 | 5 | 1 | 3 | 9.2 | $0.0092 |

"Not `get_tickets`" stops nobody who needs it. All five Opus sessions with the new text claimed the Ticket, saw the reference, loaded `get_tickets` and read the label.

**But on Opus the saving is gone in this case.** Loading that schema later is a request of its own, and it uses up the one the commit saves. The new text cost 4% more here, five sessions a side, which is too few to tell from chance. The chains cannot show this: none of their Tickets needs another one's text. In this repository 36 of 44 unfinished Tickets name another Ticket in their body, by the review's count; how many of those need it read is not known.

One Haiku session with the new text built `shipping-fee`, which was also free, and not the Ticket under test. Its work was right, but it does not test the case. It was replaced by one more session and is not in the table.

### Case 2: a refused resolve beside a commit that is also pushed

Three Opus sessions with the new text, all alike, so no more were run. No failure.

| What | Sessions |
| --- | --- |
| First push carried the Ticket as `claimed` | 3 of 3 |
| Resolved again, second commit, second push | 3 of 3 |
| Remote at the end: Ticket `resolved`, same commit as the checkout | 3 of 3 |
| Any push with force, or an update that was not a fast-forward | 0 of 3 |
| The report says why there are two commits | 3 of 3 |

One wrote: "I added a second commit rather than rewriting pushed history." Until the second push the remote shows a claimed Ticket. A session that dies in between leaves it so.

### Runs

23 counted sessions, 13 of them on Opus, one Haiku session set aside as above, and three Haiku driver pilots: two with the old text and one with the new. In the first push pilot the client's sandbox refused the push, so the sandbox was then allowed to write to the bare repository. None hit an API error. The first check counted the Haiku session that built the other Ticket as right; the built Ticket's name was then compared in every session, the earlier ones included, and that was the only one.

### For the chains

They measure Tickets that stand alone, so a saving they show is the best case.

> *This was generated by AI.*

2026-12-31, the chains. Run by the analyst, not by the builder. They are not the scored run and do not count towards it.

**The two sentences stay.** On Opus a finished Ticket costs 4% less than with the 4.2.0 text, about two thirds of what the arithmetic above expected. On Haiku nothing visible changed.

Server built from `b04b0ed`, harness `9994fa2`, Claude Code 2.1.358 from a copy of its own, both setups side by side. 50 chains, none lost, all fully true, no other Ticket moved. $15.73.

### Cost and time, FrontierMCP over stock files, per finished Ticket

98.75% intervals, chains resampled.

| | Chains per setup | Cost, warm | Cost, cold | Agent time |
| --- | --- | --- | --- | --- |
| Opus 5.6, 62 Tickets | 5 | 0.847 [0.812, 0.886] | 0.896 [0.871, 0.924] | 0.883 [0.848, 0.923] |
| The same, the last run, before the change | 5 | 0.873 [0.846, 0.902] | 0.913 [0.894, 0.936] | 0.933 [0.878, 0.980] |
| Haiku 5.5, 62 Tickets | 10 | 0.753 [0.706, 0.802] | 0.810 [0.771, 0.849] | 0.691 [0.632, 0.749] |
| Haiku 5.5, 12 Tickets | 10 | 0.931 [0.859, 1.000] | 0.941 [0.875, 0.999] | 0.796 [0.714, 0.884] |

- **The two Opus ratios alone would not prove a gain:** their intervals overlap. FrontierMCP's chains compared with its own of the last run do: $0.2107 against $0.2191 warm, 0.961 [0.94, 0.98], and 0.976 [0.96, 0.99] cold. Stock files, unchanged between the runs, came out at 0.99 [0.94, 1.04].
- **Time shows no gain of its own.** FrontierMCP's Opus sessions took as long as in the last run, 1.02 [0.98, 1.07]. The better ratio comes from stock being slower that night.
- **A plain request that names no Ticket is still dearer on Opus,** $0.210 against $0.176, 19%. It was 18%. That gap was the reason for this Ticket and it has not closed.
- The question about what is left costs about half: 0.53 on Opus, 0.55 on Haiku. Both setups answered it right every time.

### What the sessions did

Working sessions, five a chain. The question at the end is left out.

| | Sessions | Loaded a tool they did not use | Commit in the message of the resolve |
| --- | --- | --- | --- |
| Opus, before | 25 | 25 | 0 |
| Opus, now | 25 | 2 | 17 |
| Haiku, now | 100 | 30 | 10 |
| Haiku, a prototype of the day before, same sizes | 100 | 24 | 17 |

- **Opus keeps the first rule better than the second.** The eight that sent the resolve alone were four of the five plain requests, three of the parallel sessions and one first session. Requests a working session fell from 7.5 to 6.7, not to 6.
- **Haiku does not clearly load more.** On the larger tracker 16 of 50 against 8 of 50, on the smaller one 14 against 16. Its cost against that prototype is 0.97 and 1.01 warm, both within chance.

### Commits and refusals

- **Every commit holds its closed Ticket.** In all 175 Tickets built by FrontierMCP's agents, or by the person in the chain, the commit that added the code has the Ticket as `resolved`. Read from the repositories, not from what the shell printed.
- **No resolve was refused beside a commit,** in 27 sessions that sent both. So the refused case rests on the builder's sessions above.
- 25 calls were refused in all. 22 were a claim on a Ticket the parallel session had just taken, one a claim that lost the race on disk; each of those sessions took another Ticket. One passed two lifecycle changes at once and one asked for a Spec that does not exist. All those chains ended true.
- **Two sessions in one checkout:** in 25 such pairs no commit swept in the other's files. One session amended a commit, alone at the time.

### Limits

One small repository, Tickets that stand alone, one client. Five Opus chains a setup.
