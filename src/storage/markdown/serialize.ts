import { isDeepStrictEqual } from 'node:util';

import {
  Document,
  isAlias,
  isMap,
  isNode,
  isPair,
  isScalar,
  isSeq,
  parse,
  parseDocument,
  Scalar,
  visit,
} from 'yaml';

import type { TextEdit, TicketEdit } from '../../domain.ts';
import { proseOnOneLine, quoted } from '../../one-line.ts';
import { fencedLines, quoteLines, sectionStarts, sectionStartsForWrite } from '../../sections.ts';
import {
  AliasedValue,
  ExtraDoesNotReadBack,
  ExtraKeyReserved,
  FenceNotCleanlyEditable,
  TextNotEditable,
} from '../driver.ts';
import {
  DuplicateCriterion,
  KeyNotCleanlyDroppable,
  MultiLineCriterion,
  NoFrontmatterToDrop,
  NoSuchKey,
  SchemaKeyNotDroppable,
} from '../driver.ts';
import {
  fenceBounds,
  readerKey,
  splitFrontmatter,
  withoutLeadingBlankLines,
  withoutOuterBlankLines,
} from './frontmatter.ts';
import {
  CHECKBOX,
  readProse,
  type Checkbox,
  type Contexts,
  type Reading,
  type Stop,
  type StopReason,
} from './prose.ts';
import { FIELD_ORDER, MARKER_KEY, MARKER_VALUE, SCHEMA_KEYS } from './schema.ts';

/** The body sections a write may touch. Everything else is opaque prose. */
const ANSWER_HEADING = '## Answer';
const COMMENTS_HEADING = '## Comments';
const CRITERIA_HEADING = '## Acceptance criteria';
/** Stands above the answer a reopen moved into the comment log. */
const ARCHIVED_ANSWER = 'Previous answer:';
/** Any `##` heading, so replacing the answer stops at the next section. */
const NEXT_SECTION = /^##[ \t]/m;

export interface Defaults {
  readonly id: string | undefined;
  readonly title: string;
  readonly kind: string;
  readonly type: string | undefined;
  readonly status: string;
  readonly triage: string | undefined;
  readonly blockedBy: readonly string[];
  readonly tags: readonly string[];
}

/**
 * Apply an edit to a Ticket file, returning the new contents.
 *
 * Per ADR 0003 the fence is never re-rendered whole: each entry the edit names
 * has its own text replaced, a new one is appended, and a removed one is cut,
 * so every other entry, comment, blank line and line ending stays
 * byte-identical — an `id: +02` stays `+02`, and the Edges naming it still
 * resolve. The result is read back and refused unless every entry reads as it
 * did, or as the edit set it. The body is a string this appends to, replaces one
 * known section of, or replaces a passage of that the caller quotes, and is kept
 * verbatim otherwise.
 */
export function applyEdit(contents: string, edit: TicketEdit, defaults: Defaults): string {
  const split = splitFrontmatter(contents);
  const bounds = fenceBounds(contents);
  // The fence's text with the line ending that closes its last line, so every
  // line — the last included — carries its own ending and nothing is guessed.
  const closeStart =
    bounds === undefined ? 0 : bounds.rawEnd + (contents.startsWith('\r\n', bounds.rawEnd) ? 2 : 1);
  const fenceText =
    split.hasFence && bounds !== undefined
      ? contents.slice(bounds.rawStart, closeStart)
      : undefined;
  const text = withoutKeys(fenceText, edit.dropKeys);
  const raw = text === undefined ? undefined : unended(text);
  const document = existingDocument(raw);

  const writes: Write[] = [];
  const removals: string[] = [];
  const target = document ?? schemaFor(defaults);
  for (const [field, value] of fieldsOf(edit)) {
    refuseIfAliased(target, field);
    if (value === null) removals.push(field);
    else writes.push({ key: field, value, node: probe => probe.createNode(value) });
  }
  if (edit.blockedBy !== undefined) writes.push(listWrite(target, 'blocked_by', edit.blockedBy));
  if (edit.tags !== undefined) {
    if (edit.tags.length === 0) {
      refuseIfAliased(target, 'tags');
      removals.push('tags');
    } else writes.push(listWrite(target, 'tags', edit.tags));
  }
  for (const [key, value] of Object.entries(edit.extra ?? {})) {
    refuseReserved(key);
    refuseIfAliased(target, key);
    writes.push({
      key,
      value,
      node: probe => probe.createNode(value, { aliasDuplicateObjects: false }),
    });
  }

  const bodyEdited =
    edit.addCriteria !== undefined ||
    edit.tick !== undefined ||
    edit.answer !== undefined ||
    edit.comment !== undefined;
  const fenceEol = lineEnding(raw ?? '');
  // First, and on the text as stored, so the call does what this edit and then
  // the others would do as two calls. It alone leaves the body's edges alone.
  let body = withEditedText(split.body, edit.editText, fenceEol);
  // A body written uniformly in CRLF is edited as LF and written back in CRLF,
  // so a tick matches its line and an append keeps every existing ending. A
  // body with no line ending of its own takes the fence's, as `raw` has it:
  // without the ending of the fence's last line. A body mixing both
  // is edited as it stands.
  const crlf = isEditedAsLf(body, fenceEol);
  const eol = crlf ? '\r\n' : fenceEol;
  if (bodyEdited) {
    // The values too, or a CRLF of their own would come back as `\r\r\n`.
    const asEdited = (prose: string | undefined) =>
      crlf ? prose?.replaceAll('\r\n', '\n') : prose;
    body = asEdited(body) ?? '';
    // Only the outer edges are trimmed: whole blank lines at the start, never the
    // first line's indentation, and only newlines at the end — trailing spaces on
    // the last line of a comment are part of what the author wrote. So is a `\r`
    // there: what is cut is the ending this write puts back, or a later edit
    // would take the `\r` for half of it.
    body = withoutLeadingBlankLines(body).replace(trailingEndings(crlf, eol), '');
    // Before the ticks, so a criterion this call adds is one it may tick.
    body = withAddedCriteria(body, edit.addCriteria, crlf);
    body = withTicks(body, edit.tick);
    // The answer goes in before the comment log so the log stays at the bottom,
    // which is where the skills append and where a reader looks for it.
    body = withAnswer(body, asEdited(edit.answer));
    const above = edit.moveAnswerBelow;
    if (above === undefined) body = withComment(body, asEdited(edit.comment));
    else {
      const taken = withoutAnswer(body);
      const moved = taken.answer === '' ? '' : `\n${ARCHIVED_ANSWER}\n\n${taken.answer}`;
      const words = asEdited(edit.comment?.slice(above.length)) ?? '';
      body = withComment(taken.body, (asEdited(above) ?? '') + moved + words);
    }
    if (crlf) body = body.replaceAll('\n', '\r\n');
  }

  let updated: string;
  if (text === undefined || raw === undefined || document === undefined || bounds === undefined) {
    // No fence to keep: every field is one this driver writes, in schema order.
    for (const key of removals) target.delete(key);
    for (const write of writes) target.set(write.key, write.node(target));
    const bom = contents.startsWith('\uFEFF') ? '\uFEFF' : '';
    updated = `${bom}---\n${render(target)}\n---\n\n${withoutLeadingBlankLines(body).replace(/\n+$/, '')}\n`;
  } else {
    const fence =
      writes.length === 0 && removals.length === 0
        ? text
        : spliced(text, document, writes, removals);
    const head =
      contents.slice(0, bounds.rawStart) + fence + contents.slice(closeStart, bounds.bodyStart);
    if (!bodyEdited) updated = head + body;
    else {
      updated = `${head.endsWith('\n') ? head : head + eol}${eol}${body}${eol}`;
    }
  }
  assertExtraReadsBack(updated, edit.extra);
  return updated;
}

