import { afterEach, describe, expect, it } from 'vitest';
import { rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { SERVER_VERSION } from '../src/server.ts';
import type { StorageDriver } from '../src/storage/driver.ts';
import { createMarkdownDriver } from '../src/storage/markdown/driver.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  type FixtureTree,
} from './support/harness.ts';

afterEach(cleanupFixtures);

const STOCK = '# 01: Coupon codes\n\n**Status:** ready-for-agent\n';
const LOOK_ALIKE = '---\ntitle: Almost\nstatus: open\n---\n';
const TICKET = '---\nfrontier: ticket\ntitle: Real\nstatus: open\n---\n';

const FILES =
  '.md files in issues/ without the line frontier: ticket, which FrontierMCP does not read';

async function workspace(tree: FixtureTree) {
  const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n', ...tree });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  const last = async (tool: string, args = {}) =>
    (await frontier.call(tool, args)).split('\n').at(-1);
  return { root, frontier, last };
}

describe('an Effort with no Ticket and unmarked files', () => {
  it('is said to be unread by all three tools, with the count and no file named', async () => {
    const { root, frontier, last } = await workspace({
      '.scratch/alpha/issues/01-coupon-codes.md': STOCK,
      '.scratch/alpha/issues/02-order-receipt.md': '',
      '.scratch/alpha/issues/03-search.md': '---\nlabel: x\n---\n',
      '.scratch/alpha/issues/notes.txt': 'not Markdown',
      '.scratch/alpha/loose.md': 'beside the Header docs',
    });

    expect(await frontier.call('list_efforts')).toBe(
      [
        `root: ${root}  frontier-mcp ${SERVER_VERSION}`,
        'alpha  tickets=0  docs=none  frontier=0  unread=3',
        `unread (3): ${FILES}; for an Effort showing unread=N, read them yourself`,
      ].join('\n'),
    );
    expect(await frontier.call('get_board', { effort: 'alpha' })).toBe(
      [
        'effort: alpha',
        '',
        '(no tickets)',
        `unread (3): ${FILES}; for this Effort, read them yourself`,
      ].join('\n'),
    );
    expect(await last('check_tracker')).toBe(
      `unread (3): ${FILES}; for alpha (3), read them yourself`,
    );
    expect(await last('check_tracker', { effort: 'alpha' })).toBe(
      `unread (3): ${FILES}; for this Effort, read them yourself`,
    );
  });

  it('adds up over Efforts on one line, and leaves out those that have a Ticket', async () => {
    const { frontier, last } = await workspace({
      '.scratch/alpha/issues/01-a.md': STOCK,
      '.scratch/beta/issues/01-b.md': STOCK,
      '.scratch/beta/issues/02-b.md': STOCK,
      '.scratch/gamma/issues/real.md': TICKET,
      '.scratch/gamma/issues/README.md': '# Notes\n',
    });

    const efforts = (await frontier.call('list_efforts')).split('\n\n')[0]?.split('\n').slice(1);
    expect(efforts).toEqual([
      'alpha  tickets=0  docs=none  frontier=0  unread=1',
      'beta  tickets=0  docs=none  frontier=0  unread=2',
      'gamma  tickets=1  docs=none  frontier=1',
      `unread (3): ${FILES}; for an Effort showing unread=N, read them yourself`,
    ]);
    expect(await last('check_tracker')).toBe(
      `unread (3): ${FILES}; for alpha (1), beta (2), read them yourself`,
    );
    expect(await frontier.call('get_board', { effort: 'gamma' })).not.toContain('unread');
    expect(await last('check_tracker', { effort: 'gamma' })).toBe(
      'diagnostics in gamma: none, nothing to fix',
    );
  });

  it('counts a look-alike once, as unmarked and never as unread', async () => {
    const { frontier, last } = await workspace({
      '.scratch/alpha/issues/almost.md': LOOK_ALIKE,
      '.scratch/alpha/issues/stock.md': STOCK,
      '.scratch/beta/issues/almost.md': LOOK_ALIKE,
      '.scratch/delta/issues/bad.md': '---\nfrontier: ticket\ntitle: No status\n---\n',
      '.scratch/delta/issues/stock.md': STOCK,
    });

    expect((await frontier.call('list_efforts')).split('\n').slice(1)).toEqual([
      'alpha  tickets=0  docs=none  frontier=0  unmarked=1  unread=1',
      'beta  tickets=0  docs=none  frontier=0  unmarked=1',
      'delta  tickets=0  docs=none  frontier=0  excluded=1  unread=1',
      `unread (2): other ${FILES}; for an Effort showing unread=N, read them yourself`,
    ]);
    const board = await frontier.call('get_board', { effort: 'alpha' });
    expect(board).toContain(`(no tickets)\nunread (1): other ${FILES}; for this Effort`);
    expect(board).toContain('unmarked-ticket-like: ');
    expect(board).not.toContain('stock.md');
    expect(await frontier.call('get_board', { effort: 'beta' })).not.toContain('unread');
    expect(await last('check_tracker', { effort: 'beta' })).not.toContain('unread');
    expect(await last('check_tracker')).toBe(
      `unread (2): other ${FILES}; for alpha (1), delta (1), read them yourself`,
    );
    expect(await last('check_tracker', { effort: 'alpha' })).toBe(
      `unread (1): other ${FILES}; for this Effort, read them yourself`,
    );
    // Its excluded file carries the line, so these are not the others of it.
    expect(await frontier.call('get_board', { effort: 'delta' })).toContain(
      `(no tickets)\nunread (1): ${FILES}; for this Effort`,
    );
  });

  it('says other files beside a wrong marker value, and leaves out a linked file', async () => {
    const { root, frontier } = await workspace({
      '.scratch/alpha/issues/wrong.md': TICKET.replace('frontier: ticket', 'frontier: task'),
      '.scratch/alpha/issues/stock.md': STOCK,
      'elsewhere.md': STOCK,
    });
    await symlink(join(root, 'elsewhere.md'), join(root, '.scratch/alpha/issues/linked.md'));

    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(
      `(no tickets)\nunread (1): other ${FILES}; for this Effort`,
    );
  });

  it('stops being said once a file is marked, and comes back when that Ticket goes', async () => {
    const { root, frontier } = await workspace({
      '.scratch/alpha/issues/a.md': STOCK,
      '.scratch/alpha/issues/b.md': STOCK,
    });
    const ticket = join(root, '.scratch/alpha/issues/a.md');
    const board = () => frontier.call('get_board', { effort: 'alpha' });
    expect(await board()).toContain('unread (2): ');

    await writeFile(ticket, TICKET);
    await expect.poll(board, { timeout: 5000 }).not.toContain('unread');
    await rm(ticket);
    await expect.poll(board, { timeout: 5000 }).toContain('unread (1): ');
  });

  it('quotes a slug that would forge a line in check_tracker', async () => {
    const { last } = await workspace({ '.scratch/al\u2028pha/issues/01-a.md': STOCK });
    expect(await last('check_tracker')).toContain('for "al\\u2028pha" (1), read them yourself');
  });
});

