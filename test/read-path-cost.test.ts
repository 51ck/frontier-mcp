import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { SERVER_VERSION } from '../src/server.ts';
import { ticket as fixtureTicket } from './support/fixtures.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  makeLegacyWorkspace,
  makeMarkedWorkspace,
  type ConnectedFrontier,
  type FixtureTree,
} from './support/harness.ts';
import { tokens } from './support/tokens.ts';

afterEach(cleanupFixtures);

/** Every file under a directory, recursively, as path -> contents. */
async function snapshot(dir: string): Promise<Map<string, string>> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  const paths = entries
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name))
    .toSorted();

  const stamped = await Promise.all(
    paths.map(async path => {
      const [info, contents] = await Promise.all([stat(path), readFile(path, 'utf8')]);
      return [path, `${String(info.size)}:${info.mtimeMs.toString()}:${contents}`] as const;
    }),
  );

  return new Map(stamped);
}

/**
 * The telegram fixture again as `create_tickets` writes it: the same fifteen
 * titles, the same Edges between them, each Ticket named for what it is. The
 * fixture's Tickets carry ids, so its own measurements say nothing about what
 * a Board of names costs.
 */
const NAMED_TELEGRAM = [
  ['group-boot', 'Grammy group boot', []],
  ['identity-bridge', 'Identity bridge', ['group-boot']],
  ['inbound-events', 'Inbound event → Session hub', ['identity-bridge']],
  ['outbound-send', 'Outbound send path', ['group-boot']],
  ['inline-keyboard', 'askWithOptions → inline keyboard', ['inbound-events', 'outbound-send']],
  ['reminder-delivery', 'Reminder delivery', ['inline-keyboard']],
  ['button-checkin', 'Button Check-in → core verbs', ['inline-keyboard', 'reminder-delivery']],
  ['freetext-checkin', 'Free-text Check-in handoff', ['inbound-events']],
  ['settings-command', '`/settings` (admins)', ['identity-bridge', 'outbound-send']],
  [
    'checklist-membership',
    'Checklist join / leave commands',
    ['identity-bridge', 'outbound-send', 'settings-command'],
  ],
  ['day-summary', 'Day Summary delivery', ['outbound-send']],
  [
    'scheduler-loop',
    'Scheduler loop in telegram process',
    ['reminder-delivery', 'button-checkin', 'day-summary'],
  ],
  [
    'reminder-chrome',
    'Reminder chrome hygiene',
    ['outbound-send', 'reminder-delivery', 'button-checkin'],
  ],
  ['help-progress', 'Help + progress command handoff', ['inbound-events', 'outbound-send']],
  [
    'character-settings',
    'Character `/settings` + force-choose + admin title',
    ['settings-command'],
  ],
] as const;

async function createNamedTelegram(frontier: ConnectedFrontier): Promise<void> {
  await frontier.call('create_tickets', {
    effort: 'telegram-named',
    create: true,
    tickets: NAMED_TELEGRAM.map(([name, title, blocked_by]) => ({
      name,
      title,
      blocked_by: [...blocked_by],
    })),
  });
}

/** What reading the Effort the old way costs: every Ticket file, whole. */
async function costOfReadingWhole(root: string, effort: string): Promise<number> {
  const issues = join(root, '.scratch', effort, 'issues');
  const names = await readdir(issues);
  const bodies = await Promise.all(names.map(async name => readFile(join(issues, name), 'utf8')));

  return tokens(bodies.join(''));
}