interface Write {
  readonly key: string;
  /** What the reader must get back for this key. */
  readonly value: unknown;
  readonly node: (probe: Document) => unknown;
}

/**
 * A list — Edges or tags — replaced whole rather than merged: a caller changing
 * it knows which entries it wants, and a merge would leave no way to remove one.
 * The existing collection style survives: `blocked_by: [T3]` must not come back
 * as a block list just because its Edges changed.
 */
function listWrite(document: Document, key: string, entries: readonly string[]): Write {
  const existing: unknown = document.get(key, true);
  const flow = isSeq(existing) ? existing.flow === true : true;
  refuseIfAliased(document, key);
  return { key, value: [...entries], node: probe => listNode(probe, entries, flow) };
}

function lineEnding(raw: string): string {
  return raw.includes('\r\n') ? '\r\n' : '\n';
}

/** Whether every line ending of a body is CRLF, or, in one with none, the fence's is. */
function isEditedAsLf(body: string, fenceEol: string): boolean {
  return body.includes('\n') ? !/(?<!\r)\n/.test(body) : fenceEol === '\r\n';
}

/**
 * What to cut from the end of a body before it is edited: its trailing blank
 * lines, and from the last line above them only the ending the write puts back.
 * In a body edited as LF any `\r` left is content. In one edited as it stands
 * under an LF fence that ending is `\n`, so a last line closed by `\r\n` is
 * edited still holding its `\r`; under a CRLF fence the whole `\r\n` is cut.
 */
function trailingEndings(editedAsLf: boolean, eol: string): RegExp {
  if (editedAsLf) return /\n+$/;
  return eol === '\n' ? /\n(?:\r?\n)*$/ : /(?:\r?\n)+$/;
}

/** The fence's text as the reader parses it: without the line ending closing its last line. */
function unended(text: string): string {
  return text.replace(/\r?\n$/, '');
}

/** The ending of the line that stops at `at`, or the fence's dominant one when there is none. */
function endingBefore(text: string, at: number): string {
  if (text[at - 1] === '\n') return text[at - 2] === '\r' ? '\r\n' : '\n';
  return dominantEnding(text);
}

function dominantEnding(text: string): string {
  const crlf = text.split('\r\n').length - 1;
  const lf = text.split('\n').length - 1 - crlf;
  return crlf > lf ? '\r\n' : '\n';
}

