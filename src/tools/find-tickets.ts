import type { z } from 'zod';

import type { Effort, TicketSummary } from '../domain.ts';
import { boardOrder } from '../board-order.ts';
import { frontierOf } from '../frontier.ts';
import { indexNames } from '../names.ts';
import { onOneLine } from '../one-line.ts';
import { filesWith } from './diagnostics.ts';
import {
  appendWarnings,
  isUnfinished,
  ticketLines,
  ticketWarnings,
  type getBoardInputSchema,
} from './get-board.ts';
import { unreadIn } from './unread.ts';

/** The arguments of `get_board` that say which Tickets it shows. */
export type Filters = Omit<z.infer<typeof getBoardInputSchema>, 'effort' | 'root'>;

export function hasFilter(filters: Filters): boolean {
  return Object.values(filters).some(value => value !== undefined);
}

/** Refuse a call for every Board at once, which nobody means and everybody would pay for. */
export function assertNarrowed(slug: string | undefined, filters: Filters): void {
  if (slug !== undefined || hasFilter(filters)) return;
  throw new Error(
    'Pass effort for one Board, or a filter to find Tickets in every Effort: ' +
      'status, kind, triage. list_efforts shows the Efforts and what is unfinished.',
  );
}

/** One read of the workspace, which the Frontier, the Edges and the warnings are computed over. */
export interface Workspace {
  readonly efforts: readonly Effort[];
  readonly tickets: readonly TicketSummary[];
  /** The workspace's own, as a Board shows them. */
  readonly warnings: readonly string[];
}

/** Finished Tickets shown when every Effort is read, before the rest are counted. */
const SHOWN = 20;

/**
 * The Tickets that fit every filter, in `effort` or in every Effort. Each line
 * is a Board line; what a Board says of its Effort as a whole is left out.
 */
export function renderFound(
  workspace: Workspace,
  effort: Effort | undefined,
  filters: Filters,
): string {
  const { tickets } = workspace;
  const names = indexNames(tickets);
  const frontier = frontierOf(tickets, names);
  const read = effort === undefined ? workspace.efforts : [effort];

  const fitting = read.flatMap(({ slug }) =>
    boardOrder(
      tickets.filter(ticket => ticket.effort === slug),
      names,
    ).filter(ticket => fits(ticket, filters, frontier.has(ticket))),
  );
  const shown = placed(fitting, effort === undefined ? SHOWN : Infinity);

  const lines = [opening(fitting.length, effort, filters)];
  if (shown.length > 0) {
    lines.push('', ...grouped(shown, ticket => ticketLines([ticket], { frontier, names }, BLOCKS)));
  }
  const left = fitting.filter(ticket => !shown.includes(ticket));
  if (left.length > 0) lines.push(leftOut(left, effort, filters));

  appendWarnings(lines, [
    ...workspace.warnings,
    ...ticketWarnings(shown, names, names.addressOf),
    ...unseenFiles(read),
  ]);
  return lines.join('\n');
}

const BLOCKS = { blocks: true };

function fits(ticket: TicketSummary, filters: Filters, takeable: boolean): boolean {
  const { status, kind, triage } = filters;
  return (
    (status === undefined ||
      status.some(wanted => (wanted === 'takeable' ? takeable : wanted === ticket.status))) &&
    (kind === undefined || kind === ticket.kind) &&
    (triage === undefined || triage === ticket.triage)
  );
}

/** Every unfinished Ticket and the first finished ones, `limit` of those, in the order given. */
function placed(tickets: readonly TicketSummary[], limit: number): readonly TicketSummary[] {
  let finished = 0;
  return tickets.filter(ticket => isUnfinished(ticket) || (finished += 1) <= limit);
}

function opening(count: number, effort: Effort | undefined, filters: Filters): string {
  const { status, kind, triage } = filters;
  return [
    `${String(count)} ${count === 1 ? 'Ticket' : 'Tickets'}`,
    effort === undefined ? undefined : `effort=${onOneLine(effort.slug)}`,
    status === undefined ? undefined : `status=${status.join(',')}`,
    kind === undefined ? undefined : `kind=${kind}`,
    triage === undefined ? undefined : `triage=${triage}`,
  ]
    .filter(part => part !== undefined)
    .join('  ');
}

/** Lines under one heading per Effort. The Tickets come Effort by Effort already. */
function grouped(
  tickets: readonly TicketSummary[],
  linesOf: (ticket: TicketSummary) => readonly string[],
): string[] {
  return tickets.flatMap((ticket, index) => [
    ...(ticket.effort === tickets[index - 1]?.effort ? [] : [`${onOneLine(ticket.effort)}:`]),
    ...linesOf(ticket),
  ]);
}

function leftOut(
  left: readonly TicketSummary[],
  effort: Effort | undefined,
  filters: Filters,
): string {
  const unfinished = left.filter(isUnfinished).length;
  const narrower = [
    effort === undefined ? 'effort' : undefined,
    ...(['status', 'kind', 'triage'] as const).filter(name => filters[name] === undefined),
  ].filter(name => name !== undefined);
  return (
    `and ${String(left.length)} more, ${unfinished === 0 ? 'none' : String(unfinished)} unfinished` +
    `; narrow with ${narrower.join(', ')}`
  );
}

/** What no filter could see: a file that should be a Ticket may be the one looked for. */
function unseenFiles(efforts: readonly Effort[]): string[] {
  const sum = (count: (effort: Effort) => number) =>
    efforts.reduce((total, effort) => total + count(effort), 0);
  const counts = [
    [sum(({ diagnostics }) => filesWith(diagnostics, 'excluded')), 'excluded'],
    [sum(unreadIn), 'unread'],
  ] as const;
  const seen = counts.filter(([count]) => count > 0).map(([count, as]) => `${String(count)} ${as}`);
  return seen.length === 0
    ? []
    : [`files no filter saw: ${seen.join(', ')}; check_tracker says more`];
}
