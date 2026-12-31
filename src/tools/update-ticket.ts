import { z } from 'zod';

import type { Kind, TextEdit, TicketEdit, TicketSummary } from '../domain.ts';
import { STATUSES, TRIAGE_ROLES } from '../domain.ts';
import type { TriageRole } from '../domain.ts';
import { cycleThrough, renderCycle, type EdgesOf } from '../edges.ts';
import { frontierOf, holding, type Hold } from '../frontier.ts';
import { fullNameOf, indexNames, type Names } from '../names.ts';
import { flat, onOneLine, onOneLineOrFlat, proseOnOneLine } from '../one-line.ts';
import { quoteLines } from '../sections.ts';
import {
  extraInput,
  extraProblems,
  PROTO,
  PROTO_REFUSED,
  reservedKeyMessage,
  UPDATE_ARGUMENTS,
} from './extra.ts';
import { firstNamed, renderEdge, renderNamedFrom } from './get-board.ts';
import { tagsInput } from './tags.ts';

/** A lone half of a surrogate pair would match half a character, and is not text a file can hold. */
const wellFormed = (value: string): boolean => value.isWellFormed();
const UNPAIRED = 'must not hold an unpaired surrogate';
/** A lone carriage return among them: Markdown ends a line there, and the server does not. */
const NOT_TEXT = /[^\P{Cc}\t\n\r]|\r(?!\n)/u;

const updateTicketFields = z.strictObject({
  id: z.string().describe('Ticket id or name; <effort>.<name> when several Efforts have the name.'),
  claim: z
    .strictObject({ by: z.string().min(1).describe('Who is taking it.') })
    .optional()
    .describe('Take the Ticket. Fails if another holder already has it.'),
  resolve: z
    .strictObject({
      answer_gist: z.string().min(1).describe('One line: what landed, or what was decided.'),
      answer: z.string().optional().describe('The full answer, written into the body.'),
    })
    .optional()
    .describe('Close the Ticket as a step on the route.'),
  drop: z
    .strictObject({ reason: z.string().min(1).describe('Why it is beyond the destination.') })
    .optional()
    .describe('Close the Ticket as work ruled out of scope.'),
  reopen: z
    .strictObject({ reason: z.string().min(1).describe('Why it is being reopened.') })
    .optional()
    .describe('Return a resolved or dropped Ticket to open.'),
  release: z
    .literal(true)
    .optional()
    .describe(
      'Release the claim on a claimed Ticket and return it to open. Pass { release: true }.',
    ),
  status: z
    .enum(STATUSES)
    .optional()
    .describe(
      'Not settable directly — use claim, resolve, drop, reopen, or release. Named here to say so.',
    ),
  triage: z
    .enum(TRIAGE_ROLES)
    .optional()
    .describe('Set the triage role. A separate field from status; neither touches the other.'),
  blocked_by: z
    .array(z.string().min(1))
    .optional()
    .describe(
      'Replace the Edges outright, each a Ticket id, a name in this Effort, or ' +
        '<effort>.<name>. An empty list clears them. A cycle is refused.',
    ),
  add_blocked_by: z
    .array(z.string().min(1))
    .min(1)
    .optional()
    .describe('Edges to add, keeping the others. One already held is not stored twice.'),
  remove_blocked_by: z
    .array(z.string().min(1))
    .min(1)
    .optional()
    .describe('Edges to remove, keeping the others. One not held fails the whole call.'),
  tags: tagsInput.describe(
    'Replace the tags outright, each kept exactly as given. An empty list removes them. ' +
      'No effect on what is takeable.',
  ),
  comment: z
    .string()
    .min(1)
    .optional()
    .describe('Append to the comment log; only line ends may change.'),
  tick: z
    .array(z.string().min(1))
    .optional()
    .describe(
      'Acceptance criteria to check off, matched on their text. Wrapped criteria match both ' +
        'as get_tickets returns them and re-joined onto one line. All references resolve before ' +
        'anything is written — one unmatched name fails the whole call and leaves the file untouched.',
    ),
  add_criteria: z
    .array(z.string().refine(value => value.trim() !== '', 'a criterion must not be blank'))
    .optional()
    .describe('Acceptance criteria to append unticked, one line each; tick may name them.'),
  edit_text: z
    .array(
      z.strictObject({
        old: z
          .string()
          .refine(value => value !== '', 'must not be empty')
          .refine(wellFormed, UNPAIRED),
        new: z
          .string()
          .refine(wellFormed, UNPAIRED)
          .refine(
            value => !NOT_TEXT.test(value),
            'must not hold a control character other than a tab or a line break',
          ),
      }),
    )
    .refine(edits => edits.length > 0, 'must hold an edit')
    .optional()
    .describe(
      'Correct the text: each old, found exactly once above ## Answer and ## Comments, becomes ' +
        "new. When the user's words or your own check make the text wrong, correct it here; a " +
        'comment alone leaves it wrong. If you only doubt it, comment and ask.',
    ),
  drop_keys: z
    .array(z.string())
    .min(1)
    .optional()
    .describe(
      'Unimported frontmatter keys to delete, as get_tickets lists them. A schema key or an ' +
        'absent one fails the whole call; nothing else in the fence changes.',
    ),
  extra: extraInput.describe(
    'Keys outside the schema to set, each written at the top level of the frontmatter to its ' +
      'JSON value, replacing a stored value whole. Keys not named are untouched. A schema key ' +
      'fails the whole call. No effect on what is takeable.',
  ),
  title: z
    .string()
    .refine(value => value.trim() !== '', 'title must not be blank')
    .optional()
    .describe('Replace the Ticket title.'),
  kind: z.enum(['build', 'decision']).optional().describe('Replace the Ticket kind.'),
  type: z
    .string()
    .min(1)
    .optional()
    .describe('Replace the decision type — research, prototype, grilling, or task.'),
  root: z.string().optional().describe('Workspace directory. Defaults to the session workspace.'),
});

