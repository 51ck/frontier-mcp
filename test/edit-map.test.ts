import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';
import { map, ticket } from './support/fixtures.ts';

afterEach(cleanupFixtures);

/** Same marker the driver writes — duplicated here so tests never import storage. */
const GENERATED_OPEN =
  '<!-- GENERATED: overwritten on every mutation through the server. Do not hand-edit. -->';

function revisionOf(text: string, kind: 'map' | 'spec'): string {
  const match = text.match(new RegExp(`${kind} revision: (.+)`));
  if (match?.[1] === undefined) throw new Error(`no ${kind} revision in:\n${text}`);
  return match[1]!.trim();
}

/** A Map with GENERATED fences already in place; hand-ruled Out of scope sits outside them. */
function fullMap(): string {
  return `---
header: map
---

# Map

## Destination

Ship the header docs.

## Notes

Consult ADR 0002. Keep sections typed.

## Decisions so far

Hand note kept outside the cache.

${GENERATED_OPEN}
- [old](issues/old.md) — ignore me
<!-- /GENERATED -->

## Not yet specified

- How Spec put preserves frontmatter style
- Whether fog graduates leave orphan bullets

## Out of scope

- Rewriting CONTEXT.md through this tool

${GENERATED_OPEN}
<!-- /GENERATED -->
`;
}

/** A generated block as the driver writes it. */
const block = (...lines: string[]) => [GENERATED_OPEN, ...lines, '<!-- /GENERATED -->'].join('\n');
/** A stored value as a hand would write it: a double-quoted YAML scalar. */
const y = (value: string) => JSON.stringify(value);

/** An Effort with {@link fullMap}, where each `refresh` rewrites the generated blocks by dropping T3. */
async function mapWorkspace(tree: Record<string, string>) {
  const root = await makeFixtureTree({
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.scratch/alpha/map.md': fullMap(),
    ...tree,
  });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  return {
    frontier,
    onDisk: (file: string) => readFile(join(root, '.scratch/alpha', file), 'utf8'),
    refresh: () => frontier.call('update_ticket', { id: 'T3', drop: { reason: 'beyond it' } }),
  };
}

/** Foreign shape: Decisions / Out of scope exist but have no GENERATED fences. */
function unfencedMap(): string {
  return `---
header: map
---

# Map

## Destination

Ship the header docs.

## Notes

Consult ADR 0002. Keep sections typed.

## Decisions so far

<!-- hand-typed stale content the server must clean up -->
- [old](issues/old.md) — ignore me

## Not yet specified

- How Spec put preserves frontmatter style

## Out of scope

- Rewriting CONTEXT.md through this tool
`;
}

