import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { StorageDriver } from '../src/storage/driver.ts';
import { createMarkdownDriver } from '../src/storage/markdown/driver.ts';
import { cleanupFixtures, connectFrontier, makeFixtureTree } from './support/harness.ts';

afterEach(cleanupFixtures);

const FILE = '.scratch/alpha/issues/one.md';
/** Laid out as no render would leave it, and holding text an edit of the body must not find. */
const FENCE = '---\nfrontier: ticket\ntitle:  One   # Only here\n';

interface Setup {
  readonly fields?: string;
  readonly eol?: string;
  readonly createDriver?: (root: string) => StorageDriver;
}

/** One Ticket `one` whose file is the fence and, right below it, exactly this body. */
async function oneTicket(body: string, { fields = 'status: open', eol, createDriver }: Setup = {}) {
  const fence = `${FENCE}${fields}\n---\n`.replaceAll('\n', eol ?? '\n');
  const root = await makeFixtureTree({
    '.git/HEAD': 'ref: refs/heads/main\n',
    [FILE]: fence + body,
    '.scratch/alpha/issues/two.md': '---\nfrontier: ticket\ntitle: Two\nstatus: open\n---\n',
  });
  const frontier = await connectFrontier({
    cwd: root,
    env: {},
    ...(createDriver === undefined ? {} : { createDriver }),
  });
  const path = join(root, FILE);
  return {
    frontier,
    contents: () => readFile(path, 'utf8'),
    /** The body as it stands, when the write left the fence alone. */
    body: async () => {
      const contents = await readFile(path, 'utf8');
      expect(contents.startsWith(fence)).toBe(true);
      return contents.slice(fence.length);
    },
    update: (args: Record<string, unknown>) =>
      frontier.call('update_ticket', { id: 'one', ...args }),
    /** The refusal, having checked that the file was not written at all. */
    refused: async (args: Record<string, unknown>) => {
      const before = [await readFile(path, 'utf8'), (await stat(path)).mtimeMs];
      const error = await frontier.callExpectingError('update_ticket', { id: 'one', ...args });
      expect([await readFile(path, 'utf8'), (await stat(path)).mtimeMs]).toEqual(before);
      return error;
    },
  };
}

const edit = (old: string, replacement: string) => ({ edit_text: [{ old, new: replacement }] });

/** The refusal of one edit, by what follows the `old` it names. */
const refusal = (old: string, problem: string) =>
  `Nothing was written: edit_text.0.old ${JSON.stringify(old)} ${problem}.`;

const ABOVE = 'the text above ## Answer and ## Comments';
const headingRefusal = (would: string, line: string) =>
  `Nothing was written: edit_text would ${would} the heading ${JSON.stringify(line)}.`;
/** The refusal of a call that would change a line no edit may, by what it finds there and what stood. */
const fixed = (found: string | undefined, stood: string | undefined) => {
  const [now, was] = [found, stood].map(line =>
    line === undefined ? 'nothing' : JSON.stringify(line),
  );
  return (
    `Nothing was written: edit_text would leave ${now} where ${was} stands; it changes no ` +
    'checkbox, ticked criterion, code fence line or HTML tag.'
  );
};

// Blank lines at both edges, trailing spaces and tabs: what other body writes tidy up.
const stale = (eol: string) =>
  [
    '',
    '',
    '  Numbers start with ORD-.  ',
    'More\tprose.',
    '',
    '## Comments',
    '',
    'Was ORD-.',
    '',
    '',
  ].join(eol);

