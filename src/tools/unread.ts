import type { Effort } from '../domain.ts';

type Counted = Pick<Effort, 'ticketCount' | 'diagnostics' | 'unread'>;

/**
 * The unread files worth saying something about. Beside a Ticket they are a
 * README or notes; with no Ticket they may be the whole tracker, and the empty
 * answer would hide it.
 */
export function unreadIn(effort: Pick<Effort, 'ticketCount' | 'unread'>): number {
  return effort.ticketCount === 0 ? effort.unread : 0;
}

/**
 * One line for all the Efforts given, or none. `whom` says which Efforts the
 * advice is for. A Diagnostic about the marker is on a file that lacks the line
 * too and is reported there, so beside one these are the other files.
 */
export function unreadLine(efforts: readonly Counted[], whom: string): string[] {
  const total = efforts.reduce((sum, effort) => sum + unreadIn(effort), 0);
  if (total === 0) return [];
  const others = efforts.some(effort => effort.diagnostics.some(({ key }) => key === 'frontier'));
  return [
    `unread (${String(total)}): ${others ? 'other ' : ''}.md files in issues/ without the line frontier: ticket, ` +
      `which FrontierMCP does not read; ${whom}, read them yourself`,
  ];
}
