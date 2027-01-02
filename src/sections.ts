/**
 * How a Ticket body divides into `##` sections. One rule, shared by the writer
 * that places criteria and the reader that returns sections by heading, so a
 * section a read names is the section a write finds.
 */

const FENCE_OPEN = /^\s*(`{3,}|~{3,})(.*)/;
const FENCE_CLOSE = /^\s*(`{3,}|~{3,})\s*$/;
const HEADING = /^##[ \t]/;

/**
 * For each line, whether it belongs to a fenced code block, its fence lines
 * included — where a `##` or a `- [ ]` is illustration. A fence closes only on
 * a run of its own character at least as long with nothing after it, and a
 * backtick run whose info string holds a backtick opens none, so a prose line
 * quoting ```code``` stays prose.
 */
export function fencedLines(lines: readonly string[]): boolean[] {
  return scanFences(lines).fenced;
}

/** {@link fencedLines}, and the line opening a fence that never closes, if one does. */
function scanFences(lines: readonly string[]): { fenced: boolean[]; unclosed: number | undefined } {
  let open: { readonly char: string; readonly length: number; readonly at: number } | undefined;
  const fenced = lines.map((line, at) => {
    if (open === undefined) {
      const match = FENCE_OPEN.exec(line);
      const run = match?.[1];
      if (run === undefined || (run.startsWith('`') && (match?.[2] ?? '').includes('`'))) {
        return false;
      }
      open = { char: run.charAt(0), length: run.length, at };
      return true;
    }
    const close = FENCE_CLOSE.exec(line)?.[1];
    if (close !== undefined && close.startsWith(open.char) && close.length >= open.length) {
      open = undefined;
    }
    return true;
  });
  return { fenced, unclosed: open?.at };
}

/** For each line, whether it opens a `##` section; a `##` line inside a code fence does not. */
export function sectionStarts(lines: readonly string[]): boolean[] {
  const fenced = fencedLines(lines);
  return lines.map((line, index) => fenced[index] !== true && HEADING.test(line));
}

/**
 * The `##` lines a write takes for the headings of the Answer and the comment
 * log: {@link sectionStarts}, except that a fence never closed hides nothing,
 * or a write would not find the log below it.
 */
export function sectionStartsForWrite(lines: readonly string[]): boolean[] {
  const { fenced, unclosed = lines.length } = scanFences(lines);
  return lines.map((line, at) => (fenced[at] !== true || at >= unclosed) && HEADING.test(line));
}

/**
 * Lines as a Markdown quote, which is what makes stored text inert: a `>` opens
 * each, so none is a heading, a fence or a checkbox to anything that reads the
 * body, whatever stands around it. Taking one `> `, or a lone `>`, off each
 * gives the text back.
 */
export function quoteLines(lines: readonly string[]): string {
  return lines.map(line => (/^\r*$/.test(line) ? `>${line}` : `> ${line}`)).join('\n');
}

export interface BodySection {
  /** The heading as written, less its `##`, any closing `#` run and surrounding whitespace. */
  readonly heading: string;
  /** The heading line through the section's last non-blank line. */
  readonly text: string;
}

/** Every `##` section of a body, in file order. Text above the first heading is in none. */
export function sectionsOf(body: string): readonly BodySection[] {
  return partsOf(body).flatMap(({ heading, text }) =>
    heading === undefined ? [] : [{ heading, text: text.trimEnd() }],
  );
}

/**
 * The whole body in parts: the text above the first `##` heading, which has no
 * heading, then each section. Put together they are the body, blank lines included.
 */
export function partsOf(
  body: string,
): readonly { readonly heading: string | undefined; readonly text: string }[] {
  const lines = body.split(/(?<=\n)/);
  const starts = sectionStarts(lines);
  const heads = lines.flatMap((_, index) => (starts[index] === true ? [index] : []));
  return [
    { heading: undefined, text: lines.slice(0, heads[0]).join('') },
    ...heads.map((head, index) => ({
      heading: headingOf(lines[head] ?? ''),
      text: lines.slice(head, heads[index + 1]).join(''),
    })),
  ];
}

/** CommonMark's heading text: a closing `#` run counts only after whitespace, so `C#` keeps its `#`. */
export function headingOf(line: string): string {
  return line
    .slice(2)
    .trim()
    .replace(/(?:^|[ \t]+)#+$/, '')
    .trim();
}
