import type { z } from 'zod';

import type { Effort, TicketSummary } from '../domain.ts';
import { boardOrder } from '../board-order.ts';
import { frontierOf } from '../frontier.ts';
import { indexNames } from '../names.ts';
import { onOneLine, quoted } from '../one-line.ts';
import { occursIn, type Place } from '../text-match.ts';
import { filesWith } from './diagnostics.ts';
import {
  appendWarnings,
  isUnfinished,
  ticketLines,
  ticketWarnings,
  type getBoardInputSchema,
} from './get-board.ts';
import { carries, renderTags, tagsInUse } from './tags.ts';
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
      'status, kind, triage, tags, match, match_any. list_efforts shows the Efforts and what is unfinished.',
  );
}

/** What the bodies are searched for: every text given, and the words {@link nothingFound} counts. */
export function textsOf({ match = [], match_any: any = [] }: Filters): readonly string[] {
  const given = [...match, ...any];
  return [...new Set([...given, ...given.flatMap(wordsOf)])];
}

function wordsOf(text: string): readonly string[] {
  return text.trim().split(/\s+/);
}

/** One read of the workspace, which the Frontier, the Edges and the warnings are computed over. */
export interface Workspace {
  readonly efforts: readonly Effort[];
  readonly tickets: readonly TicketSummary[];
  /** The workspace's own, as a Board shows them. */
  readonly warnings: readonly string[];
  /** Where each body holds the texts of {@link textsOf}, when the call has any. */
  readonly places: ReadonlyMap<TicketSummary, readonly Place[]> | undefined;
}

/** A Ticket that fits, and the place in its body when its summary fields alone do not satisfy the search. */
interface Found {
  readonly ticket: TicketSummary;
  readonly place: Place | undefined;
}

/** Tickets a search by text shows, or finished ones a read of every Effort does; the rest are counted. */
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
  const { tickets, places } = workspace;
  const names = indexNames(tickets);
  const frontier = frontierOf(tickets, names);
  const read = effort === undefined ? workspace.efforts : [effort];

  const all = read.flatMap(({ slug }) =>
    boardOrder(
      tickets.filter(ticket => ticket.effort === slug),
      names,
    ),
  );
  const inScope = all.filter(ticket => fits(ticket, filters, frontier.has(ticket)));
  const found =
    places === undefined
      ? inScope.map(ticket => ({ ticket, place: undefined }))
      : inScope.flatMap(ticket => textHit(ticket, filters, places.get(ticket) ?? []));
  const shown =
    places === undefined
      ? withoutOldWork(found, effort === undefined ? SHOWN : Infinity)
      : firstPlaces(found);

  const bySummary = found.filter(({ place }) => place === undefined).length;
  const lines = [
    opening(found.length, effort, filters) +
      (places === undefined || found.length === 0
        ? ''
        : `: ${String(bySummary)} by id, name, title, gist or reason alone, ` +
          `${String(found.length - bySummary)} needed the text`),
  ];
  if (places !== undefined && found.length === 0) {
    lines.push(...nothingFound(inScope, filters, places));
  }
  lines.push(...unknownTags(all, filters));

  const line = ({ ticket }: Found) => ticketLines([ticket], { frontier, names }, { blocks: true });
  const first = shown.filter(({ place }) => place === undefined);
  const second = shown.filter(({ place }) => place !== undefined);
  if (first.length > 0) lines.push('', ...grouped(first, line));
  if (second.length > 0) {
    lines.push('', 'in the text:', ...grouped(second, hit => [...line(hit), ...excerptLine(hit)]));
  }
  const isShown = new Set(shown);
  const left = found.filter(hit => !isShown.has(hit));
  if (left.length > 0) lines.push(leftOut(left, effort, filters));

  appendWarnings(lines, [
    ...workspace.warnings,
    ...ticketWarnings(
      shown.map(({ ticket }) => ticket),
      names,
      names.addressOf,
    ),
    ...unseenFiles(read),
  ]);
  return lines.join('\n');
}

function fits(ticket: TicketSummary, filters: Filters, takeable: boolean): boolean {
  const { status, kind, triage, tags = [] } = filters;
  return (
    (status === undefined ||
      status.some(wanted => (wanted === 'takeable' ? takeable : wanted === ticket.status))) &&
    (kind === undefined || kind === ticket.kind) &&
    (triage === undefined || triage === ticket.triage) &&
    tags.every(tag => carries(ticket.tags, tag))
  );
}

/** One text, looked up field by field, so that none is found across two of them. */
function inSummary(ticket: TicketSummary, text: string): boolean {
  const { name, title, answerGist = '', droppedReason = '' } = ticket;
  return [name, title, answerGist, droppedReason].some(field => occursIn(text, field));
}

/**
 * The Ticket when its summary fields and its body together hold every text of
 * `match` and one of `match_any`. The place shown is the body's first of a text
 * the summary fields lack, since that is what the body was needed for.
 */
function textHit(
  ticket: TicketSummary,
  { match = [], match_any: any = [] }: Filters,
  places: readonly Place[],
): Found[] {
  const inBody = (text: string) => places.some(place => place.text === text);
  const lacking = match.filter(text => !inSummary(ticket, text));
  if (!lacking.every(inBody)) return [];
  if (any.length > 0 && !any.some(text => inSummary(ticket, text))) {
    if (!any.some(inBody)) return [];
    lacking.push(...any);
  }
  return [{ ticket, place: places.find(({ text }) => lacking.includes(text)) }];
}

