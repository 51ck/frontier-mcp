/**
 * Stored text on one line of a result. A hand edit can put a line break or any
 * other control character in a value, and shown raw it would start a line the
 * server never wrote. Beside `names.ts` rather than in the tool layer, because
 * the failures raised below the seam show the same text.
 */

const SPLITS_A_LINE = /[\p{Cc}\u2028\u2029]/u;

/**
 * Text as a JSON string with no control character or line separator left raw.
 * `JSON.stringify` escapes only C0, hence the second pass.
 */
export function quoted(text: string): string {
  return JSON.stringify(text).replace(
    /[\p{Cc}\u2028\u2029]/gu,
    char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * What a caller passes back or looks up — a name, an Edge, a slug, a holder, a
 * key, a path — as it stands unless it holds a control character or a line or
 * paragraph separator, then {@link quoted}, so its exact text survives.
 */
export function onOneLine(text: string): string {
  return SPLITS_A_LINE.test(text) ? quoted(text) : text;
}

/** Every whitespace run, line breaks included, as one space. */
export function flat(prose: string): string {
  return prose.replace(/\s+/g, ' ').trim();
}

/**
 * {@link onOneLine} for a place that collapses whitespace: only the text shown
 * as it stands is folded, never the inside of a quoted one, which would then
 * stand for some other text.
 */
export function onOneLineOrFlat(text: string): string {
  return SPLITS_A_LINE.test(text) ? quoted(text) : flat(text);
}

/**
 * What is only read — a title, a gist, a reason, a time — as it
 * stands under the same test as {@link onOneLine}, else folded by {@link flat},
 * which reads better than escapes. A control character that is not whitespace
 * survives the fold, and then the text is quoted after all.
 */
export function proseOnOneLine(prose: string): string {
  return SPLITS_A_LINE.test(prose) ? onOneLine(flat(prose)) : prose;
}

/**
 * A filesystem error names its paths raw in its message, and a path is stored
 * text too. Every other error is the server's own and already on one line.
 */
export function withPathsOnOneLine(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  const { path, dest } = error as NodeJS.ErrnoException & { readonly dest?: string };
  let { message } = error;
  for (const named of [path, dest]) {
    if (typeof named === 'string') {
      message = message.replaceAll(`'${named}'`, () => `'${onOneLine(named)}'`);
    }
  }
  return message === error.message ? error : new Error(message, { cause: error });
}
