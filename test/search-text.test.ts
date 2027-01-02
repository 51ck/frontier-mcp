import { createHook } from 'node:async_hooks';
import { rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { StorageDriver } from '../src/storage/driver.ts';
import { createMarkdownDriver } from '../src/storage/markdown/driver.ts';
import { ticket, type TicketFields } from './support/fixtures.ts';
import { generator } from './support/generated.ts';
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
  // No event ever drops the cached scan, so only a fresh read shows a change made behind the server.
  const frontier = await connectFrontier({ cwd: root, env: {}, watcherDebounceMs: 3_600_000 });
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
      /\neach text alone, under the filters that are not text: "cache token" 0 \(its words apart 1\), "login" 1, "zebra" 0\nMaps and Specs were not searched\.$/,
    );
    // Under the filters of the call, which a count over every Ticket would hide.
    expect(await search({ match: ['cache', 'zebra'], status: ['open'] })).toContain(
      'not text: "cache" 1, "zebra" 0\n',
    );
    // A text of match_any too, or nobody could tell which of the two arguments failed.
    expect(await search({ match: ['cache'], match_any: ['zebra', 'hour token', 'cache'] })).toMatch(
      /^3 Tickets/,
    );
    expect(await search({ match: ['cache'], match_any: ['zebra', 'hour the'] })).toContain(
      'not text: "cache" 3, "zebra" 0, "hour the" 0 (its words apart 1)\n',
    );
    // A space at the edge of a text can be what it fails for. One given twice counts once.
    expect(await search({ match: ['gives '], match_any: ['gives '] })).toContain(
      'not text: "gives " 0 (its words apart 1)\n',
    );
  });

  it('shows a text on one line, whatever it holds', async () => {
    const { search } = await connect(FIELDS);
    const text = 'a\n> forged  Title  build/open\u0085\u2028';
    const lines = (await search({ match: [text] })).split(/[\n\u0085\u2028]/);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('a\\n> forged  Title  build/open\\u0085\\u2028');
  });
});

/** `count` Tickets alike but for the number in their name. */
function some(
  effort: string,
  prefix: string,
  count: number,
  ...[title, body, fields]: Parameters<typeof named>
): FixtureTree {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `.scratch/${effort}/issues/${prefix}${String(index + 10)}.md`,
      named(title, body, fields),
    ]),
  );
}

describe('the cut of a text search', () => {
  it('gives its 20 places to unfinished Tickets first, and says what is left', async () => {
    const { search } = await connect({
      ...some('alpha', 'a', 6, 'About caching', 'Nothing.', DONE),
      ...some('alpha', 'b', 9, 'Other', 'On caching.', DONE),
      ...some('beta', 'c', 5, 'About caching'),
      ...some('beta', 'd', 7, 'Other', 'On caching.'),
    });
    const result = await search({ match: ['caching'] });
    expect(result).toMatch(
      /^27 Tickets {2}match="caching": 11 by id, name, title, gist or reason alone, 16 needed the text\n/,
    );
    // Eleven by title, finished ones included, then seven unfinished of the
    // sixteen others, which leaves two places for the nine finished.
    const [byTitle = '', inText = ''] = result.split('\n\nin the text:\n');
    expect(
      listed(byTitle)
        .map(name => name[0])
        .join(''),
    ).toBe('aaaaaaccccc');
    expect(listed(inText)).toEqual(['b10', 'b11', 'd10', 'd11', 'd12', 'd13', 'd14', 'd15', 'd16']);
    expect(result.split('\n').at(-1)).toBe(
      'and 7 more, none unfinished; narrow with effort, status, kind, triage, tags, match',
    );
    expect(await search({ match: ['caching'] })).toBe(result);

    const unfinished = await connect(some('beta', 'b', 23, 'Other', 'On caching.'));
    expect(await unfinished.search({ match: ['caching'], effort: 'beta' })).toMatch(
      /\nand 3 more, 3 unfinished; narrow with status, kind, triage, tags, match$/,
    );
  });
});

/** The line below the only Ticket of a result, where its place in the body is shown. */
function place(result: string): string | undefined {
  return /^ {2}(?! ).*$/m.exec(result)?.[0].slice(2);
}

const one = async (body: string) => connect({ '.scratch/alpha/issues/one.md': named('T', body) });

const words = (from: number) =>
  Array.from({ length: 60 }, (_, index) => `word${String(from + index)}`).join(' ');

