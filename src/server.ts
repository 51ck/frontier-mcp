import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  McpServer,
  type CallToolResult,
  type StandardSchemaWithJSON,
  type ToolCallback,
  type ToolAnnotations,
} from '@modelcontextprotocol/server';

import type { TicketSummary } from './domain.ts';
import { indexNames } from './names.ts';
import { onOneLine, withPathsOnOneLine } from './one-line.ts';
import { createDriverRegistry, type DriverRegistry } from './driver-registry.ts';
import { createMarkdownDriver } from './storage/markdown/driver.ts';
import type { StorageDriver, TicketWriteResult } from './storage/driver.ts';
import { NoSuchMap, NoSuchTicket, RevisionMismatch } from './storage/driver.ts';
import {
  checkTrackerDescription,
  checkTrackerInputSchema,
  renderCheck,
} from './tools/check-tracker.ts';
import { renderDiagnostic } from './tools/diagnostics.ts';
import {
  createTicketsDescription,
  createTicketsInputSchema,
  planBatch,
  renderCreated,
} from './tools/create-tickets.ts';
import { editMapDescription, editMapInputSchema, mapEditFor, renderMap } from './tools/edit-map.ts';
import {
  editSpecDescription,
  editSpecInputSchema,
  renderSpec,
  specDescription,
  specInputSchema,
  type EditSpecInput,
} from './tools/edit-spec.ts';
import {
  boardFor,
  getBoardDescription,
  getBoardInputSchema,
  renderBoard,
} from './tools/get-board.ts';
import {
  assertNarrowed,
  hasFilter,
  renderFound,
  textsOf,
  type Workspace,
} from './tools/find-tickets.ts';
import {
  getTicketsDescription,
  getTicketsInputSchema,
  renderExcluded,
  renderTickets,
} from './tools/get-tickets.ts';
import {
  listEffortsDescription,
  listEffortsInputSchema,
  renderEfforts,
  renderNoTracker,
} from './tools/list-efforts.ts';
import { withWorkspace } from './tools/workspace-line.ts';
import {
  claimEffect,
  closeEffect,
  claimTextUnread,
  editFor,
  changesEdges,
  edgesLine,
  renderUpdate,
  updateTicketDescription,
  updateTicketInputSchema,
} from './tools/update-ticket.ts';
import { readTrackerDoc, TRACKER_DOC_URI } from './tracker-doc.ts';
import {
  locateWorkspace,
  resolveWorkspace,
  workspaceDirectory,
  type WorkspaceContext,
} from './workspace.ts';

export const SERVER_NAME = 'frontier';

/**
 * The version the handshake reports, read from `package.json` rather than
 * written out here.
 *
 * A release bumps `package.json` and touches nothing in `src`, so a literal is
 * correct only until the next release and then misreports every published
 * build — silently, because nothing compares the two. The handshake is the one
 * place a client learns which build it is talking to, so it has to come from
 * the file that actually gets bumped.
 *
 * Resolved from this module rather than the working directory, for the same
 * reason {@link readTrackerDoc} is: the server runs from the user's repo, not
 * from its own install. `package.json` ships in every npm tarball regardless of
 * the `files` field, and sits one level above both `src/` and `dist/`.
 */
export const SERVER_VERSION: string = readPackageVersion();

function readPackageVersion(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const { version } = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')) as {
    version: string;
  };
  return version;
}

/**
 * What a client puts in front of its agent at session start. Claude Code shows
 * it while most tool schemas are still deferred, so it is the one place that can
 * tie a question about Tickets to these tools before the agent opens the files.
 * Every session pays for it: 200 tokens, as bytes over four, is the ceiling,
 * and a client's wrapping comes on top.
 *
 * A workspace holding an unfinished Ticket gets more, up to 325 in all: that
 * `list_efforts` shows those Tickets and a claim returns the text, a passage for
 * a request that names none, and the commit. No other workspace gets it: its
 * `list_efforts` shows no Ticket, and an agent spends rounds finding out that the
 * passage does not apply, up to 40% of a small session's cost in pilots.
 *
 * It names arguments because a model may call a deferred tool without loading
 * its schema first. `session` is random per server process, because models told
 * to invent random characters were measured inventing the same ones, and two
 * sessions sharing a `by` are one holder. The agent adds characters of its own
 * for a client that serves several conversations from one process.
 */