describe('edit_text', () => {
  it.each([
    ['LF', '\n', '\n'],
    ['CRLF', '\r\n', '\r\n'],
    ['CRLF under an LF fence', '\r\n', '\n'],
    ['LF under a CRLF fence', '\n', '\r\n'],
  ])('replaces the passage and no other byte of the file, in %s', async (_name, eol, fence) => {
    const { body, update } = await oneTicket(stale(eol), { eol: fence });
    const result = await update(edit('start with ORD-', 'start with SD-'));
    expect(result.split('\n').slice(1)).toEqual(['alpha.one updated', 'status=open']);
    expect(await body()).toBe(stale(eol).replace('ORD-', 'SD-'));
  });

  it('keeps every line ending of a mixed body, and takes the values as given', async () => {
    const mixed = '\r\nOne.\r\nTwo.\nThree.\r\n\n## Comments\r\n\nNoted.\r\n\r\n';
    const { body, update } = await oneTicket(mixed);
    await update(edit('One.\r\nTwo.\nThree', 'A.\nB.\r\nC'));
    expect(await body()).toBe(mixed.replace('One.\r\nTwo.\nThree', 'A.\nB.\r\nC'));
  });

  it.each([
    ['LF', 'One.\nTwo.', 'A.\nB.\nC.'],
    ['CRLF', 'One.\r\nTwo.', 'A.\r\nB.\r\nC.'],
    ['both', 'One.\nTwo.', 'A.\r\nB.\nC.'],
  ])(
    'finds values given in %s in a CRLF body, and writes CRLF',
    async (_name, old, replacement) => {
      const { body, update } = await oneTicket('\r\nOne.\r\nTwo.\r\n\r\nLast.\r\n');
      await update(edit(old, replacement));
      expect(await body()).toBe('\r\nA.\r\nB.\r\nC.\r\n\r\nLast.\r\n');
    },
  );

  it('gives a body with no line ending those of its fence', async () => {
    const { body, update } = await oneTicket('One.', { eol: '\r\n' });
    await update(edit('One', 'A.\nB'));
    expect(await body()).toBe('A.\r\nB.');
  });

  it('never parts the two characters of a line ending in a mixed body', async () => {
    const mixed = '\nRun this command:\r\nThe command comes later.\n';
    const { body, refused, update } = await oneTicket(mixed);
    const old = '\nThe command comes later.';
    const problem = String.raw`would part the \r and the \n of a line break; take in both or neither`;
    expect(await refused(edit(old, ''))).toBe(refusal(old, problem));
    expect(await refused(edit(old, ' pnpm test'))).toBe(refusal(old, problem));
    expect(await refused(edit(old, '\r\npnpm test'))).toBe(refusal(old, problem));
    expect(await refused(edit('command:\r', 'one:'))).toBe(refusal('command:\r', problem));
    await update(edit(old, '\npnpm test'));
    expect(await body()).toBe('\nRun this command:\r\npnpm test\n');
  });

  it('deletes the passage when new is empty', async () => {
    const { body, update } = await oneTicket('\nKeep.\n\nDrop this.\n\nKeep too.\n');
    await update(edit('Drop this.\n\n', ''));
    expect(await body()).toBe('\nKeep.\n\nKeep too.\n');
  });

  it('takes regular expression and replacement characters as text', async () => {
    const { body, update } = await oneTicket('\nCosts (a|b)* $1.\n');
    await update(edit('(a|b)* $1', "$& $' \\1"));
    expect(await body()).toBe("\nCosts $& $' \\1.\n");
  });

  it('counts only what stands above the Answer or the log, whichever comes first', async () => {
    const text = '\nUse ORD-.\n\n## Comments\n\nORD-?\n\n## Answer\n\nORD-!\n';
    const { body, update } = await oneTicket(text);
    await update(edit('ORD-', 'SD-'));
    expect(await body()).toBe(text.replace('ORD-', 'SD-'));
  });

  it('reaches past a ## Comments that is an example in a code fence', async () => {
    const text = '\n```md\n## Comments\n```\n\nUse ORD-.\n\n## Comments\n\nNoted.\n';
    const { body, update } = await oneTicket(text);
    await update(edit('ORD-', 'SD-'));
    expect(await body()).toBe(text.replace('ORD-', 'SD-'));
  });

  it.each([
    'status: claimed\nclaimed_by: agent-9\nclaimed_at: 2026-12-30T10:00:00.000Z',
    'status: resolved\nanswer_gist: Done.',
    'status: dropped\ndropped_reason: Out.',
  ])('works in every Status: %s', async fields => {
    const text = '\nUse ORD-.\n\n## Answer\n\nORD- it is.\n';
    const { body, update } = await oneTicket(text, { fields });
    await update(edit('Use ORD-', 'Use SD-'));
    expect(await body()).toBe('\nUse SD-.\n\n## Answer\n\nORD- it is.\n');
  });

  it('finds every old in the stored text, in any order, touching ones included', async () => {
    const { body, update } = await oneTicket('\nalpha beta gamma\n');
    await update({
      edit_text: [
        { old: ' gamma', new: ' three' },
        { old: 'alpha', new: 'one' },
        { old: ' beta', new: ' two' },
      ],
    });
    expect(await body()).toBe('\none two three\n');
  });

  it('edits a text of 150,000 headings', async () => {
    const headings = '## Part\n'.repeat(150_000);
    const { body, update } = await oneTicket(`\nIntro.\n\n${headings}`);
    await update(edit('Intro', 'Outro'));
    expect(await body()).toBe(`\nOutro.\n\n${headings}`);
  });
});