describe('edit_map', () => {
  it('create with no section fields reads an existing Map without a revision', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const before = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');

    const text = await frontier.call('edit_map', { effort: 'alpha', create: true });

    expect(text).toContain('destination: Ship the header docs.');
    expect(text).toContain('notes: Consult ADR 0002. Keep sections typed.');
    expect(text).toMatch(/map revision:/);
    expect(await readFile(join(root, '.scratch/alpha/map.md'), 'utf8')).toBe(before);
  });

  it('create with no section fields still starts a missing Effort and Map', async () => {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('edit_map', { effort: 'fresh', create: true });

    expect(text).toContain('effort: fresh');
    expect(text).toMatch(/map revision:/);
    expect(await readFile(join(root, '.scratch/fresh/map.md'), 'utf8')).toContain('header: map');
  });

  it('create with section fields on an existing Map still requires expected_revision', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const error = await frontier.callExpectingError('edit_map', {
      effort: 'alpha',
      create: true,
      notes: 'Must not skip the revision check.',
    });
    expect(error).toMatch(/changed on disk|Nothing was written/i);
  });

  it('reads Destination and Notes without returning the whole Map body', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('edit_map', { effort: 'alpha' });

    expect(text).toContain('destination: Ship the header docs.');
    expect(text).toContain('notes: Consult ADR 0002. Keep sections typed.');
    // Typed lists are fine; Decisions-so-far content from the file is not.
    expect(text).not.toContain('ignore me');
    expect(text).not.toContain('## Decisions');
    expect(text).toContain('How Spec put preserves frontmatter style');
    expect(text).toContain('Rewriting CONTEXT.md through this tool');
  });

  it('leaves both generated blocks out of a read', async () => {
    const pointer = '- [T9 — Dropped](issues/09-T9-dropped.md) — Not this one';
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap().replace(
        `${GENERATED_OPEN}\n<!-- /GENERATED -->\n`,
        `${GENERATED_OPEN}\n${pointer}\n<!-- /GENERATED -->\n`,
      ),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const text = await frontier.call('edit_map', { effort: 'alpha' });

    expect(text).not.toContain('ignore me');
    expect(text).not.toContain('Not this one');
    expect(text).not.toContain('GENERATED');
    expect(text.endsWith('out of scope:\n  - Rewriting CONTEXT.md through this tool')).toBe(true);
  });

  it('sets Destination without rewriting Notes', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      destination: 'Reach a typed Map edit surface.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('## Destination\n\nReach a typed Map edit surface.\n');
    expect(onDisk).toContain('## Notes\n\nConsult ADR 0002. Keep sections typed.\n');
  });

  it('adds and graduates a fog patch, leaving it in only one place', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    let rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      add_fog: 'Whether Markers wrap multi-line gists',
      expected_revision: rev,
    });

    let onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('- Whether Markers wrap multi-line gists');

    rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');
    const text = await frontier.call('edit_map', {
      effort: 'alpha',
      graduate_fog: 'Whether Markers wrap multi-line gists',
      expected_revision: rev,
    });

    expect(text).not.toContain('Whether Markers wrap multi-line gists');
    onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).not.toContain('Whether Markers wrap multi-line gists');
    expect(onDisk).toContain('How Spec put preserves frontmatter style');
  });

  it('rules something out of scope without writing Decisions-so-far', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      rule_out: 'A ninth tool',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('- A ninth tool');
    expect(onDisk).toContain(GENERATED_OPEN);
    // Decisions stays derived — the rule_out never lands there.
    const decisions = onDisk.slice(
      onDisk.indexOf('## Decisions so far'),
      onDisk.indexOf('## Not yet specified'),
    );
    expect(decisions).not.toContain('A ninth tool');
  });

  it('writes Decisions-so-far from resolved Tickets between overwrite markers', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'resolved',
        answer_gist: 'Landed the read path',
      }),
      '.scratch/alpha/issues/02-T2-second.md': ticket('T2', 'Second', { status: 'open' }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Still consulting ADR 0002.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain(GENERATED_OPEN);
    expect(onDisk).toContain('- [T1 — First](issues/01-T1-first.md) — Landed the read path');
    expect(onDisk).not.toContain('T2 — Second');
    // Stale pointer inside the prior GENERATED block is gone; hand note outside stays.
    expect(onDisk).toContain('Hand note kept outside the cache.');
    expect(onDisk).not.toContain('ignore me');
  });

  it('normalizes unfenced Decisions into a GENERATED block on write', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': unfencedMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'resolved',
        answer_gist: 'Landed the read path',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Normalize unfenced Decisions.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    const decisions = onDisk.slice(
      onDisk.indexOf('## Decisions so far'),
      onDisk.indexOf('## Not yet specified'),
    );
    const outOfScope = onDisk.slice(onDisk.indexOf('## Out of scope'));

    // Unfenced stale Decisions must not remain on disk lying to humans.
    expect(decisions).toContain(GENERATED_OPEN);
    expect(decisions).toContain('- [T1 — First](issues/01-T1-first.md) — Landed the read path');
    expect(decisions).not.toContain('ignore me');
    expect(decisions).not.toContain('hand-typed stale content');

    // Out of scope without fences keeps hand-ruled bullets outside a new GENERATED block.
    expect(outOfScope).toContain('- Rewriting CONTEXT.md through this tool');
    expect(outOfScope).toContain(GENERATED_OPEN);
  });

  it('renders dropped Tickets into Out of scope, never Decisions-so-far', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'dropped',
        dropped_reason: 'Beyond the destination',
      }),
      '.scratch/alpha/issues/02-T2-second.md': ticket('T2', 'Second', {
        status: 'resolved',
        answer_gist: 'Chose the seam',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Refresh derived blocks.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    const decisions = onDisk.slice(
      onDisk.indexOf('## Decisions so far'),
      onDisk.indexOf('## Not yet specified'),
    );
    const outOfScope = onDisk.slice(onDisk.indexOf('## Out of scope'));

    expect(decisions).toContain('- [T2 — Second](issues/02-T2-second.md) — Chose the seam');
    expect(decisions).not.toContain('T1 — First');
    expect(outOfScope).toContain('- [T1 — First](issues/01-T1-first.md) — Beyond the destination');
    expect(outOfScope).toContain('- Rewriting CONTEXT.md through this tool');
  });

  it('writes a multi-line reason or gist as one pointer line, which a read never shows', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First'),
      '.scratch/alpha/issues/02-T2-second.md': ticket('T2', 'Second'),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    await frontier.call('update_ticket', {
      id: 'T1',
      drop: { reason: 'first line\n## Later\r\nsecond third' },
    });
    await frontier.call('update_ticket', {
      id: 'T2',
      resolve: { answer_gist: 'ok\n## X\n- [T7 — fake](issues/x.md)' },
    });

    const read = await frontier.call('edit_map', { effort: 'alpha' });
    expect(read).not.toMatch(/T1|T2|T7|Later|second|fake/);
    expect(read.endsWith('out of scope:\n  - Rewriting CONTEXT.md through this tool')).toBe(true);

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk.match(/^## .*$/gm)).toEqual([
      '## Destination',
      '## Notes',
      '## Decisions so far',
      '## Not yet specified',
      '## Out of scope',
    ]);
    expect(onDisk.match(/<!--[ \t]*GENERATED/g)).toHaveLength(2);
    expect(onDisk.match(/<!--[ \t]*\/GENERATED/g)).toHaveLength(2);
    expect(onDisk).toContain(
      `${GENERATED_OPEN}\n- [T2 — Second](issues/02-T2-second.md) — ok ## X - [T7 — fake](issues/x.md)\n<!-- /GENERATED -->`,
    );
    expect(onDisk).toContain(
      `${GENERATED_OPEN}\n- [T1 — First](issues/01-T1-first.md) — first line ## Later second third\n<!-- /GENERATED -->`,
    );
  });

  describe('a GENERATED marker in the text of a pointer line', () => {
    const CLOSE = '<!-- /GENERATED -->';
    const HAND_RULED = 'out of scope:\n  - Rewriting CONTEXT.md through this tool';

    it('never ends the block, however often the Map is refreshed, and reads as it was given', async () => {
      const { frontier, onDisk, refresh } = await mapWorkspace({
        '.scratch/alpha/issues/1-t.md': ticket('T1', 'First'),
        '.scratch/alpha/issues/2-t.md': ticket('T2', 'Second'),
        '.scratch/alpha/issues/3-t.md': ticket('T3', 'Third'),
        '.scratch/alpha/issues/4-t.md': ticket('T4', 'Fourth'),
      });
      const gist = `kept ${CLOSE} tail ## X`;
      const reason = `Document the closer \`${CLOSE}\``;

      await frontier.call('update_ticket', { id: 'T1', resolve: { answer_gist: gist } });
      await frontier.call('update_ticket', { id: 'T2', resolve: { answer_gist: 'second' } });
      await frontier.call('update_ticket', { id: 'T4', drop: { reason } });
      await refresh();

      const written = await onDisk('map.md');
      expect(written).toBe(
        fullMap()
          .replace(
            block('- [old](issues/old.md) — ignore me'),
            block(
              `- [T1 — First](issues/1-t.md) — ${gist}`,
              '- [T2 — Second](issues/2-t.md) — second',
            ),
          )
          .replace(
            block(),
            block(
              '- [T3 — Third](issues/3-t.md) — beyond it',
              `- [T4 — Fourth](issues/4-t.md) — ${reason}`,
            ),
          ),
      );
      await refresh();
      await refresh();
      expect(await onDisk('map.md')).toBe(written);
      expect((await frontier.call('edit_map', { effort: 'alpha' })).endsWith(HAND_RULED)).toBe(
        true,
      );
    });

    const forms = [
      ['a closer', CLOSE],
      ['a closer in a code span', `\`${CLOSE}\``],
      ['a closer with text on both sides', `a ${CLOSE} b`],
      ['a tight lowercase closer', '<!--/generated-->'],
      ['an opener', '<!-- GENERATED: x -->'],
      ['a closer and an opener', `${CLOSE} and <!-- GENERATED --> b`],
      ['a closer inside an unfinished opener', `<!-- GENERATED ${CLOSE}`],
    ] as const;
    const everywhere = forms.flatMap(([form, value]) =>
      (['name', 'title', 'text'] as const).map(place => ({ form, place, value, shown: value })),
    );
    // Folding makes a closer of these two, and a name is never folded.
    const folded = ['<!--\n/GENERATED\n-->', '<!--\u00a0/GENERATED -->'].flatMap(value =>
      (['title', 'text'] as const).map(place => ({
        form: `a closer made by folding ${y(value)}`,
        place,
        value,
        shown: CLOSE,
      })),
    );

    it.each([...everywhere, ...folded])(
      'is harmless in both blocks: $form in the $place',
      async ({ place, value, shown }) => {
        const stored = (name: string, where: string, prose: string) =>
          ticket(
            place === 'name' ? y(`${name} ${value}`) : name,
            place === 'title' ? y(value) : 'Titled',
            { status: where, [prose]: place === 'text' ? y(value) : 'said' },
          );
        const line = (name: string, file: string) =>
          `- [${place === 'name' ? `${name} ${shown}` : name} — ` +
          `${place === 'title' ? shown : 'Titled'}](issues/${file}) — ` +
          (place === 'text' ? shown : 'said');
        const { frontier, onDisk, refresh } = await mapWorkspace({
          '.scratch/alpha/issues/1-t.md': stored('T1', 'resolved', 'answer_gist'),
          '.scratch/alpha/issues/2-t.md': stored('T2', 'dropped', 'dropped_reason'),
          '.scratch/alpha/issues/3-t.md': ticket('T3', 'Third'),
        });

        await refresh();
        const written = await onDisk('map.md');
        expect(written).toContain(`\n${block(line('T1', '1-t.md'))}\n\n## Not yet specified`);
        expect(
          written.endsWith(
            `\n${block(line('T2', '2-t.md'), '- [T3 — Third](issues/3-t.md) — beyond it')}\n`,
          ),
        ).toBe(true);
        await refresh();
        expect(await onDisk('map.md')).toBe(written);

        const read = await frontier.call('edit_map', { effort: 'alpha' });
        expect(read.endsWith(HAND_RULED)).toBe(true);
        await frontier.call('edit_map', {
          effort: 'alpha',
          rule_out: 'A ninth tool',
          expected_revision: revisionOf(read, 'map'),
        });
        expect((await onDisk('map.md')).split('- [T2')).toHaveLength(2);
        expect(
          (await frontier.call('edit_map', { effort: 'alpha' })).endsWith(
            `${HAND_RULED}\n  - A ninth tool`,
          ),
        ).toBe(true);
      },
    );

    /** T1's text holds the closer, and T3 is dropped by each refresh. */
    const text = `a ${CLOSE} b`;
    const one = `- [T1 — First](issues/1-t.md) — ${text}`;
    const three = '- [T3 — Third](issues/3-t.md) — beyond it';
    const outOfScope = (section: string) =>
      `# Map\n\n## Decisions so far\n\n${block()}\n\n## Out of scope\n\n${section}`;
    const scoped = (section: string, reason = text) =>
      mapWorkspace({
        '.scratch/alpha/map.md': outOfScope(section),
        '.scratch/alpha/issues/1-t.md': ticket('T1', 'First', {
          status: 'dropped',
          dropped_reason: y(reason),
        }),
        '.scratch/alpha/issues/3-t.md': ticket('T3', 'Third'),
      });

    /** As 4.2.0 left it: each refresh stranded what followed the first closer. */
    const damaged = (...lines: string[]) =>
      [GENERATED_OPEN, one, three, `${CLOSE} b`, three, ...lines, `${CLOSE} b`, CLOSE].join('\n');

    it('heals a Map an older version damaged, and keeps the hand-ruled items around the block', async () => {
      const { frontier, onDisk, refresh } = await scoped(
        `- above\n\n${damaged(`${CLOSE} b`, three)}\n- [T9 — Hand](issues/9.md) — below\n`,
      );
      const read = 'out of scope:\n  - above\n  - [T9 — Hand](issues/9.md) — below';
      expect((await frontier.call('edit_map', { effort: 'alpha' })).endsWith(read)).toBe(true);

      await refresh();
      const healed = outOfScope(
        `- above\n\n${block(one, three)}\n- [T9 — Hand](issues/9.md) — below\n`,
      );
      expect(await onDisk('map.md')).toBe(healed);
      await refresh();
      expect(await onDisk('map.md')).toBe(healed);
    });

    it('heals Decisions so far, keeping the note beside the block', async () => {
      const said = one.replace('issues/1-t.md', 'issues/2-t.md').replace('T1', 'T2');
      const [before, after] = [
        '# Map\n\n## Decisions so far\n\nA note.\n\n',
        '\n\n## Out of scope\n\n',
      ];
      const stranded = [GENERATED_OPEN, said, `${CLOSE} b`, `${CLOSE} b`, CLOSE].join('\n');
      const { onDisk, refresh } = await mapWorkspace({
        '.scratch/alpha/map.md': `${before}${stranded}${after}${block()}\n`,
        '.scratch/alpha/issues/2-t.md': ticket('T2', 'First', {
          status: 'resolved',
          answer_gist: y(text),
        }),
        '.scratch/alpha/issues/3-t.md': ticket('T3', 'Third'),
      });
      await refresh();
      expect(await onDisk('map.md')).toBe(`${before}${block(said)}${after}${block(three)}\n`);
    });

    it.each([
      ['between stranded lines', `${damaged('- mine')}\n`, ['- mine']],
      [
        'as a pointer among stranded lines',
        `${damaged('- [T9 — Mine](issues/9.md) — no')}\n`,
        ['- [T9 — Mine](issues/9.md) — no'],
      ],
      ['behind a closer among them', `${damaged(`${CLOSE} mine`)}\n`, [`${CLOSE} mine`]],
      [
        'between a block on one line and another',
        `${GENERATED_OPEN}\n${one}\n\n- mine\n\n${block(three)}\n`,
        ['- mine'],
      ],
      ['below a block that ends mid-line', `${GENERATED_OPEN}\n${one}\n- mine\n`, ['- mine']],
      [
        'on the line of the closer',
        `${GENERATED_OPEN}\n${three}\n${CLOSE} mine\n- mine too\n`,
        [' mine', '- mine too'],
      ],
    ])('never costs a line somebody wrote %s, and settles', async (_, section, mine) => {
      const { onDisk, refresh } = await scoped(section);
      await refresh();
      const written = await onDisk('map.md');
      expect(written).toContain(`\n${block(one, three)}\n`);
      expect(written.split('\n')).toEqual(expect.arrayContaining(mine));
      await refresh();
      await refresh();
      expect(await onDisk('map.md')).toBe(written);
    });

    it('stops the growth where an older version wrote a changed text, and leaves its old lines', async () => {
      const changed = `now ${CLOSE} c`;
      const { onDisk, refresh } = await scoped(`${damaged().replace(text, changed)}\n`, changed);
      const left = [' c', three, `${CLOSE} b`, three, `${CLOSE} b`, CLOSE].join('\n');
      await refresh();
      const written = await onDisk('map.md');
      expect(written).toBe(outOfScope(`${block(one.replace(text, changed), three)}\n${left}\n`));
      await refresh();
      expect(await onDisk('map.md')).toBe(written);
    });

    it.each([
      ['on one line', `${GENERATED_OPEN} x ${CLOSE}\n- mine\n`, '\n- mine\n'],
      ['on one line with text behind', `${GENERATED_OPEN} x ${CLOSE} mine\n`, ' mine\n'],
      ['with an indented closer', `${GENERATED_OPEN}\n- x\n  ${CLOSE}\n- mine\n`, '\n- mine\n'],
      ['in CRLF', `${GENERATED_OPEN}\r\n- x\r\n${CLOSE}\r\n- mine\r\n`, '\r\n- mine\r\n'],
      ['with spaces behind the closer', `${GENERATED_OPEN}\n${CLOSE}  \n- mine\n`, '  \n- mine\n'],
      ['with text behind the closer', `${GENERATED_OPEN}\n${CLOSE} mine\n`, ' mine\n'],
    ])('is all that changes how a block is found: %s', async (_, section, after) => {
      const { onDisk, refresh } = await scoped(section, 'plain');
      await refresh();
      expect(await onDisk('map.md')).toBe(
        outOfScope(`${block(one.replace(text, 'plain'), three)}${after}`),
      );
    });
  });

  it('leaves every generated block out of a read, and an unclosed one to the end of its section', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': [
        '# Map',
        '',
        '## Not yet specified',
        '',
        '- Kept fog',
        '',
        GENERATED_OPEN,
        '- [T8 — Unclosed](issues/t8.md) — leaked',
        '',
        '## Out of scope',
        '',
        '- Kept rule',
        '',
        GENERATED_OPEN,
        '- [T1 — First](issues/t1.md) — one',
        '<!-- /GENERATED -->',
        '',
        '- Kept between',
        '',
        GENERATED_OPEN,
        '- [T2 — Second](issues/t2.md) — two',
        '<!-- /GENERATED -->',
        '',
      ].join('\n'),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const read = await frontier.call('edit_map', { effort: 'alpha' });

    expect(read).not.toMatch(/T1|T2|T8/);
    expect(read).toContain('not yet specified:\n  - Kept fog\n\nout of scope:');
    expect(read.endsWith('out of scope:\n  - Kept rule\n  - Kept between')).toBe(true);
  });

  it('renders a gist containing $ replacement patterns verbatim', async () => {
    // A gist is Ticket prose, and prose about this codebase quotes regexes. Fed
    // to `String.replace` as a replacement *string*, `` $` `` means the text
    // before the match and `$&` the match itself — so the rendered line came out
    // as some other part of the Map.
    const gist = "Matching `^T[0-9a-z]+$`, and $& and $' and $1 survive too";
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'resolved',
        answer_gist: gist,
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Refresh derived blocks.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    const decisions = onDisk.slice(
      onDisk.indexOf('## Decisions so far'),
      onDisk.indexOf('## Not yet specified'),
    );

    // One line, not three: the corruption spliced newlines in mid-gist.
    expect(decisions).toContain(`- [T1 — First](issues/01-T1-first.md) — ${gist}`);
  });

  it('omits the gist em dash when a resolved Ticket has no answer_gist', async () => {
    // T6: "gist plus link". Empty gist → link-only line, no trailing " —", no invented prose.
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', { status: 'resolved' }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Refresh.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('- [T1 — First](issues/01-T1-first.md)');
    expect(onDisk).not.toMatch(/\[T1 — First\]\([^)]+\) —\s*$/m);
  });

  it('does not invent Decisions or Out-of-scope headings on an unrelated edit', async () => {
    const slim = `---
header: map
---

# Map

## Destination

Ship slim.

## Notes

Keep slim.
`;
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': slim,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Still slim.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).not.toContain('## Decisions so far');
    expect(onDisk).not.toContain('## Out of scope');
    expect(onDisk).toContain('## Notes\n\nStill slim.\n');
  });

  it('refuses a Map edit when expected_revision is stale', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'First writer wins.',
      expected_revision: rev,
    });

    const error = await frontier.callExpectingError('edit_map', {
      effort: 'alpha',
      notes: 'Stale writer loses.',
      expected_revision: rev,
    });
    expect(error).toMatch(/changed on disk|Nothing was written/i);
  });

  it('refreshes derived blocks when a Ticket is resolved or dropped', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Resolved through update_ticket' },
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain(
      '- [T1 — First](issues/01-T1-first.md) — Resolved through update_ticket',
    );
  });

  it('retries Map derived refresh when a concurrent edit_map holds the Map', async () => {
    // Two Frontier instances → two write queues → real filesystem guard races,
    // still entered only through the MCP harness (no guard-path or storage imports).
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
    });
    const editor = await connectFrontier({ cwd: root, env: {} });
    const resolver = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await editor.call('edit_map', { effort: 'alpha' }), 'map');

    const results = await Promise.allSettled([
      editor.call('edit_map', {
        effort: 'alpha',
        notes: 'Concurrent Map edit.',
        expected_revision: rev,
      }),
      resolver.call('update_ticket', {
        id: 'T1',
        resolve: { answer_gist: 'Won the refresh race' },
      }),
    ]);

    const resolveOutcome = results[1];
    expect(resolveOutcome.status).toBe('fulfilled');

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('- [T1 — First](issues/01-T1-first.md) — Won the refresh race');
  });

  it('invents Decisions / Out-of-scope GENERATED headings on resolve when absent', async () => {
    const slim = `---
header: map
---

# Map

## Destination

Ship slim.

## Notes

Keep slim.
`;
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': slim,
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Invented the Decisions block' },
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('## Decisions so far');
    expect(onDisk).toContain(GENERATED_OPEN);
    expect(onDisk).toContain(
      '- [T1 — First](issues/01-T1-first.md) — Invented the Decisions block',
    );
    expect(onDisk).toContain('## Destination\n\nShip slim.\n');
    expect(onDisk).toContain('## Notes\n\nKeep slim.\n');
  });

  it('resolve succeeds with a warning when Map derived refresh fails', async () => {
    // A directory at map.md lets the Ticket write land, then makes the Map
    // refresh fail on read — chmod on the file cannot, because rename over a
    // read-only target still succeeds when the directory is writable.
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
      '.scratch/alpha/issues/02-T2-second.md': ticket('T2', 'Second', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
    });
    const mapPath = join(root, '.scratch/alpha/map.md');
    await rm(mapPath);
    await mkdir(mapPath);
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const result = await frontier.call('update_ticket', {
      id: 'T1',
      resolve: { answer_gist: 'Ticket landed; Map refresh could not' },
    });

    expect(result).toMatch(/status=resolved/);
    expect(result).toMatch(/warnings:/i);
    expect(result).toMatch(/Decisions-so-far|Out-of-scope|stale/i);

    const ticketOnDisk = await readFile(join(root, '.scratch/alpha/issues/01-T1-first.md'), 'utf8');
    expect(ticketOnDisk).toMatch(/status: resolved/);
    expect(ticketOnDisk).toContain('Ticket landed; Map refresh could not');

    await rm(mapPath, { recursive: true });
    await writeFile(mapPath, fullMap(), 'utf8');
    await frontier.call('update_ticket', {
      id: 'T2',
      resolve: { answer_gist: 'Second resolve refreshes the Map' },
    });

    const mapOnDisk = await readFile(mapPath, 'utf8');
    expect(mapOnDisk).toContain(
      '- [T1 — First](issues/01-T1-first.md) — Ticket landed; Map refresh could not',
    );
    expect(mapOnDisk).toContain(
      '- [T2 — Second](issues/02-T2-second.md) — Second resolve refreshes the Map',
    );
  });

  it('drop succeeds with a warning when Map derived refresh fails', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
      '.scratch/alpha/issues/01-T1-first.md': ticket('T1', 'First', {
        status: 'claimed',
        claimed_by: 'a',
        claimed_at: '2026-01-01T00:00:00.000Z',
      }),
    });
    const mapPath = join(root, '.scratch/alpha/map.md');
    await rm(mapPath);
    await mkdir(mapPath);
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const result = await frontier.call('update_ticket', {
      id: 'T1',
      drop: { reason: 'Beyond the destination' },
    });

    expect(result).toMatch(/status=dropped/);
    expect(result).toMatch(/warnings:/i);
    expect(result).toMatch(/stale/i);
    expect(await readFile(join(root, '.scratch/alpha/issues/01-T1-first.md'), 'utf8')).toMatch(
      /status: dropped/,
    );
  });

  it('leaves content outside the GENERATED markers untouched', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/map.md': fullMap(),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('edit_map', { effort: 'alpha' }), 'map');

    await frontier.call('edit_map', {
      effort: 'alpha',
      notes: 'Touched.',
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/map.md'), 'utf8');
    expect(onDisk).toContain('Hand note kept outside the cache.');
    expect(onDisk).toContain('- Rewriting CONTEXT.md through this tool');
    // Inside the fence is overwritten.
    expect(onDisk).not.toContain('ignore me');
  });
});

