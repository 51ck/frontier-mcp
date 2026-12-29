import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { map } from './support/fixtures.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

const ISSUES = '.scratch/alpha/issues';

async function setup(files: Record<string, string>) {
  const tree: Record<string, string> = { '.scratch/alpha/map.md': map('Somewhere.') };
  for (const [name, contents] of Object.entries(files)) tree[`${ISSUES}/${name}`] = contents;
  const root = await makeFixtureTree(tree);
  const frontier = await connectFrontier({ cwd: root, env: {} });
  const read = (name: string) => readFile(join(root, ISSUES, name), 'utf8');
  return { frontier, read };
}

/** Untouched entries no `yaml` render would reproduce: odd id spellings, padding, a kept block scalar. */
const ODD = [
  'frontier: ticket',
  'id: +02',
  'title: Odd',
  'kind: build',
  'status: open',
  '# a heading comment',
  'blocked_by: [+03]',
  'other:  [ 1,  2 ]   # keep',
  'hex: 0x1A',
  'kept: |+',
  '  text',
  '',
  'tail: x',
];
const BLOCKER = ['frontier: ticket', 'id: 0x1A', 'title: Blocker', 'status: open'];
const THIRD = [
  'frontier: ticket',
  'id: "+03"',
  'title: Third',
  'status: resolved',
  'answer_gist: done',
];

function file(lines: readonly string[], eol = '\n', body = 'Body prose.'): string {
  return ['---', ...lines, '---', '', body, ''].join(eol);
}

/** The fence's lines, by the line ending the file uses. */
function fenceLines(contents: string, eol = '\n'): string[] {
  const lines = contents.split(eol);
  return lines.slice(1, lines.indexOf('---', 1));
}

const WRITES: ReadonlyArray<[string, Record<string, unknown>, readonly string[]]> = [
  ['comment', { comment: 'A note.' }, []],
  ['add_criteria', { add_criteria: ['A new one'] }, []],
  ['claim', { claim: { by: 'agent' } }, ['status']],
  ['resolve', { resolve: { answer_gist: 'done' } }, ['status']],
  ['drop', { drop: { reason: 'out' } }, ['status']],
  ['title', { title: 'Renamed' }, ['title']],
  ['kind', { kind: 'decision' }, ['kind']],
  ['type', { kind: 'decision', type: 'spike' }, ['kind']],
  ['triage', { triage: 'ready-for-agent' }, []],
  ['blocked_by', { blocked_by: ['+03', '0x1A'] }, ['blocked_by']],
  ['tags', { tags: ['a'] }, []],
  ['extra', { extra: { note: 1 } }, []],
];

describe('a field write edits only its own entries', () => {
  it.each(WRITES)(
    '%s leaves every other fence line byte-identical',
    async (_, request, touched) => {
      const { frontier, read } = await setup({
        'odd.md': file(ODD),
        'blocker.md': file(BLOCKER),
        'third.md': file(THIRD),
      });

      await frontier.call('update_ticket', { id: '+02', ...request });

      const after = fenceLines(await read('odd.md'));
      const kept = ODD.filter(line => !touched.some(key => line.startsWith(`${key}:`)));
      expect(after.filter(line => kept.includes(line))).toEqual(kept);
      // The id and Edges still resolve: nothing renamed the Ticket or its blocker.
      const board = await frontier.call('get_board', { effort: 'alpha' });
      expect(board).not.toContain('?');
      expect(await frontier.call('get_tickets', { ids: ['+02'] })).toContain('+02');
    },
  );

  it('keeps the id through release and reopen too', async () => {
    const { frontier, read } = await setup({ 'odd.md': file(ODD), 'third.md': file(THIRD) });
    await frontier.call('update_ticket', { id: '+02', claim: { by: 'agent' } });
    await frontier.call('update_ticket', { id: '+02', release: true });
    await frontier.call('update_ticket', { id: '+02', drop: { reason: 'out' } });
    await frontier.call('update_ticket', { id: '+02', reopen: { reason: 'back' } });

    const after = fenceLines(await read('odd.md'));
    for (const line of ODD.filter(kept => !kept.startsWith('status:'))) {
      expect(after).toContain(line);
    }
  });

  it('a comment leaves the fence of a CRLF file byte-identical', async () => {
    const original = file(ODD, '\r\n');
    const { frontier, read } = await setup({ 'odd.md': original, 'third.md': file(THIRD) });

    await frontier.call('update_ticket', { id: '+02', comment: 'A note.' });

    const after = await read('odd.md');
    expect(after.startsWith(original.slice(0, original.indexOf('\r\n\r\nBody')))).toBe(true);
    expect(after).toContain('A note.');
  });

  it('a tick leaves the fence of a CRLF file byte-identical', async () => {
    const original = file(ODD, '\r\n', '## Acceptance criteria\r\n\r\n- [ ] it works');
    const { frontier, read } = await setup({ 'odd.md': original, 'third.md': file(THIRD) });

    await frontier.call('update_ticket', { id: '+02', tick: ['it works'] });

    const after = await read('odd.md');
    expect(after.startsWith(original.slice(0, original.indexOf('\r\n\r\n##')))).toBe(true);
    expect(after).toContain('- [x] it works');
  });

  it('an added criterion leaves a CRLF file byte-identical but for its own line', async () => {
    const original = file(
      ODD,
      '\r\n',
      '## Acceptance criteria\r\n\r\n- [ ] it works\r\n\r\nAfter.',
    );
    const { frontier, read } = await setup({ 'odd.md': original, 'third.md': file(THIRD) });

    await frontier.call('update_ticket', { id: '+02', add_criteria: ['it also works'] });

    expect(await read('odd.md')).toBe(
      original.replace('- [ ] it works\r\n', '- [ ] it works\r\n- [ ] it also works\r\n'),
    );
  });

  it('a claim in a CRLF file changes only status and appends CRLF lines', async () => {
    const { frontier, read } = await setup({
      'odd.md': file(ODD, '\r\n'),
      'third.md': file(THIRD),
    });

    await frontier.call('update_ticket', { id: '+02', claim: { by: 'agent' } });

    const after = await read('odd.md');
    expect(after.replace(/\r\n/g, '')).toBe(after.replace(/\r?\n/g, ''));
    const lines = fenceLines(after, '\r\n');
    expect(lines.slice(0, ODD.length)).toEqual(ODD.with(4, 'status: claimed'));
    expect(lines.slice(ODD.length).map(line => line.split(':')[0])).toEqual([
      'claimed_by',
      'claimed_at',
    ]);
    expect(after.endsWith('\r\n---\r\n\r\nBody prose.\r\n')).toBe(true);
  });

  it('a field write leaves the body byte-identical', async () => {
    const body = 'Line one.  \n\n\n  indented\n';
    const original = ['---', ...ODD, '---', body].join('\n');
    const { frontier, read } = await setup({ 'odd.md': original, 'third.md': file(THIRD) });

    await frontier.call('update_ticket', { id: '+02', title: 'Renamed' });

    expect((await read('odd.md')).endsWith(`---\n${body}`)).toBe(true);
  });
});