describe('an edit_text passage that does not fit is refused, and nothing is written', () => {
  const text = '\nUse ORD-. Use it.\n\n## Answer\n\nOld way.\n\n## Comments\n\nWas SD-.\n';

  it.each([
    [
      'found nowhere',
      'ord-',
      'X',
      `is not in ${ABOVE}; it is matched exactly, line breaks included`,
    ],
    [
      'in the frontmatter',
      'Only here',
      'X',
      `is not in ${ABOVE}; it is matched exactly, line breaks included`,
    ],
    [
      'found twice',
      'Use',
      'X',
      `stands more than once in ${ABOVE}; pass a longer one that stands once`,
    ],
    [
      'in the answer',
      'Old way',
      'X',
      `is not in ${ABOVE} but reaches into what is below, which edit_text never changes`,
    ],
    [
      'in the log',
      'Was SD-',
      'X',
      `is not in ${ABOVE} but reaches into what is below, which edit_text never changes`,
    ],
    [
      'across the heading',
      'it.\n\n## Answer',
      'X',
      `is not in ${ABOVE} but reaches into what is below, which edit_text never changes`,
    ],
    ['equal to new', 'ORD-', 'ORD-', 'equals its new, so it changes nothing'],
  ])('%s', async (_name, old, replacement, problem) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit(old, replacement))).toBe(refusal(old, problem));
  });

  it('counts passages that overlap each other', async () => {
    const { refused } = await oneTicket('\nababa\n');
    expect(await refused(edit('aba', 'X'))).toContain('stands more than once');
  });

  it.each([
    ['overlapping another', 'alpha beta', 'A', 'beta gamma', 'B'],
    // Repeated, the call would undo itself.
    ['standing in the new of another', 'alpha', 'gamma', 'gamma', 'alpha'],
  ])('%s', async (_name, first, firstNew, second, secondNew) => {
    const { refused } = await oneTicket('\nalpha beta gamma\n');
    const edits = [
      { old: first, new: firstNew },
      { old: second, new: secondNew },
    ];
    expect(await refused({ edit_text: edits })).toBe(
      `Nothing was written: edit_text.0.old "${first}" overlaps edit_text.1.old or stands in its new; make the two one edit.`,
    );
  });

  it('beside one that fits, or beside other arguments that do', async () => {
    const { refused } = await oneTicket(text);
    const [fits] = edit('ORD-', 'SD-').edit_text;
    expect(await refused({ edit_text: [fits, { old: 'absent', new: 'X' }] })).toContain(
      'edit_text.1.old "absent" is not in',
    );
    expect(
      await refused({ ...edit('absent', 'X'), title: 'New', comment: 'Hm.', blocked_by: ['two'] }),
    ).toContain('edit_text.0.old "absent" is not in');
  });

  it('beside another argument that fails', async () => {
    const { refused } = await oneTicket(text);
    expect(await refused({ ...edit('ORD-', 'SD-'), tick: ['absent'] })).toContain(
      'No acceptance criterion matches',
    );
  });

  it('named on one line, by its first 80 characters', async () => {
    const { refused } = await oneTicket(text);
    const old = `a\u0085\n${'long '.repeat(200)}`;
    const error = await refused(edit(old, 'X'));
    expect(error).toContain(String.raw`edit_text.0.old "a\u0085\nlong long`);
    expect(error).toContain('…" is not in');
    // oxlint-disable-next-line no-control-regex -- control characters are what must not show
    expect(error).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/);
    expect(error.length).toBeLessThan(260);
    // A character of two code units is not cut in half.
    expect(await refused(edit(`${'x'.repeat(79)}😀 tail`, 'X'))).toMatch(/x\ufffd?…"/);
  });

  it.each([
    ['an empty old', edit('', 'X'), 'edit_text.0.old: must not be empty'],
    ['no edits', { edit_text: [] }, 'edit_text: must hold an edit'],
    [
      'half a character in old',
      edit('\ud83d', 'X'),
      'edit_text.0.old: must not hold an unpaired surrogate',
    ],
    [
      'half a character in new',
      edit('ORD-', '\ude00'),
      'edit_text.0.new: must not hold an unpaired surrogate',
    ],
    ...['Fresh.\r```', '\0', '\u001b[1m'].map(
      (value): [string, Record<string, unknown>, string] => [
        `${JSON.stringify(value)} in new`,
        edit('ORD-', value),
        'edit_text.0.new: must not hold a control character other than a tab or a line break',
      ],
    ),
    ['no new', { edit_text: [{ old: 'ORD-' }] }, 'edit_text.0.new'],
    [
      'an unknown key',
      { edit_text: [{ old: 'ORD-', new: 'X', all: true }] },
      'edit_text.0: Unrecognized key: "all"',
    ],
  ])('for its shape: %s', async (_name, args, where) => {
    const { refused } = await oneTicket('\nUse ORD- 😀.\n');
    expect(await refused(args)).toContain(
      `Input validation error: Invalid arguments for tool update_ticket: ${where}`,
    );
  });
});