describe('an empty Effort', () => {
  it('reads as it always did', async () => {
    const { root, frontier, last } = await workspace({
      '.scratch/alpha/map.md': '# Alpha\n',
      '.scratch/alpha/issues/.gitkeep': '',
    });

    expect(await frontier.call('list_efforts')).toBe(
      `root: ${root}  frontier-mcp ${SERVER_VERSION}\nalpha  tickets=0  docs=map  frontier=0`,
    );
    expect(await frontier.call('get_board', { effort: 'alpha' })).toBe(
      'effort: alpha\n\n(no tickets)',
    );
    expect(await last('check_tracker')).toBe('diagnostics: none, nothing to fix');
  });
});

/**
 * The package exports the driver interface, so a driver may be somebody else's
 * and older than the count. `StorageDriver` as the return type is half the
 * test: a field such a driver lacks must stay optional.
 */
function driverOf410(root: string): StorageDriver {
  const driver = createMarkdownDriver(root);
  return {
    ...driver,
    async listEfforts() {
      return (await driver.listEfforts()).map(
        ({ slug, headerDocs, ticketCount, destination, specOpening, diagnostics }) => ({
          slug,
          headerDocs,
          ticketCount,
          destination,
          specOpening,
          diagnostics,
        }),
      );
    },
    async trackerDiagnostics() {
      return (await driver.trackerDiagnostics()).map(({ slug, effort, diagnostics }) => ({
        slug,
        effort,
        diagnostics,
      }));
    },
  };
}

describe('a driver that does not count unread files', () => {
  it('has nothing said about them by any of the three tools', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/issues/01-coupon-codes.md': STOCK,
      '.scratch/beta/spec.md': '# Beta\n',
    });
    const frontier = await connectFrontier({ cwd: root, env: {}, createDriver: driverOf410 });

    expect(await frontier.call('list_efforts')).toBe(
      [
        `root: ${root}  frontier-mcp ${SERVER_VERSION}`,
        'alpha  tickets=0  docs=none  frontier=0',
        'beta  tickets=0  docs=spec  frontier=0',
      ].join('\n'),
    );
    expect(await frontier.call('get_board', { effort: 'alpha' })).toBe(
      ['effort: alpha', '', '(no tickets)'].join('\n'),
    );
    expect((await frontier.call('check_tracker')).split('\n').at(-1)).toBe(
      'diagnostics: none, nothing to fix',
    );
    expect((await frontier.call('check_tracker', { effort: 'alpha' })).split('\n').at(-1)).toBe(
      'diagnostics in alpha: none, nothing to fix',
    );
  });
});
