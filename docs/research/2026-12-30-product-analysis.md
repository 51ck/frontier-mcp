# What FrontierMCP lacks to become a product strangers use

2026-12-30. No Ticket owns this question. It came as a direct ask from the maintainer and feeds
`frontier-launch` (`T44`, `T46`, `T47`, `T48`) and `frontier-onboarding.unmarked-tracker-silent`. Filed from
it: `frontier-launch.server-vs-paragraph`, `frontier-onboarding.stock-files-read`, and in `frontier-v1`
`server-instructions`, `readme-first-screen`, `completion-paragraph` and `tracker-status-command`.

> **Dated snapshot, not a contract.** Per the `docs/research/` rule in [AGENTS.md](../../AGENTS.md),
> this records what ran and what was read on its date. Supersede it with a new document.

Marks: **[measured]** ran here today; **[read]** read today at the source; **[inference]** my
reasoning; **[guess]** a number or claim I cannot support yet.

## Short answer

Do not invite strangers yet. Two findings decide this.

1. **The people the launch is aimed at see an empty tracker.** 4.1.0 reported 0 Tickets in every one
   of 120 public repositories that hold a tracker written by the engineering skills. **[measured]**
2. **No advantage over having no server has been shown.** An agent without FrontierMCP answered "what
   can I start" correctly every time. One paragraph of instructions closed finished work at least as
   reliably as the server did. **[measured, small]**

The first is fixable. The second decides whether fixing it is worth anything, so test it first.

## 1. Diagnosis

**For whom.** Solo developers who run the skills with local Markdown over several weeks.
GitHub code search gave at least 562 public repositories, 529 owners, with such a tracker.
Of 120 sampled, 40 committed to it in the last 30 days, and 12 have more than one author.
**[measured]** The skills propose GitHub Issues when the remote is on GitHub, so this is the smaller
part of their users. **[read]**

**Which pain.**

