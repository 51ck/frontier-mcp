import { afterEach, describe, expect, it } from 'vitest';

import { SERVER_VERSION } from '../src/server.ts';
import { map, ticket, type TicketFields } from './support/fixtures.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  type FixtureTree,
} from './support/harness.ts';

afterEach(cleanupFixtures);

/** A Ticket named by its file, as `create_tickets` writes one. */
function named(title: string, fields: TicketFields = {}): string {
  return ticket('x', title, fields).replace('id: x\n', '');
}

async function connect(tree: FixtureTree) {
  const root = await makeFixtureTree(tree);
  const frontier = await connectFrontier({ cwd: root, env: {} });
  return { root, frontier, board: (args = {}) => frontier.call('get_board', args) };
}

/** `count` Tickets of one Effort that differ in their name alone. */
function many(effort: string, count: number, fields: TicketFields = {}): FixtureTree {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => {
      const name = `${fields.status ?? 'open'}${String(index + 1)}`;
      return [`.scratch/${effort}/issues/${String(index + 1)}-${name}.md`, named('Many', fields)];
    }),
  );
}

const DONE = { status: 'resolved', answer_gist: 'Landed.' };

/** Two Efforts whose Tickets differ in every field a filter reads, with Edges between them. */
const TWO_EFFORTS: FixtureTree = {
  '.scratch/alpha/map.md': map('Ship alpha.'),
  '.scratch/alpha/issues/01-T1-base.md': ticket('T1', 'Base', DONE),
  '.scratch/alpha/issues/cache.md': named('Cache the token', {
    triage: 'ready-for-agent',
    blocked_by: ['T1'],
  }),
  '.scratch/alpha/issues/held.md': named('Held', {
    status: 'claimed',
    claimed_by: 'agent-7',
    claimed_at: new Date().toISOString(),
    blocked_by: ['cache'],
  }),
  '.scratch/alpha/issues/out.md': named('Out', { status: 'dropped', dropped_reason: 'No.' }),
  '.scratch/beta/spec.md': '# Beta\n\nWhat beta is for.\n',
  '.scratch/beta/issues/ask.md': named('Which store', {
    kind: 'decision',
    triage: 'ready-for-human',
  }),
  '.scratch/beta/issues/ship.md': named('Ship it', { blocked_by: ['alpha.cache', 'ask'] }),
  '.scratch/gamma/map.md': map('Nothing yet.'),
};

describe('reads that do not search', () => {
  // Written from what the version before filters returned for this workspace.
  it('return what they returned before get_board could be narrowed', async () => {
    const { root, frontier, board } = await connect({
      ...TWO_EFFORTS,
      '.scratch/alpha/issues/held.md': named('Held', { blocked_by: ['cache'] }),
    });
    expect(await board({ effort: 'alpha' })).toBe(
      [
        'effort: alpha',
        'destination: Ship alpha.',
        'frontier: 1 marked >',
        '',
        'T1  Base  build/resolved  gist=Landed.',
        '> cache  Cache the token  build/open  triage=ready-for-agent',
        'held  Held  build/open  blocked_by=cache',
        'out  Out  build/dropped  dropped=No.',
      ].join('\n'),
    );
    expect(await board({ effort: 'beta' })).toBe(
      [
        'effort: beta',
        'spec: What beta is for.',
        'frontier: 1 marked >',
        '',
        '> ask  Which store  decision/open  triage=ready-for-human',
        'ship  Ship it  build/open  blocked_by=alpha.cache,ask',
      ].join('\n'),
    );
    expect(await frontier.call('list_efforts')).toBe(
      [
        `root: ${root}  frontier-mcp ${SERVER_VERSION}`,
        'alpha  tickets=4  docs=map  frontier=1',
        'beta  tickets=2  docs=spec  frontier=1',
        'gamma  tickets=0  docs=map  frontier=0',
        '',
        'Every unfinished Ticket, as get_board shows it. Claim one marked > by name: the claim returns its full text.',
        'Ask the user before claiming one with triage=wontfix or triage=ready-for-human.',
        'alpha:',
        '> cache  Cache the token  build/open  triage=ready-for-agent',
        'held  Held  build/open  blocked_by=cache',
        'beta:',
        '> ask  Which store  decision/open  triage=ready-for-human',
        'ship  Ship it  build/open  blocked_by=alpha.cache,ask',
      ].join('\n'),
    );
    expect(await frontier.call('get_tickets', { ids: ['alpha.cache'] })).toBe(
      [
        '# alpha.cache — Cache the token',
        'effort=alpha  kind=build  status=open  triage=ready-for-agent  blocked_by=T1  blocks=held,beta.ship',
        '',
        '# x — Cache the token',
        '',
        'Body prose.',
      ].join('\n'),
    );
  });
});

