# Frontier — Architecture Discussion Outcomes

Date: **2026-11-25**, stated below and matching the file's creation time. Ticket: none; where the
discussion took place is not recorded. Two Tickets were filed from it, `frontier-v1.claim-blockers`
(section 2.4) and `frontier-v1.graph-diagnostics` (section 2.6).

**Date:** 2026-11-25  
**Status:** Design discussion outcomes; implementation and existing behavior not verified  
**Audience:** An engineering agent working on Frontier

## 1. Purpose

This document captures the architectural conclusions of a discussion about Frontier's storage abstraction, ticket identity, dependency graph integrity, diagnostics, and recovery workflows. It is intended as input for further design and repository investigation, not as a mandate to implement a particular storage schema or refactor the system immediately.

The central objective is to make Frontier reliable and predictable for agents while keeping its public interface independent of the underlying storage implementation. Incorrect readiness signals are more expensive than temporarily blocking a ticket and reporting a problem: they can lead to incorrect work, wasted tokens, and additional investigation.

## 2. Agreed design principles

### 2.1. Storage independence and information hiding

- Core domain logic and the normal MCP interface should operate on domain concepts: tickets, Efforts, Boards, references, and dependencies.
- Markdown, frontmatter, filesystem paths, directory layouts, and database-specific details belong to the relevant storage adapter or infrastructure layer.
- A logical hierarchy may coincide with the physical storage layout. That coincidence is acceptable; relying on the physical layout for domain semantics is not.
- A hypothetical SQLite adapter should be able to implement the same domain behavior without emulating Markdown files or directory structures.
- The public interface should hide storage complexity rather than merely wrap storage operations in another API.

Markdown remains a useful directly editable representation and a fallback when MCP is unavailable. Storage independence does not require removing that capability.

### 2.2. Ticket identity is distinct from its name and location

The discussion distinguished three concepts:

- **Identity:** what makes a ticket the same entity over time.
- **Name:** a human- and agent-readable label used for communication.
- **Location / membership:** the ticket's association with an Effort or Board and its corresponding storage location, if any.

A legitimate rename or move should not change a ticket's identity merely because its label or location changes. Moving a ticket between Efforts is expected to be uncommon and may require domain validation, but if the operation is accepted as a move of the same ticket, existing references and dependencies should continue to refer to it unless explicitly changed.

This includes references from other tickets, other Efforts, and relevant maps or specifications. The exact scope and representation of those references must be verified in the repository.

Identifiers should support decentralized creation across branches, worktrees, and machines. A globally coordinated sequential counter is undesirable unless its coordination and collision problems are addressed. Human-readable references remain important for agent interaction.

**No concrete identifier scheme was selected.** In particular, this discussion does not mandate UUIDs or a new frontmatter field. The current filename-based approach must be evaluated against the required semantics before changing it.

### 2.3. Out-of-band edits are a real operating condition

Agents and humans can modify Markdown directly, including files under `.scratch`, without going through Frontier MCP. This is not the preferred workflow, but it is a legitimate fallback and cannot be assumed away.

After re-indexing, the system may encounter edited, created, deleted, renamed, moved, or copied tickets. It must not silently assume that a disappeared ticket and a newly discovered ticket represent the same entity.

A content hash is useful for change detection or as a candidate-matching signal, but not as a stable identity on its own:

- Moving and editing a ticket changes its hash without necessarily changing its identity.
- Copying a ticket may preserve its hash while creating a distinct entity.

Git history and content similarity may help suggest a possible repair, but neither should be treated as universally conclusive evidence of identity. A persistent ID could support move detection, but would still require appropriate reference semantics and duplicate-ID handling.

### 2.4. Fail closed when readiness is uncertain

**An unresolved mandatory dependency must never be interpreted as satisfied.** A ticket whose readiness depends on an unresolved or ambiguous mandatory reference must not be returned as ready for execution.

A false positive in readiness is more costly than a false negative. Frontier should report the problem before the ticket enters the execution workflow rather than relying on an agent to discover it while implementing the task.

The affected ticket should remain accessible for inspection and repair; exclusion from the ready set does not imply hiding or deleting it. Unrelated tickets should remain usable where their readiness can be established independently.