describe('the cost of a Board', () => {
  it('reproduces the spec measurement of what reading an Effort whole costs', async () => {
    const legacy = await makeLegacyWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const marked = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });

    // The spec's Problem Statement: telegram is 15 Tickets / 32.7 KB ~ 8.2k
    // tokens, ship-0-5-0 is 7 Tickets / 52.7 KB ~ 13k. These are the numbers the
    // whole project argues from, so they are pinned, not merely bounded.
    expect(await costOfReadingWhole(legacy, 'telegram')).toBeCloseTo(8200, -2.5);
    expect(await costOfReadingWhole(legacy, 'ship-0-5-0')).toBeCloseTo(13100, -2.5);
    // The same Tickets with schema frontmatter and the marker, which every
    // Board below is measured on: 8,661 and 13,459, the frontmatter's cost.
    expect(await costOfReadingWhole(marked, 'telegram')).toBeCloseTo(8700, -2.5);
    expect(await costOfReadingWhole(marked, 'ship-0-5-0')).toBeCloseTo(13500, -2.5);
  });

  it('answers the same question for a small, pinned fraction of that', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const measured = await Promise.all(
      (
        [
          ['telegram', 15, 15],
          ['ship-0-5-0', 30, 7],
        ] as const
      ).map(async ([effort, floor, count]) => {
        const text = await frontier.call('get_board', { effort });
        return {
          floor,
          count,
          listed: text.split('\n').filter(line => /^(> )?\S+ {2}/.test(line)).length,
          board: tokens(text),
          whole: await costOfReadingWhole(root, effort),
        };
      }),
    );

    for (const { board, whole, floor, count, listed } of measured) {
      // Every Ticket is on the Board: one that lost some would pass both bounds below.
      expect(listed).toBe(count);

      // The criterion is a comparison, so it is asserted as one: the Board is
      // measured *against* reading the same Effort whole, in one assertion.
      expect(whole / board).toBeGreaterThan(floor);

      // And pinned, not merely bounded — a Board that doubled would still clear
      // a ratio floor on an Effort this expensive, and quietly giving back the
      // saving is the regression this file exists to catch. Measured: 432 for
      // telegram, whose Tickets carry ids, and 378 for ship-0-5-0, whose seven
      // are named by their files.
      expect(board).toBeLessThan(500);
    }
  });

  it('holds for an Effort of named Tickets, at the same bodies', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const issues = join(root, '.scratch', 'telegram', 'issues');
    const files = (await readdir(issues)).toSorted();
    // Prose only: the fixture's own frontmatter is not part of what create_tickets is given.
    const bodies = await Promise.all(
      files.map(async file =>
        (await readFile(join(issues, file), 'utf8')).replace(/^---\n[\s\S]*?\n---\n/, ''),
      ),
    );

    await frontier.call('create_tickets', {
      effort: 'telegram-named',
      create: true,
      tickets: NAMED_TELEGRAM.map(([name, title, blocked_by], index) => ({
        name,
        title,
        blocked_by: [...blocked_by],
        body: bodies[index],
      })),
    });

    const board = await frontier.call('get_board', { effort: 'telegram-named' });
    const whole = await costOfReadingWhole(root, 'telegram-named');

    // Every line opens with a name and no Ticket is unnamed.
    for (const [name, title] of NAMED_TELEGRAM) expect(board).toContain(`${name}  ${title}`);
    expect(board).not.toContain('warnings:');

    // The same Board with each name swapped for the three-character id the
    // fixture's Ticket carries (T30 to T44): what naming costs on a Board.
    const asIds = NAMED_TELEGRAM.reduce(
      (text, [name], index) => text.replaceAll(name, `T${String(30 + index)}`),
      board,
    );

    // Measured: 354 tokens against 8,651 read whole, 24x; the id rendering
    // is 244. Fifteen names and twenty-four Edges cost 110 tokens, under three
    // a reference, and the Board stays below either fixture's.
    expect(whole / tokens(board)).toBeGreaterThan(20);
    expect(tokens(board)).toBeLessThan(400);
    expect(tokens(board) / tokens(asIds)).toBeLessThan(1.5);

    // What the Board would cost if each line showed two tags, rendered as
    // get_tickets does. Boards show none; that choice is frontier-search's.
    // Measured: 81 tokens, 354 to 435, about 5 a line.
    let lines = 0;
    const tagged = board
      .split('\n')
      .map(line => {
        if (!NAMED_TELEGRAM.some(([name]) => line.replace(/^> /, '').startsWith(`${name}  `))) {
          return line;
        }
        lines += 1;
        return `${line}  tags=telegram,backend`;
      })
      .join('\n');
    expect(lines).toBe(NAMED_TELEGRAM.length);
    expect(tokens(tagged) - tokens(board)).toBeCloseTo(81, -1.5);
  });

  it('does not grow when an Effort carries far longer bodies', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const cheap = tokens(await frontier.call('get_board', { effort: 'telegram' }));
    const expensive = tokens(await frontier.call('get_board', { effort: 'ship-0-5-0' }));

    // ship-0-5-0 costs 1.6x telegram to read whole while holding half the
    // Tickets, because resolved Tickets carry their full answers. The Boards
    // must not track that: the one with fewer Tickets must not cost more than
    // the Ticket count alone would explain.
    const wholeRatio =
      (await costOfReadingWhole(root, 'ship-0-5-0')) / (await costOfReadingWhole(root, 'telegram'));
    expect(wholeRatio).toBeGreaterThan(1.5);
    expect(expensive).toBeLessThan(cheap * 1.5);
  });
});

