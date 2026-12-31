import { sectionName } from '../../sections.ts';

/**
 * The part of a Ticket's body that every reader takes for the same thing: the
 * server's writes, its section read, and a Markdown renderer. `edit_text`
 * changes prose there and nowhere else, so where readers could disagree this
 * reading stops, or counts what any of them would count. It is no Markdown
 * parser and errs on one side: it may stop early, never late.
 */

/** Why the reading went no further. */
export type StopReason = 'end' | 'heading' | 'fence' | 'html' | 'return';

export interface Stop {
  readonly why: StopReason;
  /** Where the text no edit may reach starts. */
  readonly at: number;
  /** The line that ended the reading; at or below {@link at}. */
  readonly cause: number;
  readonly line: string;
}

export interface Checkbox {
  /** Offset of the character between the brackets. */
  readonly at: number;
  readonly ticked: boolean;
  /** Everything that decides whether, and to which reader, this is a checkbox. */
  readonly shape: string;
  /** A ticked one's lines, to the end of its paragraph or the next ticked one in it. */
  readonly wording: string;
}

export interface Reading {
  readonly stop: Stop;
  readonly boxes: readonly Checkbox[];
}

/** Numbers for the lists a checkbox can stand in, shared by the readings to be compared. */
export type Contexts = Map<string, number>;

/** A checkbox to the server's writes. `.` stops at a `\r`, which a line of a body edited as it stands may end in. */
export const CHECKBOX = /^(\s*[-*]\s*\[)( |x|X)(\]\s*)(.*\r*)$/;

const PREFIX = String.raw`(?:\s|>|(?:[-*+]|\d{1,9}[.)])(?=\s|\[|$)|\[\^[^\]]+\]:)*`;
/**
 * Brackets opening a line, below any list markers, quotes and footnotes: more than any one reader
 * counts. A line break may stand between them.
 */
