// oxlint-disable no-await-in-loop -- each refusal is judged against the files the one before left
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { map, ticket } from './support/fixtures.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  type FixtureTree,
} from './support/harness.ts';

afterEach(cleanupFixtures);

function named(title: string, edges = '[]'): string {
  return `---\nfrontier: ticket\ntitle: ${title}\nkind: build\nstatus: open\nblocked_by: ${edges}\n---\n\nProse.\n`;
}

/** The same Ticket with its Edges as a block list. */
function block(title: string, entries: string): string {
  return named(title, entries).replace('blocked_by: \n', 'blocked_by:\n');
}

const HOLDER = '.scratch/alpha/issues/holder.md';

/** `holder` blocks on five: four local names, one id in another Effort, one dangling. */
const WORKSPACE: FixtureTree = {
  '.git/HEAD': '',
  '.scratch/alpha/map.md': map('Somewhere.'),
  '.scratch/alpha/issues/api.md': named('Api'),
  '.scratch/alpha/issues/host.md': named('Host'),
  '.scratch/alpha/issues/socket.md': named('Socket'),
  '.scratch/alpha/issues/gateway.md': named('Gateway'),
  '.scratch/alpha/issues/retry.md': named('Retry'),
  '.scratch/alpha/issues/token-cache.md': named('Cache the token'),
  '.scratch/alpha/issues/downstream.md': named('Downstream', '[holder]'),
  [HOLDER]: named('Holder', '[api, host, socket, Tq7w2xz, later]'),
  '.scratch/beta/map.md': map('Elsewhere.'),
  '.scratch/beta/issues/ledger.md': named('Ledger'),
  '.scratch/beta/issues/01-Tq7w2xz-far.md': ticket('Tq7w2xz', 'Far'),
};

async function start(tree: FixtureTree = WORKSPACE) {
  const root = await makeFixtureTree(tree);
  return { root, frontier: await connectFrontier({ cwd: root, env: {} }) };
}

async function snapshot(root: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const effort of ['alpha', 'beta']) {
    const dir = join(root, '.scratch', effort, 'issues');
    for (const name of await readdir(dir)) {
      files[`${effort}/${name}`] = await readFile(join(dir, name), 'utf8');
    }
  }
  return files;
}

const holder = (root: string) => readFile(join(root, HOLDER), 'utf8');