function withoutBlocks(text: string): string {
  return text.replace(/ {2}blocks=\S+/g, '');
}

describe('the cost of reverse Edges', () => {
  it('is a few tokens on a get_tickets header and one line on a resolve', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    // The call the reads test makes: two of its three Tickets block others.
    // Measured: 1585 tokens against 1576 without blocks=, +9.
    const three = await frontier.call('get_tickets', { ids: ['T30', 'T31', 'T44'] });
    expect(three.match(/blocks=\S+/g)).toEqual(['blocks=T31,T33', 'blocks=T32,T38,T39']);
    expect(tokens(three) - tokens(withoutBlocks(three))).toBeCloseTo(9, -1);

    // Every Ticket of the Effort, nine of which block another: +42.
    const ids = Array.from({ length: 15 }, (_, index) => `T${String(30 + index)}`);
    const all = await frontier.call('get_tickets', { ids });
    expect(tokens(all) - tokens(withoutBlocks(all))).toBeCloseTo(42, -1.5);

    await createNamedTelegram(frontier);

    // Resolving the root of the named breakdown frees two Tickets. Measured:
    // 11 tokens, of 29 below the root: line.
    const resolved = await frontier.call('update_ticket', {
      id: 'group-boot',
      resolve: { answer_gist: 'Booted.' },
    });
    const line = 'now takeable: identity-bridge, outbound-send';
    expect(resolved.split('\n').at(-1)).toBe(line);
    expect(tokens(resolved) - tokens(resolved.replace(`\n${line}`, ''))).toBeCloseTo(11, -1);
  });
});

describe('the cost of closing a Ticket that is closed already', () => {
  it('is one line, and nothing on a first resolve or a repeated one', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    await createNamedTelegram(frontier);
    const resolve = (answer_gist: string, answer: string) =>
      frontier.call('update_ticket', { id: 'help-progress', resolve: { answer_gist, answer } });

    const first = 'Both commands hand off to the core session.';
    expect((await resolve(first, 'One.')).split('\n')).toHaveLength(3);
    expect((await resolve(first, 'One.')).split('\n')).toHaveLength(3);

    // Measured: 22 tokens with a gist of 43 characters, 29 when the answer was
    // replaced too. 11 and 18 of them are the server's words; the rest is the old
    // gist, whole, so the line grows with it.
    const second = 'Only help hands off; progress is answered in place.';
    const gist = `already resolved; this replaced answer_gist=${first}`;
    expect((await resolve(second, 'One.')).split('\n').slice(3)).toEqual([gist]);
    expect(tokens(`\n${gist}`)).toBe(22);

    const both = `already resolved; this replaced the text under ## Answer and answer_gist=${second}`;
    expect((await resolve(first, 'Two.')).split('\n').slice(3)).toEqual([both]);
    expect(tokens(`\n${both.replace(second, first)}`)).toBe(29);
  });
});