Mandatory versus advisory dependencies were discussed as an architectural thought experiment, not as a confirmed existing feature or a requirement to add new dependency types. If such types are supported, the readiness policy must distinguish their consequences while still reporting broken references in either case.

### 2.5. Conservative automatic recovery

Frontier should automatically repair minor structural problems when the correction is unambiguous and preserves domain semantics. It should not invent a new dependency target or silently change the meaning of a reference.

When a repair cannot be established with sufficient reliability:

- Preserve the original information rather than guessing.
- Emit an actionable diagnostic identifying the conflict or ambiguity.
- Prevent affected tickets from becoming ready when mandatory dependency satisfaction cannot be established.
- Allow an agent or human to explicitly resolve the issue.

A numerical confidence threshold was not selected. As an implementation default, deterministic evidence is preferable for automatic identity or dependency repair; heuristic matches can be presented as suggestions for explicit review.

### 2.6. Domain-level, actionable diagnostics

Broken references are integrity problems and should be surfaced when detected, regardless of whether a particular reference blocks execution. Diagnostics should be useful independently of Frontier readiness computation.

The normal diagnostic contract should use the same domain-level references already understood by MCP consumers. It should give the agent enough context to locate and fix the issue without learning the storage layout.

A proposed minimum diagnostic payload includes:

- A machine-readable problem type, e.g. unresolved reference, ambiguous reference, or duplicate identity.
- The affected source entity, such as a ticket or, where applicable, an Effort map or specification.
- The offending reference and sufficient context to identify it within the source entity.
- Its effect on readiness, when applicable and determinable.
- Additional explanation or candidate repair information where useful.

Raw file paths, line numbers, table names, and database keys are not required in the normal MCP interface. They may be useful for storage-specific or emergency diagnostics, but should not be necessary for ordinary domain operations.

Existing frontmatter validation and reporting mechanisms were mentioned during the discussion. Investigate whether these can be reused or extended instead of creating a parallel diagnostic framework.

### 2.7. MCP-first repair workflow

The preferred repair workflow is through Frontier MCP, using the existing ticket operations wherever possible:

1. Discover or validate integrity problems.
2. Read the affected domain entity and its relevant references.
3. Explicitly choose a correction and apply a targeted edit.
4. Revalidate the affected data and graph before treating the ticket as ready.

Agents need sufficient low-level **domain operations** to resolve problems without having to manipulate raw Markdown or database records. This does not imply exposing low-level storage operations.

Do not assume a general-purpose `repairEverything` tool is necessary. A small composable interface for reading, targeted updates, and validation is preferable until a recurring repair workflow justifies a dedicated higher-level operation.

Direct editing is an emergency fallback when Frontier MCP itself is unavailable or unable to expose the malformed entity for repair. Such edits should be reconciled and validated when Frontier becomes operational again. The precise fallback protocol remains open.

## 3. Logical responsibility boundaries

The following separation describes responsibilities, not a mandated physical module or package structure.

| Responsibility | Owns | Does not own |
| --- | --- | --- |
| Storage adapter | Reading and writing persisted data; detecting storage-level changes; translating storage representations | Dependency satisfaction and ticket readiness policy |
| Reference resolution and graph diagnostics | Resolving domain references; detecting missing or ambiguous targets and reporting integrity problems | Deciding readiness merely from a storage event |
| Frontier computation | Applying domain readiness rules to ticket state and resolved dependency information; failing closed when necessary | Filesystem or database implementation details |
| MCP interface | Exposing domain operations and actionable diagnostics to agents | Requiring consumers to know the physical storage layout |

For example, when a ticket file disappears, the storage adapter reports the missing entity in storage-independent terms. Reference resolution identifies affected references. Frontier applies its readiness policy and excludes tickets whose mandatory dependencies can no longer be established as satisfied.

Graph diagnostics has a useful independent purpose beyond computing the ready set. This supports a separate diagnostic capability, but does not settle whether it should be an independent package, an internal component, or a separate MCP tool. Avoid decomposition for its own sake.

A deep module, in the sense of John Ousterhout's design principle, provides substantial functionality behind a relatively simple interface. The goal is not maximal granularity or maximal response payload size; it is to reduce the complexity that consumers must understand and manage.

## 4. Behavioral acceptance scenarios

