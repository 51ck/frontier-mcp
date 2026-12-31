// oxlint-disable no-await-in-loop -- each call works on what the one before it left
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, afterEach, expect, it } from 'vitest';

import { generator } from './support/generated.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

/** Generated Tickets: this many in each of this many workspaces, one test a workspace. */
const PER_WORKSPACE = 10;
const WORKSPACES = 50;
const SEED = 20261231;

const FENCE = '---\nfrontier: ticket\ntitle: One\nstatus: open\n---\n';
const outcomes = { edited: 0, refused: 0 };

/** Every ticked criterion with the indented lines below it, nested bullets included. */
const tickedIn = (text: string) =>
  text.match(/^[ \t]*[-*] \[x\][^\n]*(?:\n(?![ \t]*[-*] \[)[ \t]+[^\s][^\n]*)*/gm) ?? [];

/** How many criteria a tick could match, as the refusal of one that matches none counts them. */
function criteriaIn(error: string): number {
  const listed = /the criteria are: (.*?)(?: and (\d+) more)?$/s.exec(error);
  if (listed === null) return 0;
  return (JSON.parse(`[${listed[1] ?? ''}]`) as string[]).length + Number(listed[2] ?? 0);
}

it.each(Array.from({ length: WORKSPACES }, (_, index) => SEED + index * PER_WORKSPACE))(
  'changes the passage alone, or nothing, whatever the body and the edit hold: from seed %i',
  async firstSeed => {
    const cases = Array.from({ length: PER_WORKSPACE }, (_, index) => {
      const seed = firstSeed + index;
      const { pick, random, text, value } = generator(seed);
      const body = text(20)
        .replace(/- \[ \]/g, () => pick(['- [ ]', '- [x]', '- [x]', '+ [x]']))
        .replace(/^line/gm, () => pick(['line', '  - line']));
      const crlf = !/(?<!\r)\n/.test(body);
      const start = Math.floor(random() * body.length * 0.7);
      const old = body.slice(start, start + 1 + Math.floor(random() * 30));
      const replacement = pick([
        () => '',
        () => `new ${String(seed)}`,
        () => `new ${String(seed)}`,
        () => text(3),
        () => old + text(2),
        () => value(3) + old,
      ])();
      return { name: `t${String(seed)}`, seed, body, crlf, old, replacement };
    });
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

    for (const { name, seed, body, crlf, old, replacement } of cases) {
      const result = await frontier.client.callTool({
        name: 'update_ticket',
        arguments: { id: name, edit_text: [{ old, new: replacement }] },
      });
      const after = await read(name);
      const shown = JSON.stringify({ seed, body, old, replacement, result, after }, null, 2);
      if (result.isError === true) {
        expect(after, shown).toBe(FENCE + body);
        outcomes.refused += 1;
        continue;
      }
      outcomes.edited += 1;

      // In a CRLF body a line ending of either value stands for the body's own.
      const asBody = (given: string) => (crlf ? given.replace(/\r?\n/g, '\r\n') : given);
      const at = body.indexOf(asBody(old));
      expect(after, shown).toBe(
        FENCE + body.slice(0, at) + asBody(replacement) + body.slice(at + asBody(old).length),
      );

      expect(after, shown).not.toMatch(/\r(?!\n)/);
      expect(tickedIn(after), shown).toEqual(tickedIn(body));

      // A section read returns the same, a tick finds as many criteria, and an answer and a comment land where they would have.
      const same = `${name}-same`;
      const seen: Array<{ sections: string; criteria: number; log: string }> = [];
      for (const id of [name, same]) {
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
        const log = contents.slice(contents.indexOf('## Answer\n\nThe one answer.'));
        seen.push({ sections: sections.replaceAll(id, ''), criteria: criteriaIn(error), log });
      }
      expect(seen[0], shown).toEqual(seen[1]);
      expect(seen[0]?.log, shown).toMatch(/^## Answer\n\nThe one answer\.\n/);
    }
  },
);

afterAll(() => {
  // Neither branch may go untested unseen.
  expect(outcomes.edited).toBeGreaterThan(80);
  expect(outcomes.refused).toBeGreaterThan(80);
});