describe('extra keys by the reader key identity', () => {
  it('replaces a stored 12: in place rather than adding "12":, and drops it after', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open', '12: old', 'after: x'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });

    await frontier.call('update_ticket', { id: 'one', extra: { '12': 'new' } });
    expect(fenceLines(await read('one.md'))).toEqual(lines.with(3, '12: new'));

    await frontier.call('update_ticket', { id: 'one', drop_keys: ['12'] });
    expect(fenceLines(await read('one.md'))).toEqual(lines.toSpliced(3, 1));
  });
});

describe('trailing newlines in the last extra value', () => {
  it('survive on create', async () => {
    const { frontier } = await setup({});
    await frontier.call('create_tickets', {
      effort: 'alpha',
      tickets: [{ name: 'cache', title: 'Cache', extra: { a: 'abc\n\n' } }],
    });
    const shown = await frontier.call('get_tickets', { ids: ['cache'] });
    expect(shown).toContain('a: |+');
  });

  it('survive on update', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', extra: { a: 'abc\n\n' } });
    const written = await read('one.md');
    expect(written).toContain('a: |+\n  abc\n\n\n---');
    expect(await frontier.call('get_tickets', { ids: ['one'] })).toContain('a: |+');
    // Appending after it would turn the delimiter's newline into its value: refused, not lossy.
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      extra: { b: 1 },
    });
    expect(error).toContain("'a' cannot be written");
    expect(await read('one.md')).toBe(written);
  });
});

describe('__proto__', () => {
  const lines = ['frontier: ticket', 'title: One', 'status: open'];

  it('is refused in create_tickets extra', async () => {
    const { frontier } = await setup({});
    const error = await frontier.callExpectingError('create_tickets', {
      effort: 'alpha',
      tickets: [{ name: 'cache', title: 'Cache', extra: JSON.parse('{"__proto__":1,"a":2}') }],
    });
    expect(error).toContain('Ticket 1 of this call, name "cache": ');
    expect(error).toContain('__proto__');
    expect(await frontier.call('get_tickets', { ids: ['cache'] })).toContain('not found');
  });

  it('is refused in update_ticket extra and drop_keys', async () => {
    const original = file(lines);
    const { frontier, read } = await setup({ 'one.md': original });
    const errors = await Promise.all(
      [
        { extra: JSON.parse('{"__proto__":1}') },
        { extra: JSON.parse('{"__proto__":1,"a":2}') },
        { drop_keys: ['__proto__'] },
      ].map(request => frontier.callExpectingError('update_ticket', { id: 'one', ...request })),
    );
    for (const error of errors) {
      expect(error).toContain('alpha.one: ');
      expect(error).toContain('__proto__');
    }
    expect(await read('one.md')).toBe(original);
  });
});

describe('a hand-written key named extra', () => {
  it('is an Unimported key drop_keys removes', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open', 'extra: {legacy: true}'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', drop_keys: ['extra'] });
    expect(fenceLines(await read('one.md'))).toEqual(lines.slice(0, 3));
  });
});

