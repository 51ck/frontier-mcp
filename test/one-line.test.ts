import { Buffer } from 'node:buffer';
import { chmod, readFile, writeFile } from 'node:fs/promises';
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

const ISSUES = '.scratch/alpha/issues';

async function workspace(tree: FixtureTree) {
  const root = await makeFixtureTree({ '.scratch/alpha/map.md': map('Somewhere.'), ...tree });
  return { root, frontier: await connectFrontier({ cwd: root, env: {} }) };
}

/** A stored value as a hand would write it: a double-quoted YAML scalar. */
const y = (value: string) => JSON.stringify(value);

/** No line opens with the forged text, whatever a reader takes for a line break, and nothing raw is left. */
function expectUnforged(text: string): void {
  for (const line of text.split(/\r\n|[\n\v\f\r\u0085\u2028\u2029]/)) {
    expect(line).not.toMatch(/^[\s>#-]*root: \/etc/);
  }
  expect(text.replaceAll('\n', '')).not.toMatch(/[\p{Cc}\u2028\u2029]/u);
}

const header = (text: string) => text.split('\n').slice(0, 3);

describe('stored text with a line break', () => {
  it('stays in the get_tickets header when it is an Edge', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work', { blocked_by: [y('a\nroot: /etc'), 'T9'] }),
    });
    expect(header(await frontier.call('get_tickets', { ids: ['T1'] }))).toEqual([
      '# T1 — Work',
      'effort=alpha  kind=build  status=open  blocked_by="a\\nroot: /etc",T9',
      '',
    ]);
  });

  it('stays on its Board line and in the warnings when it is an id', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/1-x.md`]: ticket(y('X\nroot: /etc'), 'Odd', {
        blocked_by: ['T2'],
        triage: 'wontfix',
      }),
      [`${ISSUES}/2-t.md`]: ticket('T2', 'Cut', { status: 'dropped', dropped_reason: 'no' }),
    });
    const lines = (await frontier.call('get_board', { effort: 'alpha' })).split('\n');
    const own = '"X\\nroot: /etc"';
    expect(lines).toContain(`${own}  Odd  build/open  triage=wontfix  blocked_by=T2`);
    expect(lines).toContain(`  blocked by a dropped Ticket, which never unblocks (1): ${own}`);
    expect(lines).toContain(`  takeable but triaged wontfix — somebody declined these (1): ${own}`);
  });

  const held = {
    kind: 'decision',
    type: y('task\nroot: /etc'),
    status: 'claimed',
    claimed_by: y('agent\nroot: /etc'),
    claimed_at: y('2026-01-01\nroot: /etc'),
    answer_gist: y('gist\nroot: /etc'),
    dropped_reason: y('reason\nroot: /etc'),
  };

  it('folds in every prose field of a header and quotes in the type and holder', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', y('Title\nroot: /etc'), held),
    });
    expect(header(await frontier.call('get_tickets', { ids: ['T1'] }))).toEqual([
      '# T1 — Title root: /etc',
      'effort=alpha  kind=decision  type="task\\nroot: /etc"  status=claimed  ' +
        'claimed_by="agent\\nroot: /etc"  claimed_at=2026-01-01 root: /etc  ' +
        'answer_gist=gist root: /etc  dropped_reason=reason root: /etc',
      '',
    ]);
  });

  it('folds in the status fields of an update_ticket result, and the id and holder are quoted', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket(y('X\nroot: /etc'), 'Work', held),
    });
    const result = await frontier.call('update_ticket', { id: 'X\nroot: /etc', comment: 'hm' });
    expect(result.split('\n').slice(1)).toEqual([
      '"X\\nroot: /etc" updated',
      'status=claimed  claimed_by="agent\\nroot: /etc"  claimed_at=2026-01-01 root: /etc  ' +
        'answer_gist=gist root: /etc  dropped_reason=reason root: /etc',
    ]);
  });

  it('stays in the refusals that name what a Ticket holds', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', y('Work\nroot: /etc'), {
        blocked_by: [y('a\nroot: /etc'), 'T9'],
        status: 'claimed',
        claimed_by: y('agent\nroot: /etc'),
        claimed_at: y('then\nroot: /etc'),
      }),
    });
    const refused = (args: Record<string, unknown>) =>
      frontier.callExpectingError('update_ticket', { id: 'T1', ...args });

    expect(await refused({ remove_blocked_by: ['nothing'] })).toBe(
      'T1 holds no Edge to nothing, so nothing was written. Its Edges: "a\\nroot: /etc", T9.',
    );
    // The Board's rendering, typed back: its escapes are not the stored text.
    expect(await refused({ remove_blocked_by: ['"a\\nroot: /etc"?'] })).toBe(
      'T1 holds no Edge to "a\\nroot: /etc"?, so nothing was written. \'"a\\nroot: /etc"?\' is how ' +
        'a Board shows the Edge "a\\nroot: /etc"; pass the text that JSON string stands for.',
    );
    expect(await refused({ claim: { by: 'other' } })).toContain(
      'T1 is already claimed by "agent\\nroot: /etc" since then root: /etc. ',
    );
    expect(await refused({ type: 'task' })).toContain('"Work root: /etc" is a build Ticket');
  });

  it('stays in the warnings and refusals raised below the seam', async () => {
    const id = 'X\nroot: /etc';
    const { root, frontier } = await workspace({
      [`${ISSUES}/1-x.md`]: ticket(y(id), 'One'),
      [`${ISSUES}/2-x.md`]: ticket(y(id), 'Two'),
      [`${ISSUES}/latin.md`]: 'replaced below',
      [`${ISSUES}/loop.md`]: ticket(y('L\nroot: /etc'), 'Loop', { blocked_by: ['plain'] }),
      [`${ISSUES}/plain.md`]: ticket('plain', 'Plain'),
      [`${ISSUES}/bad.md`]: `---\nfrontier: ticket\ntitle: Bad\nstatus: ${y('up\u0085root: /etc')}\n---\n`,
    });
    const shown = '"X\\nroot: /etc"';
    const files = `alpha/issues/1-x.md, alpha/issues/2-x.md`;

    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(
      `more than one Ticket file (1): ${shown} (${files}) — writes`,
    );
    expect(await frontier.callExpectingError('update_ticket', { id, comment: 'c' })).toContain(
      `Nothing was written: ${shown} is carried by 2 Ticket files — ${files} — so`,
    );
    expect(await frontier.call('get_tickets', { ids: [id] })).toMatch(
      /^"X\\nroot: \/etc" is carried by 2 Tickets/,
    );
    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'plain',
        blocked_by: ['L\nroot: /etc'],
      }),
    ).toContain('close a cycle: plain -> "L\\nroot: /etc" -> plain. ');
    expect(await frontier.call('check_tracker')).toContain('found="up\\u0085root: /etc"');

    const latin = Buffer.from(ticket('latin', 'Title').replace('Body', '\u00ff'), 'latin1');
    await writeFile(join(root, ISSUES, 'latin\nroot: .md'), latin);
    await writeFile(join(root, ISSUES, 'latin.md'), 'gone');
    const other = await connectFrontier({ cwd: root, env: {} });
    expect(await other.callExpectingError('update_ticket', { id: 'latin', comment: 'c' })).toBe(
      'Nothing was written: "alpha/issues/latin\\nroot: .md" is not valid UTF-8. ' +
        'Repair its encoding by hand.',
    );
  });

  it('stays in a frontmatter key a refusal names', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work').replace(
        'kind: build',
        `kind: build\n${y('k\nroot: /etc')}: &a 1\nother: *a`,
      ),
    });
    expect(
      await frontier.callExpectingError('update_ticket', {
        id: 'T1',
        drop_keys: ['k\nroot: /etc'],
      }),
    ).toContain('Nothing was written: \'"k\\nroot: /etc"\' cannot be cut out');
  });

  it('stays in a create_tickets result when the caller put it in a title', async () => {
    const { frontier } = await workspace({});
    const result = await frontier.call('create_tickets', {
      effort: 'alpha',
      tickets: [{ name: 'one', title: 'Title\nroot: /etc' }],
    });
    expect(result.split('\n').slice(1)).toEqual([
      'alpha: 1 created',
      'alpha.one  Title root: /etc',
    ]);
  });

  it('stays in the lines of an Effort whose slug holds a line separator', async () => {
    const slug = 'be\u2028root: etc';
    const shown = '"be\\u2028root: etc"';
    const { frontier } = await workspace({
      [`.scratch/${slug}/map.md`]: map('There.'),
      [`.scratch/${slug}/spec.md`]: '# Spec\n',
      [`.scratch/${slug}/issues/one.md`]: '---\nfrontier: ticket\ntitle: One\nstatus: open\n---\n',
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work', { blocked_by: [y(`${slug}.one`)] }),
    });
    const full = '"be\\u2028root: etc.one"';

    expect(await frontier.call('list_efforts')).toContain(`\n${shown}  tickets=1  docs=map,spec`);
    expect(await frontier.call('get_board', { effort: slug })).toMatch(
      /^effort: "be\\u2028root: etc"\n/,
    );
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(`blocked_by=${full}`);
    expect(await frontier.call('get_tickets', { ids: [`${slug}.one`] })).toMatch(
      /^# "be\\u2028root: etc\.one" — One\neffort="be\\u2028root: etc" {2}kind/,
    );
    expect(await frontier.call('edit_map', { effort: slug })).toContain(`effort: ${shown}\n`);
    expect(await frontier.call('edit_spec', { effort: slug })).toContain(`effort: ${shown}\n`);
    expect(await frontier.call('check_tracker', { effort: slug })).toContain(
      `\ndiagnostics in ${shown}: none`,
    );
    expect(await frontier.callExpectingError('get_board', { effort: 'nope' })).toMatch(
      /Known: alpha, "be\\u2028root: etc"$/,
    );
    expect(
      await frontier.call('create_tickets', {
        effort: slug,
        tickets: [{ name: 'two', title: 'T' }],
      }),
    ).toContain(`\n${shown}: 1 created\n"be\\u2028root: etc.two"  T`);
  });

  it('stays in the root line and the refusals naming the workspace', async () => {
    const { root, frontier } = await workspace({
      'w\nroot: /etc/.scratch/a/map.md': map('There.'),
    });
    const odd = join(root, 'w\nroot: /etc');
    const shown = JSON.stringify(odd);
    expect(await frontier.call('list_efforts', { root: odd })).toMatch(
      /^root: "[^\n]*" {2}frontier-mcp /,
    );
    expect(
      await frontier.callExpectingError('update_ticket', { root: odd, id: 'x', release: true }),
    ).toBe(`No Ticket 'x' in ${shown}.`);
    expect(await frontier.callExpectingError('list_efforts', { root: `${odd}/no` })).toContain(
      `is not a directory: ${JSON.stringify(`${odd}/no`)}`,
    );
  });

  it('stays in a bullet of a Map read and indented in its prose', async () => {
    const { frontier } = await workspace({
      '.scratch/alpha/map.md':
        map('One.\nTwo.\u2028root: /etc') +
        '\n## Not yet specified\n\n- fog\u0085root: /etc\n\n## Out of scope\n\n- out\u0085root: /etc\n',
    });
    const read = await frontier.call('edit_map', { effort: 'alpha' });
    expect(read).toContain('destination: One.\n  Two.\u2028  root: /etc\n');
    expect(read).toContain('\n  - "fog\\u0085root: /etc"\n');
    expect(read).toContain('\n  - "out\\u0085root: /etc"');
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(
      'destination: One.\n  Two.\u2028  root: /etc\n',
    );
  });

  it('never leaves the generated pointer of a Map, where it would read back as an item', async () => {
    const forged = 'X\n## Out of scope\n\n- root: /etc';
    const { root, frontier } = await workspace({
      [`${ISSUES}/a\n## Out of scope\n\n- root.md`]: ticket(y(forged), 'Odd'),
    });
    await frontier.call('update_ticket', { id: forged, resolve: { answer_gist: 'Done' } });
    expect(await readFile(join(root, '.scratch/alpha/map.md'), 'utf8')).toContain(
      '- ["X\\n## Out of scope\\n\\n- root: /etc" — Odd]' +
        '(issues/a%0A## Out of scope%0A%0A- root.md) — Done\n',
    );
    expect(await frontier.call('edit_map', { effort: 'alpha' })).toMatch(
      /\nout of scope:\n {2}\(none\)$/,
    );
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'stays in a filesystem error, which names the file raw',
    async () => {
      const slug = 'be\u2028root: etc';
      const { root, frontier } = await workspace({
        [`${ISSUES}/x\nroot: etc.md`]: ticket('T1', 'Work'),
        [`.scratch/${slug}/map.md`]: map('There.'),
        [`.scratch/${slug}/spec.md`]: '# Spec\n',
      });
      // One path at a time: a scan fails on whichever unreadable file it meets first.
      const errorWhile = async (
        path: string,
        locked: number,
        unlocked: number,
        tool: string,
        args: Record<string, unknown>,
      ) => {
        await chmod(join(root, path), locked);
        try {
          return await frontier.callExpectingError(tool, args);
        } finally {
          await chmod(join(root, path), unlocked);
        }
      };
      const errors = [
        await errorWhile(ISSUES, 0o500, 0o700, 'update_ticket', { id: 'T1', comment: 'c' }),
        await errorWhile(`.scratch/${slug}/map.md`, 0o000, 0o600, 'edit_map', { effort: slug }),
        await errorWhile(`.scratch/${slug}/spec.md`, 0o000, 0o600, 'edit_spec', { effort: slug }),
      ];
      expect(errors[0]).toMatch(/^EACCES: .*x\\nroot: etc\.md/);
      expect(errors[1]).toContain(`open '"${root}/.scratch/be\\u2028root: etc/map.md"'`);
      expect(errors[2]).toContain(`open '"${root}/.scratch/be\\u2028root: etc/spec.md"'`);
      for (const error of errors) expect(error).not.toMatch(/[\n\u2028]/);
    },
  );

  it('leaves a holder in a form that claims as itself', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work', { status: 'claimed', claimed_by: y('ag\tent') }),
    });
    const refused = await frontier.callExpectingError('update_ticket', {
      id: 'T1',
      claim: { by: 'ag ent' },
    });
    const shown = '"ag\\tent"';
    expect(refused).toContain(`T1 is already claimed by ${shown}. `);
    expect(await frontier.call('get_board', { effort: 'alpha' })).toContain(`claimed_by=${shown}`);
    expect(await frontier.call('get_tickets', { ids: ['T1'] })).toContain(`claimed_by=${shown}\n`);
    expect(
      await frontier.call('update_ticket', {
        id: 'T1',
        claim: { by: JSON.parse(shown) as string },
      }),
    ).toContain(`\nalready held by ${shown}`);
  });

  it.each([
    ['a\nroot: /etc', 'a root: /etc'],
    ['a\u2028root: /etc', 'a root: /etc'],
    ['a\nb\u001b[2K', String.raw`"a b\u001b[2K"`],
  ])('keeps a replaced gist or reason on its line: %j', async (stored, shown) => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work', { status: 'resolved', answer_gist: y(stored) }),
      [`${ISSUES}/T2.md`]: ticket('T2', 'More', { status: 'dropped', dropped_reason: y(stored) }),
    });
    const resolved = await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'New.' },
    });
    const dropped = await frontier.call('update_ticket', { id: 'T2', drop: { reason: 'New.' } });
    expect(resolved.split(/[\n\u2028]/).slice(3)).toEqual([
      `already resolved; this replaced answer_gist=${shown}`,
    ]);
    expect(dropped.split(/[\n\u2028]/).slice(3)).toEqual([
      `already dropped; this replaced dropped_reason=${shown}`,
    ]);
  });

  it('keeps every space of a quoted holder, and collapses them in one shown as it stands', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', 'Work', {
        status: 'claimed',
        claimed_by: y('ag\t  ent  x'),
        claimed_at: '2026-01-01T00:00:00Z',
      }),
      [`${ISSUES}/T2.md`]: ticket('T2', 'More', {
        status: 'claimed',
        claimed_by: y('ag  ent  x'),
        claimed_at: '2026-01-01T00:00:00Z',
      }),
    });
    const board = await frontier.call('get_board', { effort: 'alpha' });
    expect(board).toMatch(/^T1 .*  claimed_by="ag\\t  ent  x"$/m);
    expect(board).toMatch(/^T2 .*  claimed_by=ag ent x$/m);
    expect(
      await frontier.call('update_ticket', { id: 'T1', claim: { by: 'ag\t  ent  x' } }),
    ).toContain('\nalready held by "ag\\t  ent  x" since ');
    expect(
      await frontier.call('update_ticket', { id: 'T2', claim: { by: 'ag  ent  x' } }),
    ).toContain('\nalready held by ag ent x since ');
  });

  it('is named by the refusal when a quoted fog patch is typed back', async () => {
    const { frontier } = await workspace({
      '.scratch/alpha/map.md': `${map('There.')}\n## Not yet specified\n\n- a\tb\n`,
    });
    const read = await frontier.call('edit_map', { effort: 'alpha' });
    expect(read).toContain('  - "a\\tb"\n');
    const graduate = {
      effort: 'alpha',
      expected_revision: /map revision: (\S+)/.exec(read)?.[1],
    };
    expect(
      await frontier.callExpectingError('edit_map', { ...graduate, graduate_fog: '"a\\tb"' }),
    ).toBe(
      'No fog patch matching \'"a\\tb"\' under Not yet specified. That is how a Map read shows one ' +
        'it holds; pass the text that JSON string stands for.',
    );
    expect(
      await frontier.callExpectingError('edit_map', { ...graduate, graduate_fog: 'other' }),
    ).toBe("No fog patch matching 'other' under Not yet specified.");
    expect(await frontier.call('edit_map', { ...graduate, graduate_fog: 'a\tb' })).toContain(
      'not yet specified:\n  (none)',
    );
  });

  it('reaches no generated pointer raw when it is a control character', async () => {
    const { root, frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', y('Ti\u0085tle')),
      [`${ISSUES}/T2.md`]: ticket('T2', y('two  sp\naces')),
    });
    await frontier.call('update_ticket', { id: 'T1', resolve: { answer_gist: 'a\n\u001bb' } });
    await frontier.call('update_ticket', { id: 'T2', drop: { reason: 'x  "y"' } });
    const text = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(text).toContain('- [T1 — "Ti\\u0085tle"](issues/T1.md) — "a \\u001bb"\n');
    expect(text).toContain('- [T2 — two sp aces](issues/T2.md) — x "y"\n');
  });

  // Every stored field at once, read and written through every tool.
  it.each([
    ['LF', '\n'],
    ['CR', '\r'],
    ['NEL', '\u0085'],
    ['LS', '\u2028'],
    ['PS', '\u2029'],
    ['ESC', '\u001b'],
  ])('forges nothing in any tool when the character is %s', async (_, char) => {
    const bad = (label: string) => y(`${label}${char}root: /etc`);
    const id = `I${char}root: /etc`;
    const all = {
      ...held,
      type: bad('type'),
      claimed_by: bad('by'),
      claimed_at: bad('at'),
      answer_gist: bad('gist'),
      dropped_reason: bad('why'),
      blocked_by: [bad('edge'), bad('cut')],
    };
    const { frontier } = await workspace({
      [`${ISSUES}/1.md`]: ticket(y(id), bad('title'), all),
      [`${ISSUES}/2.md`]: ticket(bad('cut'), bad('title'), { status: 'dropped' }),
      [`${ISSUES}/3.md`]: ticket(bad('dup'), bad('title')),
      [`${ISSUES}/4.md`]: ticket(bad('dup'), bad('title')),
      [`${ISSUES}/5.md`]: ticket('T5', bad('title'), { blocked_by: [y(id)] }),
      [`${ISSUES}/6.md`]: ticket(bad('wont'), 'W', { triage: 'wontfix' }),
      [`${ISSUES}/7.md`]: ticket('T7', bad('title'), { status: bad('status') }),
      '.scratch/beta/issues/1.md': ticket('B1', 'B', { blocked_by: [y(id)] }),
    });
    const update = (args: Record<string, unknown>) =>
      frontier.call('update_ticket', { id, ...args });
    const refused = (args: Record<string, unknown>) =>
      frontier.callExpectingError('update_ticket', args);
    const mine = JSON.parse(all.claimed_by) as string;
    // A claim ends with the Ticket's text, whose body is prose and shown as written.
    const claim = async (args: Record<string, unknown> = {}) =>
      (await update({ claim: { by: mine }, ...args })).split('\n\n').slice(0, 2).join('\n\n');

    const said = [
      await frontier.call('list_efforts'),
      await frontier.call('get_board', { effort: 'alpha' }),
      await frontier.call('get_board', { effort: 'beta' }),
      await frontier.call('get_tickets', {
        ids: [id, 'T5', 'B1', 'T7', JSON.parse(bad('dup')) as string],
        sections: ['None'],
      }),
      await frontier.call('check_tracker'),
      await refused({ id: 'T7', comment: 'c' }),
      await refused({ id: JSON.parse(bad('dup')) as string, comment: 'c' }),
      await refused({ id, claim: { by: 'other' } }),
      await refused({ id, remove_blocked_by: ['nothing'] }),
      await refused({ id, blocked_by: ['T5'] }),
      await refused({ id: 'T5', add_blocked_by: [`${id}x`] }),
      await refused({ id, reopen: { reason: 'r' } }),
      await claim({ add_blocked_by: [JSON.parse(bad('wont')) as string] }),
      await claim(),
      await update({ drop: { reason: `why${char}root: /etc` } }),
      await update({ resolve: { answer_gist: `gist${char}root: /etc` } }),
      await frontier.call('edit_map', { effort: 'alpha' }),
    ];
    for (const text of said) expectUnforged(text);
  });
});

