---
frontier: ticket
title: A paragraph that makes the stock skills close finished Tickets
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 1. Useful whatever `frontier-launch.server-vs-paragraph` decides, and that test needs it.

## What to build

A short text a user of the engineering skills adds to their own `docs/agents/issue-tracker.md`, the file the skills tell them to edit. It needs no server. Upstream `/implement` has no completion step, and a user report on it has 29 comments.

Two variants with the same meaning: one for stock files, one for FrontierMCP. The draft that closed 6 of 6 on stock files:

> Before you report the work done: tick each acceptance criterion you verified, set `Status: resolved`, and commit the ticket file. If something is unfinished, leave the status and say what is left under `## Comments`.

The FrontierMCP variant goes into the shipped tracker doc, near its start: that doc is about 7,900 tokens, and with it 2 of 3 Haiku runs left the Ticket untouched.

Publishing the stock variant is the maintainer's act, from their own account. This Ticket prepares the text only.

## Acceptance criteria

- [ ] Both variants are written, each at most 80 words
- [ ] Each is run 10 times on a weaker model with finished work, and 5 times with work that cannot be finished; the closed and the correctly left-open counts are recorded here
- [ ] The FrontierMCP variant is in the tracker doc and its revision is raised
- [ ] A draft post for the stock variant is given to the maintainer and nothing is posted
