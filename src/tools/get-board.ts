import { z } from 'zod';

import { KINDS, STATUSES, TRIAGE_ROLES } from '../domain.ts';
import type { Effort, Status, TicketSummary } from '../domain.ts';
import { boardOrder } from '../board-order.ts';
import { frontierOf, holding } from '../frontier.ts';
import { fullNameOf, indexNames, type Names } from '../names.ts';
import { flat, onOneLine, onOneLineOrFlat } from '../one-line.ts';
import { groupedDiagnostics } from './diagnostics.ts';
import { unreadLine } from './unread.ts';

const texts = z
  .array(z.string().refine(text => text.trim() !== '', 'a text must not be blank'))
  .min(1)
  .optional();

export const getBoardInputSchema = z.strictObject({
  effort: z
    .string()
    .optional()
    .describe('Effort slug, as reported by list_efforts. Omit to read every Effort with a filter.'),
  status: z
    .array(z.enum([...STATUSES, 'takeable']))
    .min(1)
    .optional()
    .describe('Any of these; takeable is what a Board marks >.'),
  kind: z.enum(KINDS).optional(),
  triage: z.enum(TRIAGE_ROLES).optional(),
  match: texts.describe(
    'Texts that must all occur in the Ticket: id, title, gist or body. Literal, case ignored, ' +
      'e.g. ["token cache","stale"].',
  ),
  match_any: texts.describe('At least one of these occurs: give several wordings of one thing.'),
  root: z.string().optional().describe('Workspace directory. Defaults to the session workspace.'),
});

export const getBoardDescription =
  "An Effort's Destination, then one line per Ticket — name, title, kind, status, Edges — with the " +
  'Frontier marked. With a filter, only the Tickets that fit, across every Effort if effort is ' +
  'omitted: find by text whether something was filed, done or decided, or see what is takeable by ' +
  'kind or triage. Never returns bodies; fetch those with get_tickets. ' +
  'For what was done or decided; what to work on next is in list_efforts.';

export interface Board {
  readonly effort: Effort;
  /** Blockers above their dependents, per {@link boardOrder}. */
  readonly tickets: readonly TicketSummary[];
  /** The Tickets takeable right now. Computed repo-wide; never read from a file. */
  readonly frontier: ReadonlySet<TicketSummary>;
  /** Over every Ticket in the workspace, because an Edge can lead into another Effort. */
  readonly names: Names;
  /** Problems with the workspace's own configuration, which no Ticket carries. */
  readonly workspaceWarnings: readonly string[];
}

/**
 * A Board is three views of one array — the Effort's slice of it, the Frontier
 * over all of it, and a name lookup across all of it. Building them here keeps
 * the identity relationship they depend on in one place: `frontier.has(ticket)`
 * only works because every view derives from the same objects.
 */
export function boardFor(
  effort: Effort,
  all: readonly TicketSummary[],
  workspaceWarnings: readonly string[] = [],
): Board {
  const names = indexNames(all);
  return {
    effort,
    tickets: boardOrder(
      all.filter(ticket => ticket.effort === effort.slug),
      names,
    ),
    frontier: frontierOf(all, names),
    names,
    workspaceWarnings,
  };
}

/**
 * One line per Ticket, and nothing an agent has to open a file to interpret.
 * The whole point is that this costs a fraction of reading the Effort, so every
 * character here is spent deliberately.
 */
export function renderBoard(board: Board): string {
  const { effort, tickets, frontier } = board;
  const lines = [`effort: ${onOneLine(effort.slug)}`];

  // Header-doc prose is the author's, wrapped however they wrote it. Indenting
  // continuation lines keeps a multi-paragraph Destination from being read as
  // more Ticket lines, which are strictly one per line.
  if (effort.destination !== undefined) lines.push(labelled('destination', effort.destination));
  else if (effort.specOpening !== undefined) lines.push(labelled('spec', effort.specOpening));

  if (tickets.length === 0) {
    lines.push('', '(no tickets)', ...unreadLine([effort], 'for this Effort'));
    appendWarnings(lines, collectWarnings(board));
    return lines.join('\n');
  }

  const takeable = tickets.filter(ticket => frontier.has(ticket));
  lines.push(
    takeable.length === 0
      ? 'frontier: none takeable in this Effort'
      : `frontier: ${takeable.length} marked >`,
    '',
  );

  lines.push(...ticketLines(tickets, board));

  appendWarnings(lines, collectWarnings(board));

  return lines.join('\n');
}

/**
 * Tickets as a Board lists them, `>` on the takeable ones. `blocks` adds what an
 * unfinished Ticket holds up, which a Board itself does not show.
 */
export function ticketLines(
  tickets: readonly TicketSummary[],
  { frontier, names }: Pick<Board, 'frontier' | 'names'>,
  { blocks = false }: { readonly blocks?: boolean } = {},
): string[] {
  return tickets.map(ticket => {
    const line = renderLine(ticket, names, blocks);
    return frontier.has(ticket) ? `> ${line}` : line;
  });
}