// blocked_by replaces the list the other two edit, so a call naming both says two things at once.
export const updateTicketInputSchema = updateTicketFields.superRefine((input, context) => {
  if (
    input.blocked_by !== undefined &&
    (input.add_blocked_by !== undefined || input.remove_blocked_by !== undefined)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['blocked_by'],
      message:
        'blocked_by replaces every Edge, so it cannot be combined with add_blocked_by or ' +
        'remove_blocked_by; pass one or the other.',
    });
  }
});

export const updateTicketDescription =
  'Change one Ticket. Lifecycle: claim (returns the full text; no get_tickets first), resolve ' +
  'with a one-line gist, drop with a reason, reopen with a reason, or release a claim — at most one of those per call. Graph: replace the Edges, ' +
  'or add and remove some, refused if they close a cycle. Identity: title, kind, and type. Annotations: triage role, tags, a ' +
  'comment, correcting the text, adding or ticking acceptance criteria, setting extra keys or dropping them; these touch no part of the graph. Any of the four groups ' +
  'may accompany the others or stand alone. ' +
  'If you are going to commit the file and your calls run in order, send `git commit` in the same message, ' +
  'after this call, and end it with `git status --short <file>`: no output means it went in.';

export interface UpdateRequest {
  readonly claim?: { by: string } | undefined;
  readonly resolve?: { answer_gist: string; answer?: string | undefined } | undefined;
  readonly drop?: { reason: string } | undefined;
  readonly reopen?: { reason: string } | undefined;
  readonly release?: true | undefined;
  readonly triage?: TriageRole | undefined;
  readonly status?: string | undefined;
  readonly blocked_by?: readonly string[] | undefined;
  readonly add_blocked_by?: readonly string[] | undefined;
  readonly remove_blocked_by?: readonly string[] | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly comment?: string | undefined;
  readonly tick?: readonly string[] | undefined;
  readonly add_criteria?: readonly string[] | undefined;
  readonly edit_text?: readonly TextEdit[] | undefined;
  readonly drop_keys?: readonly string[] | undefined;
  readonly extra?: Readonly<Record<string, unknown>> | undefined;
  readonly title?: string | undefined;
  readonly kind?: Kind | undefined;
  readonly type?: string | undefined;
}

/**
 * Turn a request into the edit the driver applies, refusing anything the Status
 * model or the Edge graph does not allow. Validation lives here rather than in
 * the driver because it is a rule about the domain, not about storage.
 *
 * `all` is every Ticket in the workspace, because an Edge can lead into another
 * Effort and a cycle can run through one this call never names.
 */