describe('a repeated edit_text call', () => {
  it('is refused, saying that new stands there, once old is gone', async () => {
    const { refused, update } = await oneTicket('\nUse ORD-.\n\n## Comments\n\nWas ORD-.\n');
    const args = { ...edit('ORD-', 'SD-'), comment: 'Now SD-.' };
    await update(args);
    expect(await refused(args)).toBe(
      refusal(
        'ORD-',
        `is not in ${ABOVE}, but its new stands there already, so this edit may have been made before`,
      ),
    );
  });

  it.each([
    ['after', 'Retry.', 'Retry. Twice.'],
    ['before', 'Retry.', 'First, Retry.'],
    ['around', 'Retry.', '(Retry.)'],
  ])('does not add text a second time, put %s old', async (_name, old, replacement) => {
    const { body, refused, update } = await oneTicket('\nRetry. Then stop.\n');
    await update(edit(old, replacement));
    const once = await body();
    expect(await refused(edit(old, replacement))).toBe(
      refusal(
        old,
        `stands in ${ABOVE} only inside its new, so this edit may have been made before; ` +
          'if it was not, pass a longer old, which tells the two apart',
      ),
    );
    await update(edit(`${replacement} Then`, `${replacement} ${replacement} Then`));
    expect(await body()).toBe(once.replace(replacement, `${replacement} ${replacement}`));
  });
});

