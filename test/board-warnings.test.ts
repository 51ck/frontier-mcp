import { afterEach, describe, expect, it } from 'vitest';

import { map, ticket, type TicketFields } from './support/fixtures.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

/** A Ticket named by its file, as `create_tickets` writes one. */
function named(title: string, fields: TicketFields = {}): string {
  return ticket('x', title, fields).replace('id: x\n', '');
}

describe('Edges on a Board', () => {
  it('annotates a blocker owned by another Effort with that Effort slug', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-local.md': ticket('T1', 'Local'),
      '.scratch/alpha/issues/02-T2-crosses.md': ticket('T2', 'Crosses', {
        blocked_by: ['T1', 'T9'],
      }),
      '.scratch/beta/map.md': map('Elsewhere.'),
      '.scratch/beta/issues/01-T9-foreign.md': ticket('T9', 'Foreign'),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('get_board', { effort: 'alpha' });

    // A local blocker needs no annotation; a foreign one is followable only if
    // the Board says which Effort owns it.
    expect(text).toContain('blocked_by=T1,T9@beta');
  });

  const EDGES = ['T1', 'open', 'T2', 'gone', 'T5', 'T6', 'T9', 'beta.auth'];
  const holder = (title: string, fields = {}) => named(title, { blocked_by: EDGES, ...fields });
  const connect = async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/issues/01-T1-done.md': ticket('T1', 'Done', { status: 'resolved' }),
      '.scratch/alpha/issues/02-T2-cut.md': ticket('T2', 'Cut', { status: 'dropped' }),
      '.scratch/alpha/issues/03-T5-one.md': ticket('T5', 'Half', { status: 'resolved' }),
      '.scratch/alpha/issues/04-T5-two.md': ticket('T5', 'Half', { status: 'claimed' }),
      '.scratch/alpha/issues/05-T6-one.md': ticket('T6', 'Both', { status: 'resolved' }),
      '.scratch/alpha/issues/06-T6-two.md': ticket('T6', 'Both', { status: 'resolved' }),
      '.scratch/alpha/issues/open.md': named('Open'),
      '.scratch/alpha/issues/waits.md': holder('Waits'),
      '.scratch/alpha/issues/taken.md': holder('Taken', { status: 'claimed', claimed_by: 'me' }),
      '.scratch/alpha/issues/closed.md': holder('Closed', { status: 'resolved' }),
      '.scratch/alpha/issues/ruled-out.md': holder('Ruled out', { status: 'dropped' }),
      '.scratch/alpha/issues/free.md': named('Free', { blocked_by: ['T1', 'T6'] }),
      '.scratch/beta/issues/01-T9-foreign.md': ticket('T9', 'Foreign'),
      '.scratch/beta/issues/auth.md': named('Auth', { status: 'resolved' }),
    });
    return connectFrontier({ cwd: root, env: {} });
  };

  it('are only those that still hold an open or claimed Ticket', async () => {
    const frontier = await connect();
    const held = 'blocked_by=open,T2,gone?,T5,T9@beta';
    const unfinished = [
      `waits  Waits  build/open  ${held}`,
      `taken  Taken  build/claimed  ${held}  claimed_by=me`,
      // Every Edge satisfied, a duplicated name with every claimant resolved included.
      '> free  Free  build/open',
    ];

    const board = (await frontier.call('get_board', { effort: 'alpha' })).split('\n');
    const listed = (await frontier.call('list_efforts')).split('\n');
    for (const line of unfinished) {
      expect(board).toContain(line);
      expect(listed).toContain(line);
    }
  });

  it('are all of them on a finished Ticket and in get_tickets', async () => {
    const frontier = await connect();
    const every = 'blocked_by=T1,open,T2,gone?,T5,T6,T9@beta,beta.auth';

    const board = (await frontier.call('get_board', { effort: 'alpha' })).split('\n');
    expect(board).toContain(`closed  Closed  build/resolved  ${every}`);
    expect(board).toContain(`ruled-out  Ruled out  build/dropped  ${every}`);

    const read = await frontier.call('get_tickets', { ids: ['waits', 'taken', 'free'] });
    expect(read.match(/blocked_by=\S+/g)).toEqual([
      `blocked_by=${EDGES.join(',')}`,
      `blocked_by=${EDGES.join(',')}`,
      'blocked_by=T1,T6',
    ]);
  });

  it('are lost to a whole replace built from a line, whose result shows those it left', async () => {
    const frontier = await connect();

    expect(
      await frontier.call('update_ticket', { id: 'free', add_blocked_by: ['open'] }),
    ).toContain('\nblocked_by=T1,T6,open');
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(
      '\nfree  Free  build/open  blocked_by=open\n',
    );
    expect(await frontier.call('update_ticket', { id: 'free', blocked_by: ['open'] })).toContain(
      '\nblocked_by=open',
    );
  });
});

