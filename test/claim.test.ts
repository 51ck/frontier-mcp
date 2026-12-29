import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { map, ticket } from './support/fixtures.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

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
    expect(text).toBe(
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
    expect(text.split('\n').slice(1)).toEqual([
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
    expect(second.split('\n').at(-1)).toBe(`already held by claude since ${at}`);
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

    expect(text.split('\n').slice(3)).toEqual(['already held by agent-7']);
  });

  it('is one line whatever a hand edit stored', async () => {
    const { frontier } = await heldTicket({
      status: 'claimed',
      claimed_by: '"two\\nlines"',
      claimed_at: '"2026-11-30\\n10:00"',
    });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'two\nlines' } });

    expect(text.split('\n').at(-1)).toBe('already held by two lines since 2026-11-30 10:00');
  });

  it('says nothing of an earlier holder once the claim was released', async () => {
    const { frontier } = await oneOpenTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    await frontier.call('update_ticket', { id: 'T1', release: true });

    const text = await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    expect(text).not.toContain('already held');
  });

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

    expect(text.split('\n').slice(3)).toEqual([
      'blocked_by=',
      'already held by agent-7 since 2026-11-30T10:00:00.000Z',
    ]);
  });
});