export function editFor(
  ticket: TicketSummary,
  all: readonly TicketSummary[],
  request: UpdateRequest,
  now: string,
  reserved: ReadonlySet<string>,
): TicketEdit {
  refuseReserved(ticket, request, reserved);
  const edges = changesEdges(request) ? edgesFor(ticket, all, request) : undefined;
  // Identity and annotations are not graph operations. They carry no lifecycle
  // meaning, so they ride along with a transition or stand on their own. An Edge
  // change is a graph operation and rides along the same way, having been
  // validated first.
  const annotations: TicketEdit = {
    ...identityFor(ticket, request),
    ...(request.triage === undefined ? {} : { triage: request.triage }),
    ...(request.tags === undefined ? {} : { tags: request.tags }),
    ...(request.comment === undefined ? {} : { comment: request.comment }),
    ...(request.tick === undefined ? {} : { tick: request.tick }),
    ...(request.add_criteria === undefined ? {} : { addCriteria: request.add_criteria }),
    ...(request.edit_text === undefined ? {} : { editText: request.edit_text }),
    ...(request.drop_keys === undefined ? {} : { dropKeys: request.drop_keys }),
    ...(request.extra === undefined || Object.keys(request.extra).length === 0
      ? {}
      : { extra: request.extra }),
    // Handed down even when equal to the cached list: only the driver's own
    // read can say whether it is, and it drops an equal one.
    ...(edges === undefined ? {} : { blockedBy: edges }),
  };

  // Status is derived from the transition, never assigned. Saying so beats
  // silently dropping the field — and `wontfix` is a Triage role, so it is not
  // a Status this would have accepted either way.
  if (request.status !== undefined) {
    throw new Error(
      `status is not set directly. Use claim, resolve, drop, reopen, or release; ` +
        `'${request.status}' is a lifecycle position the server derives.`,
    );
  }

  const actions = [
    request.claim,
    request.resolve,
    request.drop,
    request.reopen,
    request.release,
  ].filter(action => action !== undefined);
  if (actions.length > 1) {
    throw new Error('Pass at most one of claim, resolve, drop, reopen, or release.');
  }

  if (actions.length === 0) {
    // Edges already as asked is a success, because agents repeat calls.
    if (Object.keys(annotations).length === 0 && edges === undefined) {
      throw new Error(
        'Nothing to do: pass a lifecycle change, or title, kind, type, blocked_by, add_blocked_by, ' +
          'remove_blocked_by, triage, tags, comment, tick, add_criteria, edit_text, drop_keys, or extra.',
      );
    }
    return annotations;
  }

  if (request.claim !== undefined) {
    return { ...annotations, ...claimEdit(ticket, request.claim.by, now) };
  }

  if (request.resolve !== undefined) {
    // Required on every kind, build included: a build Ticket's one line of what
    // landed is what makes a Board of finished work readable.
    return {
      ...annotations,
      status: 'resolved',
      answerGist: request.resolve.answer_gist,
      claimedBy: null,
      claimedAt: null,
      ...(request.resolve.answer === undefined ? {} : { answer: request.resolve.answer }),
    };
  }

  if (request.drop !== undefined) {
    return {
      ...annotations,
      status: 'dropped',
      droppedReason: request.drop.reason,
      claimedBy: null,
      claimedAt: null,
    };
  }

  if (request.reopen !== undefined) {
    const reopen = reopenEdit(ticket, request.reopen.reason);
    const archiveComment = reopen.comment ?? '';
    const comment =
      request.comment === undefined ? archiveComment : `${archiveComment}\n\n${request.comment}`;
    const { comment: _ignored, ...rest } = annotations;
    return { ...rest, ...reopen, comment };
  }

  if (request.release !== undefined) {
    return { ...annotations, ...releaseEdit(ticket) };
  }

  throw new Error('Unreachable: an action was counted but none matched.');
}

/**
 * A schema key, the marker and `id` among them, is reachable neither through
 * `extra` nor through `drop_keys`; the whole call is refused before any edit
 * is built, naming the argument that does set the field. A key both set and
 * dropped in one call is refused too: the call does not say which it means.
 */