describe('the warnings block', () => {
  it('reports an Edge pointing at a Ticket that does not exist', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-dangling.md': ticket('T1', 'Dangling', {
        blocked_by: ['T404'],
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('get_board', { effort: 'alpha' });

    expect(text).toContain('warnings:');
    expect(text).toContain('T404');
    // A dangling Edge must not quietly make a Ticket look takeable.
    expect(text.split('\n').filter(line => line.startsWith('> '))).toEqual([]);
  });

  it('reports a Ticket left blocked by a dropped Ticket', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-dropped.md': ticket('T1', 'Dropped', {
        status: 'dropped',
        dropped_reason: 'Ruled out.',
      }),
      '.scratch/alpha/issues/02-T2-orphaned.md': ticket('T2', 'Orphaned', { blocked_by: ['T1'] }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('get_board', { effort: 'alpha' });

    expect(text).toContain('warnings:');
    expect(text).toContain('T2');
    expect(text).toContain('dropped');
  });

  it('is absent entirely when nothing is wrong', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-fine.md': ticket('T1', 'Fine'),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    expect(await frontier.call('get_board', { effort: 'alpha' })).not.toContain('warnings:');
  });
});

describe('lifecycle Tickets missing their field (T85)', () => {
  const now = new Date().toISOString();

  it('counts each missing field against its Status, grouped, never itemized', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-a.md': ticket('T1', 'A', { status: 'resolved' }),
      '.scratch/alpha/issues/02-T2-b.md': ticket('T2', 'B', { status: 'resolved' }),
      '.scratch/alpha/issues/03-T3-c.md': ticket('T3', 'C', {
        status: 'resolved',
        answer_gist: 'Done.',
      }),
      '.scratch/alpha/issues/04-T4-d.md': ticket('T4', 'D', { status: 'dropped' }),
      '.scratch/alpha/issues/05-T5-e.md': ticket('T5', 'E', { status: 'claimed', claimed_at: now }),
      '.scratch/alpha/issues/07-T7-g.md': ticket('T7', 'G', {
        status: 'claimed',
        claimed_by: 'someone',
      }),
      '.scratch/alpha/issues/06-T6-f.md': ticket('T6', 'F', {
        status: 'claimed',
        claimed_by: 'someone',
        claimed_at: now,
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const board = await frontier.call('get_board', { effort: 'alpha' });
    const warnings = board.slice(board.indexOf('warnings:')).split('\n');

    expect(warnings).toContain('  2/3 resolved Tickets carry no answer_gist');
    expect(warnings).toContain('  1/1 dropped Tickets carry no dropped_reason');
    expect(warnings).toContain('  1/3 claimed Tickets carry no claimed_by');
    expect(warnings).toContain('  1/3 claimed Tickets carry no claimed_at');
    expect(warnings.some(line => /carry no .*\bT[1-7]\b/.test(line))).toBe(false);
  });

  it('adds nothing when every lifecycle Ticket carries its field', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-T1-a.md': ticket('T1', 'A', {
        status: 'resolved',
        answer_gist: 'Done.',
      }),
      '.scratch/alpha/issues/02-T2-b.md': ticket('T2', 'B', {
        status: 'dropped',
        dropped_reason: 'Out.',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    expect(await frontier.call('get_board', { effort: 'alpha' })).not.toContain('warnings:');
  });

  it('counts a Ticket holding Unimported keys, whose Status was read from its fence', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-a.md':
        '---\nfrontier: ticket\ntitle: A\nlabels: bug\nstatus: resolved\n---\n\nBody.\n',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(
      '1/1 resolved Tickets carry no answer_gist',
    );
  });

  it('does not count a fenceless file, which is not a Ticket', async () => {
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      '.scratch/alpha/issues/01-a.md': '# T1 — Prose\n\nStatus: done\n',
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    expect(await frontier.call('get_board', { effort: 'alpha' })).not.toContain('carry no');
  });
});