function serverInstructions(session: string, unfinishedTickets: boolean): string {
  const find = unfinishedTickets
    ? `- What is next, or by topic: \`list_efforts\` shows the unfinished ones, \`>\` what is takeable. Claim it unread: the claim returns its text.
- What was done or decided: \`get_board { effort }\`.`
    : `- By topic, or what is next: \`list_efforts\`, then \`get_board { effort }\`; \`>\` marks what is takeable.`;
  const unnamed = unfinishedTickets
    ? `Before you add or fix program behaviour, not docs, call \`list_efforts\`, even if nobody named a Ticket: if an open one describes the work, claim it. If none does, just build; if another session holds it, ask first. Do only what was asked: if the Ticket wants more, never \`resolve\`; \`comment\` what is left with \`release: true\`.\n`
    : '';
  const commit = unfinishedTickets
    ? ' Then commit its file with the code. If your calls run in order, send both in one message.'
    : '';
  return `These tools serve the Tickets in a repository's \`.scratch/\`. Asked about a Ticket, a Ticket id, or what to work on next, call them first. Do not list, search or read \`.scratch/\` yourself:
- By id or name: \`get_tickets { ids: [...] }\`.
${find}
Only if they show no Tickets, or not the one asked for, read the files: unmarked ones are not served.
${unnamed}In a checkout the session did not start in, pass its path as \`root\` on every call.
Before work, \`update_ticket { id, claim: { by } }\`, \`by\` being \`<agent name>-${session}-<4 random characters>\` all session. If another holds it, do not start: take another or ask.
When done, before reporting, \`update_ticket\`: \`tick\` each criterion you verified, and \`resolve\`.${commit}`;
}

/**
 * The tools Claude Code loads at session start where a Ticket is unfinished,
 * instead of deferring them until a search costs a request: those that find,
 * read, change and create Tickets. The others stay deferred, because every
 * session pays for a loaded schema. `"alwaysLoad": false` on the server's entry in
 * the client's configuration defers them all again.
 */
const LOADED_AT_START: ReadonlySet<string> = new Set([
  'list_efforts',
  'get_tickets',
  'update_ticket',
  'create_tickets',
]);

export interface CreateServerOptions {
  /** The server process's working directory. */
  readonly cwd?: string;
  readonly env?: Readonly<Partial<Record<string, string>>>;
  /**
   * The storage driver to bind to a workspace. Markdown in v1; the seam is here
   * so a SQLite driver can be swapped in without touching the tool layer.
   */
  readonly createDriver?: (root: string) => StorageDriver;
  /**
   * Debounce filesystem watcher events in the default markdown driver. Tests
   * may shorten it, or push it past the test to pin what a read actually read.
   * Ignored when `createDriver` is supplied — a driver constructs its own.
   */
  readonly watcherDebounceMs?: number;
  /**
   * Watch directory by directory, as on Linux, whatever the platform, so a
   * test on macOS runs the mode Linux runs. Only `true` exists: no value can
   * select the recursive watch where it is not native (T99). Ignored when
   * `createDriver` is supplied.
   *
   * @internal
   */
  readonly watcherPerDirectory?: true;
}

export interface FrontierMCP {
  /**
   * Built on first access, which fixes the instructions its handshake sends and
   * which tools load at session start, so `await warmUp()` comes first.
   * Destructuring `server` from the result of `createFrontierMCP()` is such an
   * access: it loses what a workspace with an unfinished Ticket gets, and nothing
   * reports it.
   */
  readonly server: McpServer;
  /**
   * Scan the session's own workspace, before `server` is first read. Calls
   * resolve their own workspace anyway, so a failure here is not fatal — it
   * forfeits the warm start, and the part of the instructions and the tools
   * loaded at session start that only a workspace holding an unfinished Ticket
   * gets.
   */
  warmUp(): Promise<void>;
  /** Close every open driver and the transport. */
  close(): Promise<void>;
}