function refuseReserved(
  ticket: TicketSummary,
  request: UpdateRequest,
  reserved: ReadonlySet<string>,
): void {
  const subject = shownName(ticket);
  for (const key of request.drop_keys ?? []) {
    if (key === PROTO) throw new Error(`${subject}: ${PROTO_REFUSED}`);
    if (reserved.has(key)) {
      throw new Error(reservedKeyMessage(subject, 'drop_keys', key, UPDATE_ARGUMENTS));
    }
  }
  if (request.extra === undefined) return;
  const problem = extraProblems(subject, request.extra, reserved, UPDATE_ARGUMENTS);
  if (problem !== undefined) throw new Error(problem);
  const both = (request.drop_keys ?? []).find(key => Object.hasOwn(request.extra ?? {}, key));
  if (both !== undefined) {
    throw new Error(
      `${subject}: ${both} is in both extra and drop_keys; pass it in one. Nothing was written.`,
    );
  }
}

function shownName(ticket: TicketSummary): string {
  return onOneLine(fullNameOf(ticket));
}

function identityFor(ticket: TicketSummary, request: UpdateRequest): TicketEdit {
  const resultingKind = request.kind ?? ticket.kind;

  if (request.type !== undefined && resultingKind !== 'decision') {
    throw new Error(
      `"${proseOnOneLine(request.title ?? ticket.title)}" is a build Ticket, so it has no type — that field records which ` +
        'wayfinder shape a decision Ticket is.',
    );
  }

  const clearType = request.kind === 'build' && ticket.type !== undefined;

  return {
    ...(request.title === undefined ? {} : { title: request.title }),
    ...(request.kind === undefined ? {} : { kind: request.kind }),
    ...(request.type === undefined ? {} : { type: request.type }),
    ...(clearType ? { type: null } : {}),
  };
}

/**
 * The new Edge list as it is stored, refused if it closes a cycle. This is the
 * same check `create_tickets` runs and the easier of the two ways to close a
 * loop — a breakdown published in one call is at least written down in one
 * place, where an Edge added later is not.
 *
 * An Edge that resolves to nothing dangles, a Board warning, unless it reads as
 * a slip of a name that exists. One the Ticket already carried is never judged.
 *
 * `add_blocked_by` and `remove_blocked_by` start from the Edges as stored and
 * leave every one they do not name in its spelling and place. A removal is
 * applied first, then each addition is judged as a supplied Edge and appended
 * unless one held already means the same Ticket.
 */
function edgesFor(
  ticket: TicketSummary,
  all: readonly TicketSummary[],
  request: UpdateRequest,
): readonly string[] {
  const names = indexNames(all);
  const blockedBy =
    request.blocked_by === undefined
      ? incremental(ticket, names, request)
      : names.stored(request.blocked_by, ticket, ticket.blockedBy);
  const self = names.nodeOf(ticket);
  const proposed = blockedBy.map(edge => names.node(edge, ticket.effort));
  const edgesOf: EdgesOf = node => (node === self ? proposed : names.edgesFrom(node));

  const cycle = cycleThrough(self, edgesOf);
  if (cycle !== undefined) {
    throw new Error(
      `Those Edges would close a cycle: ${renderCycle(cycle)}. Nothing in a cycle is ever ` +
        'takeable, so nothing was written.',
    );
  }

  return blockedBy;
}

export function changesEdges(request: UpdateRequest): boolean {
  return (
    request.blocked_by !== undefined ||
    request.add_blocked_by !== undefined ||
    request.remove_blocked_by !== undefined
  );
}

/**
 * The stored Edges less those removed, plus those added. A removal matches a
 * stored Edge leading to the Ticket it resolves to, else one spelled the same,
 * case ignored, so a dangling Edge can be removed; one matching nothing fails
 * the whole call, naming the Edges held, so the caller corrects in one turn.
 */
