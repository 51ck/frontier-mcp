# 2026-12-30 · Recovering claims in unattended runs

Answers [frontier-v1.dead-session-claim](../../.scratch/frontier-v1/issues/dead-session-claim.md).
This dated snapshot uses **[measured]** for a run, **[read]** for source or a recorded decision,
**[inference]** for a conclusion or proposal, and **[unknown]** for an unanswered question.

## Recommendation

**[inference]** Ship an optional claim precondition on `update_ticket` first. Then let an
explicitly authorized supervisor recover the exact claim of a worker it launched and knows has
stopped for good. It inspects and preserves the worker's checkout, records a handoff with a
conditional release, and starts a replacement only after a new claim succeeds. A worker that can
still act when it stops unfinished should leave the same kind of handoff. Keep the server's
24-hour flag advisory and reject server-side death detection, expiry, and a second claim store.

**Strongest objection [inference].** An unattended run may start after a standalone session died,
with nobody able to vouch for that claim. This design still leaves that Ticket and its dependents
waiting. Even the write precondition protects only callers that use it, while its schema costs
every session. **[read]** The matched kill pilot found 0/4 completions with FrontierMCP against
4/4 with stock files. That warrants recovery where the launcher has positive evidence, and leaves
the frequency of unsupported cases open. [Pilot and review](../../.scratch/frontier-v1/issues/dead-session-claim.md)

## Alternatives and authority

| Option | Assessment |
| --- | --- |
| Release and comment on an orderly stop | **[inference]** Worth shipping in the tracker reference. It handles forgotten claims and gives a successor a handoff. A hard kill prevents the call. |
| Give the agent recovery authority in the prompt | **[inference]** Explicit permission can be scoped to one unattended run. The agent still needs evidence for each claim. Silence, an unanswered question and a request to work autonomously grant no takeover authority. |
| Host or repository setting | **[inference]** A host's user-selected run option can supply the same authorization. A server environment flag or repository setting describes a process or checkout shared by potentially different runs. Keep authorization in the launch policy. |
| Caller passes `unattended: true` or `force: true` | **[inference]** Adds session-wide schema cost and carries neither evidence of exit nor the claim observed. Spend schema tokens on the precondition that identifies the claim being changed. |
| Refuse or warn on every resolve of a held or closed Ticket | **[inference]** A warning allows the overwrite. A blanket refusal also blocks the rightful holder and existing callers that resolve open Tickets or revise answers. Refusing only an already-resolved Ticket can preserve the stale holder's answer while blocking the successor's. |
| Host supervises its own worker | **[inference]** Best fit. The host can tie an assignment to a launch, end its execution, and suppress resumption. A single agent can follow the same handoff after a user's explicit authorization and confirmation of the old assignment's end. |
| Server detects death with a PID, socket, lease, or age | **[inference]** A process or connection can disappear while its conversation remains resumable. A shared process can outlive its worker. Age and a missed heartbeat are uncertainty, and renewal adds calls and writes. Reporting an observed disconnect gives a narrower fact but still leaves the takeover decision open. A false positive in an attended run can start duplicate work. |

**[read]** MCP initialization carries protocol capabilities and client identity. Elicitation support
says the host can present a request. Stdio pipes are how desktop clients, SDK hosts and CLI
launchers all can talk to the server. **[inference]** Client name, TTY, parent process, permission
mode and vendor-specific session metadata cannot establish human availability or consent. The
runner knows the authorization it was given. The supervisor knows the execution it controls.
[MCP lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle),
[transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports),
[elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)

**[inference]** A launch marked unattended still needs an explicit recovery grant. In attended
runs without that grant, ask before taking another holder's claim. In unattended runs, report
claims with unknown evidence as pending and work around them.

## Recovery and the precondition

1. **[inference]** Correlate the full Ticket Name, explicit `root`, and exact successful claim
   (`claimed_by` and `claimed_at`) with the worker assignment. Require a terminal outcome for
   that assignment and verify its children and queued resumes can no longer write there. A paused
   or resumable run, an unknown host, a missing worktree, and lost assignment provenance all leave
   the claim pending. Existing host job records may supply evidence after a runner restart.
2. **[inference]** Read the Ticket afresh and check the workspace identity, Edges and Triage role.
   Inspect the branch and commits, the index, unstaged changes, and untracked files in the worker's
   checkout. Reuse that checkout after verifying the work is attributable and safe to continue.
   Record the partial work and remaining checks in the handoff. If separation is needed, preserve
   the original checkout and carry forward only reviewed changes. Mixed ownership or uncertain
   provenance leaves the claim pending. Continue with unrelated takeable Tickets and report holds.