/** Injectable so a test can pin the moment a claim was taken. */
/** Every schema key, reserved from `extra` and `drop_keys`: the contract's own list, so a new field is reserved with no change here. */
function reservedKeys(driver: StorageDriver): ReadonlySet<string> {
  return new Set(driver.contract().fields.map(field => field.key));
}

function unknownEffort(
  slug: string,
  workspace: string,
  known: readonly { readonly slug: string }[],
): Error {
  return new Error(
    `No Effort '${onOneLine(slug)}' in ${onOneLine(workspace)}. ` +
      `Known: ${known.map(effort => onOneLine(effort.slug)).join(', ') || '(none)'}`,
  );
}

/** The workspace as the driver holds it, for a call that looks nothing up in a body. */
async function listedWorkspace(driver: StorageDriver): Promise<Workspace> {
  const [efforts, tickets] = await Promise.all([driver.listEfforts(), driver.listTickets()]);
  // Asked last: they are about the scan the two lists were read from.
  return { efforts, tickets, warnings: driver.workspaceWarnings(), places: undefined };
}

/** What `get_tickets` returns for these names, and the read it was rendered from. */
async function readText(
  driver: StorageDriver,
  ids: readonly string[],
  sections?: readonly string[],
): Promise<Awaited<ReturnType<StorageDriver['readTickets']>> & { readonly text: string }> {
  const read = await driver.readTickets(ids);
  return { ...read, text: renderTickets(ids, read.tickets, read.diagnostics, read.all, sections) };
}

/**
 * The end of a claim's result: the Ticket as `get_tickets` returns it, read
 * after the write. The claim has landed by now, so nothing here may fail the
 * call; a text that cannot be read is one line saying so.
 */
async function claimedText(
  driver: StorageDriver,
  address: string,
  claimed: TicketSummary,
): Promise<string> {
  try {
    const { tickets, diagnostics, text } = await readText(driver, [address]);
    if (tickets.some(({ effort, name }) => effort === claimed.effort && name === claimed.name)) {
      return `\n\n${text}`;
    }
    // Another Ticket may answer to the name. A file that cannot be opened is
    // diagnosed under its filename, so one named by its id has no Diagnostic here.
    const why = (diagnostics.get(address) ?? []).map(renderDiagnostic).join('; ');
    const notFound =
      'the read after the write did not find this Ticket; ' +
      'check_tracker lists files the server cannot use';
    return `\n${claimTextUnread(why || notFound)}`;
  } catch (error) {
    const shown = withPathsOnOneLine(error);
    return `\n${claimTextUnread(shown instanceof Error ? shown.message : String(shown))}`;
  }
}

function now(): string {
  return new Date().toISOString();
}