describe('edit_text and the Answer and the comment log', () => {
  const text =
    '\nPlain.\n\n~~~\n## Comments\n~~~\n\nEnd.\n\n## Answer\n\nWhy.\n\n## Comments\n\n```\nran\n```\n';

  it.each([
    ['a new Answer', 'Plain.', 'Plain.\n\n## Answer\n\nMine.', 'add', '## Answer'],
    ['a new Answer, closed by ###', 'Plain.', '## Answer ###', 'add', '## Answer ###'],
    ['a new log, in capitals', 'Plain.', '##\tCOMMENTS  ', 'add', '##\tCOMMENTS  '],
    [
      'an example taken out of its fence',
      '~~~\n## Comments\n~~~',
      '## Comments',
      'add',
      '## Comments',
    ],
    ['the line break above it', 'End.\n\n', 'End.', 'move or hide', '## Answer'],
    ['a fence around it', 'End.', '```', 'move or hide', '## Answer'],
  ])('refuses %s, naming the heading', async (_name, old, replacement, would, line) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit(old, replacement))).toBe(headingRefusal(would, line));
  });

  it('refuses one that two edits form', async () => {
    const { refused } = await oneTicket(text);
    const halves = [
      { old: 'Plain', new: '## Ans' },
      { old: '.\n\n~~~', new: 'wer\n\n~~~' },
    ];
    expect(await refused({ edit_text: halves })).toBe(headingRefusal('add', '## Answer'));
  });

  it.each(['## Answer ###', '## answer', '##\tComments ##'])(
    'never reaches below %j, which a section read takes for one of them',
    async heading => {
      const { refused } = await oneTicket(`\nPlain.\n\n${heading}\n\nWhy.\n\n## Comments\n\nHm.\n`);
      expect(await refused(edit('Why.', 'X'))).toContain('but reaches into what is below');
    },
  );

  it('renames and adds other headings', async () => {
    const { body, update } = await oneTicket('\n## Shape\n\nPlain.\n\n## Answer\n\nWhy.\n');
    await update(edit('Shape\n\nPlain.', 'Form\n\nPlain.\n\n### Answer\n\n## Answers\n\nMore.'));
    expect(await body()).toBe(
      '\n## Form\n\nPlain.\n\n### Answer\n\n## Answers\n\nMore.\n\n## Answer\n\nWhy.\n',
    );
  });
});