const BOX = new RegExp(String.raw`^(${PREFIX})\[(?:[\sxX]\]|$)`);
const LEAD = new RegExp(`^${PREFIX}`);
const FENCE = new RegExp(`^(${PREFIX})(\`{3,}|~{3,})(.*)$`);
const FENCE_CLOSE = /^(\s*)(`{3,}|~{3,})\s*$/;
const BLANK = /^[ \t]*$/;
/** A marker at the edge, where a list item begins whatever stands above it. */
const PLAIN_MARKER = /^(?:[-*+]|1[.)])[ \t]*$/;
/** A list item below spaces alone, the one form whose depth is a count of characters. */
const ITEM = /^( *)([-*+]|\d{1,9}[.)])( +)(?=\S)/;
const ITEM_AT_EDGE = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const TITLE = /^#{1,6}(?:[ \t]|$)/;
/** A link definition or a comment of one line, either of which can end a paragraph. */
const NO_TEXT = new RegExp(String.raw`^${PREFIX}(?:\[[^\]]*\]:|<!--)`);
const RULE = new RegExp(String.raw`^${PREFIX}(?:#{1,6}(?:[ \t]|$)|([-_*=])(?:[ \t]*\1)*[ \t]*$)`);
const BREAK = /^\s*([-_*])(?:[ \t]*\1){2,}[ \t]*$/;
/** What makes a heading or a table of the lines above it, and so no checkbox of one there. */
const UNDERLINE = /^[ \t>|:=-]*[|:=-][ \t>|:=-]*$/;
const PROTECTED = new Set(['answer', 'comments']);

/** Elements that open an HTML block in Markdown, by its specification. */
const BLOCK_ELEMENTS =
  'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|' +
  'dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|' +
  'hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|' +
  'script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|title|tr|track|ul';
const HTML_BLOCK = new RegExp(
  `^${PREFIX}<(?:\\?|![a-z[]|!--(?!.*-->)|/?(?:${BLOCK_ELEMENTS})(?:\\s|/?>|$)|` +
    String.raw`/?[a-z][a-z0-9-]*(?:\s[^<>]*)?/?>\s*$)`,
  'i',
);
/** Elements that take in what follows them wherever on a line they stand. */
const HTML_SWALLOWS =
  /<\/?(?:details|dialog|iframe|noscript|pre|script|select|style|svg|template|textarea|title|xmp)(?=[\s/>]|$)/i;
const CODE_SPAN = /(?<!`)(`+)(?!`)(?:.*?[^`])\1(?!`)/g;

interface Line {
  readonly start: number;
  /** Without the line ending. */
  readonly text: string;
}

const PROSE = 'falsefalsefalse';

export function readProse(body: string, contexts: Contexts): Reading {
  const lines = linesOf(body);
  const boxes: Array<{ -readonly [K in keyof Checkbox]: Checkbox[K] }> = [];
  const items = new OpenItems();
  // The last line at the edge below a blank one: no list or quote reaches over
  // it, so what stands above it cannot change how the lines below are read.
  let block = 0;
  let context = 0;
  /** Whether no paragraph can run on into this line. */
  let fresh = true;
  /** Checkboxes whose paragraph is still open, with the start of their line. */
  let open: Array<{ readonly box: (typeof boxes)[number]; readonly start: number }> = [];
  /** Whether the last line that is not blank may be indented code, below which some parsers miss a list. */
  let belowCode = false;
  /** The lines above down from the last blank one, exactly. */
  let above = 0;
  const after = (which: number, entry: string) => {
    const key = `${String(which)} ${entry}`;
    const number = contexts.get(key) ?? contexts.size + 1;
    contexts.set(key, number);
    return number;
  };
  const endParagraph = (at: number) => {
    let end = at;
    for (const { box, start } of open.toReversed()) {
      if (!box.ticked) continue;
      box.wording = body.slice(start, end);
      end = start;
    }
    open = [];
  };
  const stop = (why: StopReason, cause: number, from = block): Reading => {
    const at = lines[from]?.start ?? body.length;
    const { start = body.length, text = '' } = lines[cause] ?? {};
    endParagraph(start);
    return { stop: { why, at, cause: start, line: text }, boxes: boxes.filter(box => box.at < at) };
  };

  for (let index = 0; index < lines.length; index += 1) {
    const { start, text } = lines[index] as Line;
    if (BLANK.test(text)) {
      endParagraph(start);
      fresh = true;
      above = 0;
      continue;
    }
    const below = index === 0 || BLANK.test(lines[index - 1]?.text ?? '');
    if (below && /^\S/.test(text)) {
      block = index;
      context = 0;
      items.clear();
    }

    if (text.includes('\r')) return stop('return', index);
    const name = sectionName(text.replace(/^ {1,3}(?=##)/, ''));
    if (name !== undefined && PROTECTED.has(name.toLowerCase())) {
      return stop('heading', index, text.startsWith(' ') ? block : index);
    }
    if (
      PROTECTED.has(text.trim().toLowerCase()) &&
      /^ {0,3}-+[ \t]*$/.test(lines[index + 1]?.text ?? '')
    ) {
      return stop('heading', index);
    }
    if (HTML_BLOCK.test(text) || HTML_SWALLOWS.test(text.replace(CODE_SPAN, ''))) {
      return stop('html', index);
    }

    const [lead = ''] = LEAD.exec(text) ?? [];
    const fence = FENCE.exec(text);
    if (
      fence !== null &&
      !(fence[2]?.startsWith('`') === true && fence[3]?.includes('`') === true)
    ) {
      const close = items.holds(fence[1] ?? '')
        ? closeOfFence(lines, index, fence[1] ?? '', fence[2] ?? '')
        : undefined;
      if (close === undefined) return stop('fence', index);
      endParagraph(start);
      context = after(context, `${lead}\``);
      items.leave(text);
      fresh = true;
      index = close;
      continue;
    }

    const linesUp = items.lineUp(lead);
    const certain = items.take(text, fresh);
    if (certain || ITEM_AT_EDGE.test(text) || TITLE.test(text)) endParagraph(start);

    const prefix = BOX.exec(text)?.[1];
    if (prefix !== undefined) {
      const at = start + prefix.length + 1;
      const rest = text.slice(prefix.length + 3);
      const ticked = /[xX]/.test(body[at] ?? '');
      const shape: Array<string | boolean> = [
        prefix,
        ticked ? '' : (body[at] ?? ''),
        CHECKBOX.test(text),
        /^\s?/.exec(rest)?.[0] ?? '',
      ];
      // Markdown counts one only where text follows, if need be on the next line.
      if (rest.trim() === '') shape.push(lines[index + 1]?.text ?? '');
      if (!PLAIN_MARKER.test(prefix)) shape.push(String(context), fresh, belowCode);
      if (!certain) shape.push(String(above));
      const box = {
        at,
        ticked,
        shape: JSON.stringify(shape),
        wording: '',
      };
      boxes.push(box);
      open.push({ box, start });
    }

    const kind = `${String(fresh)}${String(RULE.test(text))}${String(NO_TEXT.test(text))}`;
    if (kind !== PROSE || !linesUp) context = after(context, kind + lead);
    above = after(above, text);
    const [first] = open;
    if (prefix === undefined && first !== undefined && UNDERLINE.test(text)) {
      first.box.shape += String(above);
    }
    fresh = TITLE.test(text);
    belowCode = /^(?: {4}| *\t)/.test(text);
  }
  return stop('end', lines.length, lines.length);
}

