// oxlint-disable no-await-in-loop -- each call works on what the one before it left
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, afterEach, expect, it } from 'vitest';

import { generator } from './support/generated.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';
import { rendered } from './support/rendered.ts';

afterEach(cleanupFixtures);

/** Generated Tickets: this many in each of this many workspaces, one test a workspace. */
const PER_WORKSPACE = 10;
const WORKSPACES = 100;
const SEED = 20261231;

const FENCE = '---\nfrontier: ticket\ntitle: One\nstatus: open\n---\n';
const outcomes = { edited: 0, refused: 0, protected: 0, ticked: 0 };

/** Lines that readers take apart: spellings of the headings, every kind of item, lines that run on. */
const SHAPES = [
  '## Answer ###',
  '##\tANSWER ##',
  '  ## Comments',
  '## Answers',
  '- [x] dash',
  '+ [x] plus',
  '+ [ ] plus',
  '* [X] star',
  '1. [x] one',
  '2) [x] two',
  '3. [ ] three',
  '  - [x] nested',
  '  - [ ] nested',
  '- item',
  '1. item',
  '  indented',
  'lazy',
  'lazy too',
];
const PIECES = ['[x] ', '[ ] ', '- ', '+ ', '1. ', '##', '```\n', ' ', '\n', '\n\n', 'word', '#'];

/** How many criteria a tick could match, as the refusal of one that matches none counts them. */
function criteriaIn(error: string): number {
  const listed = /the criteria are: (.*?)(?: and (\d+) more)?$/s.exec(error);
  if (listed === null) return 0;
  return (JSON.parse(`[${listed[1] ?? ''}]`) as string[]).length + Number(listed[2] ?? 0);
}

function generated(seed: number) {
  const { pick, random, text, value } = generator(seed);
  const line = () =>
    pick([() => pick(SHAPES), () => pick(SHAPES), () => '', () => text(1).trim()])();
  const shaped = (most: number) => {
    const eol = pick(['\n', '\n', '\r\n']);
    const lines = Array.from({ length: Math.floor(random() * most) + 1 }, line);
    const joined = `${lines.join(eol)}${eol}`;
    // A renderer ends a line at a lone carriage return, and the server does not.
    return random() < 0.1 ? joined.replace(/(?<=\w\w)(?=\w)/, '\r') : joined;
  };
  const body = pick([
    () => text(20).replace(/- \[ \]/g, () => pick(['- [ ]', '- [x]'])),
    () => shaped(12),
    () => `Opening words.\n\n- [x] dash\n${shaped(12)}\n## Answer\n\nWhy.\n`,
  ])();
  const start = Math.floor(random() * body.length * pick([0.2, 0.7]));
  const old = body.slice(start, start + 1 + Math.floor(random() * 30));
  const replacement = pick([
    () => '',
    () => `new ${String(seed)}`,
    () => `new ${String(seed)}`,
    () => text(3),
    () => shaped(2),
    () => pick(SHAPES),
    () => pick(PIECES) + old.slice(Math.floor(random() * 3)),
    () => old.slice(0, -1) + pick(PIECES),
    () => old + text(2),
    () => value(3) + old,
  ])();
  return { name: `t${String(seed)}`, seed, body, old, replacement };
}

it.each(Array.from({ length: WORKSPACES }, (_, index) => SEED + index * PER_WORKSPACE))(
  'changes the passage alone, or nothing, whatever the body and the edit hold: from seed %i',
  async firstSeed => {
    const cases = Array.from({ length: PER_WORKSPACE }, (_, index) => generated(firstSeed + index));
    const files = cases.flatMap(({ name, body }) => [
      [`.scratch/alpha/issues/${name}.md`, FENCE + body],
      // The same Ticket, never edited, to compare what later writes find.
      [`.scratch/alpha/issues/${name}-same.md`, FENCE + body],
    ]);
    const root = await makeFixtureTree({
      '.git/HEAD': 'ref: refs/heads/main\n',
      ...Object.fromEntries(files),
    });
    const frontier = await connectFrontier({ cwd: root, env: {} });
    const read = (name: string) => readFile(join(root, `.scratch/alpha/issues/${name}.md`), 'utf8');

    for (const { name, seed, body, old, replacement } of cases) {
      const args = { id: name, edit_text: [{ old, new: replacement }] };
      const result = await frontier.client.callTool({ name: 'update_ticket', arguments: args });
      const after = await read(name);
      const shown = JSON.stringify({ seed, body, old, replacement, result, after }, null, 2);
      if (result.isError === true) {
        expect(after, shown).toBe(FENCE + body);
        outcomes.refused += 1;
        continue;
      }
      outcomes.edited += 1;

      // In a CRLF body a line ending of either value stands for the body's own.
      const crlf = !/(?<!\r)\n/.test(body);
      const asBody = (given: string) => (crlf ? given.replace(/\r?\n/g, '\r\n') : given);
      const at = body.indexOf(asBody(old));
      expect(after, shown).toBe(
        FENCE + body.slice(0, at) + asBody(replacement) + body.slice(at + asBody(old).length),
      );

      // A renderer shows the same Answer, log and ticks.
      const was = rendered(body);
      expect(rendered(after.slice(FENCE.length)), shown).toEqual(was);
      outcomes.protected += was.protectedText === '' ? 0 : 1;
      outcomes.ticked += was.items.some(({ ticked }) => ticked) ? 1 : 0;

      // The same call again changes nothing.
      const again = await frontier.client.callTool({ name: 'update_ticket', arguments: args });
      expect(again.isError, shown).toBe(true);
      expect(await read(name), shown).toBe(after);

      // The server reads the same sections, a tick finds as many criteria, and
      // an answer and a comment land where they would have.
      const seen: Array<{ sections: string; criteria: number; log: string }> = [];
      for (const id of [name, `${name}-same`]) {
        const sections = await frontier.call('get_tickets', {
          ids: [id],
          sections: ['Answer', 'Comments'],
        });
        const error = await frontier.callExpectingError('update_ticket', { id, tick: ['absent'] });
        await frontier.call('update_ticket', {
          id,
          resolve: { answer_gist: 'Done.', answer: 'The one answer.' },
          comment: 'The one comment.',
        });
        const contents = (await read(id)).replaceAll('\r\n', '\n');
        seen.push({
          sections: sections.replaceAll(id, ''),
          criteria: criteriaIn(error),
          log: contents.slice(contents.indexOf('## Answer\n\nThe one answer.')),
        });
      }
      expect(seen[0], shown).toEqual(seen[1]);
      expect(seen[0]?.log, shown).toMatch(/^## Answer\n\nThe one answer\.\n/);
    }
  },
);

afterAll(() => {
  // No branch may go untested unseen.
  expect(outcomes.edited).toBeGreaterThan(80);
  expect(outcomes.refused).toBeGreaterThan(80);
  expect(outcomes.protected).toBeGreaterThan(20);
  expect(outcomes.ticked).toBeGreaterThan(20);
});