describe('edit_text and the lines it leaves alone', () => {
  const text = [
    '',
    'Intro.',
    '',
    '- [x] Numbers start with ORD-,',
    '  every one',
    '- [ ] Prints ORD- once',
    '- [ ] Exits 0',
    '',
    '```sh',
    'run',
    '```',
    '<details>',
    'Outro.',
    '',
    '## Comments',
    '',
    '- [ ] ask',
    '',
  ].join('\n');

  it.each([
    ['part of the line', 'Prints ORD- once', 'Prints SD- twice'],
    ['the whole line, checkbox included', '- [ ] Prints ORD- once', '- [ ] Prints SD- twice'],
    ['several at once', '- [ ] Prints ORD- once\n- [ ] Exits 0', '- [ ] A\n  wrapped\n- [ ] B'],
  ])('changes the wording of an unticked criterion: %s', async (_name, old, replacement) => {
    const { body, update } = await oneTicket(text);
    await update(edit(old, replacement));
    expect(await body()).toBe(text.replace(old, () => replacement));
  });

  const TICKED = '- [x] Numbers start with ORD-,';
  it.each([
    ['a criterion added', 'Exits 0', 'Exits 0\n- [ ] New', '- [ ]', '```sh'],
    ['a numbered one added in prose', 'Intro.', '1. [x] Intro', '1. [x] Intro', TICKED],
    ['one deleted', '- [ ] Exits 0\n', '', '```sh', '- [ ]'],
    ['one made a plain item', '- [ ] Exits', '- Exits', '```sh', '- [ ]'],
    ['one with another bullet', '- [ ] Exits', '+ [ ] Exits', '+ [ ]', '- [ ]'],
    ['one ticked', '[ ] Exits', '[x] Exits', '- [x] Exits 0', '- [ ]'],
    ['one unticked', '- [x] Numbers', '- [ ] Numbers', '- [ ]', TICKED],
    ['a ticked one reworded', 'with ORD-,', 'with SD-,', '- [x] Numbers start with SD-,', TICKED],
    ['a line added to it', 'every one\n', 'every one\nand more\n', 'and more', '- [ ]'],
    ['a code block added', 'Intro.', '```\nIntro.\n```', '```', TICKED],
    ['a fence never closed', 'Outro.', '~~~\nOutro.', '~~~', undefined],
    ['a code block removed', '```sh\nrun\n```\n', '', '<details', '```sh'],
    ['HTML added', 'Intro.', '<details>\nIntro.', '<details', TICKED],
    ['a comment opened', 'Intro.', '<!-- Intro.', '<!', TICKED],
    ['HTML removed', '<details>\n', '', undefined, '<details'],
  ])('refuses %s', async (_name, old, replacement, found, stood) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit(old, replacement))).toBe(fixed(found, stood));
  });

  it.each([
    '+ [x] Verified.',
    '1. [x] Verified.',
    '> - [X] Verified.',
    '- One\n  - [x] Verified.',
    '- [x] Check it\n  Verified.',
    '- [x] Check it\nVerified.',
  ])('keeps the wording of a ticked item, unindented lines included: %j', async item => {
    const { refused } = await oneTicket(`\n${item}\n\nOutro.\n`);
    expect(await refused(edit('Verified.', 'Changed.'))).toContain('would leave "');
  });

  it.each([
    ['nested bullet', '- [x] Verify the default:\n  - 30 seconds'],
    ['line below a nested bullet', '- [x] Verify:\n  - the default,\n    30 seconds'],
    ['bullet beside an indented one', '  - [x] Verify\n  - 30 seconds'],
  ])('keeps what tick takes for a ticked criterion: a %s', async (_name, item) => {
    const { refused, update } = await oneTicket(`\n${item}\n- 9 lives\n`);
    expect(await refused(edit('30 seconds', '60 seconds'))).toContain('60 seconds" where "');
    expect(await refused(edit('- 9 lives', '  - 9 lives'))).toContain('"  - 9 lives" where ');
    // Under an unticked one, and in the item after a ticked one, the same words are free.
    await update(edit('9 lives', '7 lives'));
    const open = await oneTicket(`\n${item.replace('[x]', '[ ]')}\n`);
    await open.update(edit('30 seconds', '60 seconds'));
  });

  it.each([
    ['a comment', '<!-- Note: the old API was /v1. -->', 'was /v1. -->', '-->'],
    ['a comment, lines below', '<!-- Note:\nthe old API was /v1. -->', 'was /v1. -->', '-->'],
    ['an element', '<details>The old API was /v1.</details>', 'was /v1.</details>', '</details>'],
  ])('refuses an edit that leaves %s open', async (_name, html, old, closing) => {
    const { body, refused, update } = await oneTicket(`\n${html}\n\nOutro.\n`);
    expect(await refused(edit(old, 'is /v2.'))).toBe(fixed(undefined, closing));
    await update(edit('was /v1', 'is /v2'));
    expect(await body()).toBe(`\n${html.replace('was /v1', 'is /v2')}\n\nOutro.\n`);
  });

  it('refuses an edit that takes the > from a closing tag', async () => {
    const { refused } = await oneTicket('\n<pre>Error from v1.</pre>\n\n## Answer\n\nWhy.\n');
    expect(await refused(edit('v1.</pre>', 'v2.</pre'))).toBe(fixed(undefined, '</pre>'));
  });

  it('lets prose name what closes HTML where none is open', async () => {
    const { body, update } = await oneTicket('\nA `-->` or `</pre>` counts.\n');
    await update(edit('A `-->` or `</pre>`', 'Each `-->`, `</pre>` and `-->`'));
    expect(await body()).toBe('\nEach `-->`, `</pre>` and `-->` counts.\n');
  });

  it('takes no number after a < for a tag', async () => {
    const { body, update } = await oneTicket('\n- [ ] Answers in\n  <100 ms.\n');
    await update(edit('in\n  <100 ms.', 'within 200 ms.'));
    expect(await body()).toBe('\n- [ ] Answers within 200 ms.\n');
  });

  it('refuses two criteria that tick cannot tell apart', async () => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit('Prints ORD- once', '  EXITS   0'))).toBe(
      'Nothing was written: edit_text would leave two criteria "Exits 0" that tick cannot tell apart.',
    );
  });

  it('refuses a new pair of them for one that goes, and leaves a pair that stays alone', async () => {
    const boxes = ['One', 'one', 'Two', 'Three'].map(each => `- [ ] ${each}\n`).join('');
    const { refused, update } = await oneTicket(`\n${boxes}`);
    const swap = [
      { old: 'one', new: 'Four' },
      { old: 'Three', new: 'two' },
    ];
    expect(await refused({ edit_text: swap })).toContain('two criteria "two" that');
    await update(edit('Three', 'Five'));
  });
});