export function appendWarnings(lines: string[], warnings: readonly string[]): void {
  if (warnings.length > 0) lines.push('', 'warnings:', ...warnings.map(entry => `  ${entry}`));
}

/**
 * How long a claim may sit before it looks abandoned. Long enough that an agent
 * working steadily is never flagged, short enough that a session which died
 * overnight is visible the next morning.
 */
const STALE_AFTER_HOURS = 24;

/**
 * A claim held past the threshold is reported and nothing more. Auto-expiry is
 * explicitly out of scope: a long-running agent must never be silently robbed
 * of its Ticket, so releasing one stays a human decision.
 */
function isStaleClaim(ticket: TicketSummary): boolean {
  if (ticket.status !== 'claimed' || ticket.claimedAt === undefined) return false;

  const taken = Date.parse(ticket.claimedAt);
  if (Number.isNaN(taken)) return false;

  return Date.now() - taken > STALE_AFTER_HOURS * 60 * 60 * 1000;
}

/** How a warning names a Ticket: bare on a Board, which is one Effort's. */
type Label = (ticket: TicketSummary) => string;

const bareName: Label = ticket => ticket.name;

/** The Board's warning for stale claims: one line, or none. */
export function staleClaims(tickets: readonly TicketSummary[], label: Label = bareName): string[] {
  const stale = new Set(
    tickets
      .filter(isStaleClaim)
      .map(ticket => `${onOneLine(label(ticket))} (${onOneLine(ticket.claimedBy ?? '?')})`),
  );
  if (stale.size === 0) return [];
  return [
    `stale claim, held longer than ${String(STALE_AFTER_HOURS)}h (${String(stale.size)}): ` +
      `${[...stale].toSorted().join(' ')} — flagged only, never released; ask the holder`,
  ];
}

/** Whatever a reader may take for a line break starts an indented line, not `\n` alone. */
const LINE_BREAK = /\r\n|[\n\v\f\r\u0085\u2028\u2029]/g;

export function labelled(label: string, prose: string): string {
  return `${label}: ${prose.replace(LINE_BREAK, '$&  ')}`;
}

/**
 * Fields are separated by two spaces, so any author-written value has its own
 * whitespace collapsed too — a title containing a double space would
 * otherwise forge a field boundary that is not there.
 */
export function cell(prose: string): string {
  return onOneLine(flat(prose));
}

export function isUnfinished({ status }: TicketSummary): boolean {
  return status === 'open' || status === 'claimed';
}

/**
 * An unfinished Ticket shows only the Edges that still hold it: agents were
 * measured to read a satisfied one as a block, against the `>` beside it. A
 * finished one shows them all, being a record.
 */
function shownEdges(ticket: TicketSummary, names: Names): readonly string[] {
  if (!isUnfinished(ticket)) {
    return ticket.blockedBy.map(edge => renderEdge(edge, ticket, names));
  }
  return holding(ticket, names).map(hold => shownEdge(hold.edge, hold.claimants, ticket.effort));
}

function renderLine(ticket: TicketSummary, names: Names, blocks: boolean): string {
  const edges = shownEdges(ticket, names);
  const waiting =
    blocks && isUnfinished(ticket) ? names.dependents(ticket).filter(isUnfinished) : [];
  const parts = [
    onOneLine(ticket.name),
    cell(ticket.title),
    `${ticket.kind}/${ticket.status}`,
    ticket.triage === undefined ? undefined : `triage=${ticket.triage}`,
    edges.length > 0 ? `blocked_by=${edges.join(',')}` : undefined,
    waiting.length > 0 ? `blocks=${renderNamedFrom(waiting, ticket.effort, ',')}` : undefined,
    ticket.answerGist === undefined ? undefined : `gist=${cell(ticket.answerGist)}`,
    ticket.droppedReason === undefined ? undefined : `dropped=${cell(ticket.droppedReason)}`,
    ticket.claimedBy === undefined ? undefined : `claimed_by=${onOneLineOrFlat(ticket.claimedBy)}`,
  ].filter(part => part !== undefined);

  return parts.join('  ');
}

/**
 * A blocker in this Effort shows bare. One living in another Effort has to stay
 * followable: an id is annotated with its owning Effort, which is decoration
 * and never input, and a name shows in full, which is input. An Edge or a name
 * that would span lines is quoted, so it cannot forge one.
 */
export function renderEdge(edge: string, from: TicketSummary, names: Names): string {
  return shownEdge(edge, names.edge(edge, from.effort), from.effort);
}

/** {@link renderEdge} for an Edge already resolved, so a Board looks each up once. */
function shownEdge(edge: string, [blocker]: readonly TicketSummary[], effort: string): string {
  return blocker === undefined ? `${onOneLine(edge)}?` : shownFrom(blocker, effort);
}