/** The list items a line can stand in, by the columns of their marker and their text. */
class OpenItems {
  #items: Array<{ readonly marker: number; readonly text: number }> = [];

  clear(): void {
    this.#items = [];
  }

  /** Forgets the items whose text a line starts left of: it may have ended them, and to doubt one is safe. */
  leave(line: string): void {
    const column = / */.exec(line)?.[0].length ?? 0;
    this.#items = this.#items.filter(item => item.text <= column);
  }

  /** Whether text so far to the right is less than four columns into its item, so no code block. */
  holds({ length }: string): boolean {
    return length - this.#textBefore(length) <= 3;
  }

  /** Whether a line opening so goes on in the innermost item, neither short of its text nor past it. */
  lineUp(lead: string): boolean {
    return lead === ' '.repeat(this.#items.at(-1)?.text ?? 0);
  }

  #textBefore(column: number): number {
    return this.#items.findLast(item => item.text <= column)?.text ?? 0;
  }

  /** Whether every reader starts a list item at this line; if so, it is open from here on. */
  take(line: string, fresh: boolean): boolean {
    const [, indent = '', bullet = '', gap = ''] = ITEM.exec(line) ?? [];
    if (bullet === '' || BREAK.test(line)) {
      this.leave(line);
      return false;
    }
    const marker = indent.length;
    const sibling = this.#items.some(item => item.marker === marker);
    // A number other than 1 starts no list in the middle of a paragraph.
    const interrupts = fresh || /^(?:[-*+]|1[.)])$/.test(bullet);
    if (!sibling && !(this.holds(indent) && interrupts)) return false;
    this.#items = this.#items.filter(item => item.marker < marker && item.text <= marker);
    this.#items.push({
      marker,
      text: marker + bullet.length + (gap.length > 4 ? 1 : gap.length),
    });
    return true;
  }
}

/**
 * The line closing a fence, when every reader closes it there: opened and
 * closed at one indentation of spaces, with no line between that is indented
 * less, which would end the list the fence may stand in.
 */
function closeOfFence(
  lines: readonly Line[],
  open: number,
  indent: string,
  run: string,
): number | undefined {
  if (!/^ *$/.test(indent)) return undefined;
  for (let index = open + 1; index < lines.length; index += 1) {
    const text = lines[index]?.text ?? '';
    if (text.includes('\r')) return undefined;
    const close = FENCE_CLOSE.exec(text);
    if (close?.[2]?.startsWith(run) === true) return close[1] === indent ? index : undefined;
    if (!BLANK.test(text) && !text.startsWith(indent)) return undefined;
  }
  return undefined;
}

function linesOf(body: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start < body.length) {
    const newline = body.indexOf('\n', start);
    const end = newline === -1 ? body.length : newline;
    const text = body.slice(start, end);
    lines.push({ start, text: newline !== -1 && text.endsWith('\r') ? text.slice(0, -1) : text });
    start = end + 1;
  }
  return lines;
}
