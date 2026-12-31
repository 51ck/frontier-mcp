import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

const FILE = '.scratch/alpha/issues/one.md';
const RESOLVED = 'status: resolved\nanswer_gist: First.';

/** One Ticket `one` holding this body, and calls on it. */
async function oneTicket(body: string, fields = 'status: open') {
  // The blank line above it is part of the body, which it must not make a mixed one.
  const blank = /(?<!\r)\n/.test(body) ? '\n' : '\r\n';
  const root = await makeFixtureTree({
    '.git/HEAD': 'ref: refs/heads/main\n',
    [FILE]: `---\nfrontier: ticket\ntitle: One\n${fields}\n---\n${blank}${body}`,
  });
  const frontier = await connectFrontier({ cwd: root, env: {} });
  const update = (args: Record<string, unknown>) =>
    frontier.call('update_ticket', { id: 'one', ...args });
  const read = async () => {
    const contents = await readFile(join(root, FILE), 'utf8');
    return contents.slice(contents.indexOf('\n---\n') + `\n---\n${blank}`.length);
  };
  const reopen = async () => {
    await update({ reopen: { reason: 'Not done.' } });
    return read();
  };
  return { frontier, update, read, reopen };
}

/** The archive comment a reopen writes for this answer, whose lines take the quote. */
function archived(answer: string, eol = '\n'): string {
  const quoted = answer.split(eol).map(line => (line === '' ? '>' : `> ${line}`));
  return [
    'Reopened: Not done.',
    'Previous answer_gist: First.',
    'Previous answer:',
    '',
    ...quoted,
  ].join(eol);
}

describe('reopening a Ticket whose answer is in the body', () => {
  it('moves the text under ## Answer below the old gist and takes the section away', async () => {
    const { frontier, reopen } = await oneTicket(
      'Problem.\n\n## Answer\n\nThe first why.\n\nMore.\n\n## Comments\n\nNoted.\n',
      RESOLVED,
    );
    expect(await reopen()).toBe(
      `Problem.\n\n## Comments\n\nNoted.\n\n${archived('The first why.\n\nMore.')}\n`,
    );
    expect(await frontier.call('get_tickets', { ids: ['one'], sections: ['Answer'] })).toContain(
      'no section: ## Answer',
    );
  });

  it('puts the words of the same call below the answer', async () => {
    const { update, read } = await oneTicket('Problem.\n\n## Answer\n\nWhy.\n', RESOLVED);
    await update({ reopen: { reason: 'Not done.' }, comment: 'Mine.' });
    expect(await read()).toBe(`Problem.\n\n## Comments\n\n${archived('Why.')}\n\nMine.\n`);
  });

  it('leaves the sections around the answer as they were', async () => {
    const { reopen } = await oneTicket(
      '## Answer\n\nWhy.\n\n\n## Notes\n\n\nKept.\n\n## Comments\n\nNoted.\n\n## Later\n\nKept.\n',
      RESOLVED,
    );
    expect(await reopen()).toBe(
      `## Notes\n\n\nKept.\n\n## Comments\n\nNoted.\n\n${archived('Why.')}\n\n## Later\n\nKept.\n`,
    );
  });

  it('moves a second Answer section too, heading and all, which the next resolve would replace', async () => {
    const { reopen } = await oneTicket('## Answer\n\nOne.\n\n## Answer\n\nTwo.\n', RESOLVED);
    expect(await reopen()).toBe(`## Comments\n\n${archived('One.')}\n\n> ## Answer\n>\n> Two.\n`);
  });

  it('says nothing new in its result', async () => {
    const { update } = await oneTicket('## Answer\n\nWhy.\n', RESOLVED);
    const text = await update({ reopen: { reason: 'Not done.' } });
    expect(text.split('\n').slice(1)).toEqual(['alpha.one updated', 'status=open']);
  });
});