describe('a comment or blank line after an entry belongs to no entry', () => {
  const lines = [
    'frontier: ticket',
    'title: One',
    'status: open',
    'claimed_by:',
    '# keep me',
    'notes: x',
  ];

  it.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
  ])('a claim over an empty claimed_by keeps the comment after it (%s)', async (_, eol) => {
    const { frontier, read } = await setup({ 'one.md': file(lines, eol) });

    await frontier.call('update_ticket', { id: 'one', claim: { by: 'agent' } });

    const after = fenceLines(await read('one.md'), eol);
    expect(after.slice(0, 6)).toEqual([
      'frontier: ticket',
      'title: One',
      'status: claimed',
      'claimed_by: agent',
      '# keep me',
      'notes: x',
    ]);
    expect(after.slice(6).map(line => line.split(':')[0])).toEqual(['claimed_at']);
  });

  it('drop_keys of an empty entry keeps the comment after it', async () => {
    const { frontier, read } = await setup({ 'one.md': file([...lines, 'gone:', '# also']) });

    await frontier.call('update_ticket', { id: 'one', drop_keys: ['gone'] });

    expect(fenceLines(await read('one.md'))).toEqual([...lines, '# also']);
  });

  it('drop_keys keeps the blank lines before a dropped last entry', async () => {
    const before = ['frontier: ticket', 'title: One', 'status: open', 'notes: x', '', ''];
    const { frontier, read } = await setup({ 'one.md': file([...before, 'extra: old']) });

    await frontier.call('update_ticket', { id: 'one', drop_keys: ['extra'] });

    expect(fenceLines(await read('one.md'))).toEqual(before);
  });

  it('drop_keys that would leave a |+ scalar last is refused, not lossy', async () => {
    const fence = ['frontier: ticket', 'title: One', 'status: open', 'lit: |+', '  a', '', ''];
    const { frontier, read } = await setup({ 'one.md': file([...fence, 'z: 1']) });
    const before = await read('one.md');

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['z'],
    });
    expect(error).toContain('z');
    expect(await read('one.md')).toBe(before);
  });
});

describe('fences HEAD wrote still edit', () => {
  it('a claim lands its new entries before a closing ...', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open', '...'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });

    await frontier.call('update_ticket', { id: 'one', claim: { by: 'agent' } });

    const after = fenceLines(await read('one.md'));
    expect(after.slice(0, 3)).toEqual(lines.slice(0, 2).concat('status: claimed'));
    expect(after.slice(3, 5).map(line => line.split(':')[0])).toEqual(['claimed_by', 'claimed_at']);
    expect(after.at(-1)).toBe('...');
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain('claimed');
  });

  it.each([
    ['split over lines', ['?', '  title', ': One']],
    ['on one line', ['? title', ': One']],
  ])('a title written as an explicit key %s is rewritten plain', async (_, key) => {
    const lines = ['frontier: ticket', ...key, 'status: open', 'tail: x'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });

    await frontier.call('update_ticket', { id: 'one', title: 'Renamed' });

    expect(fenceLines(await read('one.md'))).toEqual([
      'frontier: ticket',
      'title: Renamed',
      'status: open',
      'tail: x',
    ]);
  });
});

describe('an extra key is matched by the key the reader gives an entry', () => {
  const base = ['frontier: ticket', 'title: One', 'status: open'];

  it.each([
    ['null: old', '"null": new'],
    ['~: old', '"null": new'],
  ])('%s reads as the key "", so extra "null" adds %s beside it', async (stored, added) => {
    const { frontier, read } = await setup({ 'one.md': file([...base, stored]) });

    await frontier.call('update_ticket', { id: 'one', extra: { null: 'new' } });

    expect(fenceLines(await read('one.md'))).toEqual([...base, stored, added]);
    expect(await frontier.call('get_tickets', { ids: ['one'] })).toContain(added);
  });

  it('true: is the key "true" and is replaced in place', async () => {
    const { frontier, read } = await setup({ 'one.md': file([...base, 'true: old', 'z: 1']) });

    await frontier.call('update_ticket', { id: 'one', extra: { true: 'new' } });

    expect(fenceLines(await read('one.md'))).toEqual([...base, 'true: new', 'z: 1']);
  });

  it('1.0: is the key "1": extra "1" replaces it, extra "1.0" adds a quoted key', async () => {
    const { frontier, read } = await setup({ 'one.md': file([...base, '1.0: old']) });

    await frontier.call('update_ticket', { id: 'one', extra: { '1': 'new' } });
    expect(fenceLines(await read('one.md'))).toEqual([...base, '1.0: new']);

    await frontier.call('update_ticket', { id: 'one', extra: { '1.0': 'other' } });
    expect(fenceLines(await read('one.md'))).toEqual([...base, '1.0: new', '"1.0": other']);
  });

  it('"": stays untouched by extra "null", and drop_keys "null" does not reach it', async () => {
    const original = file([...base, '"": old']);
    const { frontier, read } = await setup({ 'one.md': original });

    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['null'],
    });
    expect(error).toContain('null');
    expect(await read('one.md')).toBe(original);

    await frontier.call('update_ticket', { id: 'one', extra: { null: 'new' } });
    expect(fenceLines(await read('one.md'))).toEqual([...base, '"": old', '"null": new']);
  });
});

