import type { Effort } from '../domain.ts';

type Counted = Pick<Effort, 'ticketCount' | 'unread'>;

/**
 * The unread files worth saying something about. Beside a Ticket they are a
 * README or notes; with no Ticket they may be the whole tracker, and the empty
 * answer would hide it.
 */
export function unreadIn(effort: Counted): number {
  return effort.ticketCount === 0 ? effort.unread : 0;
}

/** One line for all the Efforts given, or none. `whom` says which Efforts the advice is for. */
export function unreadLine(efforts: readonly Counted[], whom: string): string[] {
  const total = efforts.reduce((sum, effort) => sum + unreadIn(effort), 0);
  return total === 0
    ? []
    : [
        `unread (${String(total)}): .md files in issues/ without the line frontier: ticket, ` +
          `which FrontierMCP does not read; ${whom}, read them yourself`,
      ];
}
