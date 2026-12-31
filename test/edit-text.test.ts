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

  it('takes two edits that are right only together', async () => {
    const { body, update } = await oneTicket('\nRun:\npnpm test\nThen:\n\n- [ ] Passes\n');
    await update({
      edit_text: [
        { old: 'Run:\n', new: 'Run:\n```\n' },
        { old: 'Then:', new: '```\nThen:' },
      ],
    });
    expect(await body()).toBe('\nRun:\n```\npnpm test\n```\nThen:\n\n- [ ] Passes\n');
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
    ['found twice', 'Use', 'X', `stands 2 times in ${ABOVE}; pass a longer one that stands once`],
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
    expect(await refused(edit('aba', 'X'))).toContain('stands 2 times');
  });

  it('overlapping another of the call', async () => {
    const { refused } = await oneTicket('\nalpha beta gamma\n');
    const overlapping = [
      { old: 'alpha beta', new: 'A' },
      { old: 'beta gamma', new: 'B' },
    ];
    expect(await refused({ edit_text: overlapping })).toBe(
      'Nothing was written: edit_text.1.old "beta gamma" overlaps edit_text.0.old; pass the two as one edit.',
    );
  });

  it('standing in the new of another, which a repeated call would then find', async () => {
    const { refused } = await oneTicket('\nStart A. Later B.\n');
    const swap = [
      { old: 'A.', new: 'B.' },
      { old: 'B.', new: 'A.' },
    ];
    expect(await refused({ edit_text: swap })).toBe(
      'Nothing was written: edit_text.0.old "A." stands in edit_text.1.new, so repeating the call could undo it; make the two one edit.',
    );
  });

  it('starting or ending inside a CRLF line ending', async () => {
    const { refused } = await oneTicket('\r\nOne.\r\nTwo.\nThree.\r\n');
    expect(await refused(edit('One.\r', 'X'))).toContain('inside a CRLF line ending');
    expect(await refused(edit('\nTwo.', 'X'))).toContain('inside a CRLF line ending');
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
    ...['Fresh.\r```', 'Fresh.\r', '\0', '\u001b[1m', '\u0085'].map(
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

describe('a call that would fit the text it leaves', () => {
  it('is refused, for a repeat would change the text again', async () => {
    const { refused } = await oneTicket('\naab\n');
    expect(await refused(edit('ab', 'b'))).toBe(
      'Nothing was written: the edits of edit_text would fit the text they leave and change it ' +
        'again if the call were repeated; pass longer passages.',
    );
  });

  it('tells a passage apart by a longer old where its new stands for another reason', async () => {
    const { body, refused, update } = await oneTicket('\nFirst stale. Then more.\n');
    expect(await refused(edit('First', 'First stale.'))).toContain('pass a longer old');
    await update(edit('First stale. Then', 'First stale. stale. Then'));
    expect(await body()).toBe('\nFirst stale. stale. Then more.\n');
  });
});

it('edits a text of 150,000 headings', async () => {
  const headings = '## Part\n'.repeat(150_000);
  const { body, update } = await oneTicket(`\nIntro.\n\n${headings}`);
  await update(edit('Intro', 'Outro'));
  expect(await body()).toBe(`\nOutro.\n\n${headings}`);
});

const MOVES =
  'would change how the part below, which edit_text never changes, is read; ' +
  'close each code fence, and keep the line break and the blank line above that part';
const opensFence = (line: string) =>
  `would leave a code fence that Markdown readers may close at different lines (${JSON.stringify(line)})`;

describe('edit_text and the headings of the Answer and the comment log', () => {
  const ADDS = 'would add a ## Answer or ## Comments heading to the text';
  const text =
    '\nPlain.\n\n~~~\n## Comments\n~~~\n\nEnd.\n\n## Answer\n\nWhy.\n\n## Comments\n\n```\nran\n```\n';

  it.each([
    ['a new Answer', 'Plain.', 'Plain.\n\n## Answer\n\nMine.', ADDS],
    ['a new log', 'Plain.', '##\tComments  ', ADDS],
    ['an example taken out of its fence', '~~~\n## Comments\n~~~', '## Comments', ADDS],
    ['a fence never closed above a fenced one', 'Plain.', 'Plain.\n\n```', MOVES],
    ['a fence never closed', 'End.', '~~~', opensFence('~~~')],
    ['the line break above it alone', 'End.\n\n', 'End. ', MOVES],
    ['the line break above it', 'End.\n\n', 'End.', MOVES],
    ['text ending in ##', 'End.\n\n', '## ', MOVES],
    ['a name a section read takes: ###', 'Plain.', '## Answer ###', ADDS],
    ['a name a section read takes: case', 'Plain.', '## COMMENTS', ADDS],
    ['one only a renderer takes: indented', 'Plain.', '  ## Answer', ADDS],
    ['one only a renderer takes: underlined', 'Plain.', 'Answer\n---', ADDS],
  ])('refuses %s', async (_name, old, replacement, problem) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit(old, replacement))).toBe(
      `Nothing was written: replacing edit_text.0.old ${JSON.stringify(old)} ${problem}.`,
    );
  });

  it.each(['## Answer ###', '## answer', '##\tANSWER ##', '  ## Answer', 'Answer\n---'])(
    'never reaches below %j, which one reader or another takes for the Answer',
    async heading => {
      const { refused } = await oneTicket(`\nPlain.\n\n${heading}\n\nWhy.\n\n## Comments\n\nHm.\n`);
      expect(await refused(edit('Why.', 'X'))).toBe(
        refusal(
          'Why.',
          `is not in ${ABOVE} but reaches into what is below, which edit_text never changes`,
        ),
      );
    },
  );

  it.each([
    ['```', 'a code fence that Markdown readers may close at different lines'],
    ['  ```\nrun\n```', 'a code fence that Markdown readers may close at different lines'],
    ['> ```\n> run\n> ```', 'a code fence that Markdown readers may close at different lines'],
    ['<details>', 'HTML that can hide what follows it'],
    ['<!-- open', 'HTML that can hide what follows it'],
    ['one\rtwo', 'a carriage return that is not part of a line ending'],
  ])('changes nothing from %j on, and still what stands above it', async (opening, holds) => {
    const under = `\nAbove.\n\nNext.\n\n${opening}\n\nBelow.\n\n## Answer\n\nWhy.\n`;
    const { body, refused, update } = await oneTicket(under);
    const [line = ''] = opening.split('\n');
    expect(await refused(edit('Below.', 'X'))).toBe(
      refusal(
        'Below.',
        `reaches into the part that ${JSON.stringify(line)} stands in or above, which edit_text never changes: that line holds ${holds}`,
      ),
    );
    await update(edit('Above.', 'Over it.'));
    expect(await body()).toBe(under.replace('Above.', 'Over it.'));
  });

  it.each(['<details>', '<!-- open', '</div>', 'See <script> there.', '<b>'])(
    'refuses HTML that could hide the Answer: %s',
    async html => {
      const { refused } = await oneTicket(text);
      expect(await refused(edit('Plain.', html))).toBe(
        `Nothing was written: replacing edit_text.0.old "Plain." would leave HTML that can hide what follows it (${JSON.stringify(html)}).`,
      );
    },
  );

  it('allows HTML that hides nothing', async () => {
    const { body, update } = await oneTicket(text);
    const html = 'Use `<details>`, Map<string, X>, <name> and <b>bold</b>. <!-- noted -->';
    await update(edit('Plain.', html));
    expect(await body()).toBe(text.replace('Plain.', html));
  });

  it('names the edit that does it, or all of them when none does alone', async () => {
    const { refused } = await oneTicket(text);
    const fine = { old: 'Plain', new: 'Simple' };
    expect(await refused({ edit_text: [fine, { old: 'End.', new: '## Answer' }] })).toBe(
      `Nothing was written: replacing edit_text.1.old "End." ${ADDS}.`,
    );
    const halves = [
      { old: 'Plain', new: '## Ans' },
      { old: '.\n\n~~~', new: 'wer\n\n~~~' },
    ];
    expect(await refused({ edit_text: halves })).toBe(
      `Nothing was written: making edit_text.0, edit_text.1 together ${ADDS}.`,
    );
    // Two that are right only together are not blamed for two that are wrong only together.
    const fence = [
      { old: '\n\n~~~', new: '\n\n```\n~~~' },
      { old: '~~~\n\nEnd', new: '~~~\n```\n\nEnd' },
    ];
    const other = await oneTicket('\nPlain.\n\n~~~\nran\n~~~\n\nEnd.\n\nOne. Two.\n');
    const wrong = [
      { old: 'One', new: '## Ans' },
      { old: '. Two.', new: 'wer' },
    ];
    expect(await other.refused({ edit_text: [...fence, ...wrong] })).toBe(
      `Nothing was written: making edit_text.2, edit_text.3 together ${ADDS}.`,
    );
  });

  it('allows other headings and closed fences, an Answer in one included', async () => {
    const { body, frontier, update } = await oneTicket(text);
    const example = '## Shape\n\n```md\n## Answer\n\nSample.\n```';
    await update(edit('Plain.', example));
    expect(await body()).toBe(text.replace('Plain.', example));
    const answer = await frontier.call('get_tickets', { ids: ['one'], sections: ['Answer'] });
    expect(answer.split('\n').slice(3)).toEqual(['## Answer', '', 'Why.']);
  });
});