/** Replace `[start, end)` of the old text with `text`. */
interface Piece {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** The text with each piece applied, and where each piece's text now sits. */
function applyPieces(
  text: string,
  pieces: readonly Piece[],
): { readonly text: string; readonly inserted: ReadonlyArray<readonly [number, number]> } {
  let out = '';
  let from = 0;
  const inserted: Array<readonly [number, number]> = [];
  for (const piece of pieces.toSorted((a, b) => a.start - b.start || a.end - b.end)) {
    out += text.slice(from, piece.start);
    inserted.push([out.length, out.length + piece.text.length]);
    out += piece.text;
    from = piece.end;
  }
  return { text: out + text.slice(from), inserted };
}

/**
 * The fence's text with each write and removal applied to its own entry. An
 * entry is found by the key the reader gives it ({@link readerKey}), so
 * `extra: { "12": … }` replaces a stored `12:` rather than adding a second
 * entry, while `extra: { "null": … }` beside a stored `null:` — which the
 * reader names `""` — adds a quoted `"null":`. A replaced entry keeps its
 * key's spelling, except that an explicit `? key` is rewritten as a plain key,
 * and keeps the line ending of its last line. A new entry goes at the end of
 * the fence, before a closing `...`, in the ending of the line it follows.
 */
function spliced(
  text: string,
  document: Document,
  writes: readonly Write[],
  removals: readonly string[],
): string {
  const regions = entryRegions(text, document);
  const pieces: Piece[] = [];
  const appended: Write[] = [];
  for (const write of writes) {
    const region = regions.get(write.key);
    if (region === undefined) appended.push(write);
    else {
      const eol = endingBefore(text, region.end);
      const kept = explicitKeyComment(text, region);
      pieces.push({
        ...region,
        text: kept + entryText(write.key, region.keyText, write, eol),
      });
    }
  }
  for (const key of removals) {
    const region = regions.get(key);
    if (region !== undefined) pieces.push({ ...region, text: '' });
  }
  if (appended.length > 0) {
    const at = insertionPoint(text);
    const eol = endingBefore(text, at);
    pieces.push({
      start: at,
      end: at,
      text: appended.map(write => entryText(write.key, undefined, write, eol)).join(''),
    });
  }

  const expected = { ...plainValue(unended(text)) };
  for (const key of removals) delete expected[key];
  for (const write of writes) expected[write.key] = write.value;

  const named = [...writes.map(write => write.key), ...removals];
  const candidate = finished(text, document, pieces, expected, new Set(named));
  if (candidate !== undefined) return candidate;
  const extraKeys = new Set(writes.filter(write => !SCHEMA_KEYS.has(write.key)).map(w => w.key));
  const wrong = mismatched(unended(applyPieces(text, pieces).text), expected);
  const extraWrong = wrong.find(key => extraKeys.has(key));
  if (extraWrong !== undefined) throw new ExtraDoesNotReadBack(extraWrong);
  throw new FenceNotCleanlyEditable(wrong.length > 0 ? wrong : named);
}

/**
 * The edited text, when it reads as `expected` and keeps every untouched byte.
 * A piece ending the fence whose text is a kept-chomped block scalar needs one
 * more line ending, or its last newline would be read as the delimiter's; that
 * line ending is part of the piece written, so it is tried second.
 */
function finished(
  text: string,
  document: Document,
  pieces: readonly Piece[],
  expected: PlainMap,
  touched: ReadonlySet<string>,
): string | undefined {
  const variants = [pieces];
  const last = pieces.find(piece => piece.end === text.length && piece.text !== '');
  if (last !== undefined) {
    const eol = last.text.endsWith('\r\n') ? '\r\n' : '\n';
    variants.push(
      pieces.map(piece => (piece === last ? { ...piece, text: piece.text + eol } : piece)),
    );
  }
  for (const variant of variants) {
    const applied = applyPieces(text, variant);
    if (!readsAs(unended(applied.text), expected)) continue;
    if (keepsUntouched(text, document, touched, variant, applied)) return applied.text;
  }
  return undefined;
}

/**
 * Where a new entry goes: before a `...` document-end line closing the fence
 * (with only blank and comment lines after it), else at the end.
 */
function insertionPoint(text: string): number {
  let end = text.length;
  while (end > 0) {
    const start = text.lastIndexOf('\n', end - 2) + 1;
    const line = text.slice(start, end).replace(/\r?\n$/, '');
    if (/^\.\.\.(?:[ \t]|$)/.test(line)) return start;
    if (!/^[ \t]*(?:#.*)?$/.test(line)) return text.length;
    end = start;
  }
  return text.length;
}

/**
 * The untouched-bytes guard, exact: no line ending is normalized and no scalar
 * style is excused. Every byte outside the pieces written is the same byte in
 * the same order before and after; and the reader, parsing the result, finds
 * every untouched entry as the very same text, in the same order — so no
 * written text was absorbed into a neighbour, nor a neighbour into it.
 */
function keepsUntouched(
  before: string,
  beforeDocument: Document,
  touched: ReadonlySet<string>,
  pieces: readonly Piece[],
  applied: { readonly text: string; readonly inserted: ReadonlyArray<readonly [number, number]> },
): boolean {
  const cutBefore = pieces.map(piece => [piece.start, piece.end] as const);
  if (outside(before, cutBefore) !== outside(applied.text, applied.inserted)) return false;

  const afterDocument = parseDocument(unended(applied.text));
  if (afterDocument.errors.length > 0) return false;
  if (!keepsComments(before, beforeDocument, pieces, applied.text)) return false;
  const was = [...entryRegions(before, beforeDocument)].filter(([key]) => !touched.has(key));
  const now = [...entryRegions(applied.text, afterDocument)].filter(([key]) => !touched.has(key));
  return (
    was.length === now.length &&
    was.every(([key, region], index) => {
      const [nowKey, nowRegion] = now[index] ?? [];
      return (
        nowKey === key &&
        nowRegion !== undefined &&
        applied.text.slice(nowRegion.start, nowRegion.end) ===
          before.slice(region.start, region.end)
      );
    })
  );
}

/**
 * Every own-line comment of the old fence is in the new one, byte for byte and
 * in order, unless a piece replaced it from inside an entry — with a line of
 * that entry's content after it in the piece. Judged on lines alone, not on the
 * entry regions the pieces came from, so a region that wrongly ran on over a
 * comment below its entry cannot also excuse losing that comment. A line within
 * a scalar's text — a block scalar's `# …` line — is content, not a comment.
 */
function keepsComments(
  before: string,
  document: Document,
  pieces: readonly Piece[],
  after: string,
): boolean {
  const scalars: Array<readonly [number, number]> = [];
  visit(document, {
    Scalar(_, node) {
      if (node.range != null && node.range[1] > node.range[0]) {
        scalars.push([node.range[0], node.range[1]]);
      }
    },
  });
  const lines = linesOf(before);
  const isComment = (line: Line): boolean =>
    /^[ \t]*#/.test(line.text) &&
    !scalars.some(([start, end]) => start < line.end && end > line.start);
  const isContent = (line: Line): boolean => !/^[ \t]*$/.test(line.text) && !isComment(line);
  const kept = lines.filter((line, index) => {
    if (!isComment(line)) return false;
    const piece = pieces.find(p => p.start <= line.start && line.end <= p.end);
    if (piece === undefined) return true;
    return !lines.slice(index + 1).some(next => next.end <= piece.end && isContent(next));
  });
  const now = linesOf(after).map(line => line.text);
  let at = 0;
  for (const line of kept) {
    while (at < now.length && now[at] !== line.text) at += 1;
    if (at === now.length) return false;
    at += 1;
  }
  return true;
}

interface Line {
  readonly start: number;
  readonly end: number;
  /** The line without its ending. */
  readonly text: string;
}

function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline + 1;
    lines.push({ start, end, text: text.slice(start, end).replace(/\r?\n$/, '') });
    start = end;
  }
  return lines;
}

/** The text with the given ranges cut out. */
function outside(text: string, ranges: ReadonlyArray<readonly [number, number]>): string {
  let kept = '';
  let from = 0;
  for (const [start, end] of ranges.toSorted((a, b) => a[0] - b[0])) {
    kept += text.slice(from, start);
    from = end;
  }
  return kept + text.slice(from);
}

function readsAs(text: string, expected: PlainMap): boolean {
  const read = plainValue(text);
  return (
    read !== undefined &&
    isDeepStrictEqual(read, expected) &&
    Object.keys(read).join('\0') === Object.keys(expected).join('\0')
  );
}

function mismatched(text: string, expected: PlainMap): string[] {
  const read = plainValue(text);
  if (read === undefined) return Object.keys(expected);
  const keys = new Set([...Object.keys(read), ...Object.keys(expected)]);
  return [...keys].filter(
    key =>
      Object.hasOwn(read, key) !== Object.hasOwn(expected, key) ||
      !isDeepStrictEqual(read[key], expected[key]),
  );
}

/** One entry as the `yaml` package renders it alone, under the key spelling given. */
function entryText(key: string, keyText: string | undefined, write: Write, eol: string): string {
  const probe = new Document({});
  probe.set(keyText === undefined ? key : 'k', write.node(probe));
  let rendered = probe.toString({ lineWidth: 0, flowCollectionPadding: false });
  if (keyText !== undefined) rendered = keyText + rendered.slice(1);
  return eol === '\n' ? rendered : rendered.replace(/\n/g, eol);
}

interface Region {
  readonly start: number;
  readonly end: number;
  readonly keyText: string | undefined;
  readonly keyEnd: number;
}

/**
 * Each top-level entry's text, by the key the reader gives it, in fence order:
 * from the start of its key's line — its `?`'s, for an explicit key — to the
 * end of the line holding the last non-blank character of its value, so a
 * block scalar, a nested map or a sequence is one region, and a comment on the
 * entry's last line goes with it. Blank lines and comment lines after the
 * value belong to no entry, even where the reader counts a kept-chomped
 * scalar's blank lines as its value: they are bytes a write never takes. An
 * explicit key is given no spelling to keep, so it is rewritten plain.
 */
function entryRegions(text: string, document: Document): Map<string, Region> {
  const regions = new Map<string, Region>();
  if (!isMap(document.contents)) return regions;
  for (const pair of document.contents.items) {
    const key = readerKey(document, pair);
    if (key === undefined || !isScalar(pair.key) || pair.key.range == null) continue;
    const keyEnd = pair.key.range[1];
    let last = Math.max(contentEnd(pair.value) ?? keyEnd, keyEnd);
    while (last > keyEnd && /\s/.test(text[last - 1] ?? '')) last -= 1;
    const eol = text.indexOf('\n', last);
    const from = entryStart(text, pair.key.range[0]);
    regions.set(key, {
      start: lineStart(text, from),
      end: eol === -1 ? text.length : eol + 1,
      keyText: from === pair.key.range[0] ? text.slice(pair.key.range[0], keyEnd) : undefined,
      keyEnd,
    });
  }
  return regions;
}

/**
 * Where a value's last non-comment character ends. A block collection's own
 * range runs on over the comment lines after it — after an empty final `-`
 * item, say — so only its items are asked; a scalar's, an alias's and a flow
 * collection's ranges stop at their text, a block scalar's lines included.
 */
function contentEnd(node: unknown): number | undefined {
  if (isScalar(node) || isAlias(node)) return node.range?.[1];
  if (isSeq(node) || isMap(node)) {
    if (node.flow === true) return node.range?.[1];
    let end: number | undefined;
    for (const item of node.items) {
      const parts: unknown[] = isPair(item) ? [item.key, item.value] : [item];
      for (const part of parts) {
        const at = contentEnd(part);
        if (at !== undefined && (end === undefined || at > end)) end = at;
      }
    }
    return end;
  }
  return undefined;
}

/**
 * Where an entry starts: its key, or the `?` opening an explicit key at the
 * start of a line — on the key's own line, or alone on a line above it, a
 * comment after the `?` allowed.
 */
function entryStart(text: string, keyStart: number): number {
  let at = keyStart;
  while (at > 0 && /[ \t]/.test(text[at - 1] ?? '')) at -= 1;
  if (text[at - 1] === '?') {
    const mark = at - 1;
    return text.slice(lineStart(text, mark), mark).trim() === '' ? mark : keyStart;
  }
  if (at !== lineStart(text, at) || at === 0) return keyStart;
  const above = lineStart(text, at - 1);
  const line = text.slice(above, at).replace(/\r?\n$/, '');
  const mark = /^([ \t]*)\?(?:[ \t]+#.*|[ \t]*)$/.exec(line);
  return mark === null ? keyStart : above + (mark[1]?.length ?? 0);
}

/**
 * The comment on an explicit key's `?` line, with that line's ending, kept as
 * its own line above the plain entry the key is rewritten as.
 */
function explicitKeyComment(text: string, region: Region): string {
  if (region.keyText !== undefined || text[region.start] !== '?') return '';
  const end = text.indexOf('\n', region.start);
  const lineEnd = end === -1 ? text.length : end + 1;
  // The comment follows the `?` itself, or the key when the key shares its line.
  const from = region.keyEnd < lineEnd ? region.keyEnd : region.start + 1;
  const comment = /^[ \t]+(#.*)$/s.exec(text.slice(from, lineEnd));
  if (comment === null) return '';
  const body = comment[1] ?? '';
  return /\r?\n$/.test(body) ? body : body + endingBefore(text, region.end);
}

function lineStart(text: string, at: number): number {
  return text.lastIndexOf('\n', at - 1) + 1;
}

/** `extra` never writes a schema key, nor one named `extra`: that is the argument, not a key. */
function refuseReserved(key: string): void {
  if (SCHEMA_KEYS.has(key) || key === 'extra') throw new ExtraKeyReserved(key);
}

/**
 * Each extra value, read back the way the scan reads the file, is the value
 * given. A value the `yaml` package would render as something else, or one
 * that would end the fence early, is refused rather than landed changed.
 */
function assertExtraReadsBack(
  contents: string,
  extra: Readonly<Record<string, unknown>> | undefined,
): void {
  if (extra === undefined) return;
  const split = splitFrontmatter(contents);
  const read = split.raw === undefined ? undefined : plainValue(split.raw);
  for (const [key, value] of Object.entries(extra)) {
    if (read === undefined || !Object.hasOwn(read, key) || !isDeepStrictEqual(read[key], value)) {
      throw new ExtraDoesNotReadBack(key);
    }
  }
}

/**
 * The fence's text with the named top-level keys cut out. Each entry goes from
 * the start of its key's line to the end of its value, so a block scalar, a
 * nested map or a sequence goes whole, and a comment on the entry's own line
 * goes with it. A comment on its own line above stays: nothing says it was
 * about this key rather than a heading for what follows, and it is prose the
 * caller did not name. Every name is resolved before anything is cut.
 *
 * The cut is text surgery, so its result is read back the way the reader reads
 * a fence and refused unless exactly the other entries survive with the values
 * they had: an alias left without its anchor, a flow mapping sharing the
 * dropped entry's line, or an alias that falls back to an earlier anchor of the
 * same name would otherwise land a fence that no longer parses, or one whose
 * `status` quietly changed.
 * The marker, `title` and `status` are schema keys and never dropped, so a
 * fence always survives a drop.
 */
function withoutKeys(
  text: string | undefined,
  dropKeys: readonly string[] | undefined,
): string | undefined {
  if (dropKeys === undefined || dropKeys.length === 0) return text;

  const document = existingDocument(text === undefined ? undefined : unended(text));
  if (text === undefined || document === undefined || !isMap(document.contents)) {
    throw new NoFrontmatterToDrop();
  }

  const refused = dropKeys.filter(key => SCHEMA_KEYS.has(key));
  if (refused.length > 0) throw new SchemaKeyNotDroppable(refused);

  const all = entryRegions(text, document);
  const regions = new Map<string, Region>();
  for (const key of dropKeys) {
    const region = all.get(key);
    if (region !== undefined) regions.set(key, region);
  }

  const missing = [...new Set(dropKeys)].filter(key => !regions.has(key));
  if (missing.length > 0) throw new NoSuchKey(missing);

  // Exactly the dropped regions go; everything else stays, its blank lines and
  // line endings included.
  const pieces = [...regions.values()].map(({ start, end }) => ({ start, end, text: '' }));
  const expected = withoutEntries(valueOf(document), regions);
  if (expected === undefined) throw new NoFrontmatterToDrop();
  const written = finished(text, document, pieces, expected, new Set(regions.keys()));
  if (written === undefined) throw new KeyNotCleanlyDroppable([...regions.keys()]);
  return written;
}

type PlainMap = Record<string, unknown>;

/** A fence the reader would refuse — an alias with no anchor — has no values to compare. */
function valueOf(document: Document): PlainMap | undefined {
  try {
    return asPlainMap(document.toJS());
  } catch {
    return undefined;
  }
}

function plainValue(text: string): PlainMap | undefined {
  try {
    const value: unknown = parse(text);
    return value === null || value === undefined ? {} : asPlainMap(value);
  } catch {
    return undefined;
  }
}

function asPlainMap(value: unknown): PlainMap | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as PlainMap)
    : undefined;
}

function withoutEntries(
  value: PlainMap | undefined,
  dropped: ReadonlyMap<string, unknown>,
): PlainMap | undefined {
  if (value === undefined) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !dropped.has(key)));
}