These are proposed verification scenarios derived from the agreed principles. They are not claims about the current implementation.

| Scenario | Expected behavior |
| --- | --- |
| A mandatory dependency cannot be resolved | Report the affected source and reference; do not return the dependent ticket as ready. |
| A reference is ambiguous because of a collision | Report ambiguity; do not silently choose a target. Fail closed if readiness depends on it. |
| A ticket is legitimately renamed or moved | Preserve identity and existing references where the operation is supported and can be established safely. Validate membership constraints. |
| One ticket disappears and another appears after an external edit | Do not infer a move solely from the two events. If identity is uncertain, report the issue rather than rewriting references. |
| A ticket is copied as a template | Treat distinct entities as distinct; detect duplicate identifiers if the chosen identity scheme requires uniqueness. |
| A ticket is moved and its content is edited | Do not rely on an unchanged content hash to recognize identity. |
| An unambiguous structural defect is detected | Repair it only if the correction preserves the intended domain semantics. |
| An advisory reference is broken, if such references exist | Report the broken reference; apply the applicable readiness policy rather than silently ignoring the issue. |
| An agent repairs a reference through MCP | Allow reading, targeted editing, and revalidation; do not require direct storage access for ordinary repair. |
| A malformed ticket cannot participate in normal computation | Preserve sufficient diagnostics and, where feasible, a repair path. Do not silently discard the error. |
| Markdown is replaced by another storage adapter | Equivalent logical data yields equivalent reference-resolution and readiness behavior without requiring consumers to understand files or database rows. |

## 5. Open design questions

The following decisions were deliberately left unresolved:

1. **Identity and reference format:** retain filename-based identifiers with stronger constraints, introduce a stable internal identifier and readable aliases, or use another approach? How are identities and aliases resolved across Boards, Efforts, branches, and worktrees?
2. **Rename and move semantics:** which operations are supported; which membership constraints must be validated; how are references from tickets, maps, and specifications preserved, especially after out-of-band changes?
3. **Repair evidence:** which corrections are provably safe to perform automatically, which may only be suggested, and how are repairs surfaced to users and agents?
4. **Diagnostic contract:** what existing schemas, error codes, validation tools, and domain references can be reused? Which diagnostics must include readiness impact?
5. **Validation and recovery API:** can existing MCP operations express the entire normal repair workflow? Can malformed entities be inspected and corrected without relaxing integrity requirements for the ready set?
6. **Implementation boundaries:** where do graph resolution, validation, and readiness computation currently live? Which boundaries actually reduce coupling and interface complexity?
7. **Consistency:** how should edits, re-indexing, validation, and readiness computation interact to avoid stale or contradictory readiness signals, including during concurrent or external edits?

## 6. Handoff instructions for the engineering agent

Start by investigating the current repository. Do not infer the implementation from this document or assume that the discussed conceptual components already exist as separate modules.

- Locate ticket identity and reference generation/resolution, storage interfaces, graph validation, readiness computation, and MCP tools.
- Verify the current filename convention, Effort/Board membership rules, `.scratch` layout, reference formats, and frontmatter schema/validation behavior.
- Map the current implementation against the principles and behavioral scenarios above. Distinguish existing guarantees, implementation gaps, and unknowns.
- Identify any existing architectural decisions or constraints that conflict with these outcomes. Present those conflicts explicitly instead of silently overriding them.
- Propose the smallest coherent changes that would close verified gaps. Compare identity strategies and their migration implications before recommending a new schema.
- Reuse existing domain operations and diagnostic infrastructure wherever practical. Propose tests for the relevant acceptance scenarios.

**Expected output:** a repository-grounded gap analysis and a prioritized design proposal, with concrete file or symbol references and unresolved decisions highlighted for review. Do not implement a broad refactor or change the identifier format solely on the basis of this discussion.

## 7. Summary

Frontier should hide storage implementation details, preserve domain identity and reference semantics, and surface integrity problems before they produce incorrect readiness signals. Automatic recovery is appropriate for unambiguous structural corrections, not for guessing domain intent. Normal diagnosis and repair should be possible through a simple, storage-independent MCP interface, while direct storage editing remains an emergency fallback.

The discussion establishes desired guarantees and design direction. It does not establish the final identifier format, module topology, diagnostic schema, or migration strategy.
