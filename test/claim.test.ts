import { chmod, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { TicketSummary } from '../src/domain.ts';
import type { StorageDriver } from '../src/storage/driver.ts';
import { createMarkdownDriver } from '../src/storage/markdown/driver.ts';
import { map, ticket } from './support/fixtures.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  type ConnectedFrontier,
} from './support/harness.ts';

afterEach(cleanupFixtures);

async function oneOpenTicket() {
  const root = await makeFixtureTree({
    '.scratch/alpha/map.md': map('Somewhere.'),
    '.scratch/alpha/issues/01-T1-takeable.md': ticket('T1', 'Takeable'),
  });
  return { root, frontier: await connectFrontier({ cwd: root, env: {} }) };
}

function fileFor(root: string): string {
  return join(root, '.scratch/alpha/issues/01-T1-takeable.md');
}

/** What a claim says of itself: its result above the Ticket's text. */
function said(text: string): string {
  const end = text.indexOf('\n\n# ');
  if (end === -1) throw new Error(`no Ticket text in: ${text}`);
  return text.slice(0, end);
}

describe('claiming a Ticket', () => {
  it('records who holds it and when they took it', async () => {
    const { root, frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    const onDisk = await readFile(fileFor(root), 'utf8');
    expect(onDisk).toContain('status: claimed');
    expect(onDisk).toContain('claimed_by: agent-7');
    expect(onDisk).toMatch(/claimed_at: \d{4}-\d{2}-\d{2}T/);
  });

  it('takes the Ticket off the Frontier', async () => {
    const { frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    const board = await frontier.call('get_board', { effort: 'alpha' });

    expect(board.split('\n').filter(line => line.startsWith('> '))).toEqual([]);
    expect(board).toContain('claimed_by=agent-7');
  });

  it('refuses a Ticket someone else already holds', async () => {
    const { frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'first' } });
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      claim: { by: 'second' },
    });

    expect(error).toContain('first');
  });

  it('leaves the prose of the file it touched alone', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-takeable.md': ticket('T1', 'Takeable', {
        body: 'Problem prose.\n\n- [ ] A criterion\n\nMore prose.',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    const onDisk = await readFile(fileFor(root), 'utf8');
    expect(onDisk).toContain('Problem prose.\n\n- [ ] A criterion\n\nMore prose.');
  });

  it('creates no lock file', async () => {
    const { root, frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    const { readdir } = await import('node:fs/promises');
    const entries = await readdir(join(root, '.scratch/alpha/issues'));

    expect(entries).toEqual(['01-T1-takeable.md']);
  });
});

/** `T1` as another call left it: these lines in its fence beside the title. */
async function heldTicket(fields: Parameters<typeof ticket>[2]) {
  const root = await makeFixtureTree({
    '.scratch/alpha/map.md': map('Somewhere.'),
    '.scratch/alpha/issues/01-T1-takeable.md': ticket('T1', 'Takeable', fields),
  });
  return { root, frontier: await connectFrontier({ cwd: root, env: {} }) };
}