describe('the guard compares untouched bytes exactly', () => {
  const base = ['frontier: ticket', 'title: One', 'status: open'];
  /** A fence whose last two lines end CRLF then LF, and the rest LF. */
  const mixed = `---\n${base.join('\n')}\nx: 1\r\ny: 2\n---\n\nBody.\n`;

  it('a claim keeps the LF ending the last line before its new entries', async () => {
    const { frontier, read } = await setup({ 'one.md': mixed });
    await frontier.call('update_ticket', { id: 'one', claim: { by: 'agent' } });
    const after = await read('one.md');
    expect(after).toContain('x: 1\r\ny: 2\nclaimed_by: agent\n');
    expect(after.replace(/claimed_by: .*\nclaimed_at: .*\n/, '')).toBe(
      mixed.replace('status: open', 'status: claimed'),
    );
  });

  it('dropping the last entry keeps the CRLF of the one before it', async () => {
    const { frontier, read } = await setup({ 'one.md': mixed });
    await frontier.call('update_ticket', { id: 'one', drop_keys: ['y'] });
    expect(await read('one.md')).toBe(mixed.replace('y: 2\n', ''));
  });

  it.each(['|+', '>+'])('a claim after a trailing %s scalar is refused, not lossy', async style => {
    const contents = `---\n${base.join('\n')}\nx: ${style}\n  a\n\n---\n\nBody.\n`;
    const { frontier, read } = await setup({ 'one.md': contents });
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      claim: { by: 'agent' },
    });
    expect(error).toContain("'x'");
    expect(await read('one.md')).toBe(contents);
  });

  it.each([
    ['replacing', { extra: { x: 'b' } }, 'x: b\n\n# keep\n'],
    ['dropping', { drop_keys: ['x'] }, '\n# keep\n'],
  ])('%s a |+ scalar keeps the blank line before a comment', async (_, request, tail) => {
    const contents = `---\n${base.join('\n')}\nx: |+\n  a\n\n# keep\nz: 1\n---\n\nBody.\n`;
    const { frontier, read } = await setup({ 'one.md': contents });
    await frontier.call('update_ticket', { id: 'one', ...request });
    expect(await read('one.md')).toBe(`---\n${base.join('\n')}\n${tail}z: 1\n---\n\nBody.\n`);
  });
});

describe('a write never renames a Ticket or moves its Edges', () => {
  it('a drop that would let id: *a fall back to an earlier anchor is refused', async () => {
    const lines = [
      'frontier: ticket',
      'x: &a 2',
      'y: &a 02',
      'id: *a',
      'title: One',
      'status: open',
    ];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    const before = await read('one.md');

    const error = await frontier.callExpectingError('update_ticket', {
      id: '02',
      drop_keys: ['y'],
    });
    expect(error).toContain("'id'");
    expect(await read('one.md')).toBe(before);
    expect(await frontier.call('get_tickets', { ids: ['02'] })).toContain('02');
  });
});

describe('an explicit key with a comment on its ? line', () => {
  it('keeps the comment as a line of its own above the rewritten entry', async () => {
    const lines = ['frontier: ticket', '? # note', '  title', ': A', 'status: open'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', title: 'B' });
    expect(fenceLines(await read('one.md'))).toEqual([
      'frontier: ticket',
      '# note',
      'title: B',
      'status: open',
    ]);
  });

  it('keeps it through a claim, CRLF included', async () => {
    const lines = ['frontier: ticket', 'title: One', '? # lifecycle policy', '  status', ': open'];
    const { frontier, read } = await setup({ 'one.md': file(lines, '\r\n') });
    await frontier.call('update_ticket', { id: 'one', claim: { by: 'agent' } });
    const fence = fenceLines(await read('one.md'), '\r\n');
    expect(fence.slice(0, 4)).toEqual([
      'frontier: ticket',
      'title: One',
      '# lifecycle policy',
      'status: claimed',
    ]);
  });

  it('keeps a comment after a key sharing the ? line', async () => {
    const lines = ['frontier: ticket', 'title: One', '? status # why', ': open'];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', claim: { by: 'agent' } });
    expect(fenceLines(await read('one.md')).slice(2, 4)).toEqual(['# why', 'status: claimed']);
  });
});

describe('a comment below a block list ending in an empty item', () => {
  const lines = ['frontier: ticket', 'title: One', 'status: open', 'x:', '-', '# keep'];

  it('survives an extra write to the list', async () => {
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', extra: { x: 'done' } });
    expect(fenceLines(await read('one.md'))).toEqual([...lines.slice(0, 3), 'x: done', '# keep']);
  });

  it('survives dropping the list', async () => {
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', drop_keys: ['x'] });
    expect(fenceLines(await read('one.md'))).toEqual([...lines.slice(0, 3), '# keep']);
  });
});

describe('a drop that would rebind an anchor', () => {
  it('refuses when the Edges would change entry by entry', async () => {
    const lines = [
      'frontier: ticket',
      'title: One',
      'status: open',
      'a: &a !!binary "YQ=="',
      'b: &b !!binary "\\0Yg=="',
      'x: [&a !!binary "YQ==\\0", &b !!binary "Yg=="]',
      'blocked_by: [*a, *b]',
    ];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    const before = await read('one.md');
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['x'],
    });
    expect(error).toContain("'blocked_by'");
    expect(await read('one.md')).toBe(before);
  });

  it('refuses when an untouched tag would change spelling', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open', 'a: &a 2', 'x: &a 02'];
    const { frontier, read } = await setup({ 'one.md': file([...lines, 'tags: [*a]']) });
    const before = await read('one.md');
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['x'],
    });
    expect(error).toContain("'tags'");
    expect(await read('one.md')).toBe(before);
  });

  it('refuses when an untouched Unimported value would change spelling', async () => {
    const lines = ['frontier: ticket', 'title: One', 'status: open', 'a: &a 2', 'x: &a 02'];
    const { frontier, read } = await setup({ 'one.md': file([...lines, 'y: *a']) });
    const before = await read('one.md');
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['x'],
    });
    expect(error).toContain("'y'");
    expect(await read('one.md')).toBe(before);
  });
});