describe('get_board narrowed by Status, kind and Triage role', () => {
  it('shows what is takeable in every Effort, under the Effort, with what it blocks', async () => {
    const { board } = await connect(TWO_EFFORTS);
    expect(await board({ status: ['takeable'] })).toBe(
      [
        '2 Tickets  status=takeable',
        '',
        'alpha:',
        '> cache  Cache the token  build/open  triage=ready-for-agent  blocks=held,beta.ship',
        'beta:',
        '> ask  Which store  decision/open  triage=ready-for-human  blocks=ship',
      ].join('\n'),
    );
  });

  it('combines the filters, and a Status list by any of its values', async () => {
    const { board } = await connect(TWO_EFFORTS);
    expect(await board({ status: ['takeable'], kind: 'build', triage: 'ready-for-agent' })).toBe(
      [
        '1 Ticket  status=takeable  kind=build  triage=ready-for-agent',
        '',
        'alpha:',
        '> cache  Cache the token  build/open  triage=ready-for-agent  blocks=held,beta.ship',
      ].join('\n'),
    );
    expect(await board({ effort: 'alpha', status: ['claimed', 'dropped'] })).toBe(
      [
        '2 Tickets  effort=alpha  status=claimed,dropped',
        '',
        'alpha:',
        'held  Held  build/claimed  blocked_by=cache  claimed_by=agent-7',
        'out  Out  build/dropped  dropped=No.',
      ].join('\n'),
    );
  });

  it('counts only unfinished dependents, and shows none on a finished Ticket', async () => {
    const { board } = await connect({
      '.scratch/alpha/issues/a.md': named('A'),
      '.scratch/alpha/issues/b.md': named('B', { ...DONE, blocked_by: ['a'] }),
      '.scratch/alpha/issues/c.md': named('C', { blocked_by: ['b'] }),
    });
    expect((await board({ kind: 'build' })).split('\n').slice(3)).toEqual([
      '> a  A  build/open',
      'b  B  build/resolved  blocked_by=a  gist=Landed.',
      '> c  C  build/open',
    ]);
  });

  it('names ten dependents and counts the rest', async () => {
    const waiting = Array.from({ length: 12 }, (_, index) => [
      `.scratch/alpha/issues/w${String(index + 10)}.md`,
      named('Waits', { blocked_by: ['a'] }),
    ]);
    const { board } = await connect({
      '.scratch/alpha/issues/a.md': named('A'),
      ...Object.fromEntries(waiting),
    });
    expect(await board({ status: ['takeable'] })).toMatch(/blocks=w10,w11,.*,w19 and 2 more$/);
  });

  it('answers a filter nothing fits with a zero count, and an unknown Effort with a refusal', async () => {
    const { frontier, board } = await connect(TWO_EFFORTS);
    expect(await board({ triage: 'wontfix' })).toBe('0 Tickets  triage=wontfix');
    expect(
      await frontier.callExpectingError('get_board', { effort: 'nope', kind: 'build' }),
    ).toMatch(/^No Effort 'nope' in .*Known: alpha, beta, gamma$/);
  });

  it('refuses a call for every Board at once, and an empty or a bare Status', async () => {
    const { root, frontier } = await connect(TWO_EFFORTS);
    for (const args of [{}, { root }]) {
      // oxlint-disable-next-line no-await-in-loop -- two calls, each its own message
      const error = await frontier.callExpectingError('get_board', args);
      expect(error).toContain('list_efforts');
      expect(error).toContain('status, kind, triage, tags, match, match_any');
    }
    expect(await frontier.callExpectingError('get_board', { status: [] })).toContain('status');
    expect(await frontier.callExpectingError('get_board', { status: 'open' })).toContain('status');
  });

  it('shows every unfinished Ticket and cuts the finished at 20, with effort omitted only', async () => {
    const { board } = await connect({
      ...many('alpha', 15, DONE),
      ...many('beta', 15, DONE),
      ...many('beta', 25),
    });
    const all = (await board({ kind: 'build' })).split('\n');
    expect(all[0]).toBe('55 Tickets  kind=build');
    expect(all.filter(line => line.startsWith('> '))).toHaveLength(25);
    expect(all.filter(line => line.includes('build/resolved'))).toHaveLength(20);
    expect(all.at(-1)).toBe(
      'and 10 more, none unfinished; narrow with effort, status, triage, tags, match',
    );

    const one = await board({ effort: 'beta', kind: 'build' });
    expect(one.split('\n').filter(line => line.includes('Many'))).toHaveLength(40);
    expect(one).not.toContain(' more');
  });

  it('keeps the warnings about the Tickets shown and the workspace, in names that can be passed', async () => {
    const { board } = await connect({
      '.scratch/frontier.yml': 'id_pattern: T{n}\n',
      '.scratch/alpha/issues/cache.md': named('A', { triage: 'wontfix', blocked_by: ['gone'] }),
      '.scratch/alpha/issues/out.md': named('Out', { status: 'dropped', dropped_reason: 'No.' }),
      '.scratch/beta/issues/cache.md': named('B', { triage: 'wontfix', blocked_by: ['alpha.out'] }),
      '.scratch/beta/issues/old.md': named('Old', {
        status: 'claimed',
        claimed_by: 'x',
        claimed_at: '2020-01-01T00:00:00Z',
      }),
      '.scratch/beta/issues/gap.md': named('No gist', { status: 'resolved', blocked_by: ['lost'] }),
      '.scratch/beta/issues/broken.md': '---\nfrontier: ticket\ntitle: [\n---\n',
      // Notes beside Tickets are not counted; a file that looks like a Ticket is, wherever it stands.
      '.scratch/beta/issues/README.md': '# Notes\n',
      '.scratch/beta/issues/unmarked.md': '---\ntitle: Looks like one\nstatus: open\n---\n',
      '.scratch/stock/issues/01-a.md': '# Written without this server\n',
    });
    const text = await board({ status: ['open', 'claimed'] });
    const warnings = text.split('\n').slice(text.split('\n').indexOf('warnings:') + 1);
    expect(warnings).toEqual([
      expect.stringMatching(/^ {2}\.scratch\/frontier\.yml is ignored/),
      '  dangling Edges (1), pointing at no Ticket in this workspace: gone',
      '  blocked by a dropped Ticket, which never unblocks (1): beta.cache',
      '  takeable but triaged wontfix — somebody declined these (2): alpha.cache beta.cache',
      '  stale claim, held longer than 24h (1): beta.old (x) — flagged only, never released; ask the holder',
      '  files no filter saw: 1 excluded, 1 unmarked, 1 unread; check_tracker says more',
    ]);
    // Of the Efforts read alone, and nothing of a Ticket that is not shown.
    expect(await board({ effort: 'alpha', status: ['dropped'] })).not.toMatch(
      /gone|wontfix|no filter saw/,
    );
  });

  it('marks neither claimant of a duplicated id, and lists both', async () => {
    const { board } = await connect({
      '.scratch/alpha/issues/1.md': ticket('T1', 'One'),
      '.scratch/beta/issues/1.md': ticket('T1', 'Other'),
      '.scratch/beta/issues/2.md': ticket('T2', 'Waits', { blocked_by: ['T1'] }),
    });
    expect(await board({ status: ['takeable'] })).toMatch(
      /^0 Tickets {2}status=takeable\n\nwarnings:\n {2}duplicate ids/,
    );
    expect((await board({ status: ['open'] })).split('\n').slice(0, 7)).toEqual([
      '3 Tickets  status=open',
      '',
      'alpha:',
      'T1  One  build/open  blocks=T2@beta',
      'beta:',
      'T1  Other  build/open  blocks=T2',
      'T2  Waits  build/open  blocked_by=T1@alpha',
    ]);
  });
});

