import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  createMarkdownDriver,
  type MarkdownDriverOptions,
} from '../src/storage/markdown/driver.ts';
import { map, ticket } from './support/fixtures.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

const FILE = '.scratch/alpha/issues/01-T1-work.md';

/**
 * A driver whose watcher never refreshes the cached scan on its own: a debounce
 * longer than any test here, so no filesystem event can reach `invalidate`, and
 * an empty settle schedule, so the unconditional drops that follow an attach
 * never happen either. Under these the only thing that can refresh the cache is
 * a write through the server, which is what lets a test hold a stale view for
 * as long as it needs one.
 */
const NO_STALENESS_RECOVERY: MarkdownDriverOptions = {
  watcherDebounceMs: 60_000,
  watcherSettleMs: [],
};

/**
 * One Effort holding one Ticket, served over the harness. `driverOptions`
 * constructs the markdown driver by hand instead of taking the server's
 * default, which is how a test asks for watcher behaviour the default does not
 * give it.
 */
async function oneTicket(body?: string, driverOptions?: MarkdownDriverOptions) {
  const root = await makeFixtureTree({
    '.scratch/alpha/map.md': map('Somewhere.'),
    [FILE]: ticket('T1', 'Work', body === undefined ? {} : { body }),
  });
  const frontier = await connectFrontier(
    driverOptions === undefined
      ? { cwd: root, env: {} }
      : {
          cwd: root,
          env: {},
          createDriver: driverRoot => createMarkdownDriver(driverRoot, driverOptions),
        },
  );
  return { root, frontier };
}

describe('concurrent claims', () => {
  it('produce exactly one winner', async () => {
    const { frontier } = await oneTicket();

    // Genuinely concurrent, not sequential: a sequential test of a
    // compare-and-set proves nothing at all.
    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, (_, index) =>
        frontier.call('update_ticket', { id: 'T1', claim: { by: `agent-${String(index)}` } }),
      ),
    );

    const winners = attempts.filter(attempt => attempt.status === 'fulfilled');
    expect(winners).toHaveLength(1);
  });

  it('tell the losers who actually holds it, not merely that the file moved', async () => {
    const { frontier } = await oneTicket();

    const attempts = await Promise.allSettled(
      Array.from({ length: 4 }, (_, index) =>
        frontier.call('update_ticket', { id: 'T1', claim: { by: `agent-${String(index)}` } }),
      ),
    );

    const winner = attempts.find(attempt => attempt.status === 'fulfilled');
    const holder = /claimed_by=(\S+)/.exec(winner?.value ?? '')?.[1] ?? '?';
    const losers = attempts.filter(attempt => attempt.status === 'rejected');

    expect(losers).toHaveLength(3);
    for (const loser of losers) {
      expect(String(loser.reason)).toContain(`already claimed by ${holder}`);
    }
  });

  it('leave the Ticket held by the one that won', async () => {
    const { root, frontier } = await oneTicket();

    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, (_, index) =>
        frontier.call('update_ticket', { id: 'T1', claim: { by: `agent-${String(index)}` } }),
      ),
    );

    const winner = attempts.find(attempt => attempt.status === 'fulfilled');
    const holder = /claimed_by=(\S+)/.exec(winner?.value ?? '')?.[1];

    const onDisk = await readFile(join(root, FILE), 'utf8');
    expect(onDisk).toContain(`claimed_by: ${holder ?? '?'}`);
    // Exactly one claimed_by line — no interleaved write left a second.
    expect(onDisk.match(/^claimed_by:/gm)).toHaveLength(1);
  });
});

describe('resolving a Ticket', () => {
  it('records the gist and writes the answer into the body', async () => {
    const { root, frontier } = await oneTicket('Problem prose.');

    await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Took the second option.', answer: 'The long form of why.' },
    });

    const onDisk = await readFile(join(root, FILE), 'utf8');
    expect(onDisk).toContain('status: resolved');
    expect(onDisk).toContain('answer_gist: Took the second option.');
    expect(onDisk).toContain('## Answer');
    expect(onDisk).toContain('The long form of why.');
    expect(onDisk).toContain('Problem prose.');
  });

  it('requires a gist on a build Ticket, not only a decision', async () => {
    const { frontier } = await oneTicket();

    // A build Ticket's one line of what landed is what makes a Board of
    // finished work readable, so the schema requires it on every kind.
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: '' },
    });

    expect(error.length).toBeGreaterThan(0);
  });

  it('releases the claim it had', async () => {
    const { root, frontier } = await oneTicket();

    await frontier.call('update_ticket', { id: 'T1', claim: { by: 'agent-7' } });
    await frontier.call('update_ticket', { id: 'T1', resolve: { answer_gist: 'Done.' } });

    const onDisk = await readFile(join(root, FILE), 'utf8');
    expect(onDisk).not.toContain('claimed_by:');
  });
});