/** A Ticket as a Ticket of `effort` shows it: the rendering {@link renderEdge} gives a blocker. */
function shownFrom(ticket: TicketSummary, effort: string): string {
  if (ticket.effort === effort) return onOneLine(ticket.name);
  return ticket.id === undefined
    ? onOneLine(fullNameOf(ticket))
    : `${onOneLine(ticket.id)}@${onOneLine(ticket.effort)}`;
}

const NAMED = 10;

/**
 * Tickets as a Ticket of `effort` shows them, each once, the first ten named
 * and the rest counted, so a Ticket half the workspace waits on stays one line.
 */
export function renderNamedFrom(
  tickets: readonly TicketSummary[],
  effort: string,
  separator: string,
): string {
  return firstNamed(
    tickets.map(ticket => shownFrom(ticket, effort)),
    separator,
  );
}

/** Entries already rendered, under the same limit: each once, ten shown, the rest counted. */
export function firstNamed(entries: readonly string[], separator: string): string {
  const shown = [...new Set(entries)];
  const rest = shown.length - NAMED;
  return shown.slice(0, NAMED).join(separator) + (rest > 0 ? ` and ${String(rest)} more` : '');
}

/** The field each lifecycle Status requires, as the tracker reference states it. */
const LIFECYCLE_FIELDS: readonly (readonly [
  Status,
  string,
  (ticket: TicketSummary) => string | undefined,
])[] = [
  ['resolved', 'answer_gist', ticket => ticket.answerGist],
  ['dropped', 'dropped_reason', ticket => ticket.droppedReason],
  ['claimed', 'claimed_by', ticket => ticket.claimedBy],
  // Without it a claim can never be flagged stale.
  ['claimed', 'claimed_at', ticket => ticket.claimedAt],
];

/**
 * What would change whether one of these Tickets is safe to take. Broken Edges
 * surface here rather than through a separate validation tool, because a
 * validation tool nobody calls is a validator that does not exist.
 *
 * Every warning is grouped, never itemized per Ticket or per file. A warnings
 * block longer than the Board it annotates would undo the saving the Board
 * exists to deliver.
 */
export function ticketWarnings(
  tickets: readonly TicketSummary[],
  names: Names,
  label: Label = bareName,
): string[] {
  const warnings: string[] = [];
  const dangling = new Set<string>();
  const orphaned = new Set<string>();
  const declined = new Set<string>();

  for (const ticket of tickets) {
    for (const edge of ticket.blockedBy) {
      const [blocker] = names.edge(edge, ticket.effort);

      if (blocker === undefined) dangling.add(onOneLine(edge));
      else if (blocker.status === 'dropped') orphaned.add(onOneLine(label(ticket)));
    }

    // Still takeable as far as the graph is concerned — a Triage role never
    // moves the Frontier — but somebody has declined it, which is worth saying
    // before an agent picks it up.
    if (ticket.status === 'open' && ticket.triage === 'wontfix') {
      declined.add(onOneLine(label(ticket)));
    }
  }

  if (dangling.size > 0) {
    warnings.push(
      `dangling Edges (${String(dangling.size)}), pointing at no Ticket in this workspace: ` +
        [...dangling].toSorted().join(' '),
    );
  }
  if (orphaned.size > 0) {
    warnings.push(
      `blocked by a dropped Ticket, which never unblocks (${String(orphaned.size)}): ` +
        [...orphaned].toSorted().join(' '),
    );
  }
  if (declined.size > 0) {
    warnings.push(
      `takeable but triaged wontfix — somebody declined these (${String(declined.size)}): ` +
        [...declined].toSorted().join(' '),
    );
  }
  warnings.push(...staleClaims(tickets, label));

  return warnings;
}

function collectWarnings(board: Board): string[] {
  const warnings = [...board.workspaceWarnings, ...ticketWarnings(board.tickets, board.names)];

  const unimported = board.tickets.filter(ticket => ticket.hasUnimportedKeys);
  if (unimported.length > 0) {
    warnings.push(
      `${String(unimported.length)}/${String(board.tickets.length)} Tickets hold Unimported keys — ` +
        'frontmatter outside the schema; get_tickets shows them, update_ticket drop_keys removes them.',
    );
  }

  for (const [status, field, value] of LIFECYCLE_FIELDS) {
    const inStatus = board.tickets.filter(ticket => ticket.status === status);
    const missing = inStatus.filter(ticket => value(ticket) === undefined).length;
    if (missing > 0) {
      warnings.push(
        `${String(missing)}/${String(inStatus.length)} ${status} Tickets carry no ${field}`,
      );
    }
  }

  warnings.push(...groupedDiagnostics(board.effort.diagnostics));

  return warnings;
}
