---
frontier: ticket
title: A person sees their own tracker with one command, without MCP or conversion
kind: build
status: open
triage: needs-triage
blocked_by: [frontier-onboarding.stock-files-read]
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, step 3 of the plan.

## What to build

`npx frontier-mcp status`, run in a repository, prints what can be started, what is blocked and by what, what is claimed, and which Tickets have every criterion ticked but are still open. It reads marked and stock files, writes nothing, and exits. With no argument the binary stays the stdio server.

It is a way to try the product, not the product: at least six read-only boards for these files exist already. What it must give that they do not is the same answer the agent gets, from the same reader. It is a command and not a tool, so the eight-tool rule holds.

## Acceptance criteria

- [ ] On a repository the skills wrote, the command shows its Tickets with no setup and no file changed
- [ ] Its takeable set equals the Frontier the tools return for the same files
- [ ] A blocker it could not resolve is shown as unclear, and its Ticket is not listed as startable
- [ ] With no argument the binary behaves as today, `test/exit-on-disconnect.test.ts` included
- [ ] On the sampled public repositories the bar from `frontier-onboarding.stock-files-read` holds; the counts are recorded here