function incremental(
  ticket: TicketSummary,
  names: Names,
  request: UpdateRequest,
): readonly string[] {
  const effort = ticket.effort;
  const key = (edge: string): string => names.node(edge, effort).toLowerCase();

  let kept: readonly string[] = ticket.blockedBy;
  for (const reference of request.remove_blocked_by ?? []) {
    const leads = names.edge(reference, effort).length > 0;
    const matches = (edge: string): boolean =>
      (leads && key(edge) === key(reference)) || edge.toLowerCase() === reference.toLowerCase();
    // Judged against the stored list, so a repeat within one call removes once.
    if (!ticket.blockedBy.some(matches)) throw notHeld(ticket, names, reference);
    kept = kept.filter(edge => !matches(edge));
  }

  const held = new Set(kept.map(key));
  const added = names
    .stored(request.add_blocked_by ?? [], ticket, ticket.blockedBy)
    .filter(edge => !held.has(key(edge)));
  return [...kept, ...added];
}

/**
 * A removal matching no stored Edge. A Board's rendering of one it holds —
 * `T9@beta`, `name?` — is display, never input, so the message names the
 * stored form to pass instead.
 */
function notHeld(ticket: TicketSummary, names: Names, reference: string): Error {
  const subject = `${shownName(ticket)} holds no Edge to ${onOneLine(reference)}, so nothing was written.`;
  const shown = ticket.blockedBy.find(
    edge => renderEdge(edge, ticket, names).toLowerCase() === reference.toLowerCase(),
  );
  if (shown !== undefined) {
    const stored = onOneLine(shown);
    return new Error(
      `${subject} '${onOneLine(reference)}' is how a Board shows the Edge ${stored}; pass ` +
        (stored === shown ? `'${stored}'.` : 'the text that JSON string stands for.'),
    );
  }
  const held =
    ticket.blockedBy.length === 0 ? '(none)' : ticket.blockedBy.map(onOneLine).join(', ');
  return new Error(`${subject} Its Edges: ${held}.`);
}

/**
 * Claiming is compare-and-set. A Ticket someone else holds is refused rather
 * than taken, so two parallel sessions can never both believe they hold it.
 * Only a `claimed` Ticket is held: a hand edit that set `status: open` may leave
 * its old holder in the file, and that is no claim.
 * Re-claiming your own is allowed: it renews `claimed_at`, a claim's only
 * renewal, and {@link alreadyHeld} says so.
 */
function claimEdit(ticket: TicketSummary, by: string, now: string): TicketEdit {
  if (ticket.status === 'claimed' && ticket.claimedBy !== undefined && ticket.claimedBy !== by) {
    throw new Error(
      `${shownName(ticket)} is already claimed by ${onOneLine(ticket.claimedBy)}` +
        `${ticket.claimedAt === undefined ? '' : ` since ${proseOnOneLine(ticket.claimedAt)}`}. ` +
        'Claims are never auto-released; use release or take it up with the holder.',
    );
  }
  if (ticket.status === 'resolved' || ticket.status === 'dropped') {
    throw new Error(
      `${shownName(ticket)} is already ${ticket.status}, so there is nothing to claim.`,
    );
  }

  return { status: 'claimed', claimedBy: by, claimedAt: now };
}

/**
 * Reopening archives what closed the Ticket in a server-authored comment, then
 * clears the fields that made it closed so the Frontier can take it again. Both
 * are archived whichever Status it had, since a Ticket resolved and then
 * dropped holds both and both are cleared. So is the answer, or the next
 * resolve would replace it and say nothing; the body does not reach this layer,
 * so the driver moves it.
 */
function reopenEdit(ticket: TicketSummary, reason: string): TicketEdit {
  if (ticket.status !== 'resolved' && ticket.status !== 'dropped') {
    throw new Error(
      `${shownName(ticket)} is ${ticket.status}, so it cannot be reopened — only resolved or ` +
        'dropped Tickets can.',
    );
  }

  const comment = [
    archived('Reopened', reason),
    archived('Previous dropped_reason', ticket.droppedReason),
    archived('Previous answer_gist', ticket.answerGist),
  ]
    .filter(line => line !== undefined)
    .join('\n');
  return {
    status: 'open',
    answerGist: null,
    droppedReason: null,
    claimedBy: null,
    claimedAt: null,
    comment,
    moveAnswerBelow: comment,
  };
}

/** A text under its label. Lines after the first are quoted, or one could open a section in the log. */
function archived(label: string, text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  const [first = '', ...more] = text.split('\n');
  return `${label}: ${first}${more.length === 0 ? '' : `\n${quoteLines(more)}`}`;
}