describe('resolve, reopen and resolve again', () => {
  const answer = ['The first why.', '', '  Indented.  ', 'Last.'];

  it.each([
    ['LF', 'Problem.\nMore.\n', '\n'],
    ['CRLF', 'Problem.\r\nMore.\r\n', '\r\n'],
    ['mixed', 'Problem.\r\nMore.\n', '\n'],
    ['mixed, with an answer in CRLF', 'Problem.\r\nMore.\n', '\r\n'],
  ])('keeps the first answer in the file, in a body in %s', async (name, body, eol) => {
    const { update, read, reopen } = await oneTicket(body);
    await update({ resolve: { answer_gist: 'First.', answer: answer.join(eol) } });
    await reopen();
    await update({ resolve: { answer_gist: 'Second.', answer: 'The second why.' } });

    const after = await read();
    expect(after.startsWith(body)).toBe(true);
    expect(after).toContain(['> The first why.', '>', '>   Indented.  ', '> Last.'].join(eol));
    expect(after.match(/The second why\./g)).toHaveLength(1);
    if (name === 'CRLF') expect(after).not.toMatch(/(?<!\r)\n/);
    expect(after.match(/^## .*$/gm)).toEqual(['## Answer', '## Comments']);
  });

  it('keeps both once the second is withdrawn as well', async () => {
    const { update, read, reopen } = await oneTicket('Problem.\n');
    await update({ resolve: { answer_gist: 'First.', answer: 'One.' } });
    await reopen();
    await update({ resolve: { answer_gist: 'First.', answer: 'Two.' } });
    await reopen();
    expect(await read()).toBe(
      `Problem.\n\n## Comments\n\n${archived('One.')}\n\n${archived('Two.')}\n`,
    );
  });

  it('gives the bytes of a mixed body back, the ending of the last line included', async () => {
    const { reopen } = await oneTicket('Problem.\n\n## Answer\r\n\r\nOne.\nTwo.\r\n', RESOLVED);
    expect(await reopen()).toBe(
      'Problem.\n\n## Comments\n\nReopened: Not done.\nPrevious answer_gist: First.\n' +
        'Previous answer:\n\n> One.\n> Two.\r\n',
    );
  });
});

describe('an archived answer that looks like more than prose', () => {
  const tricky = [
    'Why.',
    '',
    '### Detail',
    '',
    '```markdown',
    '## Answer',
    '',
    '- [ ] Follow up',
    '',
    '## Comments',
    '',
    '## Else',
    '```',
    '',
    ' ## Indented',
    '##Tight',
    '- [ ] Open box',
    '> Quoted.',
  ].join('\n');

  it.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
  ])('comes through every later write whole, in %s', async (_name, eol) => {
    const body = ['## Acceptance criteria', '', '- [ ] Follow up', ''].join(eol);
    const { frontier, update, read, reopen } = await oneTicket(body);
    await update({ comment: 'Before.' });
    await update({ resolve: { answer_gist: 'First.', answer: tricky } });
    const log = ['## Comments', '', 'Before.', ''].join(eol) + eol;
    const kept = log + archived(tricky.replaceAll('\n', eol), eol) + eol;
    expect(await reopen()).toBe(body + eol + kept);

    // The archived boxes are no criteria: the reference is not ambiguous.
    await update({ tick: ['Follow up'], add_criteria: ['Another'], comment: 'After.' });
    await update({ resolve: { answer_gist: 'Second.', answer: 'New.' } });
    await update({ resolve: { answer_gist: 'Third.', answer: 'Newer.' } });

    expect(await read()).toBe(
      [
        '## Acceptance criteria',
        '',
        '- [x] Follow up',
        '- [ ] Another',
        '',
        '## Answer',
        '',
        'Newer.',
        '',
        kept,
      ].join(eol) + ['', 'After.', ''].join(eol),
    );
    const shown = await frontier.call('get_tickets', { ids: ['one'], sections: ['Comments'] });
    expect(shown).toContain('> ## Else');
    expect(shown.trimEnd().endsWith('After.')).toBe(true);
  });

  it('ends at the log when the answer leaves a code fence open', async () => {
    const { update, read, reopen } = await oneTicket(
      '## Answer\n\nRun:\n\n```\npnpm test\n\n## Comments\n\nNoted.\n',
      RESOLVED,
    );
    const once = `## Comments\n\nNoted.\n\n${archived('Run:\n\n```\npnpm test')}\n`;
    expect(await reopen()).toBe(once);
    await update({ comment: 'After.' });
    expect(await read()).toBe(`${once}\nAfter.\n`);
  });

  it('takes the log along when a fence the answer leaves open hides where it ends', async () => {
    const log = '## Comments\n\nNoted:\n\n```js\nrun()\n```';
    const { reopen } = await oneTicket(`## Answer\n\n\`\`\`\npnpm test\n\n${log}\n`, RESOLVED);
    expect(await reopen()).toBe(`## Comments\n\n${archived(`\`\`\`\npnpm test\n\n${log}`)}\n`);
  });

  it('is moved whole when a heading stands in a fence it leaves open', async () => {
    const { update, read, reopen } = await oneTicket('Problem.\n\n## Comments\n\nNoted.\n');
    await update({
      resolve: { answer_gist: 'First.', answer: 'First part\n```md\n## Answer\nSecond part' },
    });
    const log = `## Comments\n\nNoted.\n\n${archived('First part\n```md')}\n\n> ## Answer\n> Second part\n`;
    expect(await reopen()).toBe(`Problem.\n\n${log}`);
    await update({ resolve: { answer_gist: 'Second.', answer: 'New.' } });
    expect(await read()).toBe(`Problem.\n\n## Answer\n\nNew.\n\n${log}`);
  });

  it('is the one moved, not an example in a fence above it, when a later fence is left open', async () => {
    const example = '```md\n## Answer\n\nSample.\n```\n';
    const { reopen } = await oneTicket(
      `${example}\n## Answer\n\nWhy.\n\n## Notes\n\n\`\`\`\nopen\n`,
      RESOLVED,
    );
    expect(await reopen()).toBe(
      `${example}\n## Notes\n\n\`\`\`\nopen\n\n## Comments\n\n${archived('Why.')}\n`,
    );
  });

  it('ends at a ## line outside a fence, whose section stays in the body', async () => {
    const { reopen } = await oneTicket('## Answer\n\nWhy.\n\n## Details\n\nKept.\n', RESOLVED);
    expect(await reopen()).toBe(`## Details\n\nKept.\n\n## Comments\n\n${archived('Why.')}\n`);
  });

  it('takes no example out of a comment when a fence is left open', async () => {
    const log = '## Comments\n\n~~~\n## Answer\n\nSample.\n~~~\n\n```\nopen\n';
    const { reopen } = await oneTicket(`## Answer\n\nWhy.\n\n${log}`, RESOLVED);
    expect(await reopen()).toBe(`${log}\n${archived('Why.')}\n`);
  });

  it('goes below a comment whose code fence holds a ## line', async () => {
    const log = '## Comments\n\n```\n## Not a section\n```\n';
    const { reopen } = await oneTicket(`## Answer\n\nWhy.\n\n${log}`, RESOLVED);
    expect(await reopen()).toBe(`${log}\n${archived('Why.')}\n`);
  });

  it('is found where the resolve put it, not in an example above it', async () => {
    const example = '```\n## Answer\n\nSample.\n\n## Comments\n```\n';
    const { update, read, reopen } = await oneTicket(example);
    await update({ resolve: { answer_gist: 'First.', answer: 'Why.' } });
    expect(await read()).toBe(`${example}\n## Answer\n\nWhy.\n`);
    expect(await reopen()).toBe(`${example}\n## Comments\n\n${archived('Why.')}\n`);
  });
});

