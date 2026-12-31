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
export function generator(seed: number) {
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