describe('a file that is not valid UTF-8', () => {
  it('is never written, and names the file', async () => {
    const bytes = Buffer.concat([
      Buffer.from('---\nfrontier: ticket\ntitle: One\nstatus: open\n# '),
      Buffer.from([0xff]),
      Buffer.from('\n---\n\nBody.\n'),
    ]);
    const root = await makeFixtureTree({
      '.scratch/alpha/map.md': map('Somewhere.'),
      [`${ISSUES}/one.md`]: 'placeholder',
    });
    await writeFile(join(root, ISSUES, 'one.md'), bytes);
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      comment: 'note',
    });
    expect(error).toContain('alpha/issues/one.md is not valid UTF-8');
    expect((await readFile(join(root, ISSUES, 'one.md'))).equals(bytes)).toBe(true);
    // A read stays lenient.
    expect(await frontier.call('get_tickets', { ids: ['one'] })).toContain('One');
  });
});

describe('a stored null: key', () => {
  const lines = ['frontier: ticket', 'title: One', 'status: open', 'null: x'];

  it('is dropped by drop_keys [""]', async () => {
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    await frontier.call('update_ticket', { id: 'one', drop_keys: [''] });
    expect(fenceLines(await read('one.md'))).toEqual(lines.slice(0, 3));
  });

  it('stays refused as an extra key', async () => {
    const { frontier } = await setup({ 'one.md': file(lines) });
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      extra: { '': 1 },
    });
    expect(error).not.toBe('');
  });
});

describe('a body written in CRLF', () => {
  const head = '---\r\nfrontier: ticket\r\ntitle: One\r\nstatus: open\r\n---\r\n\r\n';
  const body = '- [ ] Record the result\r\n\r\nKeep the previous build available.\r\n';

  it('takes a tick on a criterion followed by more prose, changing only the checkbox', async () => {
    const { frontier, read } = await setup({ 'one.md': head + body });
    await frontier.call('update_ticket', { id: 'one', tick: ['Record the result'] });
    expect(await read('one.md')).toBe(head + body.replace('- [ ]', '- [x]'));
  });

  it('keeps every existing line ending when a comment is appended', async () => {
    const { frontier, read } = await setup({ 'one.md': head + body });
    await frontier.call('update_ticket', { id: 'one', comment: 'Follow up after review.' });
    const after = await read('one.md');
    expect(after.startsWith(head + body)).toBe(true);
    expect(after).not.toMatch(/(?<!\r)\n/);
    expect(after).toContain('Follow up after review.\r\n');
  });
});

describe.each([
  ['LF', '\n'],
  ['CRLF', '\r\n'],
])('a body opening with an indented line, in %s', (_name, eol) => {
  const text = (...lines: string[]) => lines.join(eol);
  const fence = text('---', 'frontier: ticket', 'title: One', 'status: open', '---', '');
  const nested = text('  - [ ] Outer', '    - [ ] Inner', '', 'Prose.', '');
  const code = text('\tcode();', '', 'Prose.', '');

  const edits: ReadonlyArray<[string, Record<string, unknown>, string]> = [
    ['a comment', { comment: 'Noted.' }, text(nested, '## Comments', '', 'Noted.', '')],
    ['a tick', { tick: ['Inner'] }, nested.replace('[ ] Inner', '[x] Inner')],
    ['a tick of that line', { tick: ['Outer'] }, nested.replace('[ ] Outer', '[x] Outer')],
    [
      'an answer',
      { resolve: { answer_gist: 'done', answer: 'Did it.' } },
      text(nested, '## Answer', '', 'Did it.', ''),
    ],
    [
      'an answer that opens indented and ends in spaces',
      { resolve: { answer_gist: 'done', answer: '\n  \n    run()\nDid it.  \n\n' } },
      text(nested, '## Answer', '', '    run()', 'Did it.  ', ''),
    ],
    [
      'add_criteria',
      { add_criteria: ['Another'] },
      nested.replace(`Inner${eol}`, `Inner${eol}  - [ ] Another${eol}`),
    ],
  ];

  it.each(edits)('keeps the indentation through %s', async (_edit, args, expected) => {
    const { frontier, read } = await setup({ 'one.md': fence + eol + nested });
    await frontier.call('update_ticket', { id: 'one', ...args });
    const after = await read('one.md');
    expect(after.slice(after.indexOf(`${eol}---${eol}`) + `${eol}---${eol}`.length)).toBe(
      eol + expected,
    );
  });

  it.each([
    ['no blank line', ''],
    ['one', eol],
    ['several, some holding spaces', text('', '   ', '\t', '', '')],
  ])('makes the blank lines above it exactly one, from %s', async (_blank, above) => {
    const { frontier, read } = await setup({ 'one.md': fence + above + code });
    await frontier.call('update_ticket', { id: 'one', comment: 'Noted.' });
    expect(await read('one.md')).toBe(fence + eol + text(code, '## Comments', '', 'Noted.', ''));
  });

  it.each([
    ['as given', '', ''],
    ['between blank lines', text('', '  ', ''), text('', '  ', '')],
  ])('is kept whole by create_tickets, %s', async (_given, above, under) => {
    const { frontier, read } = await setup({});
    const body = text('  - [ ] Outer', '    - [ ] Inner', '', 'Ends in spaces.  ');
    await frontier.call('create_tickets', {
      effort: 'alpha',
      tickets: [{ name: 'made', title: 'Made', body: above + body + eol + under }],
    });
    const after = await read('made.md');
    // The fence create_tickets writes is LF; the body keeps the endings it was given.
    expect(after.slice(after.indexOf('\n---\n') + '\n---\n'.length)).toBe(`\n${body}\n`);
  });

  it('is shown whole by get_tickets, its first indentation and last spaces kept', async () => {
    const body = text(nested, 'Ends in spaces.  ');
    const { frontier } = await setup({
      'one.md': fence + text('', '  ', '') + body + text('', '  ', ''),
    });
    const shown = await frontier.call('get_tickets', { ids: ['one'] });
    expect(shown.slice(shown.indexOf('\n\n'))).toBe(`\n\n${body}`);
  });

  it('takes an answer ending in a lone carriage return without keeping it', async () => {
    const { frontier, read } = await setup({ 'one.md': fence + eol + nested });
    await frontier.call('update_ticket', {
      id: 'one',
      resolve: { answer_gist: 'done', answer: 'Did it.\r' },
    });
    expect((await read('one.md')).endsWith(text('', '## Answer', '', 'Did it.', ''))).toBe(true);
  });

  it('leaves a section read as it was, the text above the first heading in no section', async () => {
    const section = text('## Notes', '', '    code();', 'Prose.');
    const { frontier } = await setup({ 'one.md': fence + eol + text(nested, section, '') });
    const shown = await frontier.call('get_tickets', { ids: ['one'], sections: ['Notes'] });
    expect(shown.slice(shown.indexOf('\n\n'))).toBe(`\n\n${section}`);
  });
});