describe('edit_text beside the other arguments of a call', () => {
  const text =
    '\n\nUse ORD-.\n\n## Acceptance criteria\n\n- [ ] Prints ORD- once\n\n## Comments\n\nNoted.\n\n';
  const both = {
    edit_text: [
      { old: 'Use ORD-', new: 'Use SD-' },
      { old: 'Prints ORD-', new: 'Prints SD-' },
    ],
  };
  const others = {
    add_criteria: ['Another'],
    tick: ['Prints SD- once', 'Another'],
    comment: 'SD- now.',
    resolve: { answer_gist: 'Done.', answer: 'It prints SD-.' },
    blocked_by: ['two'],
    title: 'New',
  };

  it('goes first, so the call does what it and then the others would do', async () => {
    const one = await oneTicket(text);
    await one.update({ ...both, ...others });
    const two = await oneTicket(text);
    await two.update(both);
    await two.update(others);

    expect(await one.contents()).toBe(await two.contents());
    expect(await one.contents()).toMatch(
      /\n---\n\nUse SD-\.\n\n## Acceptance criteria\n\n- \[x\] Prints SD- once\n- \[x\] Another\n\n## Answer\n\nIt prints SD-\.\n\n## Comments\n\nNoted\.\n\nSD- now\.\n$/,
    );
  });

  it('knows a criterion by its new wording alone', async () => {
    const { refused } = await oneTicket(text);
    expect(await refused({ ...both, tick: ['Prints ORD- once'] })).toContain('"Prints SD- once"');
  });

  it('shows in the text a claim returns', async () => {
    const { update } = await oneTicket(text);
    const claimed = await update({ ...both, claim: { by: 'agent-1' } });
    expect(claimed).toContain('Use SD-.');
    expect(claimed).not.toContain('ORD-');
  });

  it('leaves the old answer to the reopen of the same call', async () => {
    const { contents, update } = await oneTicket('\nUse ORD-.\n\n## Answer\n\nORD- it is.\n', {
      fields: 'status: resolved\nanswer_gist: Done.',
    });
    await update({ ...edit('Use ORD-', 'Use SD-'), reopen: { reason: 'Wrong prefix.' } });
    expect(await contents()).toMatch(/\n---\n\nUse SD-\.\n\n## Comments\n[^]*\n> ORD- it is\.\n$/);
  });
});

/** The markdown driver as one written before `edit_text` would be. */
const olderDriver = (root: string): StorageDriver => {
  const { appliesTextEdits: _known, ...older } = createMarkdownDriver(root);
  return older;
};

describe('a storage driver that does not know edit_text', () => {
  it('is never asked, so the call cannot report an edit it did not make', async () => {
    const { refused, update } = await oneTicket('\nUse ORD-.\n', { createDriver: olderDriver });
    expect(await refused({ ...edit('ORD-', 'SD-'), comment: 'Hm.' })).toBe(
      'Nothing was written: the storage driver of this server has no edit_text.',
    );
    expect(await update({ comment: 'Hm.' })).toContain('alpha.one updated');
  });
});
