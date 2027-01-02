import { mkdir, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { spec } from './support/fixtures.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

const SPEC = '.scratch/alpha/spec.md';
const WRITTEN = '# Alpha\n\nRewritten.\n';

type Args = Record<string, unknown>;

describe('spec, the deprecated name of edit_spec', () => {
  /**
   * What one call answers and leaves on disk, from the same start each time: a
   * revision holds the file's modification time, so that is set too.
   */
  async function outcome(tool: string, args: Args) {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    await mkdir(dirname(join(root, SPEC)), { recursive: true });
    await writeFile(join(root, SPEC), spec('Alpha'));
    await utimes(join(root, SPEC), 1_700_000_000, 1_700_000_000);
    const frontier = await connectFrontier({ cwd: root, env: {} });

    const read = await frontier.call(tool, { effort: 'alpha' });
    const revision = /^spec revision: (.+)$/m.exec(read)?.[1];
    const sent = args['expected_revision'] === 'current' ? { expected_revision: revision } : {};
    const result = await frontier.client.callTool({ name: tool, arguments: { ...args, ...sent } });

    const files = (await readdir(join(root, '.scratch'), { recursive: true })).toSorted();
    const specs = await Promise.all(
      files
        .filter(path => path.endsWith('spec.md'))
        .map(path => readFile(join(root, '.scratch', path), 'utf8')),
    );
    await rm(root, { recursive: true, force: true });
    const text = JSON.stringify(result)
      .replaceAll(root, '<root>')
      // A write's own revision holds the time of that write.
      .replaceAll(
        /spec revision: [^\\]+/g,
        args['content'] === undefined ? '$&' : 'spec revision: <new>',
      )
      .replace(`for tool ${tool}:`, 'for tool <tool>:');
    return { text, files, specs };
  }

  const cases: [name: string, args: Args, says: string][] = [
    ['a read', { effort: 'alpha' }, 'spec revision: '],
    [
      'a write',
      { effort: 'alpha', content: WRITTEN, expected_revision: 'current' },
      'root: <root>\\neffort: alpha',
    ],
    ['a start', { effort: 'beta', content: WRITTEN, create: true }, 'root: <root>\\neffort: beta'],
    ['a start without create', { effort: 'beta', content: WRITTEN }, "No Effort 'beta'"],
    [
      'a stale revision',
      { effort: 'alpha', content: WRITTEN, expected_revision: 'stale' },
      'Nothing was written',
    ],
    ['an undefined argument', { effort: 'alpha', bogus: 1 }, 'Unrecognized key: \\"bogus\\"'],
    ['an empty revision', { effort: 'alpha', expected_revision: '' }, 'expected_revision'],
  ];

  it.each(cases)('gives the same result for %s', async (_name, args, says) => {
    const [current, deprecated] = await Promise.all([
      outcome('edit_spec', args),
      outcome('spec', args),
    ]);
    expect(current.text).toContain(says);
    expect(deprecated).toEqual(current);
  });

  it('takes the same arguments, and says what replaces it and when it goes', async () => {
    const root = await makeFixtureTree({ '.git/HEAD': 'ref: refs/heads/main\n' });
    const { client } = await connectFrontier({ cwd: root, env: {} });
    const { tools } = await client.listTools();
    const [current, deprecated] = ['edit_spec', 'spec'].map(name =>
      tools.find(tool => tool.name === name),
    );

    const bare = JSON.parse(
      JSON.stringify(current?.inputSchema, (key, value: unknown) =>
        key === 'description' ? undefined : value,
      ),
    ) as unknown;
    expect(deprecated?.inputSchema).toEqual(bare);
    expect(deprecated?.annotations).toEqual(current?.annotations);
    expect(deprecated?.description).toBe(
      'Deprecated: call edit_spec, which takes the same arguments. ' +
        'The next major version removes this name.',
    );
    expect(current?.description).not.toMatch(/deprecated/i);
  });
});