describe.each([
  ['LF', '\n'],
  ['CRLF', '\r\n'],
])('a section opening the body, in %s', (_name, eol) => {
  const text = (...lines: string[]) => lines.join(eol);
  const fence = text('---', 'frontier: ticket', 'title: One', 'status: open', '---', '');
  const answer = { resolve: { answer_gist: 'done', answer: 'Did it.' } };
  const log = text('## Comments', '', 'Noted.', '');
  const answered = text('## Answer', '', 'Did it.', '');

  it.each<[string, string, Record<string, unknown>, string]>([
    ['a comment on no body', '', { comment: 'Noted.' }, log],
    ['a comment on a blank body', text('', '  ', ''), { comment: 'Noted.' }, log],
    ['a comment on spaces alone', '  ', { comment: 'Noted.' }, log],
    ['an answer on no body', '', answer, answered],
    ['an answer on a blank body', text('', '  ', ''), answer, answered],
    ['an answer above a comment log', eol + log, answer, text(answered, log)],
    ['an answer replacing one', text('', '## Answer', '', 'Old.', ''), answer, answered],
    [
      'an answer and a comment on no body',
      '',
      { ...answer, comment: 'Noted.' },
      text(answered, log),
    ],
    [
      'a criterion on no body',
      '',
      { add_criteria: ['New'] },
      text('## Acceptance criteria', '', '- [ ] New', ''),
    ],
  ])('sits one blank line below the fence: %s', async (_edit, body, args, expected) => {
    const { frontier, read } = await setup({ 'one.md': fence + body });
    await frontier.call('update_ticket', { id: 'one', ...args });
    const after = await read('one.md');
    const close = `${eol}---${eol}`;
    const written = after.slice(after.indexOf(close) + close.length);
    expect(written).toBe(eol + expected);
  });
});

/** What follows the closing `---` line once the call has landed. */
async function bodyAfter(contents: string, args: Record<string, unknown>): Promise<string> {
  const { frontier, read } = await setup({ 'one.md': contents });
  await frontier.call('update_ticket', { id: 'one', ...args });
  const after = await read('one.md');
  return after.slice((/\n---\r?\n/.exec(after)?.index ?? 0) + 1).replace(/^---\r?\n/, '');
}