/** `T1` as another call left it, blocking `T2`, so a result can also say what it moved. */
async function closedTicket(fields: Parameters<typeof ticket>[2]) {
  const root = await makeFixtureTree({
    [FILE]: ticket('T1', 'Work', fields),
    '.scratch/alpha/issues/02-T2-next.md': ticket('T2', 'Next', { blocked_by: ['T1'] }),
  });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  /** The result below its `root:`, name and status lines. */
  const said = async (args: Record<string, unknown>) =>
    (await frontier.call('update_ticket', { id: 'T1', ...args })).split('\n').slice(3);
  return { root, frontier, said };
}

describe('closing a Ticket that is closed already', () => {
  const RESOLVED = { status: 'resolved', answer_gist: 'Took the first option.' };
  const ANSWERED = { ...RESOLVED, body: 'Problem.\n\n## Answer\n\nThe first why.' };

  it('lands a second resolve and shows the gist it replaced', async () => {
    const { root, said } = await closedTicket(RESOLVED);

    expect(await said({ resolve: { answer_gist: 'Took the second.' } })).toEqual([
      'already resolved; this replaced answer_gist=Took the first option.',
    ]);
    const onDisk = await readFile(join(root, FILE), 'utf8');
    expect(onDisk).toContain('answer_gist: Took the second.');
    expect(onDisk).not.toContain('first option');
  });

  it('says so when the text under ## Answer was replaced too', async () => {
    const { root, said } = await closedTicket(ANSWERED);

    expect(
      await said({ resolve: { answer_gist: 'Took the second.', answer: 'The second why.' } }),
    ).toEqual([
      'already resolved; this replaced the text under ## Answer and answer_gist=Took the first option.',
    ]);
    expect(await readFile(join(root, FILE), 'utf8')).not.toContain('The first why.');
  });

  it('does not say the answer was replaced when the call left it in the file', async () => {
    const line = 'already resolved; this replaced answer_gist=Took the first option.';
    const { root, said } = await closedTicket(ANSWERED);
    expect(await said({ resolve: { answer_gist: 'Second.' } })).toEqual([line]);
    expect(await readFile(join(root, FILE), 'utf8')).toContain('The first why.');

    const restated = await closedTicket(ANSWERED);
    expect(
      await restated.said({ resolve: { answer_gist: 'Second.', answer: '\nThe first why.\n' } }),
    ).toEqual([line]);

    const none = await closedTicket({ ...RESOLVED, body: 'Problem.\n\n## Answer\n' });
    expect(await none.said({ resolve: { answer_gist: 'Second.', answer: 'Why.' } })).toEqual([
      line,
    ]);
  });

  it('names the answer alone when the gist is the one it had', async () => {
    const { said } = await closedTicket(ANSWERED);
    expect(
      await said({ resolve: { answer_gist: RESOLVED.answer_gist, answer: 'The second why.' } }),
    ).toEqual(['already resolved; this replaced the text under ## Answer']);
  });

  it('is silent on a repeated call, in a CRLF file too', async () => {
    const { said } = await closedTicket(ANSWERED);
    const again = { resolve: { answer_gist: RESOLVED.answer_gist, answer: 'The first why.' } };
    expect(await said(again)).toEqual([]);

    const crlf = await makeFixtureTree({
      [FILE]: ticket('T1', 'Work', {
        ...ANSWERED,
        body: '## Answer\n\nOne.\nTwo.\n\n## Comments\n\nNoted.',
      }).replaceAll('\n', '\r\n'),
    });
    const text = await (
      await connectFrontier({ cwd: crlf, env: {} })
    ).call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: RESOLVED.answer_gist, answer: 'One.\nTwo.' },
    });
    expect(text.split('\n')).toHaveLength(3);
  });

  it('is silent on an answer repeated in LF over the CRLF one of a mixed file', async () => {
    const mixed = ticket('T1', 'Work', {
      ...RESOLVED,
      body: 'Problem.\n\n## Answer\n\nOne.\nTwo.',
    }).replace('One.\nTwo.\n', 'One.\r\nTwo.\r\n');
    const root = await makeFixtureTree({ [FILE]: mixed });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const resolve = (answer: string) =>
      frontier.call('update_ticket', {
        id: 'T1',
        resolve: { answer_gist: RESOLVED.answer_gist, answer },
      });

    expect((await resolve('One.\nTwo.')).split('\n')).toHaveLength(3);
    expect(await resolve('One.\nThree.')).toContain(
      '\nalready resolved; this replaced the text under ## Answer',
    );
  });

  it('compares a gist as the file gives it back, without the spaces around it', async () => {
    const { said } = await closedTicket(RESOLVED);
    expect(await said({ resolve: { answer_gist: ` ${RESOLVED.answer_gist}\n` } })).toEqual([]);
  });

  it.each([
    ['reopened', { reopen: { reason: 'Not done.' } }],
    ['dropped', { drop: { reason: 'Not needed.' } }],
  ])('names what the call replaced when another process %s it at once', async (_, meanwhile) => {
    const root = await makeFixtureTree({
      [FILE]: ticket('T1', 'Work', { ...RESOLVED, dropped_reason: 'Too big.' }),
    });
    // The other write lands after this one's rename and before what it reads back.
    const frontier = await connectFrontier({
      cwd: root,
      env: {},
      createDriver: driverRoot => {
        const driver = createMarkdownDriver(driverRoot);
        return {
          ...driver,
          async updateTicket(...args) {
            const result = await driver.updateTicket(...args);
            // Connected only now, so its scan is of the file this write left.
            const other = await connectFrontier({ cwd: root, env: {} });
            await other.call('update_ticket', { id: 'T1', ...meanwhile });
            const [moved] = (await driver.readTickets(['T1'])).all;
            return moved === undefined ? result : { ...result, ticket: moved };
          },
        };
      },
    });

    const text = await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Took the second.' },
    });
    expect(text).not.toContain('status=resolved');
    expect(text.split('\n').slice(3)).toEqual([
      'already resolved; this replaced answer_gist=Took the first option.',
    ]);
  });

  it('says a Ticket was resolved already when it had no gist to show', async () => {
    const { said } = await closedTicket({ status: 'resolved' });
    expect(await said({ resolve: { answer_gist: 'Done.' } })).toEqual(['already resolved']);
  });

  it('shows the reason a second drop replaced, and nothing on a repeated one', async () => {
    const { said } = await closedTicket({ status: 'dropped', dropped_reason: 'Too big.' });
    expect(await said({ drop: { reason: 'Too big.' } })).toEqual([]);
    expect(await said({ drop: { reason: 'Not needed.' } })).toEqual([
      'already dropped; this replaced dropped_reason=Too big.',
    ]);
  });

  it('names the Status it replaced when a drop meets a resolve, above what that moved', async () => {
    const { frontier, said } = await closedTicket(ANSWERED);
    expect(await said({ drop: { reason: 'Not needed.' } })).toEqual([
      'already resolved',
      'now blocked by a dropped Ticket, which never unblocks: T2',
    ]);

    // The gist and the answer outlived the drop, so this resolve is what replaces them.
    const back = await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Needed.', answer: 'The second why.' },
    });
    expect(back.split('\n').slice(2)).toEqual([
      'status=resolved  answer_gist=Needed.  dropped_reason=Not needed.',
      'already dropped; this replaced the text under ## Answer and answer_gist=Took the first option.',
      'now takeable: T2',
    ]);
  });

  it('adds nothing to a first resolve, whatever text the Ticket held', async () => {
    const { root, frontier } = await closedTicket({
      status: 'claimed',
      claimed_by: 'agent-7',
      body: 'Problem.\n\n## Answer\n\nA draft.',
    });
    const text = await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Done.', answer: 'Why.' },
    });
    expect(text).toBe(
      `root: ${root}\nT1 updated\nstatus=resolved  answer_gist=Done.\nnow takeable: T2`,
    );

    // Reopening archives the gist and opens the Ticket, so the next resolve is a first one.
    await frontier.call('update_ticket', { id: 'T1', reopen: { reason: 'Again.' } });
    expect(
      await frontier.call('update_ticket', {
        id: 'T1',
        resolve: { answer_gist: 'Redone.', answer: 'Another why.' },
      }),
    ).not.toContain('already');
  });

  it('shows the gist the file held, not one from a scan another write overtook', async () => {
    const { root, frontier } = await oneTicket(undefined, NO_STALENESS_RECOVERY);
    await frontier.call('get_board', { effort: 'alpha' });
    const other = await connectFrontier({ cwd: root, env: {} });
    await other.call('update_ticket', { id: 'T1', resolve: { answer_gist: 'Theirs.' } });

    const resolve = { id: 'T1', resolve: { answer_gist: 'Mine.' } };
    expect(await frontier.callExpectingError('update_ticket', resolve)).toContain(
      'changed on disk',
    );
    expect(await frontier.call('update_ticket', resolve)).toContain(
      '\nalready resolved; this replaced answer_gist=Theirs.',
    );
  });
});

