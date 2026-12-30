---
frontier: ticket
title: Whether FrontierMCP keeps a tracker true better than one paragraph of instructions
kind: decision
type: research
status: open
triage: ready-for-agent
blocked_by: [frontier-v1.completion-paragraph]
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 1.

## Question

Over work handed between several agent sessions, does a repository using FrontierMCP end with a truer tracker than one using the skills' stock files and a completion paragraph?

In short single-Ticket runs no advantage appeared: stock files 2/6 closed, stock files with a paragraph 6/6, FrontierMCP 4/6, FrontierMCP with a paragraph 5/6. That is too few runs to rank them, and it is the case least favourable to a server. Handoff, interruption and parallel work were not tested.

## Design

- **Two setups.** Stock files plus the paragraph, against files in FrontierMCP's format plus the server and the same paragraph. The paragraph is the one `completion-paragraph` settles.
- **One chain** is 4 to 5 fresh sessions over the same small repository, about eight Tickets with Edges. Every chain includes a session cut off mid-Ticket, a hand edit between sessions, and two sessions at once. The scenarios are written before any run and used by both setups in pairs.
- **The prompt never mentions Status or closing**, so what is measured is what the setup causes.
- **Main measure:** the share of chains where, at the end, every Ticket's Status matches the code in the repository. The checker decides from the tests, never from what an agent said.
- **Also recorded:** share of true Tickets per chain, double work, wrong claims left behind, cost and time.
- **Pilot of 10 chains per setup on a weaker model.** If both setups are near 100% or near 0%, change the scenarios before the full run, not the margin.
- **Size of the full run.** Seeing a 20-point difference four times in five needs 60 to 95 chains per setup, depending on the base rate. The research document's first figure of 20 was too small.

## Decision rule, fixed before the full run

Accepted by the maintainer on 2026-12-30:

- FrontierMCP at least 20 points ahead: the claim is proven for this setting, and `frontier-onboarding.stock-files-read` opens.
- Less than that: publish the paragraph, keep FrontierMCP as a personal tool, stop looking for outside users.

## Acceptance criteria

- [x] The maintainer has accepted or changed the margin and what follows a loss, before the full run
- [ ] The scenarios and the checker are written before any scored run
- [ ] The pilot shows neither setup at its ceiling or floor
- [ ] The full run is recorded in a dated document in `docs/research/`, with raw counts and limits
- [ ] The decision is taken by the rule fixed above

## Comments

2026-12-30: the maintainer accepted the decision rule as written, before any scored run: a margin of 20 points, and on anything less publish the paragraph, keep FrontierMCP as a personal tool and stop looking for outside users.