describe('update_ticket add_blocked_by', () => {
  it('adds one Edge to five, leaving the five byte-identical, and shows the six', async () => {
    const { root, frontier } = await start();

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['gateway'],
    });

    expect(await holder(root)).toBe(
      named('Holder', '[api, host, socket, Tq7w2xz, later, gateway]'),
    );
    expect(text.split('\n').slice(1)).toEqual([
      'alpha.holder updated',
      'status=open',
      'blocked_by=api,host,socket,Tq7w2xz@beta,later?,gateway',
    ]);
  });

  it('keeps a block list a block list, its entries untouched', async () => {
    const { root, frontier } = await start({
      ...WORKSPACE,
      [HOLDER]: block('Holder', '\n  - api\n  - Tq7w2xz'),
    });

    await frontier.call('update_ticket', { id: 'holder', add_blocked_by: ['beta.ledger'] });

    expect(await holder(root)).toBe(block('Holder', '\n  - api\n  - Tq7w2xz\n  - beta.ledger'));
  });

  it('stores nothing twice when the Edge is already held, in any spelling', async () => {
    const { root, frontier } = await start();
    const before = await holder(root);

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['alpha.API', 'beta.tq7w2xz', 'LATER', 'retry', 'alpha.retry'],
    });

    expect(await holder(root)).toBe(named('Holder', '[api, host, socket, Tq7w2xz, later, retry]'));
    expect(before).toBe(named('Holder', '[api, host, socket, Tq7w2xz, later]'));
    expect(text).toContain('blocked_by=api,host,socket,Tq7w2xz@beta,later?,retry');
  });

  it('writes nothing when every Edge named is already held, and says so without failing', async () => {
    const quoted = named('Holder', `['api', "host"]`);
    const { root, frontier } = await start({ ...WORKSPACE, [HOLDER]: quoted });

    const text = await frontier.call('update_ticket', { id: 'holder', add_blocked_by: ['api'] });

    expect(await holder(root)).toBe(quoted);
    expect(text).toBe('alpha.holder unchanged\nstatus=open\nblocked_by=api,host');
  });

  it('still writes the rest of a call whose Edges are already as asked', async () => {
    const quoted = named('Holder', `['api', "host"]`);
    const { root, frontier } = await start({ ...WORKSPACE, [HOLDER]: quoted });

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['host'],
      triage: 'ready-for-agent',
    });

    expect(await holder(root)).toBe(
      quoted.replace('\n---\n\n', '\ntriage: ready-for-agent\n---\n\n'),
    );
    expect(text).toContain('alpha.holder updated\n');
    expect(text).toContain('\nblocked_by=api,host');
  });

  it('re-renders the entry on a real change: names and order kept, quoting and comments not', async () => {
    const cases: readonly (readonly [string, Record<string, string[]>, string])[] = [
      [`['api', "host", 02]`, { add_blocked_by: ['gateway'] }, '[api, host, "02", gateway]'],
      ['[+03, api, host]', { remove_blocked_by: ['api'] }, '["+03", host]'],
      [
        '\n  # why api\n  - api # load-bearing\n  - host',
        { add_blocked_by: ['gateway'] },
        '\n  - api\n  - host\n  - gateway',
      ],
    ];
    for (const [stored, args, written] of cases) {
      const fixture = (edges: string) =>
        edges.startsWith('\n') ? block('Holder', edges) : named('Holder', edges);
      const { root, frontier } = await start({ ...WORKSPACE, [HOLDER]: fixture(stored) });

      await frontier.call('update_ticket', { id: 'holder', ...args });

      expect(await holder(root)).toBe(fixture(written));
    }
  });

  it('keeps a CRLF fence CRLF, outside the entry byte for byte', async () => {
    const crlf = named('Holder', '[api, host]').replaceAll('\n', '\r\n');
    const { root, frontier } = await start({ ...WORKSPACE, [HOLDER]: crlf });

    await frontier.call('update_ticket', { id: 'holder', add_blocked_by: ['gateway'] });
    expect(await holder(root)).toBe(crlf.replace('[api, host]', '[api, host, gateway]'));

    await frontier.call('update_ticket', { id: 'holder', remove_blocked_by: ['api'] });
    expect(await holder(root)).toBe(crlf.replace('[api, host]', '[host, gateway]'));
  });

  it('adds and removes an Edge to a duplicated id as one Edge', async () => {
    const { root, frontier } = await start({
      ...WORKSPACE,
      '.scratch/alpha/issues/03-T380-here.md': ticket('T380', 'Here'),
      '.scratch/beta/issues/03-T380-there.md': ticket('T380', 'There'),
    });

    const added = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['beta.T380', 'alpha.t380'],
    });
    expect(await holder(root)).toBe(named('Holder', '[api, host, socket, Tq7w2xz, later, T380]'));
    expect(added).toContain('\nblocked_by=api,host,socket,Tq7w2xz@beta,later?,T380');

    await frontier.call('update_ticket', { id: 'holder', remove_blocked_by: ['beta.T380'] });
    expect(await holder(root)).toBe(named('Holder', '[api, host, socket, Tq7w2xz, later]'));
  });

  it('is refused exactly as blocked_by refuses a cycle, a typo or another Effort’s name', async () => {
    const { root, frontier } = await start();
    const before = await snapshot(root);

    for (const edge of ['downstream', 'gatewya', 'ledger']) {
      const added = await frontier.callExpectingError('update_ticket', {
        id: 'holder',
        add_blocked_by: [edge],
      });
      const replaced = await frontier.callExpectingError('update_ticket', {
        id: 'holder',
        blocked_by: ['api', 'host', 'socket', 'Tq7w2xz', 'later', edge],
      });
      expect(added).toBe(replaced);
    }
    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'holder',
        add_blocked_by: ['downstream'],
      }),
    ).toContain('would close a cycle');
    expect(await snapshot(root)).toEqual(before);
  });

  it('is written when the driver’s own read lacks it, though a stale scan held it', async () => {
    const { root, frontier } = await start({
      ...WORKSPACE,
      [HOLDER]: named('Holder', '[Tq7w2xz]'),
    });
    await frontier.call('get_board', { effort: 'alpha' });
    // A local name now shadows the id: the stored Edge no longer reaches beta.
    await writeFile(join(root, '.scratch', 'alpha', 'issues', 'tq7w2xz.md'), named('Shadow'));

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['beta.Tq7w2xz'],
    });

    expect(await holder(root)).toBe(named('Holder', '[Tq7w2xz, beta.Tq7w2xz]'));
    expect(text).toContain('alpha.holder updated\n');
    expect(text.split('\n').at(-1)).toBe('blocked_by=tq7w2xz,Tq7w2xz@beta');
  });

  it('writes nothing when the driver’s own read already holds it, though a stale scan did not', async () => {
    const stored = named('Holder', '[Tq7w2xz]');
    const { root, frontier } = await start({
      ...WORKSPACE,
      [HOLDER]: stored,
      '.scratch/alpha/issues/tq7w2xz.md': named('Shadow'),
    });
    await frontier.call('get_board', { effort: 'alpha' });
    const before = await stat(join(root, HOLDER));
    // The shadow goes, so the stored Edge reaches beta again.
    await rm(join(root, '.scratch', 'alpha', 'issues', 'tq7w2xz.md'));

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      add_blocked_by: ['beta.Tq7w2xz'],
    });

    const after = await stat(join(root, HOLDER));
    expect(await holder(root)).toBe(stored);
    expect([after.mtimeMs, after.size]).toEqual([before.mtimeMs, before.size]);
    expect(text).toBe('alpha.holder unchanged\nstatus=open\nblocked_by=Tq7w2xz@beta');
  });

  it('is stored in the form the driver’s own read gives, not a stale scan’s', async () => {
    const { root, frontier } = await start();
    await frontier.call('get_board', { effort: 'alpha' });
    // A local name now shadows the id, so the id alone would lead here.
    await writeFile(join(root, '.scratch', 'alpha', 'issues', 'tq7w2xz.md'), named('Shadow'));

    await frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['later'],
      add_blocked_by: ['beta.Tq7w2xz', 'beta.ledger'],
    });

    // The stored `Tq7w2xz` now means the shadow, so the far Ticket is new.
    expect(await holder(root)).toBe(
      named('Holder', '[api, host, socket, Tq7w2xz, beta.Tq7w2xz, beta.ledger]'),
    );
  });
});