/** Release clears a claim without touching what closed the Ticket, if anything did. */
function releaseEdit(ticket: TicketSummary): TicketEdit {
  if (ticket.status !== 'claimed') {
    throw new Error(
      `${shownName(ticket)} is ${ticket.status}, so its claim cannot be released — only claimed ` +
        'Tickets can.',
    );
  }

  return { status: 'open', claimedBy: null, claimedAt: null };
}

/**
 * What a claim says when `read`, the Ticket as the write found it, was already
 * held: claimed, not merely naming a holder a hand edit left on an open one.
 * Only its own holder gets that far, but two sessions passing one `by` are one
 * holder here, so the second is told rather than left to believe it took the
 * Ticket. The earlier time shows as stored, and only when it reads as one.
 */
function alreadyHeld(read: TicketSummary): string | undefined {
  if (read.status !== 'claimed' || read.claimedBy === undefined) return undefined;
  const since =
    read.claimedAt === undefined || Number.isNaN(Date.parse(read.claimedAt))
      ? ''
      : ` since ${onOneLine(flat(read.claimedAt))}`;
  return `already held by ${onOneLineOrFlat(read.claimedBy)}${since}`;
}

/** Why an Edge holds: it names no Ticket, or the Status of each claimant not resolved. */
function whyHeld({ claimants }: Hold): string {
  if (claimants.length === 0) return 'no such Ticket';
  const unresolved = new Set(
    claimants.map(({ status }) => status).filter(status => status !== 'resolved'),
  );
  return [
    ...(claimants.length > 1 ? ['duplicated'] : []),
    ...[...unresolved].map(status => (status === 'dropped' ? 'dropped, never unblocks' : status)),
  ].join(', ');
}

/**
 * What a claim says beyond the Status it set: that the Ticket was already held,
 * and which blockers would have kept it off the Frontier. Nothing on a fresh
 * claim of a takeable Ticket.
 *
 * Neither refuses. `scan` is as stale about other Tickets as a Board, unless the
 * call changed Edges and the driver read the workspace to settle them, and a
 * blocked Ticket may be claimed on purpose. The Edges are those written, and
 * every Status is as read, so a Ticket blocked by itself does not give the
 * Status this claim set as the reason.
 */
export function claimEffect(
  scan: readonly TicketSummary[],
  read: TicketSummary,
  written: TicketSummary,
): string | undefined {
  const names = indexNames(scan);
  const holds = holding(written, names).map(
    hold => `${renderEdge(hold.edge, written, names)} (${whyHeld(hold)})`,
  );
  const lines = [
    alreadyHeld(read),
    holds.length === 0 ? undefined : `claimed while blocked by: ${firstNamed(holds, ', ')}`,
  ].filter(line => line !== undefined);
  return lines.length === 0 ? undefined : lines.join('\n');
}

/** In place of the text a claim returns, when the read after the write did not give it. */
export function claimTextUnread(reason: string): string {
  return `claimed, but its text could not be read, so call get_tickets: ${proseOnOneLine(reason)}`;
}

/**
 * What a resolve or a drop says when `read`, the Ticket as the write found it,
 * was closed already: the Status it had, and the stored text this call replaced.
 * Judged by what the call set, never by the Ticket read back after the write,
 * which another process may have moved on by then. Nobody can be named, since
 * closing a Ticket clears its holder. Nothing when the call left the Status and
 * that text as they were, because agents repeat calls. A gist under a drop, or a
 * reason under a resolve, stays in the file, so it is not repeated.
 */
function alreadyClosed(
  read: TicketSummary,
  { resolve, drop }: Pick<UpdateRequest, 'resolve' | 'drop'>,
  replacedAnswer: boolean,
): string | undefined {
  if (read.status !== 'resolved' && read.status !== 'dropped') return undefined;
  const [status, key, before, set] =
    resolve === undefined
      ? ['dropped', 'dropped_reason', read.droppedReason, drop?.reason]
      : ['resolved', 'answer_gist', read.answerGist, resolve.answer_gist];
  // A stored field is read trimmed, so what was set is compared trimmed.
  const same = before === set?.trim();
  if (read.status === status && same && !replacedAnswer) return undefined;

  const replaced = [
    replacedAnswer ? 'the text under ## Answer' : undefined,
    // Last, so nothing it holds can read as more of the line.
    before === undefined || same ? undefined : `${key}=${proseOnOneLine(before)}`,
  ].filter(part => part !== undefined);
  return `already ${read.status}${replaced.length === 0 ? '' : `; this replaced ${replaced.join(' and ')}`}`;
}