/**
 * A list node whose every entry reads back as the string given. An entry the
 * `yaml` package would write plain but that parses as something else — a
 * multi-line value holding `---`, say — is double-quoted; every other entry
 * keeps the style the package picks, so a list that already round-trips is
 * written byte for byte as before.
 */
function listNode(document: Document, entries: readonly string[], flow: boolean) {
  const node = document.createNode([...entries], { flow });
  for (const item of node.items) {
    if (isScalar(item) && !readsBack(item.value as string, flow)) item.type = Scalar.QUOTE_DOUBLE;
  }
  return node;
}

function readsBack(entry: string, flow: boolean): boolean {
  const probe = new Document({});
  probe.set('k', probe.createNode([entry], { flow }));
  try {
    const value: unknown = parse(probe.toString({ lineWidth: 0, flowCollectionPadding: false }));
    return isDeepStrictEqual(value, { k: [entry] });
  } catch {
    return false;
  }
}

/**
 * A value about to be replaced or removed that holds an anchor another part of
 * the fence aliases is refused, not rewritten: copying it into the aliases was
 * tried and changed values outside the edit (a number's spelling, a later
 * anchor of the same name shadowed). The caller edits the file by hand.
 */
function refuseIfAliased(document: Document, key: string): void {
  const target: unknown = document.get(key, true);
  if (!isNode(target)) return;

  const anchored = new Map<unknown, string>();
  visit(target, {
    Node(_, node) {
      if (node.anchor !== undefined) anchored.set(node, node.anchor);
    },
  });
  if (anchored.size === 0) return;

  visit(document, {
    Node(_, node) {
      if (node === target) return visit.SKIP;
      if (!isAlias(node)) return undefined;
      const anchor = anchored.get(node.resolve(document));
      if (anchor !== undefined) throw new AliasedValue(key, anchor);
      return undefined;
    },
  });
}

/** Where a `##` section ends: the next `##` heading, or the end of the body. */
function endOfSection(body: string, from: number): number {
  const after = body.slice(from);
  const next = NEXT_SECTION.exec(after);
  return next === null ? body.length : from + next.index;
}