describe('update_ticket remove_blocked_by', () => {
  it('removes one Edge, the others byte-identical and in order', async () => {
    const { root, frontier } = await start();

    const text = await frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['host'],
    });

    expect(await holder(root)).toBe(named('Holder', '[api, socket, Tq7w2xz, later]'));
    expect(text).toContain('\nblocked_by=api,socket,Tq7w2xz@beta,later?');
  });

  it('matches by the Ticket an Edge leads to, else by spelling with case ignored', async () => {
    const { root, frontier } = await start();

    await frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['beta.tq7w2xz', 'alpha.Socket', 'LATER'],
    });

    expect(await holder(root)).toBe(named('Holder', '[api, host]'));
  });

  it('removes the last Edge as an empty blocked_by does', async () => {
    const one = named('Holder', '[api]');
    const removed = await start({ ...WORKSPACE, [HOLDER]: one });
    const cleared = await start({ ...WORKSPACE, [HOLDER]: one });

    const text = await removed.frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['api'],
    });
    await cleared.frontier.call('update_ticket', { id: 'holder', blocked_by: [] });

    expect(await holder(removed.root)).toBe(await holder(cleared.root));
    expect(text.split('\n').at(-1)).toBe('blocked_by=');
  });

  it('fails the whole call for an Edge not held, writes nothing, and lists the Edges', async () => {
    const { root, frontier } = await start();
    const before = await snapshot(root);

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['api', 'gateway'],
      add_blocked_by: ['retry'],
      comment: 'Should not land.',
    });

    expect(error).toContain(
      'alpha.holder holds no Edge to gateway, so nothing was written. ' +
        'Its Edges: api, host, socket, Tq7w2xz, later.',
    );
    expect(await snapshot(root)).toEqual(before);
  });

  it('names the stored form when given the form a Board shows', async () => {
    const { root, frontier } = await start();
    const before = await snapshot(root);

    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'holder',
        remove_blocked_by: ['Tq7w2xz@beta'],
      }),
    ).toContain(
      'alpha.holder holds no Edge to Tq7w2xz@beta, so nothing was written. ' +
        "'Tq7w2xz@beta' is how a Board shows the Edge Tq7w2xz; pass 'Tq7w2xz'.",
    );
    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'holder',
        remove_blocked_by: ['later?'],
      }),
    ).toContain("'later?' is how a Board shows the Edge later; pass 'later'.");
    expect(await snapshot(root)).toEqual(before);
  });

  it('removes once an Edge named twice in one call', async () => {
    const { root, frontier } = await start();

    await frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['api', 'api', 'alpha.API'],
    });

    expect(await holder(root)).toBe(named('Holder', '[host, socket, Tq7w2xz, later]'));
  });

  it('moves an Edge removed and added in one call to the end', async () => {
    const { root, frontier } = await start();

    await frontier.call('update_ticket', {
      id: 'holder',
      remove_blocked_by: ['api'],
      add_blocked_by: ['api'],
    });

    expect(await holder(root)).toBe(named('Holder', '[host, socket, Tq7w2xz, later, api]'));
  });

  it('says so when the Ticket holds no Edge at all', async () => {
    const { frontier } = await start();

    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'retry',
        remove_blocked_by: ['api'],
      }),
    ).toContain('alpha.retry holds no Edge to api, so nothing was written. Its Edges: (none).');
  });
});