/** {@link named}, carrying `tags` as YAML has them. */
function tagged(tags: string, fields: TicketFields = {}): string {
  return named('Tagged', fields).replace('blocked_by:', `tags: [${tags}]\nblocked_by:`);
}

const names = (result: string) =>
  [...result.matchAll(/^(?:> )?(\w) {2}/gm)].map(([, name]) => name);

describe('get_board narrowed by tags', () => {
  const TAGGED: FixtureTree = {
    '.scratch/alpha/issues/a.md': tagged('Hotfix, needs review'),
    '.scratch/alpha/issues/b.md': tagged('hotfix', DONE),
    '.scratch/alpha/issues/c.md': tagged('hotfixes, backend, backend, Backend'),
    '.scratch/beta/issues/d.md': tagged('HOTFIX, api'),
    '.scratch/beta/issues/e.md': named('Plain'),
  };

  it('finds the open Tickets carrying a tag, whole and case ignored, in every Effort', async () => {
    const { board } = await connect(TAGGED);
    expect(await board({ tags: ['hotfix'], status: ['open'] })).toBe(
      [
        '2 Tickets  status=open  tags=hotfix',
        '',
        'alpha:',
        '> a  Tagged  build/open',
        'beta:',
        '> d  Tagged  build/open',
      ].join('\n'),
    );
  });

  it('folds case as a text search does', async () => {
    const { board } = await connect({ '.scratch/alpha/issues/a.md': tagged('ΟΣ, ος') });
    for (const tag of ['οσ', 'ος', 'ΟΣ']) {
      // oxlint-disable-next-line no-await-in-loop -- three reads of one tree
      expect(await board({ tags: [tag] }), tag).toMatch(/^1 Ticket {2}tags=\S+\n\nalpha:/);
    }
    // One tag in two spellings is named once.
    expect(await board({ tags: ['x'] })).toMatch(/tags in use: ΟΣ$/);
  });

  it('requires every tag, beside every other filter', async () => {
    const { board } = await connect(TAGGED);
    expect(names(await board({ tags: ['hotfix', 'NEEDS REVIEW'] }))).toEqual(['a']);
    expect(names(await board({ tags: ['hotfix'], effort: 'beta' }))).toEqual(['d']);
    expect(names(await board({ tags: ['hotfix'], match: ['landed'] }))).toEqual(['b']);
    // Both are in use, on no Ticket together: nothing to explain.
    expect(await board({ tags: ['api', 'backend'] })).toBe('0 Tickets  tags=api,backend');
    // A search by text does not look at tags.
    expect(names(await board({ match: ['needs review'] }))).toEqual([]);
  });

  it('names a tag no Ticket read carries, with those in use, the most used first', async () => {
    const { board } = await connect(TAGGED);
    expect(await board({ tags: ['hot', 'hotfix', 'a,b'] })).toBe(
      '0 Tickets  tags=hot,hotfix,"a,b"\n' +
        'no Ticket read carries hot,"a,b"; tags in use: Hotfix,api,backend,hotfixes,"needs review"',
    );
    // Of the Effort read, whatever the other filters let through.
    expect(await board({ tags: ['backend'], effort: 'beta', kind: 'decision' })).toMatch(
      /\nno Ticket read carries backend; tags in use: api,HOTFIX$/,
    );
  });

  it('counts the tags in use past ten, and says when there are none', async () => {
    const { board } = await connect({
      '.scratch/alpha/issues/a.md': tagged(
        Array.from({ length: 12 }, (_, index) => `t${String(index + 10)}`).join(', '),
      ),
      '.scratch/beta/issues/b.md': named('Plain'),
    });
    expect(await board({ tags: ['x'] })).toMatch(/tags in use: t10,t11,.*,t19 and 2 more$/);
    expect(await board({ tags: ['x'], effort: 'beta' })).toMatch(
      /\nno Ticket read carries x; no tag is in use$/,
    );
  });

  it('refuses an empty list, a bare string and a blank tag', async () => {
    const { frontier } = await connect(TAGGED);
    for (const tags of [[], 'hotfix', ['hotfix', ' ']]) {
      // oxlint-disable-next-line no-await-in-loop -- each refusal is its own message
      expect(await frontier.callExpectingError('get_board', { tags })).toContain('tags');
    }
  });
});