describe('a reopen with no answer to move', () => {
  const GIST = 'Reopened: Not done.\nPrevious answer_gist: First.\n';

  it.each([
    ['no Answer section', 'Problem.\n'],
    ['an empty one', 'Problem.\n\n## Answer\n\n## Notes\n\nKept.\n'],
    ['one only in a code fence', '```\n## Answer\n\nSample.\n```\n'],
    ['one named otherwise', '## Answerable\n\nKept.\n'],
    ['one spelled otherwise', '## answer\n\nKept.\n\n## Answer ##\n\nKept.\n'],
  ])('writes the gist alone: %s', async (_name, body) => {
    const { reopen } = await oneTicket(body, RESOLVED);
    expect(await reopen()).toBe(`${body}\n## Comments\n\n${GIST}`);
  });

  it('writes the reason alone for a dropped Ticket with neither answer nor gist', async () => {
    const { reopen } = await oneTicket('Problem.\n', 'status: dropped\ndropped_reason: Too big.');
    expect(await reopen()).toBe(
      'Problem.\n\n## Comments\n\nReopened: Not done.\nPrevious dropped_reason: Too big.\n',
    );
  });
});

describe('a Ticket resolved and then dropped', () => {
  it('has everything that closed it archived by a reopen', async () => {
    const { update, reopen } = await oneTicket('Problem.\n');
    await update({ resolve: { answer_gist: 'First.', answer: 'Why.' } });
    await update({ drop: { reason: 'Too big.' } });
    expect(await reopen()).toBe(
      'Problem.\n\n## Comments\n\nReopened: Not done.\nPrevious dropped_reason: Too big.\n' +
        'Previous answer_gist: First.\nPrevious answer:\n\n> Why.\n',
    );
  });
});

describe('a reason or a gist of several lines', () => {
  it('is quoted from its second line on, so it opens no section in the log', async () => {
    const gist = 'First.\n## Answer\nGist detail';
    const { update, read } = await oneTicket(
      'Problem.\n\n## Answer\n\nWhy.\n',
      `status: resolved\nanswer_gist: ${JSON.stringify(gist)}`,
    );
    await update({ reopen: { reason: 'Retry\n## Answer\n\nReason detail' } });
    await update({ resolve: { answer_gist: 'Second.', answer: 'New.' } });
    expect(await read()).toBe(
      'Problem.\n\n## Answer\n\nNew.\n\n## Comments\n\n' +
        'Reopened: Retry\n> ## Answer\n>\n> Reason detail\n' +
        'Previous answer_gist: First.\n> ## Answer\n> Gist detail\n' +
        'Previous answer:\n\n> Why.\n',
    );
  });

  it('quotes the reason a dropped Ticket had in the same way', async () => {
    const { reopen } = await oneTicket(
      'Problem.\n',
      'status: dropped\ndropped_reason: "Too big.\\n## Comments\\nMore"',
    );
    expect(await reopen()).toBe(
      'Problem.\n\n## Comments\n\nReopened: Not done.\n' +
        'Previous dropped_reason: Too big.\n> ## Comments\n> More\n',
    );
  });
});
