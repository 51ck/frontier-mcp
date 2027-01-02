/**
 * What "a text occurs in a Ticket" means: a literal, case-insensitive
 * substring, every whitespace run counted as one space on both sides. Beside
 * `names.ts` rather than in the tool layer, so that a storage driver searching
 * its own prose asks the same question.
 */

/** Text as two of them are compared. Each character folds by itself, whatever stands beside it. */
function comparable(text: string): string {
  // Only sigma lower-cases by its place in a word, so `ΟΔΟΣ` would miss `οδοσ`.
  return text.replace(/\s+/g, ' ').replace(/[Σς]/g, 'σ').toLowerCase();
}

/** Asks whether a text holds `wanted`, which is folded once for all of them. */
export function finder(wanted: string): (text: string) => boolean {
  const key = comparable(wanted);
  return text => comparable(text).includes(key);
}