/**
 * The body with each edit's passage replaced and every byte outside them kept.
 * In a body written in CRLF, the values take its line endings as a comment does.
 */
function withEditedText(
  body: string,
  edits: readonly TextEdit[] | undefined,
  fenceEol: string,
): string {
  if (edits === undefined || edits.length === 0) return body;
  const crlf = isEditedAsLf(body, fenceEol);
  const asBody = (text: string) => (crlf ? text.replace(/\r?\n/g, '\r\n') : text);
  return withPassagesReplaced(
    body,
    edits.map(edit => ({ old: asBody(edit.old), new: asBody(edit.new) })),
  );
}

/**
 * Every passage is found in the stored text, so no edit depends on another's
 * result, and what the edits did is judged on the finished text. The call must
 * also be one that repeating refuses: agents repeat calls, and nothing in the
 * file would tell that this one was made.
 */
function withPassagesReplaced(body: string, edits: readonly TextEdit[]): string {
  const contexts: Contexts = new Map();
  const was = readProse(body, contexts);
  const pieces = passages(body, was.stop, edits);
  for (const [index, { old }] of edits.entries()) {
    const other = edits.findIndex((edit, at) => at !== index && edit.new.includes(old));
    if (other !== -1) {
      throw new TextNotEditable(
        namedOld(old, index),
        `stands in edit_text.${String(other)}.new, so repeating the call could undo it; make the two one edit`,
      );
    }
  }

  const judge = (some: readonly Piece[]) => proseProblem(body, was, some, contexts);
  const { text, stop, problem } = judge(pieces);
  if (problem !== undefined) {
    throw new TextNotEditable(
      blamed(edits, pieces, some => judge(some).problem === problem),
      problem,
    );
  }
  if (canRepeat(text, stop, edits)) {
    throw new TextNotEditable(
      'the edits of edit_text',
      'would fit the text they leave and change it again if the call were repeated; pass longer passages',
    );
  }
  return text;
}

/** Where every edit's `old` stands, refused when one does not fit or two overlap. */
function passages(body: string, stop: Stop, edits: readonly TextEdit[]): readonly Piece[] {
  const pieces = edits.map((edit, index) => passage(body, stop, edit, index));
  const sorted = [...pieces.entries()].toSorted(([, a], [, b]) => a.start - b.start);
  for (const [place, [index, piece]] of sorted.entries()) {
    const [next, after] = sorted[place + 1] ?? [];
    if (next === undefined || after === undefined || after.start >= piece.end) continue;
    const [first, second] = index < next ? [index, next] : [next, index];
    throw new TextNotEditable(
      namedOld(edits[second]?.old ?? '', second),
      `overlaps edit_text.${String(first)}.old; pass the two as one edit`,
    );
  }
  return pieces;
}

function canRepeat(text: string, stop: Stop, edits: readonly TextEdit[]): boolean {
  try {
    passages(text, stop, edits);
    return true;
  } catch (error) {
    if (error instanceof TextNotEditable) return false;
    throw error;
  }
}

/**
 * The edits a refusal names: what is left once those the problem does not need
 * are taken away, half of them at a time first, so that two right only together
 * go together. None is then blamed for what others do, though one may be named
 * beside them.
 */
function blamed(
  edits: readonly TextEdit[],
  pieces: readonly Piece[],
  stillWrong: (some: readonly Piece[]) => boolean,
): string {
  let left = [...pieces.keys()];
  const piecesAt = (some: readonly number[]) => pieces.filter((_, index) => some.includes(index));
  for (
    let size = Math.ceil(left.length / 2);
    size > 0;
    size = size === 1 ? 0 : Math.ceil(size / 2)
  ) {
    for (let from = 0; from < left.length;) {
      const fewer = left.toSpliced(from, size);
      if (fewer.length > 0 && stillWrong(piecesAt(fewer))) left = fewer;
      else from += size;
    }
  }
  const [only = 0] = left;
  if (left.length === 1) return `replacing ${namedOld(edits[only]?.old ?? '', only)}`;
  return `making ${left.map(index => `edit_text.${String(index)}`).join(', ')} together`;
}

const OLD_SHOWN = 80;

function cut(text: string): string {
  return quoted(text.length > OLD_SHOWN ? `${text.slice(0, OLD_SHOWN).toWellFormed()}…` : text);
}

/** Which `old` a refusal means: its place in the call and its first characters. */
function namedOld(old: string, index: number): string {
  return `edit_text.${String(index)}.old ${cut(old)}`;
}

const EDITABLE = 'the text above ## Answer and ## Comments';

/** What `edit_text` changes nothing below, by why {@link readProse} stopped there. */
const UNREADABLE: Readonly<Record<Exclude<StopReason, 'end' | 'heading'>, string>> = {
  fence: 'a code fence that Markdown readers may close at different lines',
  html: 'HTML that can hide what follows it',
  return: 'a carriage return that is not part of a line ending',
};

/**
 * Where an edit's `old` stands, once, above the stop. An edit made before is
 * refused like any other that does not fit, saying what stands there: its
 * `old` is gone, or, for a `new` that holds its `old`, is found only inside
 * that `new`, where replacing it would add the rest twice.
 */
function passage(body: string, stop: Stop, edit: TextEdit, index: number): Piece {
  const refuse = (problem: string) => new TextNotEditable(namedOld(edit.old, index), problem);
  if (edit.new === edit.old) throw refuse('equals its new, so it changes nothing');
  const text = body.slice(0, stop.at);
  const start = text.indexOf(edit.old);
  if (start === -1) {
    if (edit.new !== '' && text.includes(edit.new)) {
      throw refuse(
        `is not in ${EDITABLE}, but its new stands there already, so this edit may have been made before`,
      );
    }
    if (!body.includes(edit.old)) {
      throw refuse(`is not in ${EDITABLE}; it is matched exactly, line breaks included`);
    }
    throw refuse(
      stop.why === 'end' || stop.why === 'heading'
        ? `is not in ${EDITABLE} but reaches into what is below, which edit_text never changes`
        : `reaches into the part that ${cut(stop.line)} stands in or above, which edit_text never ` +
            `changes: that line holds ${UNREADABLE[stop.why]}`,
    );
  }

  let count = 0;
  for (let at = start; at !== -1; at = text.indexOf(edit.old, at + 1)) count += 1;
  if (count > 1) {
    throw refuse(
      `stands ${String(count)} times in ${EDITABLE}; pass a longer one that stands once`,
    );
  }

  const end = start + edit.old.length;
  if ([start, end].some(at => body[at - 1] === '\r' && body[at] === '\n')) {
    throw refuse('starts or ends inside a CRLF line ending; take in both of its characters');
  }
  const made = text.indexOf(edit.new, Math.max(0, end - edit.new.length));
  if (edit.new.length >= edit.old.length && made !== -1 && made <= start) {
    throw refuse(
      `stands in ${EDITABLE} only inside its new, so this edit may have been made before; ` +
        'if it was not, pass a longer old, which tells the two apart',
    );
  }
  return { start, end, text: edit.new };
}

/**
 * What the pieces would do beyond changing prose, judged on the text they
 * leave: whether {@link readProse} stops at the same text as before, and finds
 * the same checkboxes, the ticked ones in the same words.
 */
