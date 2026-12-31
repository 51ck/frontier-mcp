/** What a Markdown renderer shows of a body, as far as `edit_text` must leave it alone. */
export interface Rendered {
  /** The text from the first `## Answer` or `## Comments` heading on. */
  readonly protectedText: string;
  /** Every list item shown with a checkbox above it; a ticked one with its paragraph. */
  readonly items: ReadonlyArray<{ readonly ticked: boolean; readonly paragraph: string }>;
}

/**
 * CommonMark's reading of the lines the generated tests write, by the state a
 * renderer keeps, and on purpose not by anything the server uses: a line ends
 * at a lone carriage return too, a list item holds the lines indented to its
 * text, and a paragraph runs on into any line that starts nothing else. No
 * nested quotes, underlined headings, HTML or checkboxes broken over two lines.
 */
export function rendered(body: string): Rendered {
  const items: Array<{ ticked: boolean; paragraph: string }> = [];
  /** The columns where the text of each open list item starts. */
  let columns: number[] = [];
  let fence: { run: string; column: number } | undefined;
  /** The open paragraph; `item` when it is that of an item with a checkbox. */
  let paragraph: { item?: { ticked: boolean; paragraph: string } } | undefined;

  for (const match of body.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g)) {
    let [, line = ''] = match;
    if (line.trim() === '') {
      paragraph = undefined;
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const held = columns.filter(column => column <= indent);
    if (fence !== undefined) {
      if (indent >= fence.column) {
        const close = /^(`+|~+)[ \t]*$/.exec(line.trimStart());
        if (indent - fence.column <= 3 && close?.[1]?.startsWith(fence.run) === true) {
          fence = undefined;
        }
        continue;
      }
      fence = undefined;
    }

    let starts = false;
    let column = held.at(-1) ?? 0;
    for (;;) {
      const text = line.trimStart();
      // Indented by four columns it is code, or runs on in the open paragraph.
      if (line.length - text.length - column > 3) break;
      const inParagraph = !starts && paragraph !== undefined && held.length === columns.length;
      const opened = /^(`{3,}(?=[^`]*$)|~{3,})/.exec(text)?.[1];
      const heading = /^(#{1,6})(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/.exec(text);
      const bullet = /^([-*+]|(\d+)[.)])(?: +(?=\S)|\s*$)/.exec(text);
      if (opened !== undefined || heading !== null || text.startsWith('>')) {
        starts = true;
        paragraph = undefined;
        columns = held;
        if (opened !== undefined) fence = { run: opened, column };
        const name = heading?.[1] === '##' ? (heading[2] ?? '').trim().toLowerCase() : '';
        if (held.length === 0 && (name === 'answer' || name === 'comments')) {
          return { protectedText: body.slice(match.index), items };
        }
        line = '';
        break;
      }
      const empty = bullet?.[0] === text;
      if (bullet === null) break;
      // In the middle of a paragraph only a list with text starts, and one from 1.
      if (inParagraph && (empty || ![undefined, '1'].includes(bullet[2]))) break;

      starts = true;
      paragraph = undefined;
      column =
        line.length - text.length + (empty ? (bullet[1]?.length ?? 0) + 1 : bullet[0].length);
      held.push(column);
      columns = held;
      if (empty) {
        line = '';
        break;
      }
      line = ' '.repeat(column) + text.slice(bullet[0].length);
      const box = /^\[([ xX])\][ \t]+\S/.exec(line.trimStart());
      if (box !== null) {
        const item = { ticked: box[1] !== ' ', paragraph: '' };
        items.push(item);
        paragraph = { item };
        break;
      }
    }
    if (line === '') continue;
    // A line left of an item still runs on in its paragraph; else it ends the item.
    if (paragraph === undefined) {
      columns = held;
      paragraph = {};
    }
    if (paragraph.item?.ticked === true) paragraph.item.paragraph += `${line.trim()}\n`;
  }
  return { protectedText: '', items };
}
