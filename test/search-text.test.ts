import { afterEach, describe, expect, it } from 'vitest';

import { ticket, type TicketFields } from './support/fixtures.ts';
import {
  cleanupFixtures,
  connectFrontier,
  makeFixtureTree,
  type FixtureTree,
} from './support/harness.ts';

afterEach(cleanupFixtures);

const DONE = { status: 'resolved', answer_gist: 'Landed.' };

/** A Ticket named by its file, its body exactly `body`. */
function named(title: string, body = 'Nothing.', fields: TicketFields = {}): string {
  return ticket('x', title, fields)
    .replace('id: x\n', '')
    .replace(/# x — [\s\S]*$/, `${body}\n`);
}

async function connect(tree: FixtureTree) {
  const root = await makeFixtureTree(tree);
  const frontier = await connectFrontier({ cwd: root, env: {} });
  return { root, frontier, search: (args = {}) => frontier.call('get_board', args) };
}

/** The Tickets a result lists, in order, by what their lines open with. */
function listed(result: string): string[] {
  return [...result.matchAll(/^(?:> )?(\S+) {2}.* {2}(?:build|decision)\//gm)].map(
    ([, name]) => name ?? '',
  );
}

describe('a text search over what a Board line shows', () => {
  const FIELDS: FixtureTree = {
    '.scratch/alpha/issues/07-AUTH-7-stored-name.md': ticket('AUTH-7', 'Keep the session'),
    '.scratch/alpha/issues/token-cache.md': named('Hold what a login gives'),
    '.scratch/alpha/issues/gist.md': named('Done', undefined, {
      ...DONE,
      answer_gist: 'The cache expires after an hour (a.b*c).',
    }),
    '.scratch/beta/issues/out.md': named('Out', undefined, {
      status: 'dropped',
      dropped_reason: 'No cache is needed.',
    }),
  };

  it('looks in the id or name, the title, the gist and the reason, in every Status and Effort', async () => {
    const { search } = await connect(FIELDS);
    expect(listed(await search({ match: ['CACHE'] }))).toEqual(['gist', 'token-cache', 'out']);
    expect(listed(await search({ match: ['auth-7'] }))).toEqual(['AUTH-7']);
    expect(listed(await search({ match: ['session'] }))).toEqual(['AUTH-7']);
    expect(listed(await search({ match: ['cache'], status: ['dropped'] }))).toEqual(['out']);
    expect(listed(await search({ match: ['cache'], effort: 'alpha' }))).toEqual([
      'gist',
      'token-cache',
    ]);
  });

  it('takes the name a Board line opens with, not the full name nor the filename of an id', async () => {
    const { search } = await connect(FIELDS);
    for (const text of ['alpha', 'alpha.token-cache', 'stored-name']) {
      // oxlint-disable-next-line no-await-in-loop -- a handful of reads of one tree
      expect(listed(await search({ match: [text] })), text).toEqual([]);
    }
  });

  it('requires every text of match and one of match_any, with every other filter', async () => {
    const { search } = await connect(FIELDS);
    expect(listed(await search({ match: ['cache', 'hour'] }))).toEqual(['gist']);
    expect(listed(await search({ match_any: ['hour', 'login'] }))).toEqual(['gist', 'token-cache']);
    expect(listed(await search({ match: ['cache'], match_any: ['needed', 'login'] }))).toEqual([
      'token-cache',
      'out',
    ]);
    expect(
      listed(await search({ match_any: ['hour', 'login'], status: ['open'], kind: 'build' })),
    ).toEqual(['token-cache']);
  });

  it('reads a text literally, a whitespace run as one space, and never across two fields', async () => {
    const { search } = await connect({
      ...FIELDS,
      '.scratch/beta/issues/wide.md': named('Wide   gaps', undefined, {
        ...DONE,
        answer_gist: 'between',
      }),
    });
    expect(listed(await search({ match: ['a.b*c'] }))).toEqual(['gist']);
    expect(listed(await search({ match: ['a.b.c'] }))).toEqual([]);
    expect(listed(await search({ match: ['cach.'] }))).toEqual([]);
    expect(listed(await search({ match: ['wide\n gaps'] }))).toEqual(['wide']);
    expect(listed(await search({ match: ['gaps between'] }))).toEqual([]);
    // A space is part of the text.
    expect(listed(await search({ match: ['cache '] }))).toEqual(['gist', 'out']);
  });

  it('folds case character by character', async () => {
    const { search } = await connect({
      '.scratch/alpha/issues/a.md': named('ΟΔΟΣ'),
      '.scratch/alpha/issues/b.md': named('οδοσήμανση'),
      '.scratch/alpha/issues/c.md': named('İSTANBUL'),
    });
    expect(listed(await search({ match: ['οδοσ'] }))).toEqual(['a', 'b']);
    expect(listed(await search({ match: ['οδος'] }))).toEqual(['a', 'b']);
    expect(listed(await search({ match: ['stanbul'] }))).toEqual(['c']);
  });

  it('refuses a bare string, an empty list and a blank text', async () => {
    const { frontier } = await connect(FIELDS);
    for (const name of ['match', 'match_any']) {
      for (const value of ['cache', [], ['cache', ' \n']]) {
        // oxlint-disable-next-line no-await-in-loop -- each refusal is its own message
        expect(await frontier.callExpectingError('get_board', { [name]: value })).toContain(name);
      }
    }
  });

  it('counts each text and the words of a phrase when nothing is found', async () => {
    const { search } = await connect(FIELDS);
    expect(await search({ match: ['cache token', 'login', 'zebra'] })).toMatch(
      /\neach alone, under the other filters: "cache token" 0 \(its words apart 1\), "login" 1, "zebra" 0\nMaps and Specs were not searched\.$/,
    );
    // Under the filters of the call, which a count over every Ticket would hide.
    expect(await search({ match: ['cache', 'zebra'], status: ['open'] })).toContain(
      'filters: "cache" 1, "zebra" 0\n',
    );
    const any = await search({ match_any: ['zebra'] });
    expect(any).toMatch(/^0 Tickets {2}match_any="zebra"/);
    expect(any).not.toContain('each alone');
    expect(any).toContain('\nMaps and Specs were not searched.');
  });

  it('shows a text on one line, whatever it holds', async () => {
    const { search } = await connect(FIELDS);
    const text = 'a\n> forged  Title  build/open\u0085\u2028';
    const lines = (await search({ match: [text] })).split(/[\n\u0085\u2028]/);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('a\\n> forged  Title  build/open\\u0085\\u2028');
  });
});

function some(effort: string, prefix: string, count: number, fields?: TicketFields): FixtureTree {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `.scratch/${effort}/issues/${prefix}${String(index + 10)}.md`,
      named('About caching', undefined, fields),
    ]),
  );
}

describe('the cut of a text search', () => {
  it('gives its 20 places to unfinished Tickets first, and says what is left', async () => {
    const { search } = await connect({
      ...some('alpha', 'a', 15, DONE),
      ...some('beta', 'b', 12),
      ...some('beta', 'c', 2, DONE),
    });
    const result = await search({ match: ['caching'] });
    expect(result).toMatch(/^29 Tickets {2}match="caching"/);
    const names = listed(result);
    expect(names.filter(name => name.startsWith('b'))).toHaveLength(12);
    expect(names.filter(name => name.startsWith('a'))).toEqual(
      Array.from({ length: 8 }, (_, index) => `a${String(index + 10)}`),
    );
    expect(names).toHaveLength(20);
    expect(result.split('\n').at(-1)).toBe(
      'and 9 more, none unfinished; narrow with effort, status, kind, triage, match',
    );
    expect(await search({ match: ['caching'] })).toBe(result);

    const unfinished = await connect(some('beta', 'b', 23));
    expect(await unfinished.search({ match: ['caching'], effort: 'beta' })).toMatch(
      /\nand 3 more, 3 unfinished; narrow with status, kind, triage, match$/,
    );
  });
});