describe('spec', () => {
  it('gets and puts a Spec as a whole opaque document', async () => {
    const original = `---
header: spec
---

# Alpha

Opening paragraph.
`;
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/spec.md': original,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const got = await frontier.call('spec', { effort: 'alpha' });
    expect(got).toContain('header: spec');
    expect(got).toContain('Opening paragraph.');

    const replacement = `---
header: spec
---

# Alpha

Rewritten Spec body.
`;
    const rev = revisionOf(got, 'spec');
    await frontier.call('spec', {
      effort: 'alpha',
      content: replacement,
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/spec.md'), 'utf8');
    expect(onDisk).toBe(replacement);
  });

  it('stores Spec put bytes untouched — no BOM strip or trailing newline inject', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/spec.md': `---
header: spec
---

# Alpha
`,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('spec', { effort: 'alpha' }), 'spec');

    // Opaque: caller bytes land as-is, including a leading BOM and no final \n.
    const opaque = '\uFEFF---\nheader: spec\n---\n\n# No trailing newline';
    await frontier.call('spec', {
      effort: 'alpha',
      content: opaque,
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/spec.md'), 'utf8');
    expect(onDisk).toBe(opaque);
  });

  it('preserves a Spec body that mentions header: spec without rewriting frontmatter', async () => {
    const document = `---
header: spec
title: keep me
---

# Alpha

Notes about header: spec in the body stay prose.
`;
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/spec.md': document,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('spec', { effort: 'alpha' }), 'spec');

    await frontier.call('spec', {
      effort: 'alpha',
      content: document,
      expected_revision: rev,
    });

    const onDisk = await readFile(join(root, '.scratch/alpha/spec.md'), 'utf8');
    expect(onDisk).toBe(document);
  });

  it('refuses a Spec put when expected_revision is stale', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/alpha/spec.md': `---
header: spec
---

# Alpha
`,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const rev = revisionOf(await frontier.call('spec', { effort: 'alpha' }), 'spec');

    await frontier.call('spec', {
      effort: 'alpha',
      content: `---
header: spec
---

# First
`,
      expected_revision: rev,
    });

    const error = await frontier.callExpectingError('spec', {
      effort: 'alpha',
      content: `---
header: spec
---

# Stale
`,
      expected_revision: rev,
    });
    expect(error).toMatch(/changed on disk|Nothing was written/i);
  });

  it('allows an Effort to hold both a Map and a Spec', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/gamma/map.md': map('Chart gamma, then spec it.'),
      '.scratch/gamma/spec.md': `---
header: spec
---

# Gamma
`,
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const board = await frontier.call('get_board', { effort: 'gamma' });
    expect(board).toContain('destination: Chart gamma, then spec it.');

    const mapView = await frontier.call('edit_map', { effort: 'gamma' });
    expect(mapView).toContain('destination: Chart gamma, then spec it.');

    const specView = await frontier.call('spec', { effort: 'gamma' });
    expect(specView).toContain('# Gamma');

    const efforts = await frontier.call('list_efforts');
    expect(efforts).toMatch(/gamma\s+tickets=0\s+docs=map,spec/);
  });

  it('puts a Spec onto an existing Map Effort without create', async () => {
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.scratch/beta/map.md': map('Ship beta.'),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    await frontier.call('spec', {
      effort: 'beta',
      content: `---
header: spec
---

# Beta Spec
`,
    });

    const efforts = await frontier.call('list_efforts');
    expect(efforts).toMatch(/beta\s+tickets=0\s+docs=map,spec/);
  });
});

async function freshMap() {
  const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  const text = await frontier.call('edit_map', {
    effort: 'fresh',
    create: true,
    destination: 'Ship it.',
  });
  const path = join(root, '.scratch/fresh/map.md');
  return { frontier, path, rev: revisionOf(text, 'map') };
}

describe('edit_map refuses values the Map reader would split (T96)', () => {
  it('refuses ## in notes, writes nothing, and round-trips ### with one copy', async () => {
    const { frontier, path, rev } = await freshMap();
    const before = await readFile(path, 'utf8');

    const error = await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      notes: '## Sub A\n\n- one\n\n## Sub B\n\n- two',
      expected_revision: rev,
    });
    expect(error).toContain("notes cannot contain a level-2 heading ('## Sub A')");
    expect(error).toContain('###');
    expect(await readFile(path, 'utf8')).toBe(before);

    let text = await frontier.call('edit_map', {
      effort: 'fresh',
      notes: '### Sub A\n\n- one',
      expected_revision: rev,
    });
    text = await frontier.call('edit_map', {
      effort: 'fresh',
      notes: '### Sub A\n\n- one (second write)',
      expected_revision: revisionOf(text, 'map'),
    });
    expect(text).toContain('### Sub A');
    expect(text).toContain('- one (second write)');

    const onDisk = await readFile(path, 'utf8');
    expect(onDisk.match(/### Sub A/g)).toHaveLength(1);
    expect(onDisk).not.toContain('- one\n');
  });

  it('refuses ## inside a fenced code block too, as the reader splits there', async () => {
    const { frontier, path, rev } = await freshMap();
    const before = await readFile(path, 'utf8');
    const error = await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      notes: '```md\n## Inside\n```',
      expected_revision: rev,
    });
    expect(error).toContain("('## Inside')");
    expect(await readFile(path, 'utf8')).toBe(before);
  });

  it.each(['destination', 'add_fog', 'rule_out'])('refuses ## in %s', async field => {
    const { frontier, path, rev } = await freshMap();
    const before = await readFile(path, 'utf8');
    const error = await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      [field]: 'first line\n## Orphan',
      expected_revision: rev,
    });
    expect(error).toContain(`${field} cannot contain a level-2 heading ('## Orphan')`);
    expect(await readFile(path, 'utf8')).toBe(before);
  });

  it.each(
    ['add_fog', 'rule_out'].flatMap(field =>
      ['a\nb\n- c', 'a\r\nb', 'a\rb', 'a\u2028b', 'a\u2029b'].map(value => [field, value]),
    ),
  )('refuses a multi-line %s (%j) and writes nothing (T98)', async (field, value) => {
    const { frontier, path, rev } = await freshMap();
    const before = await readFile(path, 'utf8');
    const error = await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      [field as string]: value,
      expected_revision: rev,
    });
    expect(error).toContain(`${field} must be a single line`);
    expect(await readFile(path, 'utf8')).toBe(before);
  });

  it('refuses on create without making the Effort', async () => {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      create: true,
      notes: '## Sub',
    });
    await expect(stat(join(root, '.scratch/fresh'))).rejects.toThrow();
    expect(await frontier.call('list_efforts')).not.toContain('fresh');
  });

  it.each([
    ['notes', 'A <!-- GENERATED -->hidden<!-- /GENERATED -->'],
    ['rule_out', 'foo <!-- GENERATED --> bar'],
    ['destination', 'Ship it. <!-- /GENERATED -->'],
  ])('refuses a GENERATED marker in %s', async (field, value) => {
    const { frontier, path, rev } = await freshMap();
    const before = await readFile(path, 'utf8');
    const error = await frontier.callExpectingError('edit_map', {
      effort: 'fresh',
      [field]: value,
      expected_revision: rev,
    });
    expect(error).toContain('cannot contain a GENERATED marker');
    expect(await readFile(path, 'utf8')).toBe(before);
  });
});