describe('what a claim says', () => {
  it('is the Ticket, its Status and its holder alone when the claim is fresh', async () => {
    const { root, frontier } = await oneOpenTicket();

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    const at = /^claimed_at: (.*)$/m.exec(await readFile(fileFor(root), 'utf8'))?.[1] ?? '?';
    expect(said(text)).toBe(
      `root: ${root}\nT1 updated\nstatus=claimed  claimed_by=agent-7  claimed_at=${at}`,
    );
  });

  it('names the holder and the earlier time when that holder already had it', async () => {
    const { root, frontier } = await heldTicket({
      status: 'claimed',
      claimed_by: 'codex-ship',
      claimed_at: '2026-11-30T10:00:00.000Z',
    });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'codex-ship' } });

    const at = /^claimed_at: (.*)$/m.exec(await readFile(fileFor(root), 'utf8'))?.[1] ?? '?';
    // Renewed: a re-claim is the only thing that moves claimed_at.
    expect(Date.now() - Date.parse(at)).toBeLessThan(60_000);
    expect(said(text).split('\n').slice(1)).toEqual([
      'T1 updated',
      `status=claimed  claimed_by=codex-ship  claimed_at=${at}`,
      'already held by codex-ship since 2026-11-30T10:00:00.000Z',
    ]);
  });

  it('tells a second session passing the same holder, giving the first claim its time', async () => {
    const { root, frontier } = await oneOpenTicket();

    const first = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'claude' } });
    const at = /claimed_at=(\S+)/.exec(first)?.[1] ?? '?';
    expect(first).not.toContain('already held');

    const other = await connectFrontier({ cwd: root, env: {} });
    const second = await other.call('update_ticket', { id: 'T1', claim: { by: 'claude' } });
    expect(said(second).split('\n').at(-1)).toBe(`already held by claude since ${at}`);
  });

  it('reads as fresh to one of several parallel claims passing the same holder', async () => {
    const { frontier } = await oneOpenTicket();
    const claim = () => frontier.call('update_ticket', { id: 'T1', claim: { by: 'claude' } });

    const attempts = await Promise.allSettled([claim(), claim(), claim(), claim()]);

    const taken = attempts.filter(attempt => attempt.status === 'fulfilled');
    expect(taken.filter(attempt => !attempt.value.includes('already held'))).toHaveLength(1);
    // A loser refused because the file moved learns who holds it when it retries.
    expect(await claim()).toContain('\nalready held by claude since ');
  });

  it.each([
    ['missing', undefined],
    ['unreadable', 'yesterday'],
  ])('gives no time when the stored claimed_at is %s', async (_, claimed_at) => {
    const { frontier } = await heldTicket({
      status: 'claimed',
      claimed_by: 'agent-7',
      ...(claimed_at === undefined ? {} : { claimed_at }),
    });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    expect(said(text).split('\n').slice(3)).toEqual(['already held by agent-7']);
  });

  it('is one line whatever a hand edit stored', async () => {
    const { frontier } = await heldTicket({
      status: 'claimed',
      claimed_by: '"two\\nlines"',
      claimed_at: '"2026-11-30\\n10:00"',
    });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'two\nlines' } });

    expect(said(text).split('\n').at(-1)).toBe(
      'already held by "two\\nlines" since 2026-11-30 10:00',
    );
  });

  it('says nothing of an earlier holder once the claim was released', async () => {
    const { frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    await frontier.call('update_ticket', { id: 'T1', release: true });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    expect(text).not.toContain('already held');
  });

  it('takes a holder a hand edit left on an open Ticket for no claim', async () => {
    const { frontier } = await heldTicket({
      status: 'open',
      claimed_by: 'agent-7',
      claimed_at: '2026-11-30T10:00:00.000Z',
    });
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain('\n> T1  ');

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    expect(said(text).split('\n')).toHaveLength(3);
    expect(text).not.toContain('already held');
  });

  it('takes an open Ticket from a holder a hand edit left on it', async () => {
    const { root, frontier } = await heldTicket({
      status: 'open',
      claimed_by: 'agent-gone',
      claimed_at: '2026-11-30T10:00:00.000Z',
    });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });

    expect(text).not.toContain('already held');
    const onDisk = await readFile(fileFor(root), 'utf8');
    expect(onDisk).not.toContain('agent-gone');
    expect(onDisk).not.toContain('2026-11-30');
    expect(onDisk).toContain('status: claimed');
    expect(onDisk.match(/^claimed_by: .*$/gm)).toEqual(['claimed_by: agent-7']);
    expect(onDisk.match(/^claimed_at: \d{4}-\d{2}-\d{2}T.*$/gm)).toHaveLength(1);
  });

  it.each(['resolved', 'dropped'])(
    'refuses a %s Ticket for its Status, not for a holder left on it',
    async status => {
      const { root, frontier } = await heldTicket({ status, claimed_by: 'agent-gone' });
      const before = await readFile(fileFor(root), 'utf8');

      const error = await frontier.callExpectingError('update_ticket', {
        id: 'T1',
        claim: { by: 'agent-7' },
      });

      expect(error).toContain(`T1 is already ${status}, so there is nothing to claim.`);
      expect(error).not.toContain('agent-gone');
      expect(await readFile(fileFor(root), 'utf8')).toBe(before);
    },
  );

  it('follows the Edges line of a re-claim that also changes them', async () => {
    const { frontier } = await heldTicket({
      status: 'claimed',
      claimed_by: 'agent-7',
      claimed_at: '2026-11-30T10:00:00.000Z',
      blocked_by: ['later'],
    });

    const text = await frontier.call('update_ticket', {
      id: 'T1',
      claim: { by: 'agent-7' },
      blocked_by: [],
    });

    expect(said(text).split('\n').slice(3)).toEqual([
      'blocked_by=',
      'already held by agent-7 since 2026-11-30T10:00:00.000Z',
    ]);
  });
});