describe('update_ticket blocked_by beside the incremental arguments', () => {
  it('is refused at input, before anything is read or written', async () => {
    const { root, frontier } = await start();
    const before = await snapshot(root);

    for (const extra of [{ add_blocked_by: ['retry'] }, { remove_blocked_by: ['api'] }]) {
      const error = await frontier.callExpectingError('update_ticket', {
        id: 'no-such-ticket',
        blocked_by: ['retry'],
        ...extra,
      });
      expect(error).toContain(
        'blocked_by replaces every Edge, so it cannot be combined with add_blocked_by or ' +
          'remove_blocked_by',
      );
      expect(error).not.toContain('no-such-ticket');
    }
    expect(await snapshot(root)).toEqual(before);
  });

  it('refuses an empty list on either argument at input', async () => {
    const { root, frontier } = await start();
    const before = await snapshot(root);

    for (const argument of ['add_blocked_by', 'remove_blocked_by']) {
      const error = await frontier.callExpectingError('update_ticket', {
        id: 'retry',
        [argument]: [],
      });
      expect(error).toContain(argument);
    }
    expect(await snapshot(root)).toEqual(before);
  });

  it('shows the Edges a replace left, so one that drops some is visible', async () => {
    const { frontier } = await start();

    const text = await frontier.call('update_ticket', { id: 'holder', blocked_by: ['retry'] });

    expect(text.split('\n').slice(2)).toEqual(['status=open', 'blocked_by=retry']);
  });

  it('shows no Edges on a call that does not change them', async () => {
    const { frontier } = await start();

    const text = await frontier.call('update_ticket', { id: 'holder', comment: 'Noted.' });

    expect(text).not.toContain('blocked_by=');
  });
});