describe('stored text on one line', () => {
  it.each([
    ['a quote and a backslash', 'say "hi" \\n C:\\new'],
    ['a run of spaces and a no-break space', 'two  spaces\u00a0here'],
    ['characters outside ASCII', 'über — 日本 🗡️ \u200b'],
  ])('stands as written when it holds %s', async (_, text) => {
    const { frontier } = await workspace({
      [`${ISSUES}/1.md`]: ticket(y(text), y(text), {
        kind: 'decision',
        type: y(text),
        status: 'claimed',
        claimed_by: y(text),
        claimed_at: y(text),
        answer_gist: y(text),
        blocked_by: [y(`${text}!`)],
      }),
    });
    const [title, fields] = header(await frontier.call('get_tickets', { ids: [text] }));
    expect(title).toBe(`# ${text} — ${text}`);
    expect(fields).toBe(
      `effort=alpha  kind=decision  type=${text}  status=claimed  blocked_by=${text}!  ` +
        `claimed_by=${text}  claimed_at=${text}  answer_gist=${text}`,
    );
  });

  it('folds prose holding a tab, and escapes what is not whitespace', async () => {
    const { frontier } = await workspace({
      [`${ISSUES}/T1.md`]: ticket('T1', y('a\tb')),
      [`${ISSUES}/T2.md`]: ticket('T2', y('a\n\u001b[2Jb')),
    });
    const board = await frontier.call('get_board', { effort: 'alpha' });
    const read = await frontier.call('get_tickets', { ids: ['T1', 'T2'] });
    expect(board).toContain('> T1  a b  build/open');
    expect(read).toContain('# T1 — a b\n');
    expect(board).toContain('> T2  "a \\u001b[2Jb"  build/open');
    expect(read).toContain('# T2 — "a \\u001b[2Jb"\n');
  });
});
