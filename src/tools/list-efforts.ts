import { z } from 'zod';

import type { Effort, TicketSummary } from '../domain.ts';
import { onOneLine } from '../one-line.ts';
import { filesWith } from './diagnostics.ts';
import { unreadIn, unreadLine } from './unread.ts';
import { workspaceLine } from './workspace-line.ts';

/**
 * `root` is the per-call workspace override. It is the only argument, and it is
 * optional, because the workspace normally resolves from the session itself.
 */
export const listEffortsInputSchema = z.strictObject({
  root: z
    .string()
    .optional()
    .describe(
      'Workspace directory. Defaults to $FRONTIER_ROOT, then the session working directory.',
    ),
});

export const listEffortsDescription =
  'List the Efforts in a repo, each with its Ticket count and which header docs it holds.';

/**
 * One line per Effort, preceded by the workspace that produced them so that a
 * caller can tell which repo it just read.
 */
export function renderEfforts(
  root: string,
  version: string,
  efforts: readonly Effort[],
  frontier: ReadonlySet<TicketSummary>,
): string {
  const lines = [withServer(workspaceLine(root), version)];

  if (efforts.length === 0) {
    lines.push('(no efforts)');
  } else {
    const takeable = countByEffort(frontier);
    for (const effort of efforts) {
      const docs = effort.headerDocs.length === 0 ? 'none' : effort.headerDocs.join(',');
      const size = takeable.get(effort.slug) ?? 0;
      const excluded = filesWith(effort.diagnostics, 'excluded');
      const unmarked = filesWith(effort.diagnostics, 'suggestion');
      const unread = unreadIn(effort);
      lines.push(
        `${onOneLine(effort.slug)}  tickets=${effort.ticketCount}  docs=${docs}  frontier=${String(size)}` +
          (excluded > 0 ? `  excluded=${String(excluded)}` : '') +
          (unmarked > 0 ? `  unmarked=${String(unmarked)}` : '') +
          (unread > 0 ? `  unread=${String(unread)}` : ''),
      );
    }
    lines.push(...unreadLine(efforts, 'for an Effort showing unread=N'));
  }

  return lines.join('\n');
}

/**
 * A repository with no storage at all, which `(no efforts)` would read as
 * broken and could not tell from an empty tracker. The marker is named only
 * here: with nothing in the result to contradict a wrong root, this is where
 * the wrong-root risk is highest.
 */
export function renderNoTracker(
  root: string,
  version: string,
  resolvedBy: string,
  storage: string,
): string {
  return [
    withServer(`${workspaceLine(root)} (resolved by ${resolvedBy})`, version),
    `no tracker here: ${storage} does not exist`,
    'start one: create_tickets { effort, create: true, tickets } or ' +
      'edit_map { effort, create: true, destination }',
    'conventions: frontier://tracker-doc',
  ].join('\n');
}

/**
 * Only the handshake carries the version, and the agent never sees it, so the
 * call an agent makes once per session repeats it. Last on the line, so it is
 * the line's final token whatever the root path holds.
 */
function withServer(line: string, version: string): string {
  return `${line}  frontier-mcp ${version}`;
}

function countByEffort(frontier: ReadonlySet<TicketSummary>): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();

  for (const ticket of frontier) counts.set(ticket.effort, (counts.get(ticket.effort) ?? 0) + 1);

  return counts;
}