/**
 * The first {@link SHOWN}, in the order given. Those the summary fields alone
 * satisfy go before the others, and in each group unfinished Tickets before finished.
 */
function firstPlaces(found: readonly Found[]): readonly Found[] {
  const rank = ({ ticket, place }: Found) =>
    (place === undefined ? 0 : 2) + (isUnfinished(ticket) ? 0 : 1);
  const places = new Set(found.toSorted((a, b) => rank(a) - rank(b)).slice(0, SHOWN));
  return found.filter(hit => places.has(hit));
}

/** Every unfinished Ticket and the first `limit` finished ones, in the order given. */
function withoutOldWork(found: readonly Found[], limit: number): readonly Found[] {
  let finished = 0;
  return found.filter(({ ticket }) => isUnfinished(ticket) || (finished += 1) <= limit);
}

/**
 * What a zero does not say by itself: which text is the one missing, and
 * whether one with spaces fails only for them. Counted among `tickets`, which
 * every filter that is not a text has let through.
 */
function nothingFound(
  tickets: readonly TicketSummary[],
  { match = [], match_any: any = [] }: Filters,
  places: ReadonlyMap<TicketSummary, readonly Place[]>,
): string[] {
  const holding = (texts: readonly string[]) =>
    tickets.filter(
      ticket => textHit(ticket, { match: [...texts] }, places.get(ticket) ?? []).length,
    ).length;
  const counts = [...new Set([...match, ...any])].map(
    text =>
      `${quoted(text)} ${String(holding([text]))}` +
      (/\s/.test(text) ? ` (its words apart ${String(holding(wordsOf(text)))})` : ''),
  );
  return [
    `each text alone, under the filters that are not text: ${counts.join(', ')}`,
    'Maps and Specs were not searched.',
  ];
}

/** Tags in use named for a caller that guessed one, before the rest are counted. */
const TAGS_NAMED = 10;

/** A tag none of the Tickets read carries is a guess, so the tags there are follow it. */
function unknownTags(tickets: readonly TicketSummary[], { tags = [] }: Filters): string[] {
  const unknown = tags.filter(tag => !tickets.some(ticket => carries(ticket.tags, tag)));
  if (unknown.length === 0) return [];
  const used = tagsInUse(tickets.map(ticket => ticket.tags));
  const rest = used.length - TAGS_NAMED;
  return [
    `no Ticket read carries ${renderTags(unknown)}; ` +
      (used.length === 0
        ? 'no tag is in use'
        : `tags in use: ${renderTags(used.slice(0, TAGS_NAMED))}` +
          (rest > 0 ? ` and ${String(rest)} more` : '')),
  ];
}

function opening(count: number, effort: Effort | undefined, filters: Filters): string {
  const { status, kind, triage, tags, match, match_any: any } = filters;
  return [
    `${String(count)} ${count === 1 ? 'Ticket' : 'Tickets'}`,
    effort === undefined ? undefined : `effort=${onOneLine(effort.slug)}`,
    status === undefined ? undefined : `status=${status.join(',')}`,
    kind === undefined ? undefined : `kind=${kind}`,
    triage === undefined ? undefined : `triage=${triage}`,
    tags === undefined ? undefined : `tags=${renderTags(tags)}`,
    match === undefined ? undefined : `match=${match.map(quoted).join(',')}`,
    any === undefined ? undefined : `match_any=${any.map(quoted).join(',')}`,
  ]
    .filter(part => part !== undefined)
    .join('  ');
}

/** Lines under one heading per Effort. The Tickets come Effort by Effort already. */
function grouped(found: readonly Found[], linesOf: (hit: Found) => readonly string[]): string[] {
  return found.flatMap((hit, index) => {
    const { effort } = hit.ticket;
    const heading = effort === found[index - 1]?.ticket.effort ? [] : [`${onOneLine(effort)}:`];
    return [...heading, ...linesOf(hit)];
  });
}

/** Indented, so that no excerpt can be read as a Ticket's line. */
function excerptLine({ place }: Found): string[] {
  if (place === undefined) return [];
  const section = place.section ? `## ${onOneLine(place.section)}: ` : '';
  return [`  ${section}${onOneLine(place.excerpt)}`];
}

function leftOut(left: readonly Found[], effort: Effort | undefined, filters: Filters): string {
  const unfinished = left.filter(({ ticket }) => isUnfinished(ticket)).length;
  const narrower = [
    effort === undefined ? 'effort' : undefined,
    ...(['status', 'kind', 'triage'] as const).filter(name => filters[name] === undefined),
    'tags',
    'match',
  ].filter(name => name !== undefined);
  return (
    `and ${String(left.length)} more, ${unfinished === 0 ? 'none' : String(unfinished)} unfinished` +
    `; narrow with ${narrower.join(', ')}`
  );
}

/** What no filter could see: a file that is a Ticket to its author may be the one looked for. */
function unseenFiles(efforts: readonly Effort[]): string[] {
  const sum = (count: (effort: Effort) => number) =>
    efforts.reduce((total, effort) => total + count(effort), 0);
  const counts = [
    [sum(({ diagnostics }) => filesWith(diagnostics, 'excluded')), 'excluded'],
    [sum(({ diagnostics }) => filesWith(diagnostics, 'suggestion')), 'unmarked'],
    [sum(unreadIn), 'unread'],
  ] as const;
  const seen = counts.filter(([count]) => count > 0).map(([count, as]) => `${String(count)} ${as}`);
  return seen.length === 0
    ? []
    : [`files no filter saw: ${seen.join(', ')}; check_tracker says more`];
}