| Pain | Evidence | Strength |
| --- | --- | --- |
| The agent cannot find what is takeable | Correct without the server in 9 of 9 runs, at 7 and 120 Tickets | Not shown |
| Finished work stays open | [#508](https://github.com/mattpocock/skills/issues/508), 29 comments; fully ticked but open Tickets in 15 of 111 repositories, two of them holding 189 of the 339 | Real, uneven |
| The human has no overview | [#1661](https://github.com/mattpocock/skills/issues/1661), opened today; at least six people built a board for exactly these files | Real, but the boards have 0 to 27 stars |
| Two sessions take one Ticket | [#476](https://github.com/mattpocock/skills/issues/476); 0 double claims in 12 attempts without the server and 0 in 12 with it | Reported, not reproduced |
| Worktrees do not see each other's Tickets | [#979](https://github.com/mattpocock/skills/issues/979), declined upstream | Real; FrontierMCP does not solve it either |

**What they use instead.** Mostly nothing: the agent reads the files. Then GitHub Issues through `gh`.
For looking, small read-only boards that take the stock format as it is:
[kuzgun](https://github.com/alpcanaydin/kuzgun) (27 stars),
[scratchboard](https://github.com/darecstowell/scratchboard) (8, one `npx` command),
[flowdeck](https://github.com/zhm20001/matt-skills-flowdeck) (2). For a tracker of its own,
[Backlog.md](https://github.com/MrLesk/Backlog.md) (7,978 stars, 246k npm downloads a month) and
[Beads](https://github.com/gastownhall/beads) (29,964, 85k). Backlog.md already is Markdown in git
with a ready filter, dependency view, CLI, web board and optional MCP. **[read]** "An issue tracker
that lives in your repo" therefore describes something this audience has and a competitor does better.
**[inference]**

**Why they might switch.** Work handed between many sessions with nothing lost: status, blockers and
claims that stay true without the human checking. This is where a server should beat a paragraph.
Nobody has measured it. **[guess]**

**Why they would not.** Zero Tickets on the first call, a format change, a server to configure, and a
free paragraph that did as well.

## 2. Gaps by importance

### 1. No proof that the server beats an instruction

Prompt: the text of upstream `/implement`, without its calls to other skills, naming one Ticket with
three criteria. All 24 runs built and committed the code. "Closed" means resolved with every
criterion ticked. **[measured]**

| Setup | Opus 5.6 | Haiku 5.5 | Closed |
| --- | --- | --- | --- |
| Stock files | 2/3 | 0/3 | 2/6 |
| Stock files + one paragraph | 3/3 | 3/3 | 6/6 |
| FrontierMCP + its tracker doc | 3/3 | 1/3 | 4/6 |
| FrontierMCP + its tracker doc + a paragraph | 3/3 | 2/3 | 5/6 |

Six runs cannot separate 4, 5 and 6 of 6. The honest reading is "no advantage appeared", not "the
paragraph is better". These were short sessions on one Ticket, the case least favourable to a server.

Reading, on 120 Tickets in 6 Efforts with 27 takeable: 12 of 12 runs correct in both setups. With
the server, Opus took about 10 s instead of 19 at a similar cost; Haiku took 23 s instead of 39 at
half the cost, about a cent. **[measured]**

*If closed:* there is a claim worth making, or a reason to stop.

### 2. The first call shows nothing

`list_efforts` finds the Efforts, says `tickets=0`, and `check_tracker` says `diagnostics: none,
nothing to fix`. In all five trial runs the agent told its user that the tool misses their Tickets,
then read the files by hand, at more turns than with no server. **[measured]** This follows from
[ADR 0009](../adr/0009-a-ticket-is-recognized-by-an-explicit-marker.md), decided when there was one
user, whose files were converted.

The stock format is more regular than that decision assumed. Over 5,280 Ticket files: 99% have a
`Status:` line, 97% have a value a short word list maps to open or done, 99% are named `NN-slug`, and
98% of numeric blockers match exactly one file of the same Effort. **[measured]** Matching a file does
not prove the author meant that Edge. 2.0's reader is not the answer either: it listed all 5,280, and
3,933 of its 3,947 Edges dangled, because `01` did not name `01-slug.md`.

*If closed:* a stranger sees their own work on the first call.

### 3. The agent is not told when to use the server

The server sends no MCP `instructions`. Claude Code defers tool schemas by default and
[loads only tool names and server instructions at start](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search).
**[read]** The onboarding Spec already records an agent that ignored a configured server. The tracker
doc is about 7,900 tokens (bytes/4), and Haiku left the Ticket untouched in two of three runs with it.
**[measured]**

This also dates T45's caveat: in Claude Code with default settings the 2,300 tokens of schemas are not
paid at session start. Other clients were not checked.

*If closed:* the server gets used without the user naming it. Cheap, and it needs no ninth tool.

### 4. The shop window sends people away

- The README inside published 4.1.0 says "Pre-1.0: the API can change in a breaking way on any
  release" and installs 0.5.0. npm shows it to every visitor. Fixed on master, unreleased. **[measured]**
- The first install shown is four shell commands that write Cursor's configuration. One line for
  Claude Code exists further down. Backlog.md and Beads open with one line and a picture. **[read]**
- The hero and Trade-offs section decided in T42 are not in the README. The GitHub description is empty,
  there are no topics, and Discussions are off. **[read]**
- Four majors landed between 2026-11-13 and 2026-11-24. **[read]** A stranger who reads the changelog
  will expect a fifth. **[inference]**

*If closed:* a visitor can understand and install it. It produces no visitors.

### 5. Nobody comes, and nobody could report back

14 days of GitHub traffic: 2 views, 2 visitors, no referrers. 0 stars. Every issue and pull request is
the owner's. Listed on Glama, absent from the official MCP Registry. **[measured]** npm's 809 downloads
in 30 days peak on release and CI days and say nothing about people.

This is last because visitors sent today would meet gaps 2 to 4.

## 3. Plan

| Step | What | It worked if | Stop if |
| --- | --- | --- | --- |
| 1. Stop misleading | Release master. README: T42's hero, one-line install first. MCP `instructions`. A line for an Effort whose files are all unmarked. GitHub description and Discussions | A fresh agent calls the server unprompted in 9 of 10 sessions | - |
| 2. Decisive test | Chains of 4 to 5 sessions on dependent Tickets, with an interruption, a hand edit and two parallel workers. Stock files + paragraph against FrontierMCP + the same paragraph. A pilot of 10 chains each, then 60 to 95 each, which is what seeing a 20-point difference four times in five takes | At least 20 points more chains end with a fully true tracker, or chains cost or take at least 20% less | None of these. Publish the paragraph, invite nobody, and study what would save an agent tokens, time and steps |
| 3. Show people their own tracker | Read-only view of stock files: `npx frontier-mcp status`, no MCP, no conversion. Then the same reader behind the eight tools | On the 120 sampled repositories, at least 95% of Tickets listed, no README listed, and every unclear blocker reported rather than guessed | It needs rules per repository. Then ADR 0009 was right |
| 4. Ten people by hand | A post in the skills repository's Show and tell and one more venue, written by the maintainer; personal help with the first Effort | 3 of 10 use it after 14 days, 1 after 30 | Ten try and none stays, or nobody tries within 30 days of the second post |
| 5. Wide launch | Registry, directories, Show HN | - | Not before one retained user can say why they stayed |

The thresholds are guesses. Fix them before each step, not after.

**Not now:** the browser board (six exist), search by tags and text for the launch's sake, claims across
worktrees, writing into stock files, per-file invalidation, a SQLite or GitHub driver. Each returns
when two outside users hit the same limit. The maintainer's own needs are a separate, valid reason to
build any of them; they are not a reason to expect users.

**Never:** a ninth tool, telemetry, a fork of the skills, competing with Backlog.md or Beads as a
general tracker.

Step 2's rule is the maintainer's, set on 2026-12-30 before any scored run. The full wording is in the
Ticket `frontier-launch.server-vs-paragraph`.

### Earlier decisions this touches

- **Win condition: keep, and add a denominator.** Of 113 sampled trackers started 30 or more days ago,
  31 to 45 were still being committed to 30 days after their first commit. **[measured]** Most
  trackers do not live a month whatever tool reads them, so one retained user needs about ten who try.
- **ADR 0009: reopen in part, after step 2.** The marker stays for files the server writes. Reading
  stock files becomes allowed, never writing them.
- **T42's hero: reopen after step 2.** Lead with whatever step 2 proves.
- **"One user; breaking format changes are acceptable": ends with step 4.**
- Eight tools, canonical Markdown, no telemetry and unforked skills stay.

## 4. The council

Two models, GPT-6.3 Astra and Claude Opus 5.6, both at high effort, got one fact pack and one question.
Neither saw the other's answer or my view. In round two each read the other's position and the newer
measurements. Their agreement is not evidence about users, and both reasoned from facts I selected.

**Agreed from the start.** Do not promote now. The empty first call blocks first value. The 2.0 reader must not
come back. Eight tools, Markdown and no telemetry stay. The browser board waits.

**Changed their minds.** Both first named "status stays true" as the reason to switch, leaning on my
figure of 339 stale Tickets out of 921. I then found the figure concentrated in 15 repositories and sent
a correction. After that and the paragraph test, both withdrew it as an established reason.

| Question | Astra | Opus | Taken here |
| --- | --- | --- | --- |
| What decides whether to go on | Real people trying it; a synthetic tie is too early to quit | The test of server against paragraph | Opus. It costs little and spares ten strangers. Astra's point about handoffs shapes the test |
| First thing to build | A read-only audit of the user's stock tracker | Nothing until the test is won | Opus on order, Astra on what to build. Boards for looking exist, so a view alone is not a product |
| Existing stock files | First: convert with a preview. Later: withdrew conversion | Read as they are; upstream skills keep writing the stock template | Read as they are |
| Writing stock files | No | Narrowly, after the test and three asking users | No, until someone asks |
| When to stop | Ten active developers try it and all stop | The server does not beat the paragraph by a preset margin | Astra at step 4. At step 2 a loss pauses invitations and starts a study, by the maintainer's decision |

**Strongest argument against this plan.** A synthetic test may miss the value people feel in use, and
the maintainer's own months of use are a real signal, from one person. If step 2 ties but an outside
user adopts the current format unaided and stays a month, the plan is wrong.

## Method and limits

- **Sample.** Three code searches (`path:.scratch filename:map.md`, `path:.scratch "Status:
  ready-for-agent"`, `path:.scratch "Blocked by"`), up to 400 results each, 562 distinct repositories;
  120 drawn at random with a fixed seed. At most 150 Markdown files per repository were read; 16
  repositories were cut by that. GitHub's result order is unknown. Private and git-ignored trackers
  are invisible, so this is not a sample of all users. Code search totals (2,136 maps, 10,480 matching
  Tickets) are approximate.
- **Server runs.** Published 4.1.0 and 2.0.0 from npm, `root` set to each downloaded tree.
- **Agent runs.** Headless Claude Code 2.1.358, project settings only, synthetic repositories written
  for the test. Three runs a cell, except two where the user names the tools. One author wrote the
  tasks. Codex and Cursor were not tested.
- **Claim runs.** Four Opus sessions at once in one checkout, 27 takeable Tickets, told other sessions
  were at work; three rounds a setup. Few takeable Tickets, or sessions unaware of each other, may differ.
- **Stale Tickets.** `ready-for-agent` with at least one checkbox and none unticked. It misses finished
  Tickets nobody ticked and may count some awaiting review.
- Scripts, downloads and raw output were throwaway and are not kept in the repository.
