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

/**
 * {@link fencedLines}, and whether the fences pair up. They do not when one is
 * still open at the end, or when a line that opens a fence of the same kind
 * stands inside another, whose own close is then the one missing.
 */
function scanFences(lines: readonly string[]): { fenced: boolean[]; paired: boolean } {
  let open: { readonly char: string; readonly length: number } | undefined;
  let paired = true;
  const fenced = lines.map(line => {
    const opening = openingRun(line);
    if (open === undefined) {
      if (opening === undefined) return false;
      open = { char: opening.charAt(0), length: opening.length };
      return true;
    }
    const outruns = (run: string | undefined, { char, length }: NonNullable<typeof open>) =>
      run !== undefined && run.startsWith(char) && run.length >= length;
    if (outruns(FENCE_CLOSE.exec(line)?.[1], open)) open = undefined;
    else if (outruns(opening, open)) paired = false;
    return true;
  });
  return { fenced, paired: paired && open === undefined };
}

function openingRun(line: string): string | undefined {
  const match = FENCE_OPEN.exec(line);
  const run = match?.[1];
  return run?.startsWith('`') === true && (match?.[2] ?? '').includes('`') ? undefined : run;
}

/** For each line, whether it opens a `##` section; a `##` line inside a code fence does not. */
export function sectionStarts(lines: readonly string[]): boolean[] {
  const fenced = fencedLines(lines);
  return lines.map((line, index) => fenced[index] !== true && HEADING.test(line));
}

/**
 * The `##` lines a write takes for the headings of the Answer and the comment
 * log: {@link sectionStarts}, unless the body's fences do not pair up. A fence
 * left open hides every heading below it, the comment log's included, so then
 * each `##` line counts, wherever it stands.
 */
export function sectionStartsForWrite(lines: readonly string[]): boolean[] {
  return fencesPair(lines) ? sectionStarts(lines) : lines.map(line => HEADING.test(line));
}

export function fencesPair(lines: readonly string[]): boolean {
  return scanFences(lines).paired;
}

export interface BodySection {
  /** The heading as written, less its `##`, any closing `#` run and surrounding whitespace. */
  readonly heading: string;
  /** The heading line through the section's last non-blank line. */
  readonly text: string;
}

/** Every `##` section of a body, in file order. Text above the first heading is in none. */
export function sectionsOf(body: string): readonly BodySection[] {
  const lines = body.split('\n');
  const starts = sectionStarts(lines);
  const sections: BodySection[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (starts[index] !== true) continue;
    let end = index + 1;
    while (end < lines.length && starts[end] !== true) end += 1;
    sections.push({
      heading: headingOf(lines[index] ?? ''),
      text: lines.slice(index, end).join('\n').trimEnd(),
    });
  }
  return sections;
}

/** CommonMark's heading text: a closing `#` run counts only after whitespace, so `C#` keeps its `#`. */
function headingOf(line: string): string {
  return line
    .slice(2)
    .trim()
    .replace(/(?:^|[ \t]+)#+$/, '')
    .trim();
}