function proseProblem(
  before: string,
  was: Reading,
  pieces: readonly Piece[],
  contexts: Contexts,
): { readonly text: string; readonly stop: Stop; readonly problem: string | undefined } {
  const { text, inserted } = applyPieces(before, pieces);
  const now = readProse(text, contexts);
  const moved = text.length - before.length;
  const found = (problem: string | undefined) => ({ text, stop: now.stop, problem });

  if (now.stop.cause < was.stop.cause + moved) {
    const { why } = now.stop;
    return found(
      why === 'end' || why === 'heading'
        ? 'would add a ## Answer or ## Comments heading to the text'
        : `would leave ${UNREADABLE[why]} (${cut(now.stop.line)})`,
    );
  }
  if (now.stop.at !== was.stop.at + moved || now.stop.why !== was.stop.why) {
    return found(
      'would change how the part below, which edit_text never changes, is read; ' +
        'close each code fence, and keep the line break and the blank line above that part',
    );
  }

  const old = byPlace(
    was.boxes,
    pieces.map(piece => [piece.start, piece.end] as const).toSorted((a, b) => a[0] - b[0]),
  );
  const fresh = byPlace(now.boxes, inserted);
  if (old.size !== fresh.size || [...old.keys()].some(place => !fresh.has(place))) {
    return found('would add or remove a checkbox; add_criteria adds a criterion');
  }
  for (const [place, box] of old) {
    const after = fresh.get(place);
    if (after?.ticked !== box.ticked) {
      return found('would change the state of a checkbox; tick checks one off');
    }
    if (after.shape !== box.shape) {
      return found(
        'would change how a checkbox is read: its list marker, its indentation, the list it stands in or a line under it',
      );
    }
    if (after.wording !== box.wording) {
      return found(
        'would change the wording of a ticked criterion, which its tick says was verified',
      );
    }
  }

  const twins = twinsIn(before);
  const twin = [...twinsIn(text)].find(
    ([name, { count }]) => count > (twins.get(name)?.count ?? 1),
  );
  return found(
    twin === undefined
      ? undefined
      : `would leave two criteria that tick cannot tell apart: ${cut(twin[1].shown)}`,
  );
}

/** Each wording more than one criterion has, as {@link withTicks} compares them. */
function twinsIn(body: string): ReadonlyMap<string, { count: number; shown: string }> {
  const seen = new Map<string, { count: number; shown: string }>();
  for (const { text, shown } of findCriteria(body.split('\n'))) {
    seen.set(text, { count: (seen.get(text)?.count ?? 0) + 1, shown });
  }
  return new Map([...seen].filter(([, { count }]) => count > 1));
}

/**
 * Checkboxes by where they stand relative to the ranges: the place among those
 * of a range, or the offset in the text outside them all. So one keeps its
 * place when only text around it changed, and one moved out of a passage does not.
 */
function byPlace(
  boxes: readonly Checkbox[],
  ranges: ReadonlyArray<readonly [number, number]>,
): ReadonlyMap<string, Checkbox> {
  const places = new Map<string, Checkbox>();
  let passed = 0;
  let removed = 0;
  let inside = 0;
  for (const box of boxes) {
    for (; passed < ranges.length; passed += 1) {
      const [start, end] = ranges[passed] ?? [0, 0];
      if (box.at < end) break;
      removed += end - start;
      inside = 0;
    }
    if (box.at >= (ranges[passed]?.[0] ?? Infinity)) {
      places.set(`${String(passed)}:${String(inside)}`, box);
      inside += 1;
    } else places.set(String(box.at - removed), box);
  }
  return places;
}

/**
 * Tick acceptance criteria by their text. Only the checkbox marker changes —
 * the line keeps its own indentation and wording, and every other line of the
 * body is untouched, so progress is visible without rewriting the body around
 * it. Wrapped criteria match both as `get_tickets` returns them and re-joined
 * onto one line; comparison collapses whitespace so neither form needs special
 * casing.
 */
function withTicks(body: string, tick: readonly string[] | undefined): string {
  if (tick === undefined || tick.length === 0) return body;

  const lines = body.split('\n');
  const criteria = findCriteria(lines);

  // Resolve every reference before changing anything, so an ambiguous or
  // unmatched one leaves the file exactly as it was.
  const targets = tick.map(asked => ({ asked, line: resolveCriterion(asked, criteria) }));

  const ticked = [...lines];
  for (const { line } of targets) {
    const box = CHECKBOX.exec(ticked[line] ?? '');
    if (box !== null) ticked[line] = `${box[1]}x${box[3]}${box[4]}`;
  }

  return ticked.join('\n');
}

interface Criterion {
  /** Index of the checkbox line — the only line a tick may rewrite. */
  readonly line: number;
  /** Index of its last line, the checkbox line or its last wrapped continuation. */
  readonly end: number;
  /** Whitespace-collapsed, lowercased prose, including wrapped continuations. */
  readonly text: string;
  /** The same prose with its case kept: what a failed tick quotes back to pass to `tick`. */
  readonly shown: string;
}

/**
 * Collapse runs of whitespace (including newlines and continuation indent) so
 * a wrapped criterion matches both the `get_tickets` form and a single-line
 * rejoin of the same words.
 */
