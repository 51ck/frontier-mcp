---
frontier: ticket
title: Whether FrontierMCP ships its usage guidance as a skill over MCP
kind: decision
type: prototype
status: open
triage: needs-triage
blocked_by: []
---

First raised in thread `ce321871-0a05-4b80-8e07-3fe4ae1a8b5d`, position 13, after the 2026-11-24
Skills-over-MCP announcement: "My recommendation is a bounded experiment: can a fresh compatible
client discover FrontierMCP's skill and complete its first tracker workflow without manually copying
the guide?" Filed in `frontier-onboarding` because its Destination is what knowledge the product
hands a consumer's agent at setup.

## Question

Today the guidance reaches an agent through `frontier://tracker-doc`, which the agent has to choose
to read, and through a pointer the consumer pastes into their own instructions. The onboarding Spec
already says a resource alone did not get an agent to use the tools (`spec.md:52-54`, `:150`).
`T1qp3fw`, folded into `T61`, adds that some clients do not let the model read a resource at all.

The Skills extension lets a server publish skills that a compatible client discovers through
`skills/list` and `skills/get` and loads when relevant. It is protocol methods and resources, not a
tool, so it does not touch "Eight tools, permanently". The thread suggested one small skill that
sends an agent to `list_efforts` or `get_board` first, then `get_tickets`, claim before work, resolve
with a gist, and the tracker doc for the rest.

Does a compatible client actually discover and use such a skill, well enough to change how a
consumer is onboarded?

## The prerequisite, as found on master

The thread named one: the extension targets protocol revision `2026-07-28` while this server
negotiates `2025-11-25`. Checked on master `67428bf`, read from code, nothing run:

- The locked SDK is `@modelcontextprotocol/server` 2.4.0. It exports `./ext/skills`, and its
  `SkillsOptions` and catalog types name `skills/list` and `skills/get`. Its core holds a
  `2026-07-28` codec reached through `server/discover`, separate from the legacy
  `SUPPORTED_PROTOCOL_VERSIONS`.
- `test/ship.test.ts:45-51` pins the harness client negotiating `2025-11-25`, and AGENTS.md's stack
  bullet says the same. Neither says what a `2026-07-28` client gets from this server.

So the SDK side may already be present. What a real client negotiates, and whether it shows the
skill to the model, is unmeasured. The announcement and the extension specification were read in
the thread and not re-fetched here.

## Out of scope

- Forking or re-shipping the upstream engineering skills. The skill would carry FrontierMCP's own
  guidance only.
- A ninth tool, and removing `frontier://tracker-doc` or the instruction pointer. Both stay as
  fallbacks whatever this decides.
- Background Tasks, elicitation and file uploads from the same announcement. The thread judged none
  of them a fit for short local reads and writes.

## Related

`T61` decides what an onboarding mechanism serves and writes. This Ticket is evidence about one
channel that decision can use; it is not blocked on it.

## Acceptance criteria

- [ ] Which protocol revision a `2026-07-28` client negotiates with this server, and whether `skills/list` is reachable from it, is measured and recorded
- [ ] For each of Claude Code, Codex and Cursor, whether it discovers a server-provided skill and loads it into the model's context is measured or stated as unmeasured
- [ ] One prototype skill is tried against at least one client that supports it: does a fresh agent complete a first tracker workflow without the guide pasted in
- [ ] The schema and context cost of serving the skill is measured against the tracker doc's
- [ ] Whether to ship it, and where it sits beside the resource and the instruction pointer, is decided and recorded where `T61` will read it
