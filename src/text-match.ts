/**
 * What "a text occurs in a Ticket" means: a literal, case-insensitive
 * substring, every whitespace run counted as one space on both sides. Beside
 * `names.ts` rather than in the tool layer, so that a storage driver searching
 * its bodies asks the same question and shows the same excerpt.
 */

import { onOneLine } from './one-line.ts';
import { openingOf, sectionsOf } from './sections.ts';

/** Every whitespace run as one space. A run that is one already is passed over, which most are. */
function spaced(text: string): string {
  return text.replace(/[^\S ]\s*| \s+/g, ' ');
}

/** Case ignored, each character by itself: only sigma lower-cases by its place in a word. */
function folded(text: string): string {
  return text.toLowerCase().replaceAll('ς', 'σ');
}

/** Text as two of them are compared. */
function comparable(text: string): string {
  return folded(spaced(text));
}

export function occursIn(wanted: string, text: string): boolean {
  return comparable(text).includes(comparable(wanted));
}

/** Where a body first holds one of the texts looked for. */
export interface Place {
  /** The text, as it was asked for. */
  readonly text: string;
  /** The `##` section it stands in, by its heading. Undefined above the first one. */
  readonly section: string | undefined;
  /** What stands around it in that section: one line, at most {@link EXCERPT_LIMIT} characters. */
  readonly excerpt: string;
}

/**
 * The first place of each text a body holds, in the order of the places. The
 * body is searched section by section, each with its heading line, so no text
 * is found across the edge of one.
 */
export function placesIn(body: string, texts: readonly string[]): readonly Place[] {
  const whole = comparable(body);
  let wanted = texts
    .map(text => ({ text, key: comparable(text) }))
    .filter(({ key }) => whole.includes(key));
  if (wanted.length === 0) return [];

  const places: Place[] = [];
  for (const { heading, text } of [
    { heading: undefined, text: openingOf(body) },
    ...sectionsOf(body),
  ]) {
    const shown = spaced(text);
    const compared = folded(shown);
    const here = wanted
      .map(({ text: asked, key }) => ({ asked, at: compared.indexOf(key), length: key.length }))
      .filter(({ at }) => at !== -1)
      .toSorted((a, b) => a.at - b.at);
    // The heading is named beside the excerpt, so it is not repeated in one from below it.
    const below = heading === undefined ? 0 : spaced(text.split('\n', 1)[0] ?? '').trimEnd().length;
    for (const { asked, at, length } of here) {
      const from = positionIn(shown, compared, at);
      const to = positionIn(shown, compared, at + length);
      const cut = from > below ? below : 0;
      const excerpt = excerptOf(shown.slice(cut), from - cut, to - cut);
      places.push({ text: asked, section: heading, excerpt });
    }
    wanted = wanted.filter(({ text: asked }) => !here.some(found => found.asked === asked));
    if (wanted.length === 0) break;
  }
  return places;
}

/**
 * Where in `shown` the character stands that gave `compared` its `at`. Folding
 * can lengthen a character (`İ`) and shortens none, so equal lengths mean
 * equal positions.
 */
function positionIn(shown: string, compared: string, at: number): number {
  if (shown.length === compared.length) return at;
  let passed = 0;
  let position = 0;
  for (const character of shown) {
    passed += folded(character).length;
    if (passed > at) break;
    position += character.length;
  }
  return position;
}

/** Every mark for cut text and every escape of a control character included. */
export const EXCERPT_LIMIT = 160;
const CUT = '…';

/**
 * The words of `text` around what stands from `from` to `to`, as many as fit.
 * Only a word that does not fit by itself is cut inside.
 */
function excerptOf(text: string, from: number, to: number): string {
  const last = text.trimEnd().length;
  const show = (start: number, end: number) =>
    onOneLine(
      `${text.slice(0, start).trim() === '' ? '' : CUT}${text.slice(start, end)}${end < last ? CUT : ''}`,
    );
  const fits = (start: number, end: number) => show(start, end).length <= EXCERPT_LIMIT;
  const wordEnd = (at: number) => {
    const space = text.indexOf(' ', at);
    return space === -1 ? last : space;
  };

  // A text may open or close with a space, which belongs to no word.
  let middle = from;
  while (text[middle] === ' ') middle += 1;
  const word = { start: text.lastIndexOf(' ', middle) + 1, end: wordEnd(middle) };

  const byWord = fits(word.start, word.end);
  const before = byWord
    ? (at: number) => (at < 2 ? undefined : text.lastIndexOf(' ', at - 2) + 1)
    : (at: number) => (at <= word.start ? undefined : at - (isPair(text, at - 2) ? 2 : 1));
  const after = byWord
    ? (at: number) => (at >= last ? undefined : wordEnd(at + 1))
    : (at: number) => (at >= word.end ? undefined : at + (isPair(text, at) ? 2 : 1));

  let start = byWord ? word.start : middle;
  let end = byWord ? word.end : (after(middle) ?? middle);
  // What was looked for first, then as much on either side as there is room for.
  for (let next = after(end); end < to && next !== undefined && fits(start, next);) {
    end = next;
    next = after(end);
  }
  for (let grew = true; grew;) {
    grew = false;
    const left = before(start);
    if (left !== undefined && fits(left, end)) {
      start = left;
      grew = true;
    }
    const right = after(end);
    if (right !== undefined && fits(start, right)) {
      end = right;
      grew = true;
    }
  }
  return show(start, end);
}

/** Whether the character at `at` is one of two code units, which no cut may part. */
function isPair(text: string, at: number): boolean {
  return (text.codePointAt(at) ?? 0) > 0xffff;
}