describe('edit_text and criteria', () => {
  const COUNT = 'would add or remove a checkbox; add_criteria adds a criterion';
  const STATE = 'would change the state of a checkbox; tick checks one off';
  const WORDING =
    'would change the wording of a ticked criterion, which its tick says was verified';
  const SHAPE =
    'would change how a checkbox is read: its list marker, its indentation, the list it stands in or a line under it';
  const text = [
    '',
    'Intro.',
    '',
    '## Acceptance criteria',
    '',
    '- [x] Numbers start with ORD-,',
    '  every one',
    '- [ ] Prints ORD- once',
    '- [ ] Exits 0',
    '',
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
    [
      'text around a ticked one left as it is',
      'criteria\n\n- [x] Numbers',
      'criteria\n\nAll:\n\n- [x] Numbers',
    ],
  ])('changes the wording of an unticked one: %s', async (_name, old, replacement) => {
    const { body, update } = await oneTicket(text);
    await update(edit(old, replacement));
    expect(await body()).toBe(text.replace(old, () => replacement));
  });

  it.each([
    ['one added', 'Exits 0', 'Exits 0\n- [ ] New', COUNT],
    ['one added in prose', 'Intro.', '* [x] Intro', COUNT],
    ['one deleted', '- [ ] Exits 0\n', '', COUNT],
    ['one made a plain item', '- [ ] Exits', '- Exits', COUNT],
    ['one joined to the line above', 'once\n- [ ]', 'once - [ ]', COUNT],
    ['one hidden in a code fence', '- [ ] Exits 0', '```\n- [ ] Exits 0\n```', COUNT],
    ['those below hidden by a fence never closed', 'Outro.', '````', opensFence('````')],
    ['one ticked', '[ ] Exits', '[x] Exits', STATE],
    ['one unticked', '- [x] Numbers', '- [ ] Numbers', STATE],
    [
      'two swapped with their ticks',
      '- [x] Numbers start with ORD-,\n  every one\n- [ ] Prints ORD- once',
      '- [ ] Prints ORD- once\n- [x] Numbers start with ORD-,\n  every one',
      STATE,
    ],
    ['a ticked one reworded', 'Numbers start with ORD-', 'Numbers start with SD-', WORDING],
    ['the case of a ticked one', 'every one', 'EVERY one', WORDING],
    ['a line added to a ticked one', 'every one\n', 'every one\n  and more\n', WORDING],
    ['a ticked one wrapped otherwise', 'ORD-,\n  every one', 'ORD-, every one', WORDING],
    ['an unindented line added to a ticked one', 'every one\n', 'every one\nor two\n', WORDING],
    ['another bullet', '- [ ] Exits 0', '* [ ] Exits 0', SHAPE],
    ['another indentation', '- [ ] Exits 0', '  - [ ] Exits 0', SHAPE],
    ['one emptied', '- [ ] Exits 0', '- [ ] ', SHAPE],
    ['one made a heading', 'Exits 0\n', 'Exits 0\n  ---\n', SHAPE],
  ])('refuses %s', async (_name, old, replacement, problem) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit(old, replacement))).toBe(
      `Nothing was written: replacing edit_text.0.old ${JSON.stringify(old)} ${problem}.`,
    );
  });

  it.each([
    '+ [x] Verified.',
    '1. [x] Verified.',
    '2) [X] Verified.',
    '> - [x] Verified.',
    '- - [x] Verified.',
    '- One\n  - [x] Verified.',
    '- [x] Check it\n  Verified.',
    '- [x] Check it\nVerified.',
    '+ [x] Check it\nand this:\nVerified.',
    '1. [x] Check it\n> - [ ] this\nVerified.',
  ])('keeps a ticked item a renderer shows, to the end of its paragraph: %j', async item => {
    const { refused } = await oneTicket(`\nIntro.\n\n${item}\n\nOutro.\n`);
    expect(await refused(edit('Verified.', 'Changed.'))).toBe(
      `Nothing was written: replacing edit_text.0.old "Verified." ${WORDING}.`,
    );
    if (!item.endsWith('] Verified.')) return;
    const box = /\[[xX]\] Verified\./.exec(item)?.[0] ?? '';
    expect(await refused(edit(box, '[ ] Verified.'))).toContain(STATE);
    expect(await refused(edit(box, 'Verified.'))).toContain(COUNT);
  });

  it.each(['+ [ ] New', '3. [x] New', '> - [ ] New', '- [ ] New', '    - [x] New'])(
    'refuses adding an item a renderer may show with a checkbox: %j',
    async item => {
      const { refused } = await oneTicket(text);
      expect(await refused(edit('Intro.', item))).toContain(COUNT);
    },
  );

  it('changes what stands right under a ticked item but in no reading in it', async () => {
    const list = '\n- [x] Done.\n- [ ] Open.\n  - [ ] Nested.\n- Plain.\n\nOutro.\n';
    const { body, update } = await oneTicket(list);
    await update({
      edit_text: [
        { old: 'Open.', new: 'Still open,\n  as said.' },
        { old: 'Nested.', new: 'Below it.' },
        { old: 'Plain.', new: 'Simple.' },
      ],
    });
    expect(await body()).toBe(
      '\n- [x] Done.\n- [ ] Still open,\n  as said.\n  - [ ] Below it.\n- Simple.\n\nOutro.\n',
    );
  });

  it.each([
    ['equal', 'Exits 0'],
    ['to a tick', '  EXITS   0 '],
  ])('refuses two that tick cannot tell apart, %s', async (_name, wording) => {
    const { refused } = await oneTicket(text);
    expect(await refused(edit('Prints ORD- once', wording))).toBe(
      'Nothing was written: replacing edit_text.0.old "Prints ORD- once" would leave two criteria ' +
        'that tick cannot tell apart: "Exits 0".',
    );
  });

  it('allows two that were alike before', async () => {
    const twins = '\nIntro.\n\n- [ ] Same\n- [ ] Same\n';
    const { body, update } = await oneTicket(twins);
    await update(edit('Intro', 'Outro'));
    expect(await body()).toBe(twins.replace('Intro', 'Outro'));
  });

  it('refuses one moved to another place by two edits', async () => {
    const { refused } = await oneTicket(text);
    const moved = [
      { old: '- [ ] Exits 0\n', new: '' },
      { old: 'Intro.', new: '- [ ] Exits 0' },
    ];
    expect(await refused({ edit_text: moved })).toContain(COUNT);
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