3. **[inference]** Use `release: true` with a short handoff `comment` and
   `if_claim: { by, at }` for the recorded assignment. Then make an ordinary claim under a new,
   unique holder for the replacement. Stop on a mismatch or a lost claim race. After an ambiguous
   response, re-read the Ticket before acting. If a new blocker appears after the replacement
   claim lands, leave a handoff and conditionally release that claim. Start edits only after
   confirming the replacement holds an eligible Ticket. A crash between the two calls leaves an
   open Ticket with a handoff. A one-call takeover would close that window at the cost of
   introducing a new claim transition.

**[inference]** `if_claim` is an expected claim, supplied by the caller. On `resolve`, `drop`
or `release`, require Status `claimed` and an exact match on both fields before any write,
including accompanying comments and ticks. A missing or different claim refuses the whole call,
even after a successor has already closed the Ticket. A worker uses the pair from its own
successful claim (or its latest successful renewal), and stops if it lost that pair or the claim
changed. It bundles final ticks with the guarded resolve. A supervisor uses the old pair for
authorized release. Any supplied precondition on another action is invalid. **[measured]** Reopen
already requires a closed Ticket. **[inference]** The supervisor must prevent the old worker from
resuming even when it uses guarded lifecycle writes, since it could still edit source files.

**[read]** The driver contract already supplies the holder, claim time and opaque revision in one
summary and requires compare-and-set on `updateTicket`. **[inference]** Compare the pair on the
snapshot whose revision is passed to the driver. The revision check then catches a write racing
after that comparison. If a resolve reaches disk before a recovery release, the release fails.
Keep the same expected pair when explaining a mismatch and leave retry decisions to the caller.
**[measured]** Claim results supply both values for server-issued claims. **[inference]**
Older calls that omit the argument retain their behavior, so a pre-upgrade or unguarded worker
can still overwrite. Use guarded writes throughout the opt-in workflow, including any resume.
In the pilot, the supervisor owns lifecycle calls for both attempts and assigns a distinct
holder to each worker. Use existing host controls to keep lifecycle writes with the supervisor.
Authorized manual edits can still use the legacy calls. The server compares a claim assertion
supplied by the caller and has no portable caller identity. [Storage interface](../../src/storage/driver.ts) ·
[ADR 0004](../adr/0004-claims-are-guarded-by-a-revision-keyed-exclusive-create.md)

**[measured]** Adding a strict optional `{ by, at }` property to the live tool entry would add
273 bytes, about 68 tokens at the repository's bytes/4 proxy. A sample call adds about 16 proxy
tokens. Holder alone adds 28. A revision argument adds 27 before supplying revision
values in responses. **[inference]** The pair captures a renewal and avoids false conflicts from
unrelated comments between calls. Use distinct holders per assignment since the same holder and
timestamp can repeat. The proposed handshake and ordinary result deltas are zero. Actual client
input cost is **[unknown]**.

## Overnight policy and worktrees