describe('a text search over bodies', () => {
  it('lists what needed its body below the rest, each with its section and an excerpt', async () => {
    const { search } = await connect({
      '.scratch/alpha/issues/cache.md': named('The cache', 'Also of the cache.'),
      '.scratch/alpha/issues/login.md': named('Login', '## What\n\nKeep a cache\nof tokens.\n'),
      '.scratch/beta/issues/notes.md': named('Notes', '## Comments\n\n```\ncache()\n```\n'),
    });
    expect(await search({ match: ['cache'] })).toBe(
      [
        '3 Tickets  match="cache": 1 by id, name, title, gist or reason alone, 2 needed the text',
        '',
        'alpha:',
        '> cache  The cache  build/open',
        '',
        'in the text:',
        'alpha:',
        '> login  Login  build/open',
        '  ## What: Keep a cache of tokens.',
        'beta:',
        '> notes  Notes  build/open',
        '  ## Comments: ``` cache() ```',
      ].join('\n'),
    );
  });

  it('counts title and body together, and shows the text the summary fields lack', async () => {
    const { search } = await connect({
      '.scratch/alpha/issues/one.md': named(
        'Login',
        'The login comes first.\n\n## Then\n\nA cache.',
      ),
    });
    const both = await search({ match: ['login', 'cache'] });
    expect(listed(both)).toEqual(['one']);
    expect(place(both)).toBe('## Then: A cache.');
    // One of match_any in the title is enough, and then no body was needed.
    expect(place(await search({ match_any: ['cache', 'login'] }))).toBeUndefined();
    expect(place(await search({ match: ['cache'], match_any: ['first', 'login'] }))).toBe(
      '## Then: A cache.',
    );
    // Nothing found: each count takes the body in too.
    expect(await search({ match: ['first login', 'cache'] })).toContain(
      'not text: "first login" 0 (its words apart 1), "cache" 1\n',
    );
    expect(await search({ match_any: ['first login'] })).toContain('(its words apart 1)');
  });

  it('finds a phrase across a line break and from a heading into its text, never across sections', async () => {
    const body = 'Above it all.\n\n## Design\n\nkeep the\n  token\n\n## Notes\n\nlast';
    const { search } = await one(body);
    expect(place(await search({ match: ['keep the token'] }))).toBe('## Design: keep the token');
    expect(place(await search({ match: ['design keep'] }))).toBe(
      '## Design: ## Design keep the token',
    );
    expect(place(await search({ match: ['notes'] }))).toBe('## Notes: ## Notes last');
    // Above the first heading there is no section to name.
    expect(place(await search({ match: ['above it'] }))).toBe('Above it all.');
    for (const text of ['token ## notes', 'all. ## design', 'token last']) {
      // oxlint-disable-next-line no-await-in-loop -- three reads of one file
      expect(listed(await search({ match: [text] })), text).toEqual([]);
    }
  });

  it('finds a text that ends in a space at the end of a section and of the body', async () => {
    const { search } = await one('A first  \n## Design\n\na needle\n\n## Notes\n\nthe last  ');
    expect(place(await search({ match: ['first '] }))).toBe('A first');
    expect(place(await search({ match: ['needle '] }))).toBe('## Design: a needle');
    expect(place(await search({ match: ['last '] }))).toBe('## Notes: the last');
    expect(listed(await search({ match: ['first ## design'] }))).toEqual([]);
  });

  it('takes a fenced ## line for text of the section around it', async () => {
    const { search } = await one('## Example\n\n```md\n## Answer\nwritten\n```\n\nafter');
    expect(place(await search({ match: ['## answer written'] }))).toBe(
      '## Example: ```md ## Answer written ``` after',
    );
  });

  it('reads CRLF as it reads LF', async () => {
    const { search } = await one('## Design\r\n\r\nkeep the\r\ntoken\r\n\r\n## Notes\r\n\r\nlast');
    expect(place(await search({ match: ['the token'] }))).toBe('## Design: keep the token');
    expect(listed(await search({ match: ['token ## notes'] }))).toEqual([]);
  });

  it('cuts an excerpt at whole words, both marks within 160 characters', async () => {
    const { search } = await one(`${words(100)} needle ${words(200)}`);
    const shown = place(await search({ match: ['needle'] })) ?? '';
    expect(shown).toMatch(/^…(word\d{3} )+needle( word\d{3})+…$/);
    expect(shown.length).toBeLessThanOrEqual(160);
    // No further word would have fitted.
    expect(shown.length + 'word100 '.length).toBeGreaterThan(160);
  });

  it('cuts inside a word only when the word alone is too long, around what was found', async () => {
    const long = `${'a'.repeat(300)}NEEDLE${'b'.repeat(300)}`;
    const { search } = await one(`before ${long} after`);
    const shown = place(await search({ match: ['needle'] })) ?? '';
    expect(shown).toMatch(/^…a+NEEDLEb+…$/);
    expect(shown).toHaveLength(160);

    // Characters of two code units are never parted.
    const pairs = await one(`${'𝒳'.repeat(200)}needle${'𝒳'.repeat(200)}`);
    const whole = place(await pairs.search({ match: ['needle'] })) ?? '';
    expect(whole).toMatch(/^…(?:𝒳)+needle(?:𝒳)+…$/u);
    expect(whole.length).toBeLessThanOrEqual(160);

    // Of a text longer than the excerpt, the opening is shown.
    const phrase = Array.from({ length: 50 }, (_, index) => `part${String(index)}`).join(' ');
    const over = await one(`x ${phrase} y`);
    expect(place(await over.search({ match: [phrase] }))).toMatch(/^x part0 part1 .* part\d+…$/);
  });

  it('keeps its place where folding case changes the length of the text', async () => {
    const { search } = await one(
      `${'İ'.repeat(400)} ${'x '.repeat(100)}needle ${'y '.repeat(100)}`,
    );
    expect(place(await search({ match: ['needle'] }))).toMatch(/^…(x )+needle( y)+…$/);
    const inside = await one(`${'İ'.repeat(400)}needle${'İ'.repeat(400)}`);
    expect(place(await inside.search({ match: ['needle'] }))).toMatch(/^…İ+needleİ+…$/);
  });

  it('never lets an excerpt or a section forge a line, and holds the limit with escapes', async () => {
    const forged = `${'\u0007'.repeat(3)} > T9  Forged  build/open\u0085 \u0000`;
    const { search } = await one(`## Odd\u0007name\n\n${`${forged} `.repeat(20)}needle ${forged}`);
    const result = await search({ match: ['needle'] });
    expect(result).not.toMatch(/[^\P{Cc}\n]|[\u2028\u2029]/u);
    expect(result.split('\n')).toHaveLength(6);
    const [, section, excerpt = ''] =
      /^## ("Odd\\u0007name"): (.*)$/.exec(place(result) ?? '') ?? [];
    expect(section).toBeDefined();
    expect(excerpt).toMatch(/^"…?.*needle.*"$/);
    expect(excerpt.length).toBeLessThanOrEqual(160);
  });

  it('finds the same as a plain reading of generated bodies, and excerpts them faithfully', async () => {
    const { text: prose } = generator(7);
    const bodies = Array.from({ length: 150 }, () => `${prose(12)}${prose(12)}`);
    const { search } = await connect(
      Object.fromEntries(
        bodies.map((body, index) => [
          `.scratch/alpha/issues/g${String(index + 100)}.md`,
          named('Generated', body, index < 130 ? DONE : {}),
        ]),
      ),
    );
    const flat = bodies.map(body => body.replace(/\s+/g, ' '));
    for (const text of ['LINE 4', 'box', '### detail', '```md']) {
      // oxlint-disable-next-line no-await-in-loop -- four reads of one tree
      const result = await search({ match: [text] });
      const holding = flat.filter(body => body.toLowerCase().includes(text.toLowerCase()));
      expect(result).toMatch(new RegExp(`^${String(holding.length)} Tickets? `));
      const shown = [...result.matchAll(/^(?:> )?(g\d+) .*\n {2}(?:## .*?: )?(.*)$/gm)];
      expect(shown.length).toBeGreaterThan(0);
      for (const [, name = '', excerpt = ''] of shown) {
        const inner = excerpt.replace(/^…|…$/g, '');
        expect(excerpt.length).toBeLessThanOrEqual(160);
        expect(inner.toLowerCase()).toContain(text.toLowerCase());
        expect(` ${flat[Number(name.slice(1)) - 100] ?? ''} `).toContain(` ${inner} `);
      }
    }
  });
});

/** How many files are opened while `call` runs, by the handles Node creates for them. */
async function filesOpened(call: () => Promise<unknown>): Promise<number> {
  let opened = 0;
  const hook = createHook({
    init: (_id, type) => {
      if (type === 'FILEHANDLE') opened += 1;
    },
  }).enable();
  try {
    await call();
  } finally {
    hook.disable();
  }
  return opened;
}

describe('the read behind a text search', () => {
  const TREE: FixtureTree = {
    '.scratch/alpha/issues/one.md': named('One', 'Nothing yet.'),
    '.scratch/alpha/issues/two.md': named('Two', 'A needle.'),
  };

  it('is fresh: a Ticket another process changed, added or removed is found as it is', async () => {
    const { root, search } = await connect(TREE);
    const at = (name: string) => join(root, '.scratch/alpha/issues', name);
    expect(listed(await search({ match: ['needle'] }))).toEqual(['two']);

    await writeFile(at('one.md'), named('Renamed', 'Now a needle.'));
    await writeFile(at('new.md'), named('New', 'Another needle.'));
    await rm(at('two.md'));
    const result = await search({ match: ['needle'] });
    expect(listed(result)).toEqual(['new', 'one']);
    // The title is of the same read as the body, not of the scan before it.
    expect(result).toContain('> one  Renamed  build/open\n  Now a needle.');
    expect(listed(await search({ match: ['renamed', 'needle'] }))).toEqual(['one']);
  });

  it('opens each file once, in a workspace the server has not read before too', async () => {
    const { frontier, search } = await connect(TREE);
    const other = await makeFixtureTree(TREE);
    expect(await filesOpened(() => search({ match: ['needle'] }))).toBe(2);
    expect(
      await filesOpened(() => frontier.call('get_board', { root: other, match: ['needle'] })),
    ).toBe(2);
  });

  it('carries the warnings of its own read, not of the scan before it', async () => {
    const { root, search } = await connect({
      ...TREE,
      '.scratch/alpha/issues/T1.md': ticket('T1', 'First needle'),
    });
    expect(await search({ match: ['needle'] })).not.toContain('warnings:');

    await writeFile(join(root, '.scratch/alpha/issues/again.md'), ticket('T1', 'Second needle'));
    await writeFile(join(root, '.scratch/alpha/issues/05-two.md'), named('Third needle'));
    await symlink(join(root, '.scratch/alpha'), join(root, '.scratch/linked'));
    const result = await search({ match: ['needle'] });
    expect(listed(result)).toHaveLength(4);
    expect(result).toMatch(/\n {2}symlinked-effort.*\.scratch\/linked/);
    expect(result).toMatch(/\n {2}duplicate ids, .*T1/);
    expect(result).toMatch(/\n {2}duplicate names, .*alpha\.two/);

    await rm(join(root, '.scratch/linked'));
    await rm(join(root, '.scratch/alpha/issues/again.md'));
    await rm(join(root, '.scratch/alpha/issues/05-two.md'));
    expect(await search({ match: ['needle'] })).not.toContain('warnings:');
  });

  it('leaves out a marked file whose fence does not parse, and counts it', async () => {
    const { search } = await connect({
      ...TREE,
      '.scratch/alpha/issues/broken.md': '---\nfrontier: ticket\ntitle: [\n---\n\nA needle.\n',
      '.scratch/alpha/spec.md': '# Spec\n\nA needle.\n',
    });
    const result = await search({ match: ['needle'] });
    expect(listed(result)).toEqual(['two']);
    expect(result).toMatch(/\n {2}files no filter saw: 1 excluded; check_tracker says more$/);
  });

  it('finds every claimant of a duplicated id, each by its own body', async () => {
    const { search } = await connect({
      '.scratch/alpha/issues/1.md': ticket('T1', 'One', { body: 'A needle.' }),
      '.scratch/alpha/issues/2.md': ticket('T1', 'Other', { body: 'Nothing.' }),
      '.scratch/beta/issues/1.md': ticket('T1', 'Third', { body: 'Some needle.' }),
    });
    const result = await search({ match: ['needle'] });
    expect(result.split('\n').slice(0, 9)).toEqual([
      '2 Tickets  match="needle": 0 by id, name, title, gist or reason alone, 2 needed the text',
      '',
      'in the text:',
      'alpha:',
      'T1  One  build/open',
      '  # T1 — One A needle.',
      'beta:',
      'T1  Third  build/open',
      '  # T1 — Third Some needle.',
    ]);
    expect(result).toContain('duplicate ids');
  });

  it('is refused by a driver that cannot search, which still takes the other filters', async () => {
    const root = await makeFixtureTree(TREE);
    const frontier = await connectFrontier({
      cwd: root,
      env: {},
      createDriver: (at): StorageDriver => {
        const { searchBodies: _without, ...driver } = createMarkdownDriver(at);
        return driver;
      },
    });
    for (const args of [{ match: ['one'] }, { match_any: ['one'], kind: 'build' }]) {
      // oxlint-disable-next-line no-await-in-loop -- two refusals of one server
      expect(await frontier.callExpectingError('get_board', args)).toMatch(/^Nothing was searched/);
    }
    expect(listed(await frontier.call('get_board', { kind: 'build' }))).toEqual(['one', 'two']);
  });
});