/** A Ticket named by its file: no `id` in the fence. */
function named(title: string, status = 'open', blockedBy: readonly string[] = []): string {
  return (
    `---\nfrontier: ticket\ntitle: ${title}\nkind: build\nstatus: ${status}\n` +
    `blocked_by: [${blockedBy.join(', ')}]\n---\n\nBody prose.\n`
  );
}

const ISSUES = '.scratch/alpha/issues';

/** `work` in alpha, blocked by `edges`, beside one blocker in each Status and two in beta. */
async function blockedWork(edges: readonly string[], extra: Record<string, string> = {}) {
  const root = await makeFixtureTree({
    '.scratch/alpha/map.md': map('Alpha.'),
    [`${ISSUES}/work.md`]: named('Work', 'open', edges),
    [`${ISSUES}/ready.md`]: named('Ready'),
    [`${ISSUES}/taken.md`]: named('Taken', 'claimed\nclaimed_by: x'),
    [`${ISSUES}/done.md`]: named('Done', 'resolved\nanswer_gist: g'),
    [`${ISSUES}/cut.md`]: named('Cut', 'dropped\ndropped_reason: r'),
    '.scratch/beta/map.md': map('Beta.'),
    '.scratch/beta/issues/01-T9-remote.md': ticket('T9', 'Remote'),
    '.scratch/beta/issues/auth.md': named('Auth', 'dropped\ndropped_reason: r'),
    ...extra,
  });
  return { root, frontier: await connectFrontier({ cwd: root, env: {} }) };
}

/** What a claim of `work` says below the status fields. */
async function claimWork(
  frontier: ConnectedFrontier,
  args: Record<string, unknown> = {},
): Promise<readonly string[]> {
  const text = await frontier.call('update_ticket', {
    id: 'alpha.work',
    claim: { by: 'agent-7' },
    ...args,
  });
  expect(said(text).split('\n')[2]).toMatch(
    /^status=claimed {2}claimed_by=agent-7 {2}claimed_at=\S+$/,
  );
  return said(text).split('\n').slice(3);
}

