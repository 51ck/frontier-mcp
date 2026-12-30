import { z } from 'zod';

import type { Effort, TicketSummary } from '../domain.ts';
import { boardOrder } from '../board-order.ts';
import { frontierOf } from '../frontier.ts';
import { indexNames, type Names } from '../names.ts';
import { onOneLine } from '../one-line.ts';
import { filesWith } from './diagnostics.ts';
import { cell, staleClaims, ticketLines } from './get-board.ts';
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
  'List the Efforts in a repo, each with its Ticket count and which header docs it holds. ' +
  'Also shows unfinished Tickets, takeable ones marked >: call it for what to work on next.';

/**
 * One line per Effort, preceded by the workspace that produced them so that a
 * caller can tell which repo it just read, then the unfinished Tickets.
 */
export function renderEfforts(
  root: string,
  version: string,
  efforts: readonly Effort[],
  tickets: readonly TicketSummary[],
): string {
  const names = indexNames(tickets);
  const frontier = frontierOf(tickets, names);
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
    lines.push(...unfinishedTickets(efforts, tickets, frontier, names));
  }

  return lines.join('\n');
}

/** Past this many unfinished Tickets the Boards are cheaper, read one at a time. */
const LISTED = 40;
/** Takeable Tickets named past {@link LISTED}, before the rest are counted. */
const NAMED = 10;

/** Triage roles that leave a Ticket takeable and still not an agent's to take unasked. */
function asksFirst({ triage }: TicketSummary): boolean {
  return triage === 'wontfix' || triage === 'ready-for-human';
}

/**
 * What a session needs to start work, so that it need not open a Board first.
 * The hint to claim stands here and not only in the server's instructions,
 * because agents were measured to follow it only here. The wording was measured
 * too: see AGENTS.md before changing a word.
 */
function unfinishedTickets(
  efforts: readonly Effort[],
  tickets: readonly TicketSummary[],
  frontier: ReadonlySet<TicketSummary>,
  names: Names,
): string[] {
  const groups = efforts
    .map(({ slug }) => ({
      slug,
      unfinished: boardOrder(
        tickets.filter(ticket => ticket.effort === slug),
        names,
      ).filter(ticket => ticket.status === 'open' || ticket.status === 'claimed'),
    }))
    .filter(({ unfinished }) => unfinished.length > 0);
  const all = groups.flatMap(({ unfinished }) => unfinished);
  if (all.length === 0) return [];

  const takeable = all.filter(ticket => frontier.has(ticket));
  if (all.length <= LISTED) {
    return [
      '',
      'Every unfinished Ticket, as get_board shows it. Claim one marked > by name: the claim returns its full text.',
      ...askFirst(takeable),
      ...groups.flatMap(({ slug, unfinished }) =>
        [
          efforts.length > 1 ? [`${onOneLine(slug)}:`] : [],
          ticketLines(unfinished, { frontier, names }),
          staleClaims(unfinished).map(warning => `  ${warning}`),
        ].flat(),
      ),
    ];
  }

  const onBoards = `${String(all.length)} unfinished, on their Boards: get_board { effort }.`;
  if (takeable.length === 0) return ['', `${onBoards} None is takeable now.`];

  // In a tracker full of decisions, those waiting for a person would fill every place.
  const [ask, free] = [takeable.filter(asksFirst), takeable.filter(ticket => !asksFirst(ticket))];
  const named = [...free, ...ask].slice(0, NAMED);
  const rest = takeable.length - named.length;
  return [
    '',
    `${onBoards} Takeable now; claim one by name, the claim returns its full text:`,
    ...askFirst(named),
    ...named.map(ticket => {
      const role = asksFirst(ticket) ? `  triage=${String(ticket.triage)}` : '';
      return `> ${onOneLine(names.addressOf(ticket))}  ${cell(ticket.title)}  ${ticket.kind}${role}`;
    }),
    ...(rest > 0 ? [`and ${String(rest)} more takeable`] : []),
  ];
}

/**
 * The line above says to claim what is marked `>`, which these are, because a
 * Triage role never moves the Frontier. Said only when one of them is shown.
 */
function askFirst(marked: readonly TicketSummary[]): string[] {
  return marked.some(asksFirst)
    ? ['Ask the user before claiming one with triage=wontfix or triage=ready-for-human.']
    : [];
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