describe('the cost of a section read', () => {
  it('costs one argument on get_tickets and returns a criteria read for a tenth', async () => {
    const root = await makeMarkedWorkspace({ 'ship-0-5-0': 'tag-customizer-ship-0-5-0' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();

    // Paid in every session. Measured: 170 before sections, 211 after, +41.
    expect(tokens(JSON.stringify(tools.find(tool => tool.name === 'get_tickets')))).toBeCloseTo(
      211,
      -1.5,
    );

    // A resolved decision whose Answer records the whole branch surgery. Measured:
    // 2217 tokens read whole, 230 for its criteria alone, under the same header.
    const ids = ['park-the-branch-rebuild-dev'];
    const whole = await frontier.call('get_tickets', { ids });
    const criteria = await frontier.call('get_tickets', {
      ids,
      sections: ['Acceptance criteria'],
    });
    expect(criteria.split('\n\n')[0]).toBe(whole.split('\n\n')[0]);
    expect(criteria).toMatch(/\n\n## Acceptance criteria\n/);
    expect(criteria).not.toContain('## Answer');
    expect(tokens(whole)).toBeCloseTo(2217, -1.5);
    expect(tokens(criteria)).toBeCloseTo(230, -1.5);
  });
});

describe('the cost of check_tracker', () => {
  it('costs less schema than the migrate_effort it replaced, and a fixed result', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();
    const schema = tokens(JSON.stringify(tools.find(tool => tool.name === 'check_tracker')));

    // migrate_effort's tool entry measured 181 tokens on the wire before it was
    // replaced; the slot is paid in every session, so the successor must not
    // cost more. Measured: 170; 177 once it declared no additional properties.
    expect(schema).toBeLessThanOrEqual(181);
    expect(schema).toBeCloseTo(177, -1.5);

    // The full result on the marked fixtures, which hold no diagnostic: the
    // contract alone. Measured: 1350 — about three Boards, paid only when called.
    // The extra keys' rules took it from 1266.
    // It does not depend on the workspace: the legacy fixture, holding no
    // Ticket and nothing diagnosed, returns the same text and its unread line.
    const full = await frontier.call('check_tracker');
    expect(full).toMatch(/^diagnostics: none, nothing to fix$/m);
    expect(tokens(full)).toBeCloseTo(1350, -1.5);
    const legacy = await makeLegacyWorkspace({ telegram: 'sobrina-telegram' });
    const unread = await (await connectFrontier({ cwd: legacy, env: {} })).call('check_tracker');
    expect(unread.split('\n').slice(0, -1).join('\n')).toBe(full);
    expect(unread.split('\n').at(-1)).toMatch(/^unread \(15\): /);
  });
});

describe('the cost of a narrowed Board', () => {
  it('is its lines and one more, a fraction of the Boards it stands for', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    await createNamedTelegram(frontier);
    const boards = await Promise.all(
      ['telegram', 'ship-0-5-0', 'telegram-named'].map(async effort =>
        frontier.call('get_board', { effort }),
      ),
    );

    // Measured: 31 tokens for the one takeable Ticket of three Efforts, whose
    // three Boards are 1164.
    const takeable = await frontier.call('get_board', { status: ['takeable'] });
    expect(takeable.split('\n').slice(2)).toEqual([
      'telegram-named:',
      '> group-boot  Grammy group boot  build/open  blocks=identity-bridge,outbound-send',
    ]);
    expect(tokens(takeable)).toBe(31);
    expect(tokens(boards.join(''))).toBeCloseTo(1164, -1.5);

    // What the fifteen unfinished lines pay for blocks=. Measured: 116 tokens,
    // on a breakdown where nearly every Ticket blocks another.
    const open = await frontier.call('get_board', { status: ['open'] });
    expect(tokens(open) - tokens(withoutBlocks(open))).toBeCloseTo(116, -1);
  });
});

describe('the cost of a text search', () => {
  it('is a line and an excerpt for each Ticket, a fraction of the bodies it read', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const result = await frontier.call('get_board', { match: ['session'] });
    const ids = [...result.matchAll(/^(?:> )?(\S+) {2}.* {2}(?:build|decision)\//gm)].map(
      ([, name]) => name ?? '',
    );
    const [found = ''] = result.split('\n\nwarnings:');
    const excerpts = found.split('\n').filter(line => /^ {2}\S/.test(line));
    const read = await frontier.call('get_tickets', { ids });

    // One Ticket by its title and thirteen that needed their bodies. Measured:
    // 957 tokens, 555 of them the excerpts, against 14,677 for the fourteen read whole.
    expect([ids.length, excerpts.length]).toEqual([14, 13]);
    expect(tokens(result)).toBe(957);
    expect(tokens(excerpts.join('\n'))).toBe(555);
    expect(tokens(read)).toBeCloseTo(14677, -2.5);

    // Nothing found, which an agent may take for an answer. Measured: 36.
    expect(tokens(await frontier.call('get_board', { match: ['zebra crossing'] }))).toBe(36);
  });
});

describe('the cost of telling get_board from list_efforts', () => {
  it('is one sentence in the description of get_board', async () => {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    const { client } = await connectFrontier({ cwd: root, env: {} });
    const entry = (await client.listTools()).tools.find(tool => tool.name === 'get_board');

    // Both show the unfinished Tickets. Measured: 155 without the sentence, 173
    // with it. The filters and the sentence that says what they find took the
    // entry to 295, match and match_any to 400, paid only in a session that
    // loads the schema.
    expect(entry?.description).toMatch(
      / For what was done or decided; what to work on next is in list_efforts\.$/,
    );
    expect(tokens(JSON.stringify(entry))).toBe(400);
  });
});

describe('the cost of a deprecated tool name', () => {
  it('is an entry less than half the size of the one that replaces it', async () => {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    const { client } = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await client.listTools();
    const entry = (name: string) => tokens(JSON.stringify(tools.find(tool => tool.name === name)));

    // Until the next major. Neither is loaded at session start in Claude Code; a
    // client that defers nothing pays both in every session.
    expect(entry('edit_spec')).toBe(310);
    expect(entry('spec')).toBe(145);
  });
});

describe('the cost of the unread line', () => {
  it('is paid only by an Effort with no Ticket, at a fixed price per result', async () => {
    const efforts = { telegram: 'sobrina-telegram', 'ship-0-5-0': 'tag-customizer-ship-0-5-0' };
    const unmarked = await connectFrontier({ cwd: await makeLegacyWorkspace(efforts), env: {} });
    const marked = await connectFrontier({ cwd: await makeMarkedWorkspace(efforts), env: {} });
    const calls = [
      ['list_efforts', {}],
      ['get_board', { effort: 'telegram' }],
      ['check_tracker', {}],
    ] as const;

    const costs = await Promise.all(
      calls.map(async ([tool, args]) => {
        expect(await marked.call(tool, args)).not.toMatch(/^unread \(|unread=/m);
        const text = await unmarked.call(tool, args);
        const without = text.replace(/^unread \(.*\n?/m, '').replace(/ {2}unread=\d+$/gm, '');
        expect(without).not.toMatch(/^unread \(|unread=/m);
        return tokens(text) - tokens(without);
      }),
    );
    // Measured: 43 with two such Efforts, 34 and 39, rising by the digits of a
    // count and, in check_tracker, by each further Effort's slug.
    expect(costs).toEqual([43, 34, 39]);
  });
});

describe('the cost of the server version', () => {
  it('is a few tokens on the root line of list_efforts, which a session calls once', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('list_efforts');
    const suffix = `  frontier-mcp ${SERVER_VERSION}`;
    expect(text.split('\n')[0]).toBe(`root: ${root}${suffix}`);

    // Measured at 3.0.0: 5 tokens, on no line but this one.
    expect(tokens(text) - tokens(text.replace(suffix, ''))).toBeCloseTo(5, -1);
  });
});

/** What `list_efforts` says below its lines on the Efforts. */
async function belowEfforts(frontier: ConnectedFrontier): Promise<string> {
  const text = await frontier.call('list_efforts');
  return text.slice(text.indexOf('\n\n'));
}

async function withOpenTickets(count: number, fields = {}): Promise<ConnectedFrontier> {
  const tickets = Array.from({ length: count }, (_, index) => [
    `.scratch/checkout/issues/${String(index + 1)}.md`,
    fixtureTicket(`T${String(index + 10)}`, 'Orders keep their receipt', fields),
  ]);
  const cwd = await makeFixtureTree({ '.scratch/.keep': '', ...Object.fromEntries(tickets) });
  return connectFrontier({ cwd, env: {} });
}

describe('the cost of the unfinished Tickets in list_efforts', () => {
  it('is one line and a Board line per Ticket up to 40, and near constant past that', async () => {
    const frontier = await withOpenTickets(0);
    await createNamedTelegram(frontier);

    // The fifteen named Tickets, every one unfinished. Measured: 371 tokens, 28
    // of them the hint, against 354 for the whole Board nobody has to open.
    const few = await belowEfforts(frontier);
    expect(tokens(few.split('\n').slice(0, 3).join('\n'))).toBe(28);
    expect(tokens(few)).toBe(371);

    // With the first five resolved, the ten left show the Edges that still hold
    // them and no other. Measured: 224 tokens, 280 with every Edge.
    for (const id of NAMED_TELEGRAM.slice(0, 5).map(([name]) => name)) {
      // oxlint-disable-next-line no-await-in-loop -- one write at a time, in the order the Edges allow
      await frontier.call('update_ticket', { id, resolve: { answer_gist: 'Done.' } });
    }
    expect(tokens(await belowEfforts(frontier))).toBe(224);

    // The longest list, of short titles without Edges, and one Ticket more.
    expect(tokens(await belowEfforts(await withOpenTickets(40)))).toBe(478);
    expect(tokens(await belowEfforts(await withOpenTickets(41)))).toBe(136);
  });

  it('is told in the tool description, for a client that does not pass the instructions on', async () => {
    const { client } = await withOpenTickets(0);
    const { tools } = await client.listTools();
    const entry = tools.find(tool => tool.name === 'list_efforts');
    // Paid in every session that loads the schema. 117 before it said this, +22.
    expect(entry?.description).toMatch(/unfinished Tickets.*what to work on next\.$/);
    expect(tokens(JSON.stringify(entry))).toBe(139);
  });

  it('adds a line only where one to ask about is marked', async () => {
    const without = await belowEfforts(await withOpenTickets(2));
    const asking = await belowEfforts(await withOpenTickets(2, { triage: 'wontfix' }));
    const line =
      'Ask the user before claiming one with triage=wontfix or triage=ready-for-human.\n';
    expect(asking).toContain(line);
    expect(without).not.toContain(line);
    expect(tokens(asking) - tokens(asking.replace(line, ''))).toBe(20);
  });
});

async function instructionCost(tree: FixtureTree): Promise<number> {
  const { client } = await connectFrontier({ cwd: await makeFixtureTree(tree), env: {} });
  return tokens(client.getInstructions() ?? '');
}

describe('the cost of the server instructions', () => {
  it('is paid by every session, tools used or not, and stays under 200 tokens', async () => {
    // Bytes over four, as everywhere here. A Claude Code session was observed to
    // pay about 345 tokens for it, 508 with the parts below, wrapping included: see AGENTS.md, Local Contracts.
    const bare = await instructionCost({ '.git/HEAD': 'ref: refs/heads/main\n' });
    expect(bare).toBeLessThanOrEqual(200);
    expect(bare).toBe(199);
  });

  it('is 126 tokens more where a Ticket is unfinished, and stays under 325', async () => {
    const tracked = await instructionCost({
      '.scratch/checkout/issues/01-T1-a.md': fixtureTicket('T1', 'A'),
    });
    expect(tracked).toBeLessThanOrEqual(325);
    expect(tracked).toBe(325);
  });

  it('comes with four schemas where a Ticket is unfinished, for a client that loads them', async () => {
    const cwd = await makeFixtureTree({
      '.scratch/checkout/issues/01-T1-a.md': fixtureTicket('T1', 'A'),
    });
    const { client } = await connectFrontier({ cwd, env: {} });
    const { tools } = await client.listTools();
    const loaded = tools.filter(({ _meta: meta }) => meta?.['anthropic/alwaysLoad'] === true);
    // Measured: 2,358 for the four entries, 2,322 without the mark. Claude Code
    // was observed to pay about 3,400: see AGENTS.md, Local Contracts.
    const cost = loaded.reduce((sum, tool) => sum + tokens(JSON.stringify(tool)), 0);
    expect(loaded).toHaveLength(4);
    expect(cost).toBeCloseTo(2358, -1.5);
  });
});

describe('reads', () => {
  it('never modify a file, so querying the tracker is not a source of git noise', async () => {
    const root = await makeMarkedWorkspace({
      telegram: 'sobrina-telegram',
      'ship-0-5-0': 'tag-customizer-ship-0-5-0',
    });
    const before = await snapshot(root);

    const frontier = await connectFrontier({ cwd: root, env: {} });
    await frontier.call('list_efforts');
    await frontier.call('get_board', { effort: 'telegram' });
    await frontier.call('get_board', { effort: 'ship-0-5-0' });
    await frontier.call('get_tickets', { ids: ['T30', 'T31', 'T44'] });

    const after = await snapshot(root);

    expect(before.size).toBeGreaterThan(20);
    expect([...after.entries()]).toEqual([...before.entries()]);
  });
});

describe('the cost of extra', () => {
  it('adds one argument to create_tickets and update_ticket, measured on the wire', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();
    const entry = (name: string) => tokens(JSON.stringify(tools.find(tool => tool.name === name)));

    // Paid in every session. Measured before extra: create_tickets 460,
    // update_ticket 957; after: 525 and 1042, +65 and +85. The values are
    // checked in code, not in the schema, which would add the JSON grammar.
    // Declaring no additional properties took them to 540 and 1075; update_ticket
    // add_criteria took it to 1115, +40; add_blocked_by and remove_blocked_by
    // to 1209, +94; saying that a claim returns the text from 1207 to 1218, +11;
    // edit_text to 1331, +113; the commit sentences to 589 and 1380, +49 each;
    // saying how create starts an Effort took create_tickets to 591, +2.
    expect(entry('create_tickets')).toBeCloseTo(591, -1.5);
    expect(entry('update_ticket')).toBeCloseTo(1380, -1.5);
  });
});

describe('the cost of adding and removing one Edge', () => {
  it('is two arguments on update_ticket and one line on a write that changes Edges', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();
    const tool = structuredClone(tools.find(one => one.name === 'update_ticket'));
    if (tool === undefined) throw new Error('update_ticket is not listed');
    const whole = tokens(JSON.stringify(tool));
    const {
      add_blocked_by: _add,
      remove_blocked_by: _remove,
      ...rest
    } = tool.inputSchema.properties ?? {};
    const without = tokens(
      JSON.stringify({ ...tool, inputSchema: { ...tool.inputSchema, properties: rest } }),
    );

    // Paid in every session. Measured: 88 for the two arguments, of 94 they
    // and the tool description's mention of them added; refusing an empty
    // list cost 7 of the 88.
    expect(whole - without).toBeCloseTo(88, -1);

    // Paid only on a call that changes Edges. Measured: 3 tokens at one Edge, 8 at six.
    for (const [edges, cost] of [
      [['T30'], 3],
      [['T30', 'T31', 'T32', 'T33', 'T34', 'T35'], 8],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- each write replaces the Edges the last one left
      const text = await frontier.call('update_ticket', { id: 'T44', blocked_by: [...edges] });
      const line = `blocked_by=${edges.join(',')}`;
      expect(text.split('\n').at(-1)).toBe(line);
      expect(tokens(text) - tokens(text.replace(`\n${line}`, ''))).toBe(cost);
    }
  });
});

describe('the cost of correcting the text', () => {
  it('is one argument on update_ticket, over half of it saying when to use it', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();
    const tool = tools.find(one => one.name === 'update_ticket');
    if (tool === undefined) throw new Error('update_ticket is not listed');
    const { edit_text: argument, ...rest } = tool.inputSchema.properties ?? {};
    const without = { ...tool, inputSchema: { ...tool.inputSchema, properties: rest } };

    // Paid in every session. Measured: 108, 60 of them the description, and 5
    // more for the tool description's mention. The description's wording is
    // measured in sessions: see AGENTS.md before changing it.
    expect(tokens(JSON.stringify(tool)) - tokens(JSON.stringify(without))).toBeCloseTo(108, -1);
    expect((argument as { description?: string }).description).toBe(
      'Correct the text: each old, found exactly once above ## Answer and ## Comments, becomes ' +
        "new. When the user's words or your own check make the text wrong, correct it here; a " +
        'comment alone leaves it wrong. If you only doubt it, comment and ask.',
    );
  });
});

describe('the cost of telling an agent to send a write and its commit together', () => {
  it('is one sentence at the end of two tool descriptions', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await frontier.client.listTools();

    // Word for word, because its effect was measured on the wording: see AGENTS.md,
    // Local Contracts. Paid in every session that loads the schema.
    const sentences = {
      update_ticket:
        'If you are going to commit the file and your calls run in order, send `git commit` in the ' +
        'same message, after this call, and end it with `git status --short <file>`: what it ' +
        'lists was left out.',
      create_tickets:
        'If you are going to commit the files and your calls run in order, send `git commit` in the ' +
        'same message, after this call, and end it with `git status --short <files>`: what it ' +
        'lists was left out.',
    };
    for (const [name, sentence] of Object.entries(sentences)) {
      const description = tools.find(tool => tool.name === name)?.description ?? '';
      expect(description.endsWith(`. ${sentence}`)).toBe(true);
    }
    expect(tokens(sentences.update_ticket)).toBe(48);
    expect(tokens(sentences.create_tickets)).toBe(49);
  });
});