describe('a claim on a Ticket that is not takeable', () => {
  it('names each blocker not resolved and why it holds, as a Board shows it', async () => {
    const { frontier } = await blockedWork([
      'ready',
      'done',
      'taken',
      'cut',
      'cache',
      'T9',
      'beta.auth',
    ]);

    const board = await frontier.call('get_board', { effort: 'alpha' });
    expect(board).toContain('blocked_by=ready,taken,cut,cache?,T9@beta,beta.auth');
    expect(await frontier.call('get_tickets', { ids: ['alpha.work'] })).toContain(
      'blocked_by=ready,done,taken',
    );

    expect(await claimWork(frontier)).toEqual([
      'claimed while blocked by: ready (open), taken (claimed), cut (dropped, never unblocks), ' +
        'cache? (no such Ticket), T9@beta (open), beta.auth (dropped, never unblocks)',
    ]);
  });

  it.each([
    ['no blocker', []],
    ['its only blocker resolved', ['done']],
  ])('is all that adds a line: a fresh claim with %s says nothing more', async (_, edges) => {
    const { root, frontier } = await blockedWork(edges);

    const text = await frontier.call('update_ticket', {
      id: 'alpha.work',
      claim: { by: 'agent-7' },
    });

    const onDisk = await readFile(join(root, ISSUES, 'work.md'), 'utf8');
    const at = /^claimed_at: (.*)$/m.exec(onDisk)?.[1] ?? '?';
    expect(said(text)).toBe(
      `root: ${root}\nalpha.work updated\n` +
        `status=claimed  claimed_by=agent-7  claimed_at=${at}`,
    );
  });

  it.each([
    ['open', 'T5 (duplicated, open)'],
    ['dropped', 'T5 (duplicated, dropped, never unblocks)'],
    ['resolved', undefined],
  ])('holds on a duplicated blocker until every claimant is resolved: %s', async (status, says) => {
    const { frontier } = await blockedWork(['T5'], {
      [`${ISSUES}/01-T5-one.md`]: ticket('T5', 'One', { status: 'resolved' }),
      [`${ISSUES}/02-T5-two.md`]: ticket('T5', 'Two', { status }),
    });

    expect(await claimWork(frontier)).toEqual(
      says === undefined ? [] : [`claimed while blocked by: ${says}`],
    );
  });

  it('names ten blockers and counts the rest, each once', async () => {
    const gates = Array.from({ length: 12 }, (_, i) => `gate${String(i + 1).padStart(2, '0')}`);
    const { frontier } = await blockedWork(
      ['GATE01', ...gates],
      Object.fromEntries(gates.map(name => [`${ISSUES}/${name}.md`, named(name)])),
    );

    const shown = gates.slice(0, 10).map(name => `${name} (open)`);
    expect(await claimWork(frontier)).toEqual([
      `claimed while blocked by: ${shown.join(', ')} and 2 more`,
    ]);
  });

  it('says so again on a re-claim, beneath the line saying it was already held', async () => {
    const { frontier } = await blockedWork(['ready']);

    await claimWork(frontier);
    const again = await claimWork(frontier);

    expect(again).toHaveLength(2);
    expect(again[0]).toMatch(/^already held by agent-7 since \S+Z$/);
    expect(again[1]).toBe('claimed while blocked by: ready (open)');
  });

  it('is judged on the Edges the same call leaves', async () => {
    const { frontier } = await blockedWork(['ready']);
    expect(await claimWork(frontier, { remove_blocked_by: ['ready'] })).toEqual(['blocked_by=']);
    expect((await claimWork(frontier, { add_blocked_by: ['done', 'cut'] })).slice(0, 3)).toEqual([
      'blocked_by=done,cut',
      expect.stringContaining('already held by agent-7'),
      'claimed while blocked by: cut (dropped, never unblocks)',
    ]);
  });

  it('gives a Ticket blocked by itself the Status it had, not the one the claim set', async () => {
    const { frontier } = await blockedWork(['work']);

    expect(await claimWork(frontier)).toEqual(['claimed while blocked by: work (open)']);
    expect((await claimWork(frontier)).at(-1)).toBe('claimed while blocked by: work (claimed)');
  });

  it.each([
    ['a line break', '"a\\nroot: /etc"', '"a\\nroot: /etc"?'],
    ['a line separator', '"a\\u2028root: /etc"', '"a\\u2028root: /etc"?'],
    ['a control character', '"a\\u009bb"', '"a\\u009bb"?'],
    ['nothing to escape', 'plain name', 'plain name?'],
  ])('shows an Edge holding %s on one line, everywhere', async (_, stored, shown) => {
    const { frontier } = await blockedWork([stored, 'ready']);

    const board = await frontier.call('get_board', { effort: 'alpha' });
    expect(board).toContain(`work  Work  build/open  blocked_by=${shown},ready\n`);
    expect(board).toContain(`in this workspace: ${shown.slice(0, -1)}`);

    const lines = await claimWork(frontier, { add_blocked_by: ['done'] });
    expect(lines).toEqual([
      `blocked_by=${shown},ready,done`,
      `claimed while blocked by: ${shown} (no such Ticket), ready (open)`,
    ]);
    // oxlint-disable-next-line no-control-regex -- the characters a result must not carry raw
    expect(board + lines.join('\n')).not.toMatch(/[\u2028\u2029\u0080-\u009f]|^root: \/etc/m);
  });

  it('shows a blocker whose own id spans lines on one line', async () => {
    const { frontier } = await blockedWork(['"X\\nY"'], {
      '.scratch/beta/issues/odd.md': ticket('"X\\nY"', 'Odd'),
    });
    expect(await claimWork(frontier)).toEqual(['claimed while blocked by: "X\\nY"@beta (open)']);
  });

  it('is said of a claim alone, not of another write', async () => {
    const { frontier } = await blockedWork(['ready']);
    const text = await frontier.call('update_ticket', { id: 'alpha.work', comment: 'note' });
    expect(text).not.toContain('blocked by');
  });
});