describe('the line endings of a value written to the body', () => {
  const lines = ['---', 'frontier: ticket', 'title: One', 'status: open', '---', ''];
  const CRLF_FENCE = lines.join('\r\n');
  const LF_FENCE = lines.join('\n');

  const values: ReadonlyArray<[string, string]> = [
    ['CRLF', 'one\r\n\r\ntwo\r\nthree'],
    ['LF', 'one\n\ntwo\nthree'],
    ['both', 'one\r\n\ntwo\nthree'],
  ];
  const sections: ReadonlyArray<[string, (value: string) => Record<string, unknown>, string]> = [
    ['comment', value => ({ comment: value }), '## Comments'],
    ['answer', value => ({ resolve: { answer_gist: 'done', answer: value } }), '## Answer'],
  ];
  const cases = sections.flatMap(([name, args, heading]) =>
    values.map(([holding, value]) => [name, holding, args(value), heading, value] as const),
  );

  describe.each([
    ['CRLF', CRLF_FENCE],
    ['LF', LF_FENCE],
  ])('under a fence in %s', (_fence, fence) => {
    it.each(cases)(
      'are CRLF in a CRLF body: %s holding %s',
      async (_name, _holding, args, heading) => {
        expect(await bodyAfter(`${fence}\r\nBody.\r\n`, args)).toBe(
          `\r\nBody.\r\n\r\n${heading}\r\n\r\none\r\n\r\ntwo\r\nthree\r\n`,
        );
      },
    );
  });

  it.each(cases)(
    'are as given in an LF body: %s holding %s',
    async (_name, _holding, args, heading, value) => {
      expect(await bodyAfter(`${LF_FENCE}\nBody.\n`, args)).toBe(
        `\nBody.\n\n${heading}\n\n${value}\n`,
      );
    },
  );

  it('are CRLF when the value joins or replaces a section already there', async () => {
    const old = ['', '## Answer', '', 'Old.', '', '## Comments', '', 'First.', ''].join('\r\n');
    const args = { resolve: { answer_gist: 'done', answer: 'a\r\nb' }, comment: 'c\r\nd\ne' };
    expect(await bodyAfter(CRLF_FENCE + old, args)).toBe(
      old.replace('Old.', 'a\r\nb').replace('First.', 'First.\r\n\r\nc\r\nd\r\ne'),
    );
  });

  it.each([
    ['inside a line', 'one\rtwo\r\nthree', 'one\rtwo\r\nthree'],
    ['before a CRLF', 'one\r\r\ntwo', 'one\r\r\ntwo'],
    ['at the end', 'one\ntwo\r', 'one\r\ntwo\r'],
  ])('keep a carriage return that ends no line, %s', async (_where, comment, stored) => {
    expect(await bodyAfter(`${CRLF_FENCE}\r\nBody.\r\n`, { comment })).toBe(
      `\r\nBody.\r\n\r\n## Comments\r\n\r\n${stored}\r\n`,
    );
  });

  describe('leave a criterion findable whatever ends its line', () => {
    const section = '\n## Acceptance criteria\n\n';
    const both = { add_criteria: ['Two'], tick: ['Two'] };

    it.each<[string, string, string, Record<string, unknown>, string]>([
      [
        'a tick of a CRLF last line',
        LF_FENCE,
        `${section}- [ ] Do it\r\n`,
        { tick: ['Do it'] },
        `${section}- [x] Do it\r\n`,
      ],
      [
        'a tick of a CRLF last line above CRLF blank lines',
        LF_FENCE,
        `${section}- [ ] Do it\r\n\r\n\r\n`,
        { tick: ['Do it'] },
        `${section}- [x] Do it\r\n`,
      ],
      [
        'a criterion added and ticked below a CRLF last line',
        LF_FENCE,
        `${section}- [ ] Do it\n  now\r\n`,
        both,
        `${section}- [ ] Do it\n  now\r\n- [x] Two\r\n`,
      ],
      [
        'a tick of a CRLF line above the last',
        LF_FENCE,
        `${section}- [ ] One\r\n- [ ] Three\n`,
        { tick: ['One'] },
        `${section}- [x] One\r\n- [ ] Three\n`,
      ],
      [
        'a tick of a wrapped CRLF criterion above the last line',
        LF_FENCE,
        `${section}- [ ] One\r\n  more\r\n\nAfter.\n`,
        { tick: ['One more'] },
        `${section}- [x] One\r\n  more\r\n\nAfter.\n`,
      ],
      [
        'a criterion added below a CRLF line, in CRLF',
        LF_FENCE,
        `${section}- [ ] One\n- [ ] Three\r\n\nAfter.\n`,
        both,
        `${section}- [ ] One\n- [ ] Three\r\n- [x] Two\r\n\nAfter.\n`,
      ],
      [
        'a criterion added below an LF line, in LF',
        LF_FENCE,
        `${section}- [ ] One\r\n- [ ] Three\n\nAfter.\n`,
        both,
        `${section}- [ ] One\r\n- [ ] Three\n- [x] Two\n\nAfter.\n`,
      ],
      [
        'a criterion added below a CRLF line under a CRLF fence',
        CRLF_FENCE,
        `\r\n- [ ] One\r\n\nAfter.\r\n`,
        both,
        `\r\n- [ ] One\r\n- [x] Two\r\n\nAfter.\r\n`,
      ],
      [
        'a tick of a line whose own text ends in a carriage return',
        CRLF_FENCE,
        '\r\n- [ ] One\r\r\n',
        { tick: ['One'] },
        '\r\n- [x] One\r\r\n',
      ],
      [
        'a criterion added below such a line, the return not copied',
        CRLF_FENCE,
        '\r\n- [ ] One\r\r\n\r\nAfter.\r\n',
        both,
        '\r\n- [ ] One\r\r\n- [x] Two\r\n\r\nAfter.\r\n',
      ],
    ])('%s', async (_edit, fence, body, args, expected) => {
      expect(await bodyAfter(fence + body, args)).toBe(expected);
    });

    it.each([
      ['the CRLF last line', `${section}- [ ] Do it\r\n`],
      ['a CRLF line above the last', `${section}- [ ] Do it\r\n- [ ] Other\n`],
    ])('an added duplicate of %s is refused', async (_where, body) => {
      const { frontier, read } = await setup({ 'one.md': LF_FENCE + body });
      const error = await frontier.callExpectingError('update_ticket', {
        id: 'one',
        add_criteria: ['Do it'],
      });
      expect(error).toContain('Do it');
      expect(await read('one.md')).toBe(LF_FENCE + body);
    });

    it.each([
      ['an LF body, ending in CRLF', LF_FENCE, '\nBody.\n', '- [ ] follow up\r\n'],
      ['an LF body, ending in a lone return', LF_FENCE, '\nBody.\n', '- [ ] follow up\r'],
      ['a CRLF body, ending in a lone return', CRLF_FENCE, '\r\nBody.\r\n', '- [ ] follow up\r'],
    ])('a tick of a checkbox a comment left in %s', async (_in, fence, body, comment) => {
      const { frontier, read } = await setup({ 'one.md': fence + body });
      await frontier.call('update_ticket', { id: 'one', comment: `Left:\n${comment}` });
      const before = (await read('one.md')).replace(/\n+$/, '\n').replace(/(?:\r\n)+$/, '\r\n');
      await frontier.call('update_ticket', { id: 'one', tick: ['follow up'] });
      expect(await read('one.md')).toBe(before.replace('[ ] follow up', '[x] follow up'));
    });
  });

  describe.each([
    ['a CRLF body under a CRLF fence', CRLF_FENCE, '\r\n', '\r\n'],
    ['a CRLF body under an LF fence', LF_FENCE, '\r\n', '\r\n'],
    ['an LF body under an LF fence', LF_FENCE, '\n', '\n'],
    ['an LF body under a CRLF fence', CRLF_FENCE, '\n', '\r\n'],
  ])('leave a carriage return ending a comment to later edits, in %s', (_in, fence, eol, edge) => {
    it.each<[string, Record<string, unknown>, string, string]>([
      ['a comment', { comment: 'three' }, '[ ] Do it', `${eol}${eol}three`],
      ['a tick', { tick: ['Do it'] }, '[x] Do it', ''],
      [
        'an answer',
        { resolve: { answer_gist: 'done', answer: 'Did it.' } },
        `[ ] Do it${eol}${eol}## Answer${eol}${eol}Did it.`,
        '',
      ],
    ])('%s', async (_edit, second, above, after) => {
      const { frontier, read } = await setup({
        'one.md': `${fence}${eol}- [ ] Do it${eol}`,
      });
      await frontier.call('update_ticket', { id: 'one', comment: 'two\r' });
      const log = `${eol}${eol}## Comments${eol}${eol}two\r`;
      expect((await read('one.md')).endsWith(`- [ ] Do it${log}${edge}`)).toBe(true);

      await frontier.call('update_ticket', { id: 'one', ...second });
      expect((await read('one.md')).endsWith(`- ${above}${log}${after}${edge}`)).toBe(true);
    });
  });

  describe.each([
    ['no body', ''],
    ['spaces alone', '  '],
    ['one line with no ending', 'Body.'],
  ])('are CRLF in a CRLF file with %s', (_body, body) => {
    const above = body.trim() === '' ? '' : `${body}\r\n\r\n`;

    const edits: ReadonlyArray<[string, Record<string, unknown>, string]> = [
      ...cases.map(([name, holding, args, heading]): [string, Record<string, unknown>, string] => [
        `${name} holding ${holding}`,
        args,
        `${heading}\r\n\r\none\r\n\r\ntwo\r\nthree\r\n`,
      ]),
      [
        'add_criteria',
        { add_criteria: ['one', 'two'] },
        '## Acceptance criteria\r\n\r\n- [ ] one\r\n- [ ] two\r\n',
      ],
    ];

    it.each(edits)('%s', async (_name, args, expected) => {
      const { frontier, read } = await setup({ 'one.md': CRLF_FENCE + body });
      await frontier.call('update_ticket', { id: 'one', ...args });
      const after = await read('one.md');
      expect(after).not.toMatch(/(?<!\r)\n/);
      expect(after.endsWith(`\r\n---\r\n\r\n${above}${expected}`)).toBe(true);
    });
  });

  it('are CRLF in a CRLF file that ends at its closing delimiter', async () => {
    const { frontier, read } = await setup({ 'one.md': CRLF_FENCE.trimEnd() });
    await frontier.call('update_ticket', { id: 'one', comment: 'one' });
    expect(await read('one.md')).toBe(`${CRLF_FENCE}\r\n## Comments\r\n\r\none\r\n`);
  });

  describe.each([
    ['no body', ''],
    ['spaces alone', '  '],
    ['a criterion', '\r\n- [ ] Old\r\n'],
  ])('never let a criterion hold one, in a CRLF file with %s', (_body, body) => {
    it.each([
      ['CRLF', 'one\r\ntwo'],
      ['LF', 'one\ntwo'],
      ['a carriage return', 'one\rtwo'],
    ])('%s', async (_holding, value) => {
      const { frontier, read } = await setup({ 'one.md': CRLF_FENCE + body });
      const error = await frontier.callExpectingError('update_ticket', {
        id: 'one',
        add_criteria: [value],
      });
      expect(error).toContain('line');
      expect(await read('one.md')).toBe(CRLF_FENCE + body);
    });
  });
});

describe('an untouched key named __proto__', () => {
  it('is compared on read-back, so a drop that rebinds its alias is refused', async () => {
    const lines = [
      'frontier: ticket',
      'title: One',
      'status: open',
      'base: &a 2',
      'replace: &a 02',
      '__proto__: *a',
    ];
    const { frontier, read } = await setup({ 'one.md': file(lines) });
    const before = await read('one.md');
    const error = await frontier.callExpectingError('update_ticket', {
      id: 'one',
      drop_keys: ['replace'],
    });
    expect(error).toContain('__proto__');
    expect(await read('one.md')).toBe(before);
  });
});
