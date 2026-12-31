// oxlint-disable no-await-in-loop -- each call works on what the one before it left
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';

import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

/** Generated Tickets: this many in each of this many workspaces, one test a workspace. */
const PER_WORKSPACE = 5;
const WORKSPACES = 40;
/** Each is reopened and resolved again this many times. */
const CYCLES = 3;
const SEED = 20261231;

/** A small seeded generator (mulberry32), so a failure names a case that comes back. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const FENCES = ['```', '```', '```md', '````', '~~~', '  ```'];
const HEADINGS = [
  '## Answer',
  '## Answer',
  '## Comments',
  '## Comments',
  '## Answer  ',
  '##\tAnswer',
  '## answer',
  '## Answer ##',
  '## Acceptance criteria',
  '## Notes',
  '### Detail',
  ' ## Answer',
  '> ## Answer',
];

/** Text of up to `most` lines, any of which may look like a fence or a heading. */
function generator(seed: number) {
  const random = randomFrom(seed);
  let proses = 0;
  const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)] as T;
  const line = () => {
    const roll = random();
    if (roll < 0.35) return `line ${String((proses += 1))}`;
    if (roll < 0.4) return `- [ ] box ${String((proses += 1))}`;
    if (roll < 0.55) return '';
    return roll < 0.75 ? pick(FENCES) : pick(HEADINGS);
  };
  const lines = (most: number) => Array.from({ length: Math.floor(random() * most) + 1 }, line);
  const ending = () => pick([() => '\n', () => '\r\n', () => pick(['\n', '\r\n'])]);
  const text = (most: number) => {
    const eol = ending();
    return lines(most)
      .map(each => each + eol())
      .join('');
  };
  /** A value the schema takes: never blank, and with nothing the reader trims off its end. */
  const value = (most: number) => `v${String((proses += 1))} ${text(most)}`.trimEnd();
  return { random, pick, text, value };
}

const ANSWER = '## Answer';

/** How often each non-blank line occurs, whatever quotes it and whatever label opens it. */
function tally(...texts: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const raw of texts.join('\n').split('\n')) {
    const line = raw
      .replace(/^(?:> ?)+/, '')
      .replace(/^(?:Reopened|Previous \w+): /, '')
      .replace(/^##\s+Answer\s*$/, ANSWER)
      .trim();
    if (line !== '') counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return counts;
}

/**
 * The lines `after` holds fewer of. One Answer heading a cycle is not a loss:
 * the label above the quote stands in its place.
 */
function lost(before: Map<string, number>, after: Map<string, number>): string[] {
  return [...before]
    .filter(([line, count]) => (after.get(line) ?? 0) < count - (line === ANSWER ? 1 : 0))
    .map(([line]) => line);
}

function bodyOf(contents: string): string {
  return contents.slice(contents.indexOf('\n---\n') + '\n---\n'.length);
}

it.each(Array.from({ length: WORKSPACES }, (_, index) => SEED + index * PER_WORKSPACE))(
  'loses no line to a reopen and the resolve after it, whatever the body holds: from seed %i',
  async firstSeed => {
    const cases = Array.from({ length: PER_WORKSPACE }, (_, index) => {
      const seed = firstSeed + index;
      const make = generator(seed);
      const fields = [
        'frontier: ticket',
        'title: One',
        `status: ${make.pick(['resolved', 'dropped'])}`,
        ...(make.random() < 0.7 ? [`answer_gist: ${JSON.stringify(make.value(4))}`] : []),
        ...(make.random() < 0.5 ? [`dropped_reason: ${JSON.stringify(make.value(4))}`] : []),
      ];
      const body = make.text(16);
      // The blank line above it is part of the body, which it must not make a mixed one.
      const blank = /(?<!\r)\n/.test(body) ? '\n' : '\r\n';
      const contents = `---\n${fields.join('\n')}\n---\n${blank}${body}`;
      const closing = fields
        .slice(3)
        .map(field => JSON.parse(field.replace(/^\w+: /, '')) as string);
      return { name: `t${String(seed)}`, seed, make, contents, closing };
    });
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      ...Object.fromEntries(
        cases.map(({ name, contents }) => [`.scratch/alpha/issues/${name}.md`, contents]),
      ),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });

    for (const { name, seed, make, closing } of cases) {
      const update = (args: Record<string, unknown>) =>
        frontier.call('update_ticket', { id: name, ...args });
      const read = async () =>
        bodyOf(await readFile(join(root, `.scratch/alpha/issues/${name}.md`), 'utf8'));
      let closed: readonly string[] = closing;

      for (let cycle = 1; cycle <= CYCLES; cycle += 1) {
        const body = await read();
        const reason = make.value(4);
        await update({ reopen: { reason } });
        const reopened = await read();
        const gist = make.value(4);
        await update({ resolve: { answer_gist: gist, answer: make.value(8) } });
        const after = await read();

        const missing = lost(tally(body, reason, ...closed), tally(after));
        expect(missing, JSON.stringify({ seed, cycle, body, reopened, after }, null, 2)).toEqual(
          [],
        );

        closed = [gist];
        if (make.random() < 0.3) await update({ comment: make.value(6) });
        if (make.random() < 0.3) {
          const reasonToDrop = make.value(3);
          await update({ drop: { reason: reasonToDrop } });
          closed = [gist, reasonToDrop];
        }
      }
    }
  },
);