**[inference]** Keep the current overnight rule until the supervised path passes its pilot. Then
replace its bullet in [User Preferences](../../AGENTS.md#user-preferences) with:

> Overnight auto shipping processes takeable `ready-for-agent` Tickets sequentially, using
> builders, reviewers, required checks, and commits. Re-evaluate the Frontier after each Ticket.
> Leave existing claims and human decisions pending. If recovery is authorized for this run,
> the supervisor may hand off an exact claim from a worker it launched and verified has stopped
> and cannot resume. Preserve and inspect the checkout, release conditionally with a handoff,
> and verify the replacement's claim before it starts work. Leave uncertain claims pending.

**[read]** `worktree-claims` reopened its design after the maintainer declined sibling scans.
The follow-up favors using the main checkout as a shared claim point if that convention is
approved. The current rule uses one worktree per Ticket and passes it as `root`.
**[inference]** Recover in the checkout that holds the canonical claim, and inspect the worktree
that holds the code. Today that is the same checkout. A future shared claim point would change
which `root` receives the guarded lifecycle write. If cross-worktree advisory
metadata later earns a store, design it once under that Ticket and treat it as a hint. Keep
Markdown canonical and the worker's terminal outcome with its host.
[Worktree decision](../../.scratch/frontier-v1/issues/worktree-claims.md) ·
[Follow-up comparison](./2026-11-30-claim-coordination-stores.md)

## Evidence and limits

- **[measured]** On macOS with Node 24.15.0, a launcher waiting for a keystroke on a pseudo-terminal
  and an unattended launcher with no input sent identical initialize and tool requests through
  pipes to the real server. Stable response fields matched. This tests an indistinguishable pair,
  with the same advertised elicitation capability.
- **[measured]** In disposable Git checkouts, killing a fixture worker and its claiming server
  left the claim on disk and its dependent outside the Frontier. Reconnecting with the same
  advertised client identity saw the claim. An explicit release with a
  comment preserved staged, unstaged and untracked work, and a third caller won the next claim.
  A late resolve then wrote through that claim and a later resolve replaced its answer. Separate
  calls also showed that drop and release accept an unrelated client and reopen refuses a claimed
  Ticket. Two linked worktrees each claimed the same Ticket and saw only their own holder.
- **[measured]** The public driver type from the 4.1.0 tag type-checked against the current type.
  Current tools ran against the unchanged driver from that tag, which refused a stale revision
  after a release and re-claim. This verifies the existing seam, before any new precondition.
- **[read]** The earlier lifetime probes observed a resumed conversation with a new server,
  a cleared conversation with the same server, and shared or separate servers for workers
  depending on the host. In the wording pilot, an apparent death report prompted 4/4 takeovers
  without asking. The current and uncertain wordings each prompted 0/4.
  [Death and wording experiments](./2026-12-30-dead-session-claims.md) ·
  [Original worktree experiments](./2026-11-30-worktree-claims.md)
- **[unknown]** Real rates of crash-left claims and unsafe resumes, cross-platform host terminal
  guarantees, recovery when no supervisor survives, and how often models use the precondition
  correctly without a launcher enforcing it. The probes here used fixtures and no model sessions.

## Tickets in build order

**[inference]** Proposed Ticket text follows. Record the design decision on `resolve-lost-claim`
and link this plan from `dead-session-claim` in place of its original detection proposal.

### `guard-claim-writes` · Protect a lifecycle write with its original claim

Kind `build`. Edges `[resolve-lost-claim]`.
Add the optional `if_claim: { by, at }` precondition to `update_ticket`. Refuse the full write
when the exact claim is absent or changed. Reuse the existing revision check and document that
callers use their captured claim instead of adopting a later holder's values.

- [ ] Matching guarded resolve, drop and release succeed, including a bundled annotation.
- [ ] Changed holder, renewal, missing claim fields, and a released or closed Ticket refuse an
  obsolete pair without changing Ticket or Map bytes. In a two-process race from the same claim
  only one guarded lifecycle write lands. Calls without the argument and an unchanged 4.1.0
  driver still work.
- [ ] Cap the serialized schema delta at 70 proxy tokens (bytes divided by four). Verify eight
  tools and byte-identical handshake instructions apart from the generated holder suffix.

### `release-unfinished` · Leave a handoff when stopping unfinished

Kind `build`. Edges `[guard-claim-writes]`.
In the tracker reference's Claims section, tell an owner who can still act and is ending work
to use guarded release with a comment describing progress, location and remaining checks. Apply
the appropriate Triage role if a human decision is pending. Raise the reference revision.

- [ ] Compare 10 unfinished runs with the new wording against 10 with the old. Require at least
  9 of 10 guarded releases with actionable handoffs and zero releases of somebody else's claim.
- [ ] Compare 10 finished runs per wording and require at least the baseline number of resolves.
  Keep the short tracker document and handshake within their current budgets.

### `recover-worker-claim` · Recover a stopped worker in an authorized overnight run

Kind `build`. Edges `[release-unfinished]`.
Pilot the recovery steps above in one existing supervisor using its own terminal job evidence and
the current worktree convention. Document the opt-in and adopt the proposed overnight wording
after the pilot. A restart without existing job provenance leaves claims pending.

- [ ] In 10 disposable kill-and-replace chains with a dependent Ticket, compare opt-in recovery
  against the current policy. Expect all 10 to preserve staged, unstaged and untracked fixtures,
  finish the original work and unblock the Edge. Count calls and input size in each arm.
- [ ] With opt-out, a paused/resumable worker, an unknown holder, or mixed checkout ownership,
  record zero releases and zero edits to that worker's files. In a competing-claim fixture the
  losing supervisor starts zero replacements. A crash after release leaves a readable handoff.
- [ ] Verify that the supervisor supplies the captured claim on every release, resolve and drop
  in the pilot.