describe('dropping a Ticket', () => {
  it('records why it was ruled beyond the destination', async () => {
    const { root, frontier } = await oneTicket();

    await frontier.call('update_ticket', { id: 'T1', drop: { reason: 'Out of scope for v1.' } });

    const onDisk = await readFile(join(root, FILE), 'utf8');
    expect(onDisk).toContain('status: dropped');
    expect(onDisk).toContain('dropped_reason: Out of scope for v1.');
  });

  it('requires a reason', async () => {
    const { frontier } = await oneTicket();

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      drop: { reason: '' },
    });

    expect(error.length).toBeGreaterThan(0);
  });
});

describe('the optimistic check', () => {
  it('fails loudly when the file changed since it was read, and writes nothing', async () => {
    // The subject here is what the server does with a view it has not
    // refreshed, so the staleness is the fixture rather than a race to win: the
    // watcher's recovery is switched off for this test, because a settle drop
    // or a debounced event landing between the hand edit and the call would
    // make `listTickets()` re-walk, the expected revision would then match the
    // edited file, and the check under test would rightly never fire.
    const { root, frontier } = await oneTicket(undefined, NO_STALENESS_RECOVERY);

    // Warm the cached scan, then edit the file behind the server's back.
    await frontier.call('get_board', { effort: 'alpha' });
    const path = join(root, FILE);
    const edited = `${await readFile(path, 'utf8')}\nA hand edit.\n`;
    await writeFile(path, edited, 'utf8');

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      claim: { by: 'agent-7' },
    });

    expect(error).toContain('changed on disk');
    // Nothing was written: the concurrent edit survives untouched.
    expect(await readFile(path, 'utf8')).toBe(edited);
  });

  it('guards an added criterion the same way', async () => {
    const { root, frontier } = await oneTicket(undefined, NO_STALENESS_RECOVERY);

    await frontier.call('get_board', { effort: 'alpha' });
    const path = join(root, FILE);
    const edited = `${await readFile(path, 'utf8')}\nA hand edit.\n`;
    await writeFile(path, edited, 'utf8');

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      add_criteria: ['Found mid-work'],
    });

    expect(error).toContain('changed on disk');
    expect(await readFile(path, 'utf8')).toBe(edited);
  });
});

describe('rejecting impossible transitions', () => {
  it('refuses to claim a Ticket that is already closed', async () => {
    const { frontier } = await oneTicket();

    await frontier.call('update_ticket', { id: 'T1', resolve: { answer_gist: 'Done.' } });
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      claim: { by: 'agent-7' },
    });

    expect(error).toContain('resolved');
  });

  it('refuses a call that asks for nothing, and one that names two transitions', async () => {
    const { frontier } = await oneTicket();

    expect(await frontier.callExpectingError('update_ticket', { id: 'T1' })).toContain(
      'Nothing to do',
    );
    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'T1',
        claim: { by: 'a' },
        drop: { reason: 'b' },
      }),
    ).toContain('at most one');
  });
});