/** What a resolve or a drop says beyond the Status it set; nothing when neither line applies. */
export function closeEffect(
  scan: readonly TicketSummary[],
  read: TicketSummary,
  written: TicketSummary,
  request: Pick<UpdateRequest, 'resolve' | 'drop'>,
  replacedAnswer: boolean,
): string | undefined {
  const lines = [
    alreadyClosed(read, request, replacedAnswer),
    graphEffect(scan, read, written),
  ].filter(line => line !== undefined);
  return lines.length === 0 ? undefined : lines.join('\n');
}

/**
 * What a resolve or a drop did to the Tickets naming this one, from the scan
 * the write was checked against with `written` in place of `read`, so the two
 * Frontiers compared differ by this write alone and no file is read for it.
 *
 * A resolve names the dependents it made takeable; one still held by another
 * blocker, a duplicate's other claimant included, is not. A dropped blocker
 * never satisfies an Edge, so a drop names the open and claimed dependents it
 * left waiting on it.
 */
function graphEffect(
  scan: readonly TicketSummary[],
  read: TicketSummary,
  written: TicketSummary,
): string | undefined {
  const after = scan.map(ticket => (ticket === read ? written : ticket));
  const dependents = indexNames(after).dependents(written);

  let named: readonly TicketSummary[];
  let label: string;
  if (written.status === 'resolved') {
    const before = frontierOf(scan);
    const now = frontierOf(after);
    named = dependents.filter(ticket => now.has(ticket) && !before.has(ticket));
    label = 'now takeable';
  } else if (written.status === 'dropped' && read.status !== 'dropped') {
    named = dependents.filter(ticket => ticket.status === 'open' || ticket.status === 'claimed');
    label = 'now blocked by a dropped Ticket, which never unblocks';
  } else {
    return undefined;
  }
  return named.length === 0
    ? undefined
    : `${label}: ${renderNamedFrom(named, written.effort, ', ')}`;
}

/**
 * The Edges a write left, as a Board renders a blocker, resolved against the
 * workspace the driver settled them on with `written` in place of its own read.
 * Shown on every call that changes Edges, so a replace that drops some is
 * visible in its result.
 */
export function edgesLine(scan: readonly TicketSummary[], written: TicketSummary): string {
  const same = (ticket: TicketSummary): boolean =>
    ticket.effort === written.effort && ticket.name === written.name;
  const names = indexNames(scan.map(ticket => (same(ticket) ? written : ticket)));
  return `blocked_by=${written.blockedBy.map(edge => renderEdge(edge, written, names)).join(',')}`;
}

export function renderUpdate(
  ticket: TicketSummary,
  warnings: readonly string[] = [],
  effect?: string,
  edges?: string,
  outcome: 'updated' | 'unchanged' = 'updated',
): string {
  const fields = [
    `status=${ticket.status}`,
    ticket.claimedBy === undefined ? undefined : `claimed_by=${onOneLine(ticket.claimedBy)}`,
    ticket.claimedAt === undefined ? undefined : `claimed_at=${proseOnOneLine(ticket.claimedAt)}`,
    ticket.answerGist === undefined
      ? undefined
      : `answer_gist=${proseOnOneLine(ticket.answerGist)}`,
    ticket.droppedReason === undefined
      ? undefined
      : `dropped_reason=${proseOnOneLine(ticket.droppedReason)}`,
  ].filter(field => field !== undefined);

  const body = [`${shownName(ticket)} ${outcome}`, fields.join('  '), edges, effect]
    .filter(line => line !== undefined)
    .join('\n');
  if (warnings.length === 0) return body;
  return `${body}\nwarnings:\n${warnings.map(warning => `- ${warning}`).join('\n')}`;
}