/** A claim's result above the Ticket's text, which every claim ends with and is priced apart. */
function own(claimed: string): string {
  return claimed.split('\n\n')[0] ?? '';
}

describe('the cost of what a claim says', () => {
  it('is nothing on a fresh takeable claim, and one line each when held or blocked', async () => {
    const frontier = await connectFrontier({ cwd: await makeMarkedWorkspace({}), env: {} });
    await createNamedTelegram(frontier);
    const claim = () =>
      frontier.call('update_ticket', { id: 'group-boot', claim: { by: 'claude-7f3a' } });

    const fresh = own(await claim());
    expect(fresh.split('\n')).toHaveLength(3);

    // Measured: 15 tokens for the holder the tracker reference gives as its example.
    const again = own(await claim());
    const line = again.split('\n').at(-1) ?? '';
    expect(line).toMatch(/^already held by claude-7f3a since \S+Z$/);
    expect(tokens(`\n${line}`)).toBe(15);

    // Measured: 19 tokens at two open blockers, 71 at the ten the line names.
    const blocked = await frontier.call('update_ticket', {
      id: 'button-checkin',
      claim: { by: 'claude-7f3a' },
    });
    const two = 'claimed while blocked by: inline-keyboard (open), reminder-delivery (open)';
    expect(own(blocked).split('\n').slice(3)).toEqual([two]);
    expect(tokens(`\n${two}`)).toBe(19);

    await frontier.call('create_tickets', {
      effort: 'telegram-named',
      tickets: [{ name: 'ship', title: 'Ship', blocked_by: NAMED_TELEGRAM.map(([name]) => name) }],
    });
    const ship = await frontier.call('update_ticket', { id: 'ship', claim: { by: 'x' } });
    const ten = ship.split('\n')[3] ?? '';
    expect(ten).toMatch(/ and 5 more$/);
    expect(tokens(`\n${ten}`)).toBe(71);
  });

  it('is then the text get_tickets returns and a blank line, said in twelve tokens', async () => {
    const root = await makeMarkedWorkspace({ telegram: 'sobrina-telegram' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    // The fixture's Tickets are all resolved, and only an open one can be claimed.
    await frontier.call('update_ticket', { id: 'T31', reopen: { reason: 'Again.' } });

    const claimed = await frontier.call('update_ticket', {
      id: 'T31',
      claim: { by: 'claude-7f3a' },
    });
    const read = await frontier.call('get_tickets', { ids: ['T31'] });

    // An agent that reads first pays for the text twice; one that claims unread
    // pays for it once, in one request instead of two. Measured: 368 here.
    expect(claimed.endsWith(`\n\n${read}`)).toBe(true);
    expect(tokens(read)).toBe(368);
    expect(tokens(claimed) - tokens(claimed.slice(0, -read.length))).toBe(tokens(read));

    // Paid in every session, in the tool description.
    const { tools } = await frontier.client.listTools();
    const entry = JSON.stringify(tools.find(tool => tool.name === 'update_ticket'));
    const says = ' (returns the full text; no get_tickets first)';
    expect(entry).toContain(says);
    expect(tokens(entry) - tokens(entry.replace(says, ''))).toBe(12);
  });
});

// The message has no worst case: it quotes each criterion whole, so it grows
// with criterion length without bound, and a cut criterion could not be passed
// back to tick. What is pinned is its size at ten 160-character criteria, and
// that more criteria do not grow it. Checkbox lines under this repo's .scratch/
// measured median 91 characters, p90 132, max 529, over 730. Every criterion
// here also fits the ambiguous reference, so both failures list ten.
function longCriterion(index: number): string {
  return `Criterion ${String(index).padStart(2, '0')} is long enough to stand for a long one, padded`.padEnd(
    160,
    '.',
  );
}

async function tickFailures(count: number): Promise<{ unmatched: string; ambiguous: string }> {
  const ticket = [
    '---',
    'frontier: ticket',
    'id: T1',
    'title: Work',
    'status: open',
    '---',
    '',
    '## Acceptance criteria',
    '',
    ...Array.from({ length: count }, (_, index) => `- [ ] ${longCriterion(index + 1)}`),
    '',
  ].join('\n');
  const root = await makeFixtureTree({ '.scratch/alpha/issues/T1.md': ticket });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  return {
    unmatched: await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      tick: ['A criterion this Ticket does not hold'],
    }),
    ambiguous: await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      tick: ['padded'],
    }),
  };
}

describe('the cost of a tick that matches nothing', () => {
  it('is the same at ten 160-character criteria listed whether the Ticket holds eleven or forty', async () => {
    const eleven = await tickFailures(11);
    const forty = await tickFailures(40);
    expect(forty.unmatched).toContain(' and 30 more');
    expect(forty.ambiguous).toContain(' and 30 more');
    // Only the count grows, "1 more" to "30 more".
    expect(Math.abs(tokens(forty.unmatched) - tokens(eleven.unmatched))).toBeLessThanOrEqual(1);
    expect(Math.abs(tokens(forty.ambiguous) - tokens(eleven.ambiguous))).toBeLessThanOrEqual(1);

    // Measured: 436 tokens unmatched, 425 ambiguous, at eleven criteria or forty.
    expect(tokens(forty.unmatched)).toBeCloseTo(436, -1);
    expect(tokens(forty.ambiguous)).toBeCloseTo(425, -1);
  });
});