/** `ready` is resolved on disk after the server's scan, which goes on being served. */
async function staleScan(edges: readonly string[]) {
  const { root } = await blockedWork(edges);
  const calls: string[] = [];
  const held = (driverRoot: string): StorageDriver => {
    const driver = createMarkdownDriver(driverRoot);
    let first: Promise<readonly TicketSummary[]> | undefined;
    return {
      ...driver,
      listTickets: () => {
        calls.push('listTickets');
        return (first ??= driver.listTickets());
      },
      readTickets: handles => {
        calls.push('readTickets');
        return driver.readTickets(handles);
      },
      diagnosticsFor: handles => {
        calls.push('diagnosticsFor');
        return driver.diagnosticsFor(handles);
      },
      updateTicket: (...args) => {
        calls.push('updateTicket');
        return driver.updateTicket(...args);
      },
    };
  };
  const frontier = await connectFrontier({ cwd: root, env: {}, createDriver: held });
  await frontier.call('get_board', { effort: 'alpha' });
  await writeFile(join(root, ISSUES, 'ready.md'), named('Ready', 'resolved\nanswer_gist: landed'));
  calls.length = 0;
  return { frontier, calls };
}

describe('the workspace a claim is judged on', () => {
  it('is the cached scan the write was checked against, not the read its text comes from', async () => {
    const { frontier, calls } = await staleScan(['ready']);

    expect(await claimWork(frontier)).toEqual(['claimed while blocked by: ready (open)']);
    expect(calls).toEqual(['listTickets', 'updateTicket', 'readTickets']);
  });

  it("is the driver's own read when the call changes Edges", async () => {
    const { frontier, calls } = await staleScan(['done']);

    expect(await claimWork(frontier, { add_blocked_by: ['ready', 'taken'] })).toEqual([
      'blocked_by=done,ready,taken',
      'claimed while blocked by: taken (claimed)',
    ]);
    expect(calls).toEqual(['listTickets', 'updateTicket', 'readTickets']);
  });
});

/** A Ticket carrying everything a read shows: triage, tags, Unimported frontmatter, criteria. */
const rich = (title: string, id?: string): string =>
  `---\nfrontier: ticket\n${id === undefined ? '' : `id: ${id}\n`}title: ${title}\n` +
  'status: open\ntriage: ready-for-agent\ntags: [auth, "a,b"]\nowner: |\n  ```\n  someone\n---\n\n' +
  '## What to build\n\nProse.  \n\n---\n\n## Acceptance criteria\n\n- [ ] One\n- [ ] Two\n\n\n';

