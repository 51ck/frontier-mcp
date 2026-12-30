---
frontier: ticket
title: Whether the server reads the skills' stock Ticket files without owning them
kind: decision
type: grilling
status: open
triage: ready-for-human
blocked_by: [frontier-launch.server-vs-paragraph]
---

Evidence: `docs/research/2026-12-30-product-analysis.md`, gap 2.

## Question

May FrontierMCP show Tickets in the format the engineering skills write (`**Status:**`, `**Blocked by:**`, `NN-slug.md`, no frontmatter), read-only, without the `frontier: ticket` marker?

This reopens ADR 0009 in part. That decision was taken with one user, whose files were converted. 4.1.0 shows 0 Tickets in each of 120 sampled public repositories holding such a tracker.

**For.** The format is regular: 99% of 5,280 files have a Status line, 97% map to open or done with a short word list, 98% of numeric blockers match exactly one file of the same Effort.

**Against.** ADR 0009's objections stand: a README can become a Ticket, a guessed Edge can reach the Frontier, and rules pile up per repository. A matching number does not prove the author meant that Edge. 2.0's reader left 3,933 of 3,947 Edges dangling.

**Position going in.** Yes to reading, no to writing. A file counts only in `issues/`, named `NN-slug.md`, with a recognized Status. An unclear blocker is reported and keeps the Ticket off the Frontier. A write to such a file is refused, saying how to convert it. The marker stays the only thing that lets the server write.

## To settle

- How a Ticket is named when Edges say `01` and the file is `01-slug.md` (ADR 0008 names it `slug`).
- What a Board shows for an Effort holding both formats.
- Which Status words count, and what an unknown one does.
- Whether a read-only tracker is useful to an agent that cannot claim or resolve in it.

## Acceptance criteria

- [ ] Reading stock files is allowed or refused, and ADR 0009 is amended or confirmed
- [ ] If allowed, the points above are settled and a build Ticket carries this bar: at least 95% of Tickets listed on the sampled repositories, no README listed, every unclear blocker reported