function collapseCriterionText(text: string): string {
  return collapseWhitespace(text).toLowerCase();
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * A continuation of the criterion above: indented prose that is not itself a
 * checkbox or heading, and outside a code fence. Blank lines end the wrap — house style never
 * leaves a hole inside a criterion.
 */
function isCriterionContinuation(line: string): boolean {
  if (line.trim() === '') return false;
  if (CHECKBOX.test(line)) return false;
  if (/^#{1,6}\s/.test(line)) return false;
  return /^\s+\S/.test(line);
}

/** Checkbox lines outside any code fence — the ones that are really criteria. */
function findCriteria(lines: readonly string[]): Criterion[] {
  const criteria: Criterion[] = [];
  const fenced = fencedLines(lines);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (fenced[index] === true) continue;

    const box = CHECKBOX.exec(line);
    if (box === null) continue;

    const checkboxLine = index;
    const parts = [box[4] ?? ''];
    while (
      index + 1 < lines.length &&
      fenced[index + 1] !== true &&
      isCriterionContinuation(lines[index + 1] ?? '')
    ) {
      index += 1;
      parts.push(lines[index] ?? '');
    }
    const prose = parts.join('\n');
    criteria.push({
      line: checkboxLine,
      end: index,
      text: collapseCriterionText(prose),
      shown: collapseWhitespace(prose),
    });
  }

  return criteria;
}

/**
 * Append unticked criteria to the Ticket's criteria list, inserting lines and
 * changing none. The list is the checkboxes of one `##` section: the
 * Acceptance criteria section when it holds any; else that section, empty,
 * when it exists; else the first section holding one. The Answer and the
 * comment log never count, since a resolve replaces the one and the other is
 * a record. The new lines follow the list's last criterion, at its first
 * criterion's indentation and bullet; into an empty Acceptance criteria
 * section they go at its end; with neither, into a new section above the
 * Answer and the comment log. A `##` line inside a code fence starts no
 * section.
 *
 * Every value is checked first, against every criterion `tick` could match,
 * so a refusal leaves the body as it was.
 */
function withAddedCriteria(
  body: string,
  add: readonly string[] | undefined,
  editedAsLf: boolean,
): string {
  if (add === undefined || add.length === 0) return body;

  const lines = body === '' ? [] : body.split('\n');
  const criteria = findCriteria(lines);
  const known = new Set(criteria.map(criterion => criterion.text));
  const asked = new Set<string>();
  for (const value of add) {
    if (/[\r\n\u2028\u2029]/.test(value)) throw new MultiLineCriterion(value);
    const text = collapseCriterionText(value);
    if (known.has(text)) throw new DuplicateCriterion(value, 'ticket');
    if (asked.has(text)) throw new DuplicateCriterion(value, 'call');
    asked.add(text);
  }

  // The `##` heading each line falls under, -1 above the first. A `##` line in
  // a code fence is illustration, as a checkbox there is.
  const heading = sectionStarts(lines);
  const sectionOf: number[] = [];
  let section = -1;
  for (const index of lines.keys()) {
    if (heading[index] === true) section = index;
    sectionOf.push(section);
  }
  const headed = (index: number, pattern: RegExp) =>
    index >= 0 && heading[index] === true && pattern.test(lines[index] ?? '');
  const isCriteriaSection = (index: number) => headed(index, CRITERIA_SECTION);
  const listed = criteria.filter(criterion => {
    const at = sectionOf[criterion.line] ?? -1;
    return !headed(at, ANSWER_SECTION) && !headed(at, COMMENTS_SECTION);
  });

  const append = (first: Criterion) => {
    const list = listed.filter(criterion => sectionOf[criterion.line] === sectionOf[first.line]);
    const last = list.at(-1) ?? first;
    const [, indent, bullet] = /^(\s*)([-*])/.exec(lines[first.line] ?? '') ?? [];
    // In a body mixing endings, a new line ends as the line it follows does,
    // except below the body's last line under a CRLF fence: its `\r\n` is cut
    // by now, so it ends in `\n` and the new line takes the `\r\n`. In a body
    // edited as LF, a `\r` there is that line's content and not copied.
    const eol = !editedAsLf && (lines[last.end] ?? '').endsWith('\r') ? '\r' : '';
    const added = add.map(value => `${indent ?? ''}${bullet ?? '-'} [ ] ${value}${eol}`);
    return [...lines.slice(0, last.end + 1), ...added, ...lines.slice(last.end + 1)].join('\n');
  };

  const inCriteriaSection = listed.find(criterion =>
    isCriteriaSection(sectionOf[criterion.line] ?? -1),
  );
  if (inCriteriaSection !== undefined) return append(inCriteriaSection);

  const added = add.map(value => `- [ ] ${value}`);
  const empty = lines.findIndex((_, index) => isCriteriaSection(index));
  if (empty !== -1) {
    let end = empty + 1;
    while (end < lines.length && sectionOf[end] === empty) end += 1;
    while (end > empty + 1 && (lines[end - 1] ?? '').trim() === '') end -= 1;
    const gap = end < lines.length && (lines[end] ?? '').trim() !== '' ? [''] : [];
    return [...lines.slice(0, end), '', ...added, ...gap, ...lines.slice(end)].join('\n');
  }

  if (listed[0] !== undefined) return append(listed[0]);

  const block = `${CRITERIA_HEADING}\n\n${added.join('\n')}`;
  const above = lines.findIndex(
    (_, index) => headed(index, ANSWER_SECTION) || headed(index, COMMENTS_SECTION),
  );
  if (above === -1) return body === '' ? block : `${body}\n\n${block}`;
  const head = lines.slice(0, above).join('\n').replace(/\n+$/, '');
  const rest = lines.slice(above).join('\n');
  return head === '' ? `${block}\n\n${rest}` : `${head}\n\n${block}\n\n${rest}`;
}

/** Each is asked of one line, which in a body edited as it stands may end in a `\r`. */
const ANSWER_SECTION = /^##[ \t]+Answer[ \t]*\r*$/;
const COMMENTS_SECTION = /^##[ \t]+Comments[ \t]*\r*$/;
const CRITERIA_SECTION = /^##[ \t]+Acceptance criteria[ \t]*$/im;

/**
 * Exact text wins. Otherwise a substring is accepted only when it names exactly
 * one criterion — a reference that fits several is a question, not an
 * instruction, and ticking all of them would be answering it on the caller's
 * behalf.
 */
function resolveCriterion(asked: string, criteria: readonly Criterion[]): number {
  const target = collapseCriterionText(asked);
  const shown = proseOnOneLine(asked);

  const exact = criteria.filter(criterion => criterion.text === target);
  if (exact.length === 1) return exact[0]?.line ?? -1;
  if (exact.length > 1) throw new Error(`"${shown}" matches ${String(exact.length)} criteria.`);

  const partial = criteria.filter(criterion => criterion.text.includes(target));
  if (partial.length === 1) return partial[0]?.line ?? -1;

  if (partial.length > 1) {
    throw new Error(
      `"${shown}" matches ${String(partial.length)} criteria — name one exactly: ` +
        quoteCriteria(partial),
    );
  }

  if (criteria.length === 0) {
    throw new Error(`No acceptance criterion matches "${shown}" — this Ticket has none.`);
  }
  throw new Error(
    `No acceptance criterion matches "${shown}" — the criteria are: ${quoteCriteria(criteria)}`,
  );
}

const CRITERIA_QUOTED = 10;

/**
 * The first ten as JSON strings, the rest counted, so more criteria never
 * lengthen the message. JSON-quoted so a criterion holding `"` or `", "` still
 * reads back as one entry, which parsed passes to `tick` as is.
 */
function quoteCriteria(criteria: readonly Criterion[]): string {
  const rest = criteria.length - CRITERIA_QUOTED;
  return (
    criteria
      .slice(0, CRITERIA_QUOTED)
      .map(criterion => quoted(criterion.shown))
      .join(', ') + (rest > 0 ? ` and ${String(rest)} more` : '')
  );
}

/**
 * Append to the comment log, creating its heading the first time. The comment
 * is stored exactly as written, but for the line endings {@link applyEdit} gives
 * it in a CRLF body — nothing is prepended, appended, or reformatted around it,
 * including `/triage`'s mandatory disclaimer, which is the skill's
 * own to write and not ours to inject.
 */
function withComment(body: string, comment: string | undefined): string {
  if (comment === undefined) return body;

  const [log] = sectionsHeaded(body, COMMENTS_SECTION);
  if (log === undefined) return below(body, `${COMMENTS_HEADING}\n\n${comment}`);

  // At the end of the Comments section, not the end of the body — a Ticket
  // whose log is followed by another section would otherwise take the comment
  // into whichever section happens to come last.
  const before = body.slice(0, log.end).replace(/\n+$/, '');
  const rest = body.slice(log.end);

  return rest === '' ? `${before}\n\n${comment}` : `${before}\n\n${comment}\n\n${rest}`;
}

/**
 * The existing frontmatter, or undefined when there is none. Only a valid
 * Ticket is ever written, and a valid Ticket's fence parses as a mapping, so
 * undefined here means a drop found nothing to drop from.
 */
function existingDocument(raw: string | undefined): Document | undefined {
  if (raw === undefined) return undefined;

  const parsed = parseDocument(raw);
  // An empty fence parses clean to a null document, which would render `null`.
  return parsed.errors.length > 0 || !isMap(parsed.contents) ? undefined : parsed;
}

function fieldsOf(edit: TicketEdit): Array<[string, string | null]> {
  const pairs: Array<[string, string | null]> = [];

  if (edit.title !== undefined) pairs.push(['title', edit.title]);
  if (edit.kind !== undefined) pairs.push(['kind', edit.kind]);
  if (edit.type !== undefined) pairs.push(['type', edit.type]);
  if (edit.status !== undefined) pairs.push(['status', edit.status]);
  if (edit.triage !== undefined) pairs.push(['triage', edit.triage]);
  if (edit.claimedBy !== undefined) pairs.push(['claimed_by', edit.claimedBy]);
  if (edit.claimedAt !== undefined) pairs.push(['claimed_at', edit.claimedAt]);
  if (edit.answerGist !== undefined) pairs.push(['answer_gist', edit.answerGist]);
  if (edit.droppedReason !== undefined) pairs.push(['dropped_reason', edit.droppedReason]);

  return pairs;
}

/**
 * A Ticket file as first written. Everything is a field this driver is creating,
 * so the whole block is in schema order — the one case where that is allowed,
 * since there is no author's ordering to preserve.
 *
 * The body is the caller's prose, stored verbatim. A draft with none produces a
 * Ticket with none rather than a heading nobody asked for.
 */
export function serializeNew(
  fields: Defaults,
  body: string | undefined,
  extra: Readonly<Record<string, unknown>> = {},
): string {
  const document = schemaFor(fields);
  // After every schema field: the extra keys are the caller's, in the caller's order.
  for (const [key, value] of Object.entries(extra)) {
    refuseReserved(key);
    document.set(key, document.createNode(value, { aliasDuplicateObjects: false }));
  }
  const prose = withoutOuterBlankLines(body ?? '');
  const rendered = document.toString({ lineWidth: 0, flowCollectionPadding: false });
  const build = (frontmatter: string) =>
    prose === '' ? `---\n${frontmatter}---\n` : `---\n${frontmatter}---\n\n${prose}\n`;

  // A kept-chomped block scalar ending the fence needs one more newline, or its
  // last would be read as the closing delimiter's.
  const contents = build(rendered);
  try {
    assertExtraReadsBack(contents, extra);
    return contents;
  } catch (error) {
    const padded = build(`${rendered}\n`);
    try {
      assertExtraReadsBack(padded, extra);
    } catch {
      throw error;
    }
    return padded;
  }
}

/**
 * `lineWidth: 0` stops long values being re-wrapped, and without
 * `flowCollectionPadding: false` an untouched `[a, b]` comes back `[ a, b ]` —
 * both would be reformatting a field the edit never named.
 */
function render(document: Document): string {
  return document.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd();
}

/**
 * The block {@link serializeNew} writes: the marker first (ADR 0009), then the
 * fields in schema order — the one case where that order is imposed, since
 * there is no author's ordering to preserve.
 */
function schemaFor(defaults: Defaults): Document {
  const document = new Document({});
  const values: Partial<Record<(typeof FIELD_ORDER)[number], unknown>> = {
    [MARKER_KEY]: MARKER_VALUE,
    ...(defaults.id === undefined ? {} : { id: defaults.id }),
    title: defaults.title,
    kind: defaults.kind,
    ...(defaults.type === undefined ? {} : { type: defaults.type }),
    status: defaults.status,
    ...(defaults.triage === undefined ? {} : { triage: defaults.triage }),
    // Flow, because that is how every Ticket in these repos is written by hand.
    blocked_by: listNode(document, defaults.blockedBy, true),
    ...(defaults.tags.length === 0 ? {} : { tags: listNode(document, defaults.tags, true) }),
  };

  for (const field of FIELD_ORDER) {
    const value = values[field];
    if (value !== undefined) document.set(field, value);
  }

  return document;
}

/**
 * The answer replaces the Answer section and nothing else. Slicing to the end of
 * the body would take the comment log with it — a Ticket body is opaque apart
 * from the places the schema says are edited.
 */
function withAnswer(body: string, answer: string | undefined): string {
  if (answer === undefined) return body;

  const section = `${ANSWER_HEADING}\n\n${withoutOuterBlankLines(answer)}`;
  const start = sectionsHeaded(body, ANSWER_SECTION)[0]?.start;

  if (start === undefined) {
    // No Answer section yet. It goes above the comment log if there is one, so
    // the log stays at the bottom where it is appended and read.
    const [log] = sectionsHeaded(body, COMMENTS_SECTION);
    if (log === undefined) return below(body, section);

    const head = body.slice(0, log.start).replace(/\n+$/, '');
    return `${below(head, section)}\n\n${body.slice(log.start)}`;
  }

  const end = endOfSection(body, start + ANSWER_HEADING.length);
  const head = body.slice(0, start).replace(/\n+$/, '');
  const rest = body.slice(end).replace(/^\n+/, '');

  return rest === '' ? below(head, section) : `${below(head, section)}\n\n${rest}`;
}

/** A section a blank line below what precedes it, or opening the body when nothing does. */
function below(head: string, section: string): string {
  return head === '' ? section : `${head}\n\n${section}`;
}

/**
 * The text {@link withAnswer} would replace in a file, line endings as LF and
 * its outer blank lines left out; empty when there is none.
 */
export function answerText(contents: string): string {
  const body = splitFrontmatter(contents).body.replaceAll('\r\n', '\n');
  const start = sectionsHeaded(body, ANSWER_SECTION)[0]?.start;
  if (start === undefined) return '';
  const section = body.slice(start, endOfSection(body, start + ANSWER_HEADING.length));
  return withoutOuterBlankLines(section.replace(/^.*/, ''));
}

/**
 * The body with every Answer section that holds text cut out, and that text
 * quoted. It goes on until {@link withAnswer}, which finds its section the same
 * way, has no text left to replace, asking again after each cut because a cut
 * can take a fence line with it: so no resolve after a reopen deletes anything,
 * however the fences stand. The first heading gives way to the label above the
 * quote; any further one stays in it, as it may have been part of the answer.
 */
function withoutAnswer(body: string): { readonly body: string; readonly answer: string } {
  const answers: string[] = [];
  let rest = body;
  for (;;) {
    const section = sectionsHeaded(rest, ANSWER_SECTION)
      .map(({ start, end }) => ({ start, end, lines: rest.slice(start, end).split('\n') }))
      .find(({ lines }) => lines.slice(1).some(isText));
    if (section === undefined) break;
    const lines = answers.length === 0 ? section.lines.slice(1) : section.lines;
    answers.push(quoteLines(lines.slice(lines.findIndex(isText), lines.findLastIndex(isText) + 1)));
    // The line above a section that ended the body keeps a `\r` it ends in.
    rest = (rest.slice(0, section.start) + rest.slice(section.end)).replace(/\n(?:\r?\n)*$/, '');
  }
  return { body: rest, answer: answers.join('\n\n') };
}

function isText(line: string): boolean {
  return line.trim() !== '';
}

/** Where each `##` section under this heading starts and ends in the body, in file order. */
function sectionsHeaded(
  body: string,
  heading: RegExp,
): ReadonlyArray<{ readonly start: number; readonly end: number }> {
  const lines = body.split('\n');
  const starts = sectionStartsForWrite(lines);
  const sections: Array<{ start: number; end: number }> = [];
  let at = 0;
  let open: { start: number; end: number } | undefined;
  for (const [index, line] of lines.entries()) {
    if (starts[index] === true) {
      if (open !== undefined) open.end = at;
      open = heading.test(line) ? { start: at, end: body.length } : undefined;
      if (open !== undefined) sections.push(open);
    }
    at += line.length + 1;
  }
  return sections;
}