async function richWork() {
  return blockedWork([], {
    [`${ISSUES}/03-T3-odd-stem.md`]: rich('With an id', 'T3'),
    [`${ISSUES}/plain.md`]: rich('Named by its file'),
    [`${ISSUES}/after.md`]: named('After', 'open', ['T3', 'plain']),
    '.scratch/beta/issues/later.md': named('Later', 'open', ['T3', 'alpha.plain']),
  });
}

/** A driver whose read after a claim finds what `after` left. */
async function claimThen(after: (root: string) => Promise<void>, id = 'plain') {
  const { root } = await richWork();
  const frontier = await connectFrontier({
    cwd: root,
    env: {},
    createDriver: driverRoot => {
      const driver = createMarkdownDriver(driverRoot);
      return {
        ...driver,
        readTickets: async handles => {
          await after(root);
          return driver.readTickets(handles);
        },
      };
    },
  });
  const text = await frontier.call('update_ticket', { id, claim: { by: 'agent-7' } });
  const lines = text.split('\n');
  expect(lines.slice(0, 3)).toEqual([
    `root: ${root}`,
    `${id === 'plain' ? 'alpha.plain' : id} updated`,
    expect.stringMatching(/^status=claimed {2}claimed_by=agent-7 {2}claimed_at=\S+$/),
  ]);
  return { root, frontier, rest: lines.slice(3) };
}

