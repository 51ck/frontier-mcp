---
frontier: ticket
title: The served tracker doc says a Spec takes no label and no status
kind: build
status: open
triage: ready-for-agent
blocked_by: []
---

## The problem

`/to-spec` ends with "publish it to the project issue tracker. Apply the `ready-for-agent` triage label". A Spec here is one opaque document: `spec` takes no triage or status argument, and nothing reads a label written into the text. `docs/agents/issue-tracker-reference.md`, which the server serves as `frontier://tracker-doc`, does not say so. Its only instruction for the skill is the row "write or read the Spec | `spec`".

## Evidence

Haiku 5.5 on published 4.1.0, 2026-12-30, with the README's short tracker file in place of the served doc. The served doc itself was not run with `/to-spec`.

- An earlier wording, "A Spec has no label or status, so leave out the `ready-for-agent` a skill asks for.": neither of two sessions wrote the label, but one put `status: draft` at the top of the Spec.
- The present wording, "A Spec has no label and no status. Write neither, even where a skill asks for `ready-for-agent`.", got 2 of 3. The third wrote `status: draft` all the same.

The counts are in `frontier-v1.readme-quick-start`. A stray status in a Spec changes nothing the server computes, but a reader may take it for the state of the work.

## What to build

The same clause in the served doc, where an agent running `/to-spec` looks. Raise the doc's revision number.

## Acceptance criteria

- [ ] The served doc says that a Spec takes no label and no status, even where a skill asks for one
- [ ] `Tracker doc revision` is raised by one
- [ ] Five fresh `/to-spec` sessions with the served doc as the tracker file are counted before and after the change, and both counts are recorded here