function buildServer(
  context: WorkspaceContext,
  registry: DriverRegistry,
  unfinishedTickets: boolean,
): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    // `listChanged` is stated on both rather than defaulted: v2 advertises a
    // declared `tools: {}` / `resources: {}` as `listChanged: true` at
    // construction, and this server sends neither notification. The one
    // resource is static packaged configuration and the tool set is fixed at
    // build time, so advertising either would invite a client to wait for an
    // update that never comes.
    {
      capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
      instructions: serverInstructions(randomBytes(3).toString('hex'), unfinishedTickets),
    },
  );

  // Every tool registers here, so a filesystem error none of them expects
  // still cannot carry a stored filename's line break into the result.
  const registerTool = <Input extends StandardSchemaWithJSON>(
    name: string,
    config: {
      title: string;
      description: string;
      inputSchema: Input;
      annotations: ToolAnnotations;
    },
    handler: (args: StandardSchemaWithJSON.InferOutput<Input>) => Promise<CallToolResult>,
  ) =>
    server.registerTool(
      name,
      unfinishedTickets && LOADED_AT_START.has(name)
        ? { ...config, _meta: { 'anthropic/alwaysLoad': true } }
        : config,
      (async (args: StandardSchemaWithJSON.InferOutput<Input>) => {
        try {
          return await handler(args);
        } catch (error) {
          throw withPathsOnOneLine(error);
        }
      }) as ToolCallback<Input>,
    );

  server.registerResource(
    'tracker-doc',
    TRACKER_DOC_URI,
    {
      title: 'Issue tracker reference',
      description:
        'The full reference: tracker conventions, FrontierMCP tool mapping, and the file conventions that work without the server. Open it for what the tool descriptions do not cover.',
      mimeType: 'text/markdown',
    },
    async () => ({
      contents: [{ uri: TRACKER_DOC_URI, mimeType: 'text/markdown', text: readTrackerDoc() }],
    }),
  );

  registerTool(
    'list_efforts',
    {
      title: 'List Efforts',
      description: listEffortsDescription,
      inputSchema: listEffortsInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ root }) => {
      const { root: workspace, resolvedBy } = locateWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const absent = driver.absentStorage();
      if (absent !== undefined) {
        return {
          content: [
            {
              type: 'text',
              text: renderNoTracker(workspace, SERVER_VERSION, resolvedBy, absent),
            },
          ],
        };
      }
      const [efforts, tickets] = await Promise.all([driver.listEfforts(), driver.listTickets()]);

      return {
        content: [
          {
            type: 'text',
            text: renderEfforts(workspace, SERVER_VERSION, efforts, tickets),
          },
        ],
      };
    },
  );

  registerTool(
    'get_board',
    {
      title: 'Get Board',
      description: getBoardDescription,
      inputSchema: getBoardInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ effort: slug, root, ...filters }) => {
      assertNarrowed(slug, filters);
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const texts = textsOf(filters);
      if (texts.length > 0 && driver.searchBodies === undefined) {
        throw new Error(
          'Nothing was searched: the storage driver of this server cannot look a text up in ' +
            'the bodies of Tickets. Leave out match and match_any.',
        );
      }
      // One read either way: a search answers from its own, which the cached scan may lag behind.
      const read =
        (texts.length > 0 ? await driver.searchBodies?.(texts) : undefined) ??
        (await listedWorkspace(driver));
      const { efforts, tickets, warnings } = read;

      const effort = efforts.find(candidate => candidate.slug === slug);
      if (slug !== undefined && effort === undefined) {
        throw unknownEffort(slug, workspace, efforts);
      }

      const text =
        effort === undefined || hasFilter(filters)
          ? renderFound(read, effort, filters)
          : renderBoard(boardFor(effort, tickets, warnings));
      return { content: [{ type: 'text', text }] };
    },
  );

  registerTool(
    'get_tickets',
    {
      title: 'Get Tickets',
      description: getTicketsDescription,
      inputSchema: getTicketsInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ ids, sections, root }) => {
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const { text } = await readText(driver, ids, sections);
      return { content: [{ type: 'text', text }] };
    },
  );

  registerTool(
    'create_tickets',
    {
      title: 'Create Tickets',
      description: createTicketsDescription,
      inputSchema: createTicketsInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ effort, create, tickets, root }) => {
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);

      // Every name and reference is settled before anything is written, so a
      // refusal — a taken name, a cycle — leaves the workspace exactly as it
      // was. The driver runs the same rules again on a fresh read.
      const { drafts, settle } = planBatch(
        tickets,
        await driver.listTickets(),
        effort,
        tickets.some(ticket => ticket.extra !== undefined) ? reservedKeys(driver) : new Set(),
      );
      const created = await driver.createTickets(effort, drafts, {
        createEffort: create === true,
        settle,
      });

      // The files have landed: a scan that fails now must not turn a completed
      // creation into a reported failure, so the result goes out without Edges.
      const names = await driver.listTickets().then(indexNames, () => undefined);

      return {
        content: [
          { type: 'text', text: withWorkspace(workspace, renderCreated(effort, created, names)) },
        ],
      };
    },
  );

  registerTool(
    'update_ticket',
    {
      title: 'Update Ticket',
      description: updateTicketDescription,
      inputSchema: updateTicketInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({
      id,
      claim,
      resolve,
      drop,
      reopen,
      release,
      status,
      triage,
      blocked_by,
      add_blocked_by,
      remove_blocked_by,
      tags,
      comment,
      tick,
      add_criteria,
      edit_text,
      drop_keys,
      extra,
      title,
      kind,
      type,
      root,
    }) => {
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const tickets = await driver.listTickets();
      // A marked file excluded for its faults is never written; say why, not just "no Ticket".
      if (indexNames(tickets).input(id).length === 0) {
        const diagnostics = (await driver.diagnosticsFor([id])).get(id) ?? [];
        if (diagnostics.length > 0) {
          throw new Error(`Nothing was written: ${renderExcluded(id, diagnostics)}`);
        }
      }

      const request = {
        claim,
        resolve,
        drop,
        reopen,
        release,
        status,
        triage,
        blocked_by,
        add_blocked_by,
        remove_blocked_by,
        tags,
        comment,
        tick,
        add_criteria,
        edit_text,
        drop_keys,
        extra,
        title,
        kind,
        type,
      };
      if (edit_text !== undefined && driver.appliesTextEdits !== true) {
        throw new Error('Nothing was written: the storage driver of this server has no edit_text.');
      }
      const reserved =
        extra === undefined && drop_keys === undefined ? new Set<string>() : reservedKeys(driver);
      const find = (from: readonly TicketSummary[]): readonly [TicketSummary, number, string] => {
        const names = indexNames(from);
        const claimants = names.input(id);
        const [ticket] = claimants;
        if (ticket === undefined) throw new NoSuchTicket(id, workspace);
        return [ticket, claimants.length, names.addressOf(ticket)];
      };

      const [ticket, claimants, address] = find(tickets);
      // Two claimants: the driver refuses with the files named, which only it
      // knows, so ask it before any rule judges the first claimant. Asking
      // writes nothing, so a duplicate already fixed by hand is never rewritten.
      if (claimants > 1) await driver.assertAddressable(id);

      // Edges are settled against other Tickets, which the revision does not
      // guard, so the driver settles them again on the read it writes from.
      const at = now();
      const settle = !changesEdges(request)
        ? undefined
        : (fresh: readonly TicketSummary[]) =>
            editFor(find(fresh)[0], fresh, request, at, reserved);

      let written: TicketWriteResult;
      try {
        written = await driver.updateTicket(
          address,
          editFor(ticket, tickets, request, at, reserved),
          ticket.revision,
          settle,
        );
      } catch (error) {
        if (!(error instanceof RevisionMismatch)) throw error;

        // The Ticket moved under us. Re-read and re-validate, but only to
        // explain why: most often a parallel session claimed it, and "already
        // claimed by agent-3" is the useful message. The write is never
        // retried — a mismatch may equally be somebody's hand edit, and
        // overwriting that is exactly what the check exists to prevent.
        const fresh = await driver.listTickets();
        editFor(find(fresh)[0], fresh, request, now(), reserved);
        throw error;
      }

      // Edges changed by this call are judged on the read they were settled on.
      const against = written.settledAgainst ?? tickets;
      const edges = changesEdges(request) ? edgesLine(against, written.ticket) : undefined;
      // The driver found the Ticket already as asked and wrote nothing, so the
      // result names no workspace, as a read does not.
      if (written.unchanged === true) {
        return {
          content: [
            {
              type: 'text',
              text: renderUpdate(written.ticket, [], undefined, edges, 'unchanged'),
            },
          ],
        };
      }

      let effect: string | undefined;
      if (claim !== undefined) effect = claimEffect(against, ticket, written.ticket);
      else if (resolve !== undefined || drop !== undefined) {
        effect = closeEffect(
          tickets,
          ticket,
          written.ticket,
          request,
          written.replacedAnswer === true,
        );
      }

      const result = withWorkspace(
        workspace,
        renderUpdate(written.ticket, written.warnings, effect, edges),
      );
      const text =
        claim === undefined
          ? result
          : `${result}${await claimedText(driver, address, written.ticket)}`;
      return { content: [{ type: 'text', text }] };
    },
  );

  registerTool(
    'edit_map',
    {
      title: 'Edit Map',
      description: editMapDescription,
      inputSchema: editMapInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({
      effort,
      create,
      destination,
      notes,
      add_fog,
      graduate_fog,
      rule_out,
      expected_revision,
      root,
    }) => {
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const edit = mapEditFor({ destination, notes, add_fog, graduate_fog, rule_out });
      const mutating = Object.keys(edit).length > 0;

      // create alone is for starting a missing Effort/Map — not a flag to send
      // on every call. With no section fields, an existing Map is a plain read
      // (no expected_revision); only a missing Map takes the write path.
      let document;
      let wrote = mutating;
      if (!mutating) {
        try {
          document = await driver.readMap(effort);
        } catch (error) {
          if (!(create === true && error instanceof NoSuchMap)) throw error;
          document = await driver.editMap(effort, edit, undefined, { createEffort: true });
          wrote = true;
        }
      } else {
        document = await driver.editMap(effort, edit, expected_revision, {
          createEffort: create === true,
        });
      }

      const rendered = renderMap(effort, document);
      return {
        content: [{ type: 'text', text: wrote ? withWorkspace(workspace, rendered) : rendered }],
      };
    },
  );

  const specAnnotations: ToolAnnotations = {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  };
  const editSpec = async ({
    effort,
    create,
    content,
    expected_revision,
    root,
  }: EditSpecInput): Promise<CallToolResult> => {
    const workspace = resolveWorkspace(root, context);
    const driver = registry.forWorkspace(workspace);

    const document =
      content === undefined
        ? await driver.readSpec(effort)
        : await driver.putSpec(effort, content, expected_revision, {
            createEffort: create === true,
          });

    const wrote = content !== undefined;

    const rendered = renderSpec(effort, document);
    return {
      content: [{ type: 'text', text: wrote ? withWorkspace(workspace, rendered) : rendered }],
    };
  };

  registerTool(
    'edit_spec',
    {
      title: 'Edit Spec',
      description: editSpecDescription,
      inputSchema: editSpecInputSchema,
      annotations: specAnnotations,
    },
    editSpec,
  );

  // The old name, until the next major. Listed, because a client offers its
  // model only what tools/list holds.
  registerTool(
    'spec',
    {
      title: 'Spec (deprecated)',
      description: specDescription,
      inputSchema: specInputSchema,
      annotations: specAnnotations,
    },
    editSpec,
  );

  registerTool(
    'check_tracker',
    {
      title: 'Check Tracker',
      description: checkTrackerDescription,
      inputSchema: checkTrackerInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    // A read, so it names no workspace (T11).
    async ({ effort, root }) => {
      const workspace = resolveWorkspace(root, context);
      const driver = registry.forWorkspace(workspace);
      const found = await driver.trackerDiagnostics();
      const efforts = found.filter(entry => entry.effort);
      if (effort !== undefined && !efforts.some(entry => entry.slug === effort)) {
        throw unknownEffort(effort, workspace, efforts);
      }
      const inScope = found.filter(
        entry => effort === undefined || (entry.effort && entry.slug === effort),
      );
      return {
        content: [{ type: 'text', text: renderCheck(driver.contract(), inScope, effort) }],
      };
    },
  );

  return server;
}

export function createFrontierMCP(options: CreateServerOptions = {}): FrontierMCP {
  const context: WorkspaceContext = {
    cwd: options.cwd ?? process.cwd(),
    env: options.env ?? process.env,
  };
  const registry = createDriverRegistry(
    options.createDriver ??
      (root =>
        createMarkdownDriver(root, {
          ...(options.watcherDebounceMs === undefined
            ? {}
            : { watcherDebounceMs: options.watcherDebounceMs }),
          ...(options.watcherPerDirectory === undefined
            ? {}
            : { watcherPerDirectory: options.watcherPerDirectory }),
        })),
    workspaceDirectory,
  );

  // The SDK takes the instructions at construction and has no setter, so the
  // server is built on first use, after the warm-up scan that decides them.
  let unfinishedTickets = false;
  let server: McpServer | undefined;

  return {
    get server() {
      server ??= buildServer(context, registry, unfinishedTickets);
      return server;
    },
    async warmUp() {
      const driver = registry.forWorkspace(resolveWorkspace(undefined, context));
      const [, tickets] = await Promise.all([driver.listEfforts(), driver.listTickets()]);
      unfinishedTickets = tickets.some(
        ticket => ticket.status === 'open' || ticket.status === 'claimed',
      );
    },
    async close() {
      registry.closeAll();
      await server?.close();
    },
  };
}