describe('the text a claim returns', () => {
  it.each([
    ['one carrying an id', 'T3', {}],
    ['one named by its file', 'plain', {}],
    ['one named in full', 'ALPHA.plain', {}],
    ['one with a bare fence', 'ready', {}],
    [
      'a claim that also edits it',
      'T3',
      {
        comment: 'Starting.\n\nSecond paragraph.',
        tick: ['One'],
        add_criteria: ['Three'],
        add_blocked_by: ['ready', 'beta.auth'],
        tags: ['now'],
        title: 'Retitled',
        extra: { sprint: 7 },
        drop_keys: ['owner'],
      },
    ],
  ])('is what get_tickets returns, for %s', async (_, id, edits) => {
    const { frontier } = await richWork();

    const claimed = await frontier.call('update_ticket', {
      id,
      claim: { by: 'agent-7' },
      ...edits,
    });
    const read = await frontier.call('get_tickets', { ids: [id] });

    expect(claimed).toBe(`${said(claimed)}\n\n${read}`);
    expect(read).toContain('claimed_by=agent-7');
    if (id !== 'ready') {
      expect(read).toContain('  blocks=after,beta.later');
      expect(read).toContain('  tags=');
      expect(read).toContain('\n\n## Unimported frontmatter\n');
    }
    if ('comment' in edits) {
      expect(read).toContain('- [x] One\n- [ ] Two\n- [ ] Three\n');
      expect(read).toContain('blocked_by=ready,beta.auth');
      expect(read).toContain('Second paragraph.');
    }

    // A re-claim returns it too, below the line saying the Ticket was held.
    const again = await frontier.call('update_ticket', { id, claim: { by: 'agent-7' } });
    expect(said(again)).toContain('\nalready held by agent-7 since ');
    expect(again).toBe(`${said(again)}\n\n${await frontier.call('get_tickets', { ids: [id] })}`);
  });

  it('is returned by no refused claim and by no other write', async () => {
    const { frontier } = await richWork();
    const update = (args: Record<string, unknown>) =>
      frontier.call('update_ticket', { id: 'plain', ...args });
    await update({ claim: { by: 'agent-7' } });

    expect(
      await frontier.callExpectingError('update_ticket', { id: 'plain', claim: { by: 'other' } }),
    ).toMatch(/^alpha\.plain is already claimed by agent-7 since \S+ Claims are never [^\n]*$/);

    const others = [
      await update({ comment: 'c', tick: ['One'], add_blocked_by: ['ready'] }),
      await update({ add_blocked_by: ['ready'] }),
      await update({ release: true }),
      await update({ resolve: { answer_gist: 'g', answer: 'a' } }),
      await update({ reopen: { reason: 'r' } }),
      await update({ drop: { reason: 'r' } }),
    ];
    for (const text of others) {
      expect(text).not.toContain('\n\n');
      expect(text).not.toContain('Prose.');
    }
  });

  const UNREAD = 'claimed, but its text could not be read, so call get_tickets: ';

  it('is one line saying so when the read fails, and the claim stands', async () => {
    const { root, rest } = await claimThen(async () => {
      const path = '/x/a\nroot: /etc';
      throw Object.assign(new Error(`EIO: i/o error, read '${path}'\n  twice`), { path });
    });

    expect(rest).toEqual([`${UNREAD}EIO: i/o error, read '"/x/a\\nroot: /etc"' twice`]);
    expect(await readFile(join(root, ISSUES, 'plain.md'), 'utf8')).toContain('status: claimed');
  });

  const NOT_FOUND =
    'the read after the write did not find this Ticket; check_tracker lists files the server cannot use';

  it('gives the diagnosis of a file no longer readable or valid', async () => {
    const path = `${ISSUES}/plain.md`;
    const sealed = await claimThen(root => chmod(join(root, path), 0o000));
    expect(sealed.rest).toEqual([
      `${UNREAD}unreadable (excluded)  ${path}  expected=a file the server can read — ` +
        'fix its permissions by hand so the server can read it',
    ]);

    const invalid = await claimThen(root =>
      writeFile(join(root, path), '---\nfrontier: ticket\n---\n'),
    );
    expect(invalid.rest).toHaveLength(1);
    expect(invalid.rest[0]).toMatch(
      /: missing-key \(excluded\) .* key=title .*; missing-key \(excluded\) .* key=status /,
    );
  });

  it('calls no Ticket invalid when its id does not lead to the unreadable file', async () => {
    const sealed = await claimThen(
      root => chmod(join(root, ISSUES, '03-T3-odd-stem.md'), 0o000),
      'T3',
    );
    expect(sealed.rest).toEqual([`${UNREAD}${NOT_FOUND}`]);
  });

  it.each([
    ['removed', (path: string) => rm(path)],
    [
      'removed, and its full name is now another Ticket',
      async (path: string, root: string) => {
        await rm(path);
        await writeFile(join(root, ISSUES, 'other.md'), ticket('alpha.plain', 'Other'));
      },
    ],
  ])('is that line when the Ticket was %s since the write', async (_, change) => {
    const { rest } = await claimThen(root => change(join(root, ISSUES, 'plain.md'), root));

    expect(rest).toEqual([`${UNREAD}${NOT_FOUND}`]);
  });

  it('is every claimant when another file took the name since the write, as get_tickets', async () => {
    const { rest, frontier } = await claimThen(root =>
      writeFile(join(root, ISSUES, '07-plain.md'), named('Second')),
    );

    expect(rest[1]).toMatch(/^alpha\.plain is carried by 2 Tickets/);
    expect(rest.slice(1).join('\n')).toBe(
      await frontier.call('get_tickets', { ids: ['alpha.plain'] }),
    );
  });

  it('is read after the write, never from the cached scan', async () => {
    const { root } = await richWork();
    const frontier = await connectFrontier({ cwd: root, env: {}, watcherDebounceMs: 60_000 });
    await frontier.call('get_board', { effort: 'alpha' });
    await writeFile(join(root, ISSUES, 'after.md'), named('After'));

    const text = await frontier.call('update_ticket', { id: 'plain', claim: { by: 'agent-7' } });

    expect(text).toContain('  blocks=beta.later  ');
  });
});
