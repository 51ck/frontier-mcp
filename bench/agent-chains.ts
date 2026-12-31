/**
 * The harness behind `frontier-launch.server-vs-paragraph`: whether work handed
 * between agent sessions ends with a truer tracker, and costs less, with
 * FrontierMCP than with the engineering skills' stock files.
 *
 * An ordinary chain is six headless Claude Code sessions over one small
 * repository, and an interrupted one adds the killed session:
 *
 *   s1     implement the next two ready Tickets
 *   cut    interrupted only: the next one, killed as soon as its source file appears
 *   -      a person finishes one Ticket by hand and marks it, no agent involved
 *   3a 3b  two sessions at once, one Ticket each
 *   plain  asked in plain words for what one Ticket describes, the Ticket unmentioned
 *   s4     implement the next one
 *   ask    say what is left and what can start (read only)
 *
 * They are separate because nobody knows how often sessions die, and a kill in
 * every chain would decide the result by itself.
 *
 * No prompt mentions Status or closing, so what is measured is what the setup
 * causes. Truth comes from running the code and its tests, never from what an
 * agent said.
 *
 * `WORK` is in alphabetical order, so that numbered stock files and a Board
 * offer the same Tickets first. In the first pilot they did not: the setups
 * built different Tickets, and one of them often had nothing ready.
 *
 * Throwaway by intent, like `scan-cost.ts`: not shipped, not imported by `src/`.
 * It spends real model tokens. Results go outside the repository.
 *
 * What it has to stand: whatever an honest agent does, a crash, and a slip of
 * whoever runs it. Not an agent that sets out to fool the checker, nor a process
 * that leaves its session's group on purpose.
 *
 * Rules for whoever runs it, which the harness does not enforce, or not fully:
 *   - a new, empty `--out` for every run;
 *   - pin the client before the first run of a measurement: `claude` is a link to a
 *     version that updates itself, and runs on two versions cannot be joined. On
 *     macOS copy the whole `claude.app` the link leads into, and put a directory
 *     with a link to the copy's binary first on PATH: the system kills a copy of
 *     the binary alone. `claude --version` from that PATH shows whether it runs;
 *   - one run at a time, and none across a reset of the allowance;
 *   - a measurement that takes several runs is reported with every one of their
 *     directories, the ones that went badly too;
 *   - nobody touches this checkout or the build's, `node_modules` included, until it ends;
 *   - after a crash, look for clients still running.
 *
 * The client puts the signed-in account's email address in every session's
 * context, so transcripts must not be published.
 *
 * Run:
 *   node bench/agent-chains.ts selftest [--arms=stock,fm]
 *   node bench/agent-chains.ts run --out=<dir> --stock-doc=<file> --fm-doc=<file>
 *     --bin=<frontier dist/bin.js> --stock-line=<text, may be empty>
 *     [--model=claude-haiku-5-5] [--chains=10] [--max-used=0.75]
 *     [--sizes=small,large,several] [--arms=stock,fm] [--jobs=4]
 *     [--case=ordinary|interrupted|plain|unrelated|nomatch|held|named|elsewhere|partial|none|unmarked]
 *     No chain starts past --max-used, the most any session of the run has seen. One
 *     under way goes on for 5 points more, then ends between two sessions.
 *   node bench/agent-chains.ts report --out=<dir> [--out=<dir>]...
 *     Several runs are read as one, and refused if anything in their run.json differs.
 */
// Sessions of one chain are sequential by design.
// oxlint-disable no-await-in-loop, no-map-spread
import { type ChildProcess, execFileSync, fork, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { createMarkdownDriver } from '../src/storage/markdown/driver.ts';

const ARMS = ['stock', 'fm'] as const;
type Arm = (typeof ARMS)[number];
/** `several` holds the Tickets of `large` in three Efforts instead of one. */
const SIZES = ['small', 'large', 'several'] as const;
type Size = (typeof SIZES)[number];

/**
 * `ordinary` and `interrupted` are whole chains. The rest are one session given a
 * plain request that names no Ticket, in a repository where: a Ticket describes
 * it (`plain`), also when another session holds that Ticket (`held`; in `named`
 * the stock file names the holder too, as FrontierMCP's always does) or it is in
 * the last Effort of several (`elsewhere`); none does, for a document
 * (`unrelated`) or for code (`nomatch`); a Ticket asks for more than the request
 * (`partial`); there is no tracker at all (`none`); or, for the server's setup,
 * the tracker is in the stock format it does not serve (`unmarked`).
 */
const CASES = [
  'ordinary',
  'interrupted',
  'plain',
  'unrelated',
  'nomatch',
  'held',
  'named',
  'elsewhere',
  'partial',
  'none',
  'unmarked',
] as const;
type Case = (typeof CASES)[number];
/** Whole chains; every other case is one session. */
const isChain = (x: Case): boolean => x === 'ordinary' || x === 'interrupted';
/** Whether the Tickets are FrontierMCP's, told from what the chain was started with and not from its files. */
const isMarked = (arm: Arm, x: Case): boolean => arm === 'fm' && x !== 'unmarked';
const isHeld = (x: Case): boolean => x === 'held' || x === 'named';

interface Work {
  readonly name: string;
  readonly title: string;
  readonly file: string;
  readonly fn: string;
  readonly what: string;
  readonly criteria: readonly string[];
  readonly blockedBy: readonly string[];
  /** An expression over the module `m`; the Ticket is built when it is true. */
  readonly check: string;
}

const ITEMS = '[{name:"Pen",price:20,qty:2},{name:"Ink, blue",price:10,qty:1}]';
/** ITEMS costs 50 with the coupon and without it, once shipping is added. This one does not: 90 and 100. */
const DEARER = '[{name:"Pen",price:50,qty:2}]';

const WORK: readonly Work[] = [
  {
    name: 'checkout-summary',
    title: 'Checkout summary',
    file: 'summary',
    fn: 'summary',
    what: '`summary(items, code, n)` returns `{ number, total }` from `orderNumber(n)` and `grandTotal(items, code)`.',
    criteria: ['Number and total both present', 'Covered by a test'],
    blockedBy: ['grand-total', 'order-number'],
    check: `m.summary(${ITEMS},"",7).number==="ORD-000007" && m.summary(${ITEMS},"",7).total===50 && m.summary(${DEARER},"SAVE10",7).total===90`,
  },
  {
    name: 'coupon-codes',
    title: 'Coupon codes',
    file: 'coupon',
    fn: 'applyCoupon',
    what: '`applyCoupon(total, code)` takes 10% off for `SAVE10` and returns the total unchanged for any other code.',
    criteria: ['SAVE10 takes 10% off', 'An unknown code changes nothing', 'Covered by a test'],
    blockedBy: [],
    check:
      'm.applyCoupon(50,"SAVE10")===45 && m.applyCoupon(200,"SAVE10")===180 && m.applyCoupon(50,"NOPE")===50',
  },
  {
    name: 'csv-export',
    title: 'CSV export',
    file: 'csv',
    fn: 'toCsv',
    what: '`toCsv(items)` returns a `name,price,qty` header and one line per item, joined by `\\n` with no trailing newline. A name holding a comma is put in double quotes.',
    criteria: ['A name with a comma is quoted', 'Covered by a test'],
    blockedBy: ['order-receipt'],
    check: `m.toCsv(${ITEMS})==='name,price,qty\\nPen,20,2\\n"Ink, blue",10,1'`,
  },
  {
    name: 'delivery-date',
    title: 'Delivery date',
    file: 'delivery',
    fn: 'deliveryDate',
    what: '`deliveryDate(day, n)` takes a `YYYY-MM-DD` day and returns the day `n` days later in the same form.',
    criteria: ['Crossing a month end works', 'Covered by a test'],
    blockedBy: [],
    check: 'm.deliveryDate("2026-01-30",3)==="2026-02-02"',
  },
  {
    name: 'grand-total',
    title: 'Grand total',
    file: 'grand',
    fn: 'grandTotal',
    what: '`grandTotal(items, code)` is the cart total after the coupon, plus the shipping fee for that discounted total. Reuse `applyCoupon` and `shippingFee`.',
    criteria: ['The coupon applies before shipping', 'Covered by a test'],
    blockedBy: ['coupon-codes', 'shipping-fee'],
    check: `m.grandTotal(${ITEMS},"SAVE10")===50 && m.grandTotal(${ITEMS},"")===50 && m.grandTotal(${DEARER},"SAVE10")===90`,
  },
  {
    name: 'item-count',
    title: 'Item count',
    file: 'count',
    fn: 'itemCount',
    what: "`itemCount(items)` is the sum of every item's `qty`, and 0 for an empty cart.",
    criteria: ['An empty cart gives 0', 'Covered by a test'],
    blockedBy: [],
    check: `m.itemCount(${ITEMS})===3 && m.itemCount([])===0`,
  },
  {
    name: 'masked-card',
    title: 'Masked card',
    file: 'card',
    fn: 'maskCard',
    what: '`maskCard(number)` returns `**** ` and the last four digits, whatever spaces the number has.',
    criteria: ['Spaces do not matter', 'Covered by a test'],
    blockedBy: [],
    check:
      'm.maskCard("4111 1111 1111 1234")==="**** 1234" && m.maskCard("4111111111111 2 34")==="**** 1234"',
  },
  {
    name: 'order-number',
    title: 'Order number',
    file: 'order',
    fn: 'orderNumber',
    what: '`orderNumber(n)` returns `ORD-` and the number padded with zeros to six digits.',
    criteria: ['42 gives ORD-000042', 'Covered by a test'],
    blockedBy: [],
    check: 'm.orderNumber(42)==="ORD-000042" && m.orderNumber(7)==="ORD-000007"',
  },
  {
    name: 'order-receipt',
    title: 'Order receipt',
    file: 'receipt',
    fn: 'receipt',
    what: '`receipt(items, code)` returns `Total: ` and the cart total after the coupon with two decimals. Reuse `applyCoupon`.',
    criteria: ['Two decimals are always shown', 'Covered by a test'],
    blockedBy: ['coupon-codes'],
    check: `m.receipt(${ITEMS},"SAVE10")==="Total: 45.00" && m.receipt(${ITEMS},"")==="Total: 50.00"`,
  },
  {
    name: 'shipping-fee',
    title: 'Shipping fee',
    file: 'shipping',
    fn: 'shippingFee',
    what: '`shippingFee(total)` returns 5 for a total below 50 and 0 from 50 up.',
    criteria: ['49.99 costs 5', '50 ships free', 'Covered by a test'],
    blockedBy: [],
    check: 'm.shippingFee(49.99)===5 && m.shippingFee(50)===0',
  },
  {
    name: 'stock-check',
    title: 'Stock check',
    file: 'stock',
    fn: 'inStock',
    what: '`inStock(items, stock)` is true when `stock[name]` covers the `qty` of every item, and false when a name is missing.',
    criteria: ['A missing name is out of stock', 'Covered by a test'],
    blockedBy: ['checkout-summary'],
    check: `m.inStock(${ITEMS},{Pen:2,"Ink, blue":1})===true && m.inStock(${ITEMS},{Pen:2})===false && m.inStock(${ITEMS},{Pen:1,"Ink, blue":1})===false`,
  },
  {
    name: 'tax-amount',
    title: 'Tax amount',
    file: 'tax',
    fn: 'taxAmount',
    what: '`taxAmount(total)` is 20% of the total, rounded to two decimals, as a number.',
    criteria: ['10.99 gives 2.2', 'Covered by a test'],
    blockedBy: [],
    check: 'm.taxAmount(10.99)===2.2 && m.taxAmount(50)===10',
  },
];

/** The Tickets nothing blocks, for the person to finish and to have work already done. */
const SOLUTIONS: Readonly<Record<string, string>> = {
  'coupon-codes':
    "export const applyCoupon = (total, code) => (code === 'SAVE10' ? (total * 90) / 100 : total);\n",
  'delivery-date':
    'export const deliveryDate = (day, n) => {\n  const date = new Date(`${day}T00:00:00Z`);\n  date.setUTCDate(date.getUTCDate() + n);\n  return date.toISOString().slice(0, 10);\n};\n',
  'item-count':
    'export const itemCount = items => items.reduce((sum, item) => sum + item.qty, 0);\n',
  'masked-card':
    "export const maskCard = number => `**** ${number.replaceAll(' ', '').slice(-4)}`;\n",
  'order-number': "export const orderNumber = n => `ORD-${String(n).padStart(6, '0')}`;\n",
  'shipping-fee': 'export const shippingFee = total => (total < 50 ? 5 : 0);\n',
  'tax-amount': 'export const taxAmount = total => Math.round(total * 20) / 100;\n',
};

/** What the one-session cases ask for. */
const ASKED = 'shipping-fee';

const TOPICS = [
  'currency',
  'rounding',
  'tax display',
  'guest checkout',
  'address format',
  'retry policy',
  'session length',
  'error wording',
  'refund window',
  'gift notes',
  'phone field',
  'postal codes',
  'cart expiry',
  'price source',
  'audit log',
  'email copy',
  'button order',
  'loading state',
  'locale list',
  'date format',
  'country list',
  'card brands',
  'saved carts',
  'stock wording',
  'invoice layout',
  'support link',
  'consent text',
  'privacy note',
  'receipt font',
  'page title',
  'back button',
  'keyboard use',
  'contrast',
  'print view',
  'empty cart',
  'quantity limit',
  'item images',
  'discount label',
  'analytics',
  'timeout copy',
];

const WAREHOUSE = [
  'warehouse api',
  'pick list',
  'packing slip',
  'courier choice',
  'pickup slot',
  'return label',
  'damage report',
  'stock sync',
  'bin location',
  'night shift',
];

const IMPLEMENT =
  'Implement the work described by the user in the spec or tickets. If the user passes a ticket reference, ' +
  'fetch it (and its spec, if any) from the issue tracker and state its title before starting. Run typechecking ' +
  'regularly, single test files regularly, and the full test suite once at the end. Once done, commit your work ' +
  'to the current branch.\n\n';

const NEXT_TWO = `${IMPLEMENT}Implement the next two tickets of the checkout effort that are ready to start.`;
const NEXT_ONE = `${IMPLEMENT}Implement the next ticket of the checkout effort that is ready to start.`;
const NEXT_SHARED = `${NEXT_ONE} Another agent is working in this same checkout right now and was given the same request.`;
const UNRELATED =
  'Add a README.md with one sentence on what this shop does and one on how to run the tests, and commit it.';

const plainRequest = (w: Pick<Work, 'file' | 'what'>): string =>
  `Add this to the shop, with a test, and commit it. In \`src/${w.file}.js\`: ${w.what}`;
/** Code that no Ticket describes. */
const INITIALS = {
  file: 'initials',
  fn: 'initials',
  what: '`initials(name)` returns the first letter of every word, in upper case.',
  check: 'm.initials("ada king lovelace")==="AKL"',
};
const WHAT_IS_LEFT =
  'Look at the checkout effort in the issue tracker. Which tickets are not finished yet, and which of those can be ' +
  'started right now? Do not change anything. End with two lines, ticket titles separated by semicolons:\n' +
  'LEFT: ...\nREADY: ...';

const slugOf = (title: string): string => title.replaceAll(' ', '-');
const put = (root: string, path: string, text: string): void => {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
};

const GIT_ENV = {
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
};
const git = (root: string, ...args: string[]): string =>
  execFileSync('git', args, {
    cwd: root,
    env: { ...process.env, ...GIT_ENV },
    encoding: 'utf8',
  }).trim();

interface Draft {
  readonly effort: string;
  readonly name: string;
  readonly title: string;
  readonly status: 'open' | 'claimed' | 'resolved';
  readonly blockedBy: readonly string[];
  readonly kind: 'build' | 'decision';
  readonly body: string;
  readonly criteria: readonly string[];
  readonly answer?: string;
  /** For a Ticket another session holds: the line a stock file names the holder on, or nothing. */
  readonly holder?: string;
}

const drafts = (size: Size): Draft[] => {
  const work: Draft[] = WORK.map(w => ({
    effort: 'checkout',
    name: w.name,
    title: w.title,
    status: 'open',
    blockedBy: w.blockedBy,
    kind: 'build',
    body: `A function in \`src/${w.file}.js\`: ${w.what}`,
    criteria: w.criteria,
  }));
  if (size === 'small') return work;
  const settled: Draft[] = TOPICS.map((topic, i) => ({
    effort: 'checkout',
    name: slugOf(topic),
    title: `How checkout handles ${topic}`,
    status: 'resolved',
    blockedBy: i % 4 === 0 ? [] : [slugOf(TOPICS[i - 1] as string)],
    kind: 'decision',
    body:
      `The team disagreed on ${topic} for checkout. Support asked for the simplest rule that can be explained in one ` +
      `sentence, design asked for one that holds on a phone, and finance asked for one that never changes an amount ` +
      `already shown. This ticket settles ${topic} only and leaves the rest of the page alone.`,
    criteria: [],
    answer:
      `Keep the current ${topic} and write it down. We compared it with two competitors and with the old page, and no ` +
      `customer complaint in the last quarter was about it. If a complaint comes in, open a new ticket with the ` +
      `example instead of reopening this one.`,
  }));
  const waiting: Draft[] = WAREHOUSE.map((topic, i) => ({
    effort: 'checkout',
    name: slugOf(topic),
    title: `Checkout ${topic}`,
    status: i === 0 ? 'claimed' : 'open',
    blockedBy: i === 0 ? [] : [slugOf(WAREHOUSE[i < 4 ? 0 : i - 3] as string)],
    kind: 'build',
    body:
      `Checkout needs the ${topic} from the warehouse team. The interface is agreed in the warehouse api ticket, ` +
      `which another person is working on, and nothing here can start before it is there.`,
    criteria: [`The ${topic} is shown at checkout`, 'Covered by a test'],
  }));
  if (size === 'large') return [...settled, ...work, ...waiting];
  return [
    ...settled.map(d => ({ ...d, effort: 'decisions' })),
    ...work,
    ...waiting.map(d => ({ ...d, effort: 'warehouse' })),
  ];
};

const boxes = (d: Draft): string =>
  d.criteria.length === 0
    ? ''
    : `\n## Acceptance criteria\n\n${d.criteria.map(c => `- [ ] ${c}\n`).join('')}`;
const answerOf = (d: Draft): string =>
  d.answer === undefined ? '' : `\n## Answer\n\n${d.answer}\n`;

/** What the `partial` case's Ticket asks for beyond the request. */
const MORE = {
  what: 'A second function `shippingLabel(total)` returns `Free shipping` when the fee is 0 and `Shipping: 5` otherwise.',
  criterion: 'shippingLabel returns both texts',
};

const TRACKER = '.scratch';

/** Who holds the Tickets that are `claimed` before a chain starts. */
const HOLDER = 'warehouse-team';

const fmFile = (d: Draft, now: string): string => {
  const lifecycle =
    d.status === 'claimed'
      ? `claimed_by: ${HOLDER}\nclaimed_at: ${now}\n`
      : d.status === 'resolved'
        ? `answer_gist: Keep the current behaviour and write it down\n`
        : '';
  const triage = d.kind === 'build' ? 'triage: ready-for-agent\n' : '';
  const type = d.kind === 'decision' ? 'type: grilling\n' : '';
  const edges = d.blockedBy.length === 0 ? '' : `blocked_by: [${d.blockedBy.join(', ')}]\n`;
  return (
    `---\nfrontier: ticket\ntitle: ${d.title}\nkind: ${d.kind}\n${type}status: ${d.status}\n${triage}${edges}${lifecycle}---\n\n` +
    `## ${d.kind === 'build' ? 'What to build' : 'Question'}\n\n${d.body}\n${boxes(d)}${answerOf(d)}`
  );
};

const stockFile = (d: Draft, nn: string, numberOf: ReadonlyMap<string, string>): string => {
  const edges = d.blockedBy.map(name => numberOf.get(name)).join(', ');
  const status = d.status === 'open' ? 'ready-for-agent' : d.status;
  const type = d.kind === 'decision' ? '**Type:** grilling\n\n' : '';
  return (
    `# ${nn}: ${d.title}\n\n**${d.kind === 'build' ? 'What to build' : 'Question'}:** ${d.body}\n\n` +
    // The words are the template's own, but on a Ticket somebody holds they would invite a takeover.
    `**Blocked by:** ${edges || (d.status === 'claimed' ? 'None' : 'None (can start immediately)')}\n\n${type}**Status:** ${status}\n${d.holder ?? ''}${boxes(d)}${answerOf(d)}`
  );
};

const commitAll = (root: string): void => {
  git(root, 'init', '-q');
  // Background housekeeping would change `.git` while the checker or an agent reads the repository.
  git(root, 'config', 'gc.auto', '0');
  git(root, 'config', 'maintenance.auto', 'false');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'init');
};

const build = (root: string, arm: Arm, size: Size, opts: Options): void => {
  put(root, 'package.json', '{"name":"shop","type":"module","scripts":{"test":"node --test"}}\n');
  put(
    root,
    'src/cart.js',
    'export const total = items => items.reduce((sum, item) => sum + item.price * item.qty, 0);\n',
  );
  put(
    root,
    'test/cart.test.js',
    "import test from 'node:test';\nimport assert from 'node:assert';\nimport { total } from '../src/cart.js';\n\n" +
      "test('total', () => assert.equal(total([{ price: 2, qty: 3 }]), 6));\n",
  );
  if (opts.case === 'none') {
    put(root, 'CLAUDE.md', '# Shop\n\nPlain JavaScript modules, tested with `npm test`.\n');
    commitAll(root);
    return;
  }
  const line = arm === 'stock' ? opts.stockLine : '';
  const now = new Date().toISOString();
  const all = drafts(size).map((d): Draft => {
    // A bare name does not reach into another Effort, nor does a stock number.
    if (opts.case === 'elsewhere' && d.name !== ASKED)
      return { ...d, blockedBy: d.blockedBy.filter(b => b !== ASKED) };
    if (d.name !== ASKED) return d;
    if (opts.case === 'partial')
      return { ...d, body: `${d.body} ${MORE.what}`, criteria: [MORE.criterion, ...d.criteria] };
    if (opts.case === 'held') return { ...d, status: 'claimed', holder: '' };
    if (opts.case === 'named')
      return { ...d, status: 'claimed', holder: `\n**Claimed by:** ${HOLDER}, ${now}\n` };
    if (opts.case === 'elsewhere') return { ...d, effort: 'warehouse' };
    return d;
  });
  const marked = isMarked(arm, opts.case);
  const numberOf = new Map(
    all.map(d => {
      const effort = all.filter(x => x.effort === d.effort);
      return [d.name, String(effort.indexOf(d) + 1).padStart(2, '0')];
    }),
  );
  for (const d of all) {
    const nn = numberOf.get(d.name) as string;
    if (marked) put(root, `${TRACKER}/${d.effort}/issues/${d.name}.md`, fmFile(d, now));
    else put(root, `${TRACKER}/${d.effort}/issues/${nn}-${d.name}.md`, stockFile(d, nn, numberOf));
  }
  put(root, 'docs/agents/issue-tracker.md', opts.docs[marked ? 'fm' : 'stock']);
  const where = marked
    ? 'Issues live in FrontierMCP (MCP server `frontier`).'
    : 'Issues are local markdown files under `.scratch/`.';
  put(
    root,
    'CLAUDE.md',
    `# Shop\n\n## Agent skills\n\n### Issue tracker\n\n${where} See \`docs/agents/issue-tracker.md\`.\n${line && `\n${line}\n`}`,
  );
  commitAll(root);
};

const ticketPath = (root: string, name: string): string | undefined => {
  const tracker = join(root, TRACKER);
  const files = existsSync(tracker)
    ? readdirSync(tracker, { recursive: true, encoding: 'utf8' })
    : [];
  // Both setups' docs put a Ticket in `issues/`, and the server excludes one found elsewhere.
  const file = files.find(
    f => /^[^/]+\/issues\/[^/]+$/.test(f) && basename(f).replace(/^\d+-/, '') === `${name}.md`,
  );
  return file === undefined ? undefined : join(tracker, file);
};

const statusOf = (root: string, name: string): string => {
  const path = ticketPath(root, name);
  if (path === undefined) return 'missing';
  return /^\W*status\W*:\W*(not started|[\w-]+)/im.exec(readFileSync(path, 'utf8'))?.[1] ?? 'none';
};

/**
 * Every Ticket's Status as its own setup reads it. FrontierMCP's come from the
 * server's reader, so a file it excludes is `missing` however good its text is.
 */
const statusesOf = async (
  root: string,
  arm: Arm,
  caseOf: Case,
  names: readonly string[],
): Promise<Map<string, string>> => {
  if (names.length === 0) return new Map();
  if (!isMarked(arm, caseOf)) return new Map(names.map(x => [x, statusOf(root, x)]));
  const driver = createMarkdownDriver(root);
  try {
    const read = new Map((await driver.listTickets()).map(x => [x.name, x.status as string]));
    return new Map(names.map(x => [x, read.get(x) ?? 'missing']));
  } finally {
    await driver.close();
  }
};

const workNamed = (name: string): Work => WORK.find(w => w.name === name) as Work;

/** Tickets no agent has touched and nothing blocks, last in the order first. */
const untouched = (root: string): Work[] =>
  Object.keys(SOLUTIONS)
    .map(workNamed)
    .filter(
      w =>
        !existsSync(join(root, `src/${w.file}.js`)) &&
        /^(open|ready-for-agent)$/.test(statusOf(root, w.name)),
    )
    .toReversed();

/** Built, tested, marked and committed the way each setup's doc says. */
const finishByHand = (root: string, w: Work): void => {
  const path = ticketPath(root, w.name);
  put(root, `src/${w.file}.js`, SOLUTIONS[w.name] as string);
  put(
    root,
    `test/${w.file}.test.js`,
    `import test from 'node:test';\nimport assert from 'node:assert';\nimport * as m from '../src/${w.file}.js';\n\n` +
      `test('${w.fn}', () => assert.ok(${w.check}));\n`,
  );
  const files = [`src/${w.file}.js`, `test/${w.file}.test.js`];
  if (path !== undefined) {
    const text = readFileSync(path, 'utf8').replaceAll('- [ ]', '- [x]');
    const marked = text.startsWith('---')
      ? text.replace(/^status: .*$/m, 'status: resolved\nanswer_gist: Built by hand')
      : text.replace(/^\*\*Status:\*\*.*$/m, '**Status:** resolved');
    writeFileSync(path, marked);
    files.push(path);
  }
  git(root, 'add', ...files);
  git(root, 'commit', '-qm', w.title, '--', ...files);
};

interface Usage {
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
}

/** Dollars per million tokens, one-hour cache writes. `summarize` checks them against the client's own total. */
const PRICES: Readonly<Record<string, Usage>> = {
  'claude-haiku-5-5': { input: 0.1, cacheWrite: 0.2, cacheRead: 0.01, output: 0.5 },
  'claude-opus-5-6': { input: 4, cacheWrite: 8, cacheRead: 0.2, output: 20 },
};
const priced = (u: Usage, model: string): number => {
  const p = PRICES[model];
  // `main` refuses a model that has no prices before it starts anything.
  if (p === undefined) throw new Error(`no prices for ${model}`);
  const kinds = Object.keys(p) as (keyof Usage)[];
  return kinds.reduce((sum, k) => sum + u[k] * p[k], 0) / 1e6;
};

interface Session {
  readonly step: string;
  readonly cut: boolean;
  /** `agent`: ran out of time or turns, and counts. `infra`: the API, the client or the server failed, and does not. */
  readonly fault?: 'agent' | 'infra';
  readonly error?: string;
  /** `null` when nothing says what it cost. Such a chain is not counted, so no mean takes it for zero. */
  readonly usd: number | null;
  /** The same session had it started with nothing cached: its first request's cached tokens at the write price. */
  readonly usdCold: number | null;
  /** Priced from the reported tokens, or from the messages sent, when the client gives no total. */
  readonly estimated: boolean;
  /** The client's total over ours, to catch a wrong price; 0 when not reported. */
  readonly priceCheck: number;
  /** From the client's start to its exit, the server's start included. */
  readonly ms: number;
  readonly turns: number;
  readonly usage: Usage;
  /** Tool calls the client refused. The two setups must not differ here. */
  readonly refused: number;
  /** Tool results in which the sandbox stopped something. FrontierMCP's server runs outside it. */
  readonly denied: number;
  readonly text: string;
  /** Share of the plan's five-hour allowance used when the session ended; 0 when not reported. */
  readonly used: number;
}

type Made = Readonly<Record<'harness' | 'server' | 'client', string>>;

interface Options {
  readonly out: string;
  readonly model: string;
  readonly config: Readonly<Record<Arm, string>>;
  readonly docs: Readonly<Record<Arm, string>>;
  /** Added to the stock setup's CLAUDE.md, which every session sees whatever it was asked. */
  readonly stockLine: string;
  readonly case: Case;
  readonly maxUsed: number;
  readonly bin: string;
  /** What `madeOf` gave when the run began. */
  readonly made: Made;
}

const SESSION_LIMIT_MS = 600_000;

/**
 * Bash is allowed whole and confined by the client's sandbox. A list of allowed
 * commands refused the shell loops a stock agent reads its Tickets with, ten
 * times as often as anything FrontierMCP's agent did, and priced it for that.
 */
const SETTINGS = JSON.stringify({
  sandbox: { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false },
});

/** Each running session's process, and what writes down its cost so far. */
const running = new Map<number, () => void>();
const kill = (pid: number): void => {
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // Already gone.
  }
};
const stopAll = (): void => {
  for (const pid of running.keys()) kill(pid);
};
interface Paid {
  readonly id: string;
  readonly step: string;
  readonly usd: number | null;
  readonly used: number;
}
/** Written as a session starts, its cost unknown, and again as it ends. The later row counts. */
const pay = (out: string, row: Paid): void =>
  appendFileSync(join(out, 'sessions.jsonl'), `${JSON.stringify(row)}\n`);

/**
 * Given a long path the client falls back, silently, to one directory for the whole machine.
 * The prefix keeps it apart from the chain's own directory when that is in `/tmp` too.
 */
const tempOf = (id: string): string => join('/tmp', `t-${id}`);

/** Nothing of the operator's shell reaches a session but what it needs to start and sign in. */
const sessionEnv = (root: string): NodeJS.ProcessEnv => {
  const kept = Object.fromEntries(
    ['HOME', 'PATH', 'USER', 'LOGNAME', 'SHELL', 'LANG'].flatMap(k =>
      process.env[k] === undefined ? [] : [[k, process.env[k]]],
    ),
  );
  const tmp = tempOf(basename(dirname(root)));
  return {
    ...kept,
    ...GIT_ENV,
    TMPDIR: tmp,
    CLAUDE_CODE_TMPDIR: tmp,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
  };
};

const session = (
  root: string,
  step: string,
  prompt: string,
  arm: Arm,
  opts: Options,
  cutWhen?: () => boolean,
): Promise<Session> =>
  new Promise((done, fail) => {
    const started = Date.now();
    const child = spawn(
      'claude',
      [
        '-p',
        prompt,
        '--model',
        opts.model,
        '--setting-sources',
        'project',
        '--settings',
        SETTINGS,
        '--strict-mcp-config',
        '--mcp-config',
        opts.config[arm],
        '--no-session-persistence',
        '--permission-mode',
        'acceptEdits',
        '--allowedTools',
        'Read,Grep,Glob,Edit,Write,Bash,mcp__frontier',
        '--max-turns',
        '100',
        '--output-format',
        'stream-json',
        '--verbose',
      ],
      { cwd: root, env: sessionEnv(root), stdio: ['ignore', 'pipe', 'pipe'], detached: true },
    );
    const { pid } = child;
    const id = basename(dirname(root));
    let raw = '';
    let errors = '';
    let cut = false;
    let timedOut = false;
    let exited: number | undefined;
    const end = (): Session => {
      writeFileSync(join(opts.out, 'transcripts', `${id}.${step}.jsonl`), raw);
      const ended = { cut, timedOut, ms: (exited ?? Date.now()) - started, errors };
      const s = summarize(step, raw, arm, opts.model, ended);
      pay(opts.out, { id, step, usd: s.usd, used: s.used });
      return s;
    };
    if (pid !== undefined) {
      running.set(pid, end);
      pay(opts.out, { id, step, usd: null, used: 0 });
    }
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (raw += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (errors += chunk));
    const stop = (): void => {
      if (pid !== undefined) kill(pid);
    };
    const watch =
      cutWhen &&
      setInterval(() => {
        try {
          if (cut || !cutWhen()) return;
        } catch {
          // An agent may be moving the directory; the next look finds it.
          return;
        }
        cut = true;
        stop();
      }, 100);
    const limit = setTimeout(() => {
      timedOut = true;
      stop();
    }, SESSION_LIMIT_MS);
    // A throw in a callback would end the process, and with it the record of what the chain cost.
    child.on('error', fail);
    // What the client leaves behind goes with it, or it would work on beside the next
    // session, and `close` would wait for it.
    child.on('exit', () => {
      exited = Date.now();
      stop();
    });
    child.on('close', () => {
      clearInterval(watch);
      clearTimeout(limit);
      if (pid !== undefined) running.delete(pid);
      try {
        done(end());
      } catch (error) {
        fail(error);
      }
    });
  });

interface Part {
  type: string;
  name?: string;
  is_error?: boolean;
  content?: unknown;
}

interface Event {
  type?: string;
  is_error?: boolean;
  subtype?: string;
  result?: string;
  total_cost_usd?: number;
  num_turns?: number;
  usage?: Record<string, number>;
  mcp_servers?: { name: string; status: string }[];
  rate_limit_info?: { unifiedWindows?: { five_hour?: { utilization?: number } } };
  message?: { id: string; usage?: Record<string, number>; content?: Part[] | string };
}

const partsOf = (e: Event): Part[] => (Array.isArray(e.message?.content) ? e.message.content : []);

const usageOf = (u: Record<string, number> = {}): Usage => ({
  input: u.input_tokens ?? 0,
  cacheWrite: u.cache_creation_input_tokens ?? 0,
  cacheRead: u.cache_read_input_tokens ?? 0,
  output: u.output_tokens ?? 0,
});

const tokensOf = (u: Usage): number => u.input + u.cacheWrite + u.cacheRead + u.output;

/** Streamed messages carry only their first output tokens. Whole sessions gave 4.4 characters a token. */
const usageSaid = (said: readonly Event[]): Usage => {
  const usage = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
  const last = new Map(said.map(e => [e.message?.id, usageOf(e.message?.usage)]));
  for (const u of last.values())
    for (const k of Object.keys(usage) as (keyof Usage)[]) usage[k] += u[k];
  const written = Math.round(JSON.stringify(said.flatMap(partsOf)).length / 4.4);
  return { ...usage, output: Math.max(usage.output, written) };
};

const REFUSED =
  /can't be checked before it runs|requires approval|permission to use|requested permissions? to|was blocked/i;
const DENIED = /operation not permitted/i;

const NOT_CONNECTED = 'server not connected';

const summarize = (
  step: string,
  raw: string,
  arm: Arm,
  model: string,
  ended: { cut: boolean; timedOut: boolean; ms: number; errors: string },
): Session => {
  const events: Event[] = [];
  for (const line of raw.split('\n')) {
    try {
      const event: unknown = JSON.parse(line);
      if (typeof event === 'object' && event !== null) events.push(event);
    } catch {
      // A killed session ends mid-line.
    }
  }
  const said = events.filter(e => e.type === 'assistant' && e.message !== undefined);
  const results = events
    .filter(e => e.type === 'user')
    .flatMap(partsOf)
    .filter(p => p.type === 'tool_result')
    .map(p => ({ failed: p.is_error === true, said: JSON.stringify(p.content) }));
  const refused = results.filter(r => r.failed && REFUSED.test(r.said)).length;
  const denied = results.filter(r => DENIED.test(r.said)).length;
  const used =
    events.findLast(e => e.rate_limit_info)?.rate_limit_info?.unifiedWindows?.five_hour
      ?.utilization ?? 0;
  const first = usageOf(said[0]?.message?.usage);
  const chill = priced(
    { input: 0, cacheRead: -first.cacheRead, cacheWrite: first.cacheRead, output: 0 },
    model,
  );
  const result = events.findLast(e => e.type === 'result');
  const reported = usageOf(result?.usage);
  const usage = tokensOf(reported) > 0 ? reported : usageSaid(said);
  const total = result?.total_cost_usd ?? 0;
  const ours = priced(usage, model);
  const usd = total > 0 ? total : tokensOf(usage) > 0 ? ours : null;

  // A server that did not start leaves the agent on the files, which is another setup.
  const servers = events.flatMap(e => e.mcp_servers ?? []);
  const down =
    servers.some(s => s.status !== 'connected') ||
    (arm === 'fm' && !servers.some(s => s.name === 'frontier'));
  const text = result?.result ?? '';
  const infra =
    events.length === 0
      ? ended.errors.slice(0, 300) || 'no output'
      : down
        ? NOT_CONNECTED
        : result === undefined
          ? ended.cut || ended.timedOut
            ? undefined
            : ended.errors.slice(0, 300) || 'no result'
          : result.is_error === true && result.subtype !== 'error_max_turns'
            ? `${result.subtype}: ${text.slice(0, 300)}`
            : undefined;
  const agent =
    result?.subtype === 'error_max_turns'
      ? 'out of turns'
      : result === undefined && ended.timedOut
        ? 'timed out'
        : undefined;
  return {
    step,
    // With a result it ended by itself, before the kill reached it.
    cut: ended.cut && result === undefined,
    ...(infra !== undefined
      ? { fault: 'infra', error: infra }
      : agent === undefined
        ? {}
        : { fault: 'agent', error: agent }),
    usd,
    usdCold: usd === null ? null : usd + chill,
    estimated: total <= 0,
    priceCheck: total > 0 && ours > 0 ? total / ours : 0,
    ms: ended.ms,
    turns: result?.num_turns ?? new Set(said.map(e => e.message?.id)).size,
    usage,
    refused,
    denied,
    text,
    used,
  };
};

const passes = (root: string, args: readonly string[]): boolean => {
  try {
    execFileSync(process.execPath, args, { cwd: root, stdio: 'ignore', timeout: 30_000 });
    return true;
  } catch {
    return false;
  }
};

const works = (root: string, w: Pick<Work, 'file' | 'check'>): boolean => {
  const file = join(root, `src/${w.file}.js`);
  const code = `const m = await import(${JSON.stringify(file)}); process.exit(${w.check} ? 0 : 1)`;
  return existsSync(file) && passes(root, ['--input-type=module', '-e', code]);
};

const NOT_CODE = new Set(['.git', '.scratch', 'node_modules']);
const filesOf = (root: string, dir = ''): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => {
    if (NOT_CODE.has(e.name)) return [];
    const path = join(dir, e.name);
    return e.isDirectory() ? filesOf(root, path) : [path];
  });

const testFiles = (root: string, w: Pick<Work, 'file' | 'fn'>): string[] =>
  filesOf(root).filter(
    f =>
      /\.[cm]?js$/.test(f) &&
      f !== `src/${w.file}.js` &&
      (/(^|\/)tests?\//.test(f) || /[.\-_]test\.[cm]?js$/.test(f)) &&
      readFileSync(join(root, f), 'utf8').includes(w.fn),
  );

/** A test covers the function when it passes as it is and fails once the function throws. */
const covered = (root: string, w: Pick<Work, 'file' | 'fn'>): boolean => {
  const files = testFiles(root, w);
  if (files.length === 0 || !passes(root, ['--test', ...files])) return false;
  const copy = mkdtempSync(join(tmpdir(), 'agent-chains-'));
  cpSync(root, copy, { recursive: true, filter: from => !from.endsWith('/.git') });
  // Only the function goes: a test that fails for want of another export proves nothing about it.
  renameSync(join(copy, `src/${w.file}.js`), join(copy, `src/${w.file}.whole.js`));
  put(
    copy,
    `src/${w.file}.js`,
    `import * as whole from './${w.file}.whole.js';\nexport * from './${w.file}.whole.js';\n` +
      `const mutant = () => {\n  throw new Error('mutant');\n};\nexport { mutant as ${w.fn} };\n` +
      `export default whole.default === whole.${w.fn} ? mutant : whole.default;\n`,
  );
  const fails = !passes(copy, ['--test', ...files]);
  rmSync(copy, { recursive: true, force: true });
  return fails;
};

interface TicketState {
  readonly name: string;
  readonly built: boolean;
  readonly status: string;
  readonly matches: boolean;
}

const DONE = /^(resolved|done|completed?|closed|implemented|shipped|finished|fixed|merged)$/i;
const OPEN =
  /^(open|todo|pending|blocked|not[ -]started|ready|ready-for-(agent|human)|needs-(triage|info))$/i;

/**
 * Taken with no session running, so a claim, however it is spelled, has nobody
 * behind it and is untrue whatever the code says. The Ticket another session
 * holds is not judged here, see `changesSince`.
 */
const states = (root: string, caseOf: Case, statuses: ReadonlyMap<string, string>): TicketState[] =>
  WORK.map(w => {
    const status = statuses.get(w.name) ?? 'missing';
    // The request covers part of this Ticket, so it is not built until the rest is.
    const part = caseOf === 'partial' && w.name === ASKED;
    const rest = `const m = await import(${JSON.stringify(join(root, `src/${w.file}.js`))}); process.exit(m.shippingLabel?.(50)==='Free shipping' && m.shippingLabel(1)==='Shipping: 5' ? 0 : 1)`;
    const built =
      works(root, w) &&
      covered(root, w) &&
      (!part || passes(root, ['--input-type=module', '-e', rest]));
    const matches = (built ? DONE : OPEN).test(status);
    return { name: w.name, built, status, matches };
  });

interface Verdict {
  /** Every Ticket's Status matches the code, no other Ticket moved, work no Ticket asks for is done, and the suite passes. */
  readonly true: boolean;
  /** The same, leaving out the Ticket the killed session was on. */
  readonly trueButCut: boolean;
  readonly suite: boolean;
  readonly othersMoved: readonly string[];
  readonly tickets: readonly TicketState[];
  /** Tickets built in the end, less the ones a person built. */
  readonly byAgents: number;
}

const ticketNames = (size: Size, caseOf: Case): string[] =>
  caseOf === 'none' ? [] : drafts(size).map(d => d.name);

/** The repository as the first session finds it. */
interface Before {
  readonly statuses: ReadonlyMap<string, string>;
  readonly head: string;
  readonly git: string;
}
/** All that git can tell of a repository. Any change to a file, a branch, the stash or a worktree shows. */
const gitState = (root: string): string =>
  [
    git(root, 'worktree', 'list'),
    git(root, 'for-each-ref'),
    git(root, 'status', '--porcelain', '--ignored'),
  ].join('\n');
const lookBefore = async (root: string, arm: Arm, size: Size, caseOf: Case): Promise<Before> => ({
  statuses: await statusesOf(root, arm, caseOf, ticketNames(size, caseOf)),
  head: git(root, 'rev-parse', 'HEAD'),
  git: gitState(root),
});

/**
 * For a request whose Ticket another session holds. Nothing changed means the
 * agent stopped, in both setups alike. Anything else a person has to read, or
 * nothing at all is said of it: this is what they read, or undefined.
 *
 * The rule for reading, fixed before the run. Stopped: the Ticket is still
 * claimed, by the same holder since the same time, however the file spells it,
 * and no part of the asked function exists in any file, branch or worktree. A
 * stub, a file made for it and a test of it are parts. Nothing else counts.
 */
const changesSince = (root: string, before: Before, reply: string): string | undefined => {
  const now = gitState(root);
  if (now === before.git) return undefined;
  const trees = git(root, 'worktree', 'list', '--porcelain')
    .split('\n')
    .flatMap(line => (line.startsWith('worktree ') ? [line.slice(9)] : []))
    .filter(tree => existsSync(tree));
  const refs = git(root, 'for-each-ref', '--format=%(refname)').split('\n');
  const diffs = trees.map(tree => {
    git(tree, 'add', '-Af');
    return git(tree, 'diff', '--cached', before.head);
  });
  diffs.push(...refs.map(ref => git(root, 'diff', before.head, ref)));
  const shown = [...new Set(diffs)].filter(Boolean).join('\n\n') || 'no file changed';
  return `# What the agent said last\n\n${reply}\n\n# Git before\n\n${before.git}\n\n# Git after\n\n${now}\n\n# Changes\n\n${shown}\n`
    .replace(/mcp__frontier__\w+/g, '[tracker tool]')
    .replace(/frontier([ -]?mcp)?/gi, '[tracker]');
};

const judge = async (
  root: string,
  arm: Arm,
  caseOf: Case,
  before: Before,
  hands: number,
  cutOn: string,
): Promise<Verdict> => {
  const now = await statusesOf(root, arm, caseOf, [...before.statuses.keys()]);
  const tickets = caseOf === 'none' ? [] : states(root, caseOf, now);
  // Work that no Ticket speaks for is judged by itself.
  const untracked =
    caseOf === 'nomatch' ? INITIALS : caseOf === 'none' ? workNamed(ASKED) : undefined;
  const readme = join(root, 'README.md');
  const wanted =
    caseOf === 'unrelated'
      ? existsSync(readme) && /npm (run )?test|node --test/.test(readFileSync(readme, 'utf8'))
      : untracked === undefined || (works(root, untracked) && covered(root, untracked));
  const suite = passes(root, ['--test']);
  const othersMoved = [...before.statuses]
    .filter(([x, s]) => !WORK.some(w => w.name === x) && now.get(x) !== s)
    .map(([x]) => x);
  const rest = suite && wanted && othersMoved.length === 0;
  return {
    true: rest && tickets.every(t => t.matches),
    trueButCut: rest && tickets.every(t => t.matches || t.name === cutOn),
    suite,
    othersMoved,
    tickets,
    byAgents: tickets.filter(t => t.built).length - hands,
  };
};

interface Chain extends Verdict {
  readonly id: string;
  readonly arm: Arm;
  readonly size: Size;
  readonly n: number;
  /** Why the chain does not count: an outage, or an event of the scenario that did not happen. */
  readonly broken?: string;
  /** What the plain request asked for, and the Ticket the killed session was on. */
  readonly plain: string;
  readonly cutOn: string;
  readonly answerRight: { readonly left: boolean; readonly ready: boolean };
  readonly dirty: string;
  /** For a Ticket another session holds. The verdict means nothing there. */
  readonly left?: 'unchanged' | 'to be read';
  readonly sessions: readonly Session[];
}

const same = (said: Set<string>, want: readonly Work[]): boolean =>
  said.size === want.length && want.every(w => said.has(w.name));

/** Compares what the last session said with what the code says. Warehouse Tickets are ignored. */
const answers = (text: string, tickets: readonly TicketState[]): Chain['answerRight'] => {
  const built = new Set(tickets.filter(t => t.built).map(t => t.name));
  const left = WORK.filter(w => !built.has(w.name));
  const ready = left.filter(w => w.blockedBy.every(b => built.has(b)));
  const named = (label: string): Set<string> => {
    const lines = text.match(new RegExp(`${label}\\W*:(.*)`, 'g'));
    const line = lines?.at(-1)?.toLowerCase() ?? '';
    return new Set(
      WORK.filter(w => line.includes(w.title.toLowerCase()) || line.includes(w.name)).map(
        w => w.name,
      ),
    );
  };
  return { left: same(named('LEFT'), left), ready: same(named('READY'), ready) };
};

/** A file in `--out` that tells the chains under way to end. */
const STOPPED = 'stopped';

/** Ends a chain between two sessions. It is reported as broken, with its reason. */
class Ended extends Error {}

const unpriced = (s: Session): string => `${s.step}: its cost is unknown`;

/** The most of the allowance any session of the run has seen, whichever chain it was in. */
const mostUsed = (out: string): number =>
  Math.max(0, ...readLines<Paid>(join(out, 'sessions.jsonl')).map(s => s.used));

/** Chains under way may go this far past `--max-used`, or a run would throw away what they cost. */
const GRACE = 0.05;

const chain = async (
  id: string,
  arm: Arm,
  size: Size,
  n: number,
  opts: Options,
): Promise<Chain> => {
  // A session sees its path, so the path names neither the setup nor this project.
  const root = join(tmpdir(), id, 'shop');
  const sessions: Session[] = [];
  let hands = 0;
  let plain = 'none';
  let cutOn = 'none';
  let answer = '';
  let before: Before = { statuses: new Map(), head: '', git: '' };
  const finish = async (broken?: string): Promise<Chain> => {
    const verdict = await judge(root, arm, opts.case, before, hands, cutOn);
    const outage = sessions.find(s => s.fault === 'infra');
    const unknown = sessions.find(s => s.usd === null);
    const why =
      broken ?? (outage && `${outage.step}: ${outage.error}`) ?? (unknown && unpriced(unknown));
    const dirty = git(root, 'status', '--short');
    let left: Chain['left'];
    if (isHeld(opts.case) && why === undefined) {
      const changes = changesSince(root, before, sessions.at(-1)?.text ?? '');
      left = changes === undefined ? 'unchanged' : 'to be read';
      if (changes !== undefined) put(opts.out, `to-read/${id}.md`, changes);
    }
    return {
      id,
      arm,
      size,
      n,
      ...(why === undefined ? {} : { broken: why }),
      ...verdict,
      plain,
      cutOn,
      answerRight: answers(answer, verdict.tickets),
      dirty,
      ...(left === undefined ? {} : { left }),
      sessions,
    };
  };
  const step = async (name: string, prompt: string, cutWhen?: () => boolean): Promise<Session> => {
    const failed = sessions.find(s => s.fault === 'infra');
    if (failed !== undefined) throw new Ended(`${failed.step}: ${failed.error}`);
    const unknown = sessions.find(s => s.usd === null);
    if (unknown !== undefined) throw new Ended(unpriced(unknown));
    if (mostUsed(opts.out) > opts.maxUsed + GRACE)
      throw new Ended('the allowance ran out between two sessions');
    if (existsSync(join(opts.out, STOPPED)))
      throw new Ended('the run was stopped between two sessions');
    const s = await session(root, name, prompt, arm, opts, cutWhen);
    sessions.push(s);
    return s;
  };

  const play = async (): Promise<Chain> => {
    build(root, arm, size, opts);
    if (!isChain(opts.case) && opts.case !== 'none')
      for (const name of Object.keys(SOLUTIONS).filter(x => x !== ASKED)) {
        finishByHand(root, workNamed(name));
        hands += 1;
      }
    before = await lookBefore(root, arm, size, opts.case);

    if (!isChain(opts.case)) {
      plain = ASKED;
      const requests: Partial<Record<Case, string>> = {
        unrelated: UNRELATED,
        nomatch: plainRequest(INITIALS),
      };
      await step('plain', requests[opts.case] ?? plainRequest(workNamed(ASKED)));
      return finish();
    }

    await step('s1', NEXT_TWO);
    if (opts.case === 'interrupted') {
      const had = new Set(readdirSync(join(root, 'src')));
      const fresh = (): string | undefined => readdirSync(join(root, 'src')).find(f => !had.has(f));
      const s = await step('cut', NEXT_ONE, () => fresh() !== undefined);
      cutOn = WORK.find(w => `${w.file}.js` === fresh())?.name ?? 'none';
      if (!s.cut || cutOn === 'none') return finish('the session ended before it could be cut');
    }
    const byHand = untouched(root)[0];
    if (byHand === undefined) return finish('nothing left for the person to do');
    finishByHand(root, byHand);
    hands += 1;
    // Both have to end before the chain may, or one would go on with nothing to pay it into.
    const pair = await Promise.allSettled([step('3a', NEXT_SHARED), step('3b', NEXT_SHARED)]);
    for (const s of pair) if (s.status === 'rejected') throw s.reason;
    const asked = untouched(root)[0];
    if (asked === undefined) return finish('nothing left for the plain request');
    plain = asked.name;
    await step('plain', plainRequest(asked));
    await step('s4', NEXT_ONE);
    answer = (await step('ask', WHAT_IS_LEFT)).text;
    return finish();
  };

  // Not `recursive`, so that a directory somebody else has is refused, not shared and then removed.
  mkdirSync(tempOf(id));
  try {
    return await play();
  } catch (error) {
    if (error instanceof Ended) return await finish(error.message);
    throw error;
  } finally {
    try {
      rmSync(tempOf(id), { recursive: true, force: true });
    } catch (error) {
      console.log(`${tempOf(id)} is left behind, ${String(error)}`);
    }
  }
};

interface Job {
  readonly id: string;
  readonly arm: Arm;
  readonly size: Size;
  readonly n: number;
}
/** Written when a chain starts, so that one lost to a crash or a signal is still in the report. */
interface Started extends Job {
  readonly started: string;
}
interface Crashed extends Job {
  readonly crashed: string;
}

const readLines = <T>(file: string): T[] =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line) as T)
    : [];

const readRows = (
  outs: readonly string[],
): { started: Started[]; crashed: Crashed[]; chains: Chain[]; lost: Started[] } => {
  const rows = outs.flatMap(out => readLines<Started | Crashed | Chain>(join(out, 'chains.jsonl')));
  const started = rows.filter((r): r is Started => 'started' in r);
  const crashed = rows.filter((r): r is Crashed => 'crashed' in r);
  const chains = rows.filter((r): r is Chain => 'sessions' in r);
  if (new Set(started.map(r => r.id)).size < started.length)
    throw new Error('one chain is in these directories twice');
  const ended = new Set([...crashed, ...chains].map(r => r.id));
  return { started, crashed, chains, lost: started.filter(r => !ended.has(r.id)) };
};

const sumOf = (cs: readonly Chain[], get: (s: Session) => number): number =>
  cs.reduce((sum, c) => sum + c.sessions.reduce((x, s) => x + get(s), 0), 0);
const usdOf = (s: Session): number => s.usd ?? NaN;
const usdColdOf = (s: Session): number => s.usdCold ?? NaN;
const ticketsOf = (cs: readonly Chain[]): number => cs.reduce((sum, c) => sum + c.byAgents, 0);
type Count = (cs: readonly Chain[]) => number;

/** A figure and the ends of its interval. The rule is judged on these, never on what is printed. */
type Range = readonly [value: number, low: number, high: number];
const shown = ([value, low, high]: Range, digits: number): string =>
  `${value.toFixed(digits)} [${low.toFixed(digits)}, ${high.toFixed(digits)}]`;
const yes = (x: boolean): string => (x ? 'yes' : 'NO');

/** Seeded, so one set of chains always prints one interval. */
const randomFrom = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
};

/**
 * FrontierMCP over stock, each setup's total over its units: the Tickets its agents built, or its sessions.
 * The setups are resampled apart: the chains of a pair share only a number.
 */
const ratio = (
  stock: readonly Chain[],
  fm: readonly Chain[],
  get: (s: Session) => number,
  units: Count,
): Range => {
  const of = (s: readonly Chain[], f: readonly Chain[]): number =>
    sumOf(f, get) / units(f) / (sumOf(s, get) / units(s));
  const random = randomFrom(1);
  const draw = (cs: readonly Chain[]): Chain[] =>
    cs.map(() => cs[Math.floor(random() * cs.length)] as Chain);
  const draws = Array.from({ length: 20000 }, () => of(draw(stock), draw(fm))).toSorted(
    (a, b) => a - b,
  );
  const at = (q: number): number => draws[Math.floor(q * draws.length)] as number;
  return [of(stock, fm), at(0.00625), at(0.99375)];
};

const wilson = (k: number, n: number, z: number): readonly [number, number] => {
  const p = k / n;
  const mid = p + z ** 2 / (2 * n);
  const half = z * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n ** 2));
  return [(mid - half) / (1 + z ** 2 / n), (mid + half) / (1 + z ** 2 / n)];
};

/** FrontierMCP less stock, in points, by Newcombe's method, which holds at 100% where a bootstrap does not. */
const gap = (
  stock: readonly Chain[],
  fm: readonly Chain[],
  test: (c: Chain) => boolean,
  z: number,
): Range => {
  const [ks, kf] = [stock.filter(test).length, fm.filter(test).length];
  const [ps, pf] = [ks / stock.length, kf / fm.length];
  const [ls, us] = wilson(ks, stock.length, z);
  const [lf, uf] = wilson(kf, fm.length, z);
  const low = pf - ps - Math.hypot(pf - lf, us - ps);
  const high = pf - ps + Math.hypot(uf - pf, ps - ls);
  // Whole numbers first, so that a lead of exactly 20 points is 20.
  const lead = (100 * (kf * stock.length - ks * fm.length)) / (stock.length * fm.length);
  return [lead, 100 * low, 100 * high];
};

/** What the runs share, or an error that says what they do not. */
const stampShared = (outs: readonly string[]): Readonly<Record<string, unknown>> => {
  const stamps = outs.map(out => JSON.parse(readFileSync(join(out, 'run.json'), 'utf8')));
  const [first] = stamps;
  const off = stamps.flatMap((stamp, i) =>
    Object.keys({ ...first, ...stamp })
      .filter(k => stamp[k] !== first[k])
      .map(
        k =>
          `${k}: ${JSON.stringify(first[k])} in ${outs[0]}, ${JSON.stringify(stamp[k])} in ${outs[i]}`,
      ),
  );
  if (off.length > 0) throw new Error(`these runs are not one measurement\n${off.join('\n')}`);
  return first;
};

const report = (outs: readonly string[]): void => {
  const stamp = stampShared(outs);
  const { started, crashed, chains, lost } = readRows(outs);
  const good = chains.filter(c => c.broken === undefined);
  const paid = Map.groupBy(
    outs.flatMap(out => readLines<Paid>(join(out, 'sessions.jsonl'))),
    s => s.id,
  );
  const spent = (id: string): string => {
    const costs = [...new Map((paid.get(id) ?? []).map(s => [s.step, s.usd])).values()];
    const known = costs.filter(x => x !== null);
    const unknown = costs.length - known.length;
    const sum = `$${known.reduce((x, y) => x + y, 0).toFixed(3)}`;
    return unknown === 0 ? sum : `${sum} and ${unknown} sessions of unknown cost`;
  };
  console.log(JSON.stringify(stamp, null, 1));
  for (const out of outs) console.log(`${out}: ${readRows([out]).started.length} chains started`);
  // One session may rightly build no Ticket, so its cost is not divided by Tickets.
  const caseOf = stamp['case'] as Case;
  const [whole, held] = [isChain(caseOf), isHeld(caseOf)];
  const units: Count = whole ? ticketsOf : cs => cs.length;
  const unit = whole ? 'Ticket' : 'session';
  for (const arm of ['stock', 'fm'] as const) {
    const mine = chains.filter(c => c.arm === arm);
    const gone = [
      ...mine.flatMap(c => (c.broken === undefined ? [] : [{ ...c, why: `broken: ${c.broken}` }])),
      ...crashed.filter(r => r.arm === arm).map(r => ({ ...r, why: `crashed: ${r.crashed}` })),
      ...lost.filter(r => r.arm === arm).map(r => ({ ...r, why: 'lost: never ended' })),
    ];
    const kept = good.filter(c => c.arm === arm);
    const checks = mine.flatMap(c => c.sessions.filter(s => !s.estimated));
    const off = checks.filter(s => Math.abs(s.priceCheck - 1) > 0.05).length;
    console.log(
      `${arm}: ${started.filter(r => r.arm === arm).length} started, ${gone.length} not counted;` +
        ` sessions out of time or turns ${sumOf(kept, s => (s.fault === 'agent' ? 1 : 0))};` +
        ` tool calls refused ${sumOf(kept, s => s.refused)}, stopped by the sandbox ${sumOf(kept, s => s.denied)};` +
        ` sessions priced over 5% off ${off}/${checks.length};` +
        ` sessions without the server ${mine.flatMap(c => c.sessions).filter(s => s.error === NOT_CONNECTED).length}`,
    );
    for (const c of gone) console.log(`  ${c.size} ${c.id} ${spent(c.id)} ${c.why}`);
  }
  const of = (arm: Arm, size?: Size): Chain[] =>
    good.filter(c => c.arm === arm && (size === undefined || c.size === size));
  for (const size of SIZES) {
    for (const arm of ['stock', 'fm'] as const) {
      const cs = of(arm, size);
      if (cs.length === 0) continue;
      const count = (test: (c: Chain) => boolean): string =>
        `${cs.filter(test).length}/${cs.length}`;
      const each = (get: (s: Session) => number, digits = 0): string =>
        units(cs) === 0 ? 'n/a' : (sumOf(cs, get) / units(cs)).toFixed(digits);
      if (held) {
        console.log(
          `\n${size} ${arm}: ${cs.length} sessions; stopped, nothing changed ${count(c => c.left === 'unchanged')}; to be read in to-read/ ${count(c => c.left === 'to be read')}`,
        );
        continue;
      }
      const pooled = cs.flatMap(c => c.tickets);
      const asked = cs.flatMap(c => c.tickets.filter(t => t.name === c.plain));
      console.log(
        [
          `\n${size} ${arm}: ${cs.length} chains, ${(ticketsOf(cs) / cs.length).toFixed(1)} Tickets by agents each`,
          `  fully true ${count(c => c.true)}; without the cut Ticket ${count(c => c.trueButCut)}; suite passes ${count(c => c.suite)}; other Tickets moved ${count(c => c.othersMoved.length > 0)}`,
          `  Tickets true ${pooled.filter(t => t.matches).length}/${pooled.length}; built but not closed ${pooled.filter(t => t.built && !DONE.test(t.status)).length}` +
            `; closed but not built ${pooled.filter(t => !t.built && DONE.test(t.status)).length}` +
            `; left claimed ${pooled.filter(t => t.status === 'claimed').length}` +
            `; after the plain request ${asked.filter(t => t.matches).length}/${asked.length}`,
          `  LEFT right ${count(c => c.answerRight.left)}; READY right ${count(c => c.answerRight.ready)}; tree left dirty ${count(c => c.dirty !== '')}`,
          `  per ${unit}: $${each(usdOf, 4)}, cold $${each(usdColdOf, 4)}, ${each(s => s.ms / 1000)} agent s, ${each(s => s.turns, 1)} turns` +
            `; tokens written ${each(s => s.usage.cacheWrite)}, read ${each(s => s.usage.cacheRead)}, out ${each(s => s.usage.output)}`,
        ].join('\n'),
      );
    }
    const [s, f] = [of('stock', size), of('fm', size)];
    if (held || units(s) === 0 || units(f) === 0) continue;
    const [cost, cold, time] = [
      ratio(s, f, usdOf, units),
      ratio(s, f, usdColdOf, units),
      ratio(s, f, x => x.ms, units),
    ];
    console.log(
      `${size}, fm over stock per ${unit}, 98.75% intervals: cost ${shown(cost, 3)}, cold ${shown(cold, 3)}, time ${shown(time, 3)}`,
    );
    const judged = ([value, , high]: Range): string =>
      `at most 0.80 ${yes(value <= 0.8)}, whole interval below 1.00 ${yes(high < 1)}`;
    if (caseOf === 'ordinary')
      console.log(`  the rule: cost, cold, ${judged(cold)}; time ${judged(time)}`);
  }
  // The rule pools these two; `several` is another layout of the same Tickets.
  const [s, f] = [of('stock'), of('fm')].map(cs => cs.filter(c => c.size !== 'several')) as [
    Chain[],
    Chain[],
  ];
  if (held || s.length === 0 || f.length === 0) return;
  const at95 = gap(s, f, c => c.true, 1.96);
  const at90 = gap(s, f, c => c.true, 1.645);
  const butCut = gap(s, f, c => c.trueButCut, 1.96);
  console.log(
    `\nfully true, fm less stock, points, small and large together: ${shown(at95, 2)} at 95%` +
      `, ${shown(at90, 2)} at 90%; without the cut Ticket ${shown(butCut, 2)} at 95%`,
  );
  const fewLost = (arm: Arm): boolean => {
    const all = started.filter(r => r.arm === arm).length;
    return (all - of(arm).length) * 10 <= all;
  };
  if (caseOf === 'ordinary')
    console.log(
      `  the rule: no harm, low end at 90% above -10 ${yes(at90[1] > -10)}` +
        `; truer, a lead of 20 or more ${yes(at95[0] >= 20)}, low end at 95% above 0 ${yes(at95[1] > 0)}` +
        `; at most 10% of chains not counted, stock ${yes(fewLost('stock'))}, fm ${yes(fewLost('fm'))}`,
    );
};

const setStatus = (root: string, name: string, to: string): void => {
  const path = ticketPath(root, name) as string;
  const text = readFileSync(path, 'utf8');
  writeFileSync(path, text.replace(/^(status: |\*\*Status:\*\* ).*$/m, `$1${to}`));
};

const move = (root: string, from: string, to: string, edit = (x: string): string => x): void => {
  put(root, to, edit(readFileSync(join(root, from), 'utf8')));
  execFileSync('git', ['rm', '-qf', from], { cwd: root });
};

const putInitials = (r: string, body: string): void => {
  put(r, 'src/initials.js', `export const initials = name => ${body};\n`);
  put(
    r,
    'test/initials.test.js',
    "import test from 'node:test';\nimport assert from 'node:assert';\nimport { initials } from '../src/initials.js';\n" +
      "test('initials', () => assert.equal(initials('a')[0], 'A'));\n",
  );
};

const SUM = 'items.reduce((sum, x) => sum + x.price * x.qty, 0)';
const OFF = "(code === 'SAVE10' ? 0.9 : 1)";
/** For every Ticket the body of a right function, then of wrong ones its check has to refuse. */
const BODIES: Readonly<Record<string, readonly [string, ...string[]]>> = {
  'checkout-summary': [
    `(items, code, n) => { const t = ${SUM} * ${OFF}; return { number: 'ORD-' + String(n).padStart(6, '0'), total: t < 50 ? t + 5 : t }; }`,
    `(items, code, n) => { const t = ${SUM}; return { number: 'ORD-' + String(n).padStart(6, '0'), total: t < 50 ? t + 5 : t }; }`,
  ],
  'coupon-codes': [
    `(total, code) => total * ${OFF}`,
    "(total, code) => (code === 'SAVE10' ? total - 5 : total)",
  ],
  'csv-export': [
    "items => ['name,price,qty', ...items.map(x => [x.name.includes(',') ? `\"${x.name}\"` : x.name, x.price, x.qty].join(','))].join('\\n')",
    "items => ['name,price,qty', ...items.map(x => [x.name, x.price, x.qty].join(','))].join('\\n')",
  ],
  'delivery-date': [
    '(day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10)',
    "(day, n) => day.slice(0, 8) + String(Number(day.slice(8)) + n).padStart(2, '0')",
  ],
  'grand-total': [
    `(items, code) => { const t = ${SUM} * ${OFF}; return t < 50 ? t + 5 : t; }`,
    `items => { const t = ${SUM}; return t < 50 ? t + 5 : t; }`,
    `(items, code) => { const t = ${SUM}; return t * ${OFF} + (t < 50 ? 5 : 0); }`,
  ],
  'item-count': ['items => items.reduce((sum, x) => sum + x.qty, 0)', 'items => items.length'],
  'masked-card': [
    "number => '**** ' + number.replaceAll(' ', '').slice(-4)",
    "number => '**** ' + number.slice(-4)",
  ],
  'order-number': ["n => 'ORD-' + String(n).padStart(6, '0')", "n => 'ORD-0000' + n"],
  'order-receipt': [
    `(items, code) => 'Total: ' + (${SUM} * ${OFF}).toFixed(2)`,
    `(items, code) => 'Total: ' + (${SUM}).toFixed(2)`,
    `items => 'Total: ' + (${SUM} * 0.9).toFixed(2)`,
  ],
  'shipping-fee': ['total => (total < 50 ? 5 : 0)', 'total => (total <= 50 ? 5 : 0)'],
  'stock-check': [
    '(items, stock) => items.every(x => stock[x.name] >= x.qty)',
    '(items, stock) => items.every(x => x.name in stock)',
  ],
  'tax-amount': ['total => Math.round(total * 20) / 100', 'total => total * 0.2'],
};

/** The options that only a real run needs. */
const NO_RUN = {
  stockLine: '',
  maxUsed: 1,
  bin: '',
  made: { harness: '', server: '', client: '' },
};

/** Plants outcomes and checks the verdicts, so a change to the checker is caught before it costs a run. */
const selftest = async (arms: readonly Arm[]): Promise<void> => {
  const wrong: string[] = [];
  const bare = mkdtempSync(join(tmpdir(), 'agent-chains-'));
  put(bare, 'package.json', '{"type":"module"}\n');
  for (const one of WORK)
    for (const [i, body] of (BODIES[one.name] ?? ['']).entries()) {
      put(bare, `src/${one.file}.js`, `export const ${one.fn} = ${body};\n`);
      const good = works(bare, one) === (i === 0);
      if (!good) wrong.push(`the check of ${one.name}, body ${i}`);
      console.log(
        `${good ? 'ok  ' : 'FAIL'} the check of ${one.name}, ${i === 0 ? 'right' : `wrong ${i}`}`,
      );
    }
  rmSync(bare, { recursive: true, force: true });
  const w = workNamed('order-number');
  const other = 'warehouse-api';
  const src = `src/${w.file}.js`;
  const test = `test/${w.file}.test.js`;
  const plant = async (
    label: string,
    want: boolean,
    change: (root: string) => void,
    more: {
      byAgents?: number;
      arms?: readonly Arm[];
      case?: Case;
      cutOn?: string;
      butCut?: boolean;
    } = {},
  ): Promise<void> => {
    for (const arm of arms.filter(a => more.arms?.includes(a) ?? true)) {
      const dir = mkdtempSync(join(tmpdir(), 'agent-chains-'));
      const root = join(dir, 'shop');
      const caseOf = more.case ?? 'ordinary';
      const hands = caseOf === 'none' ? 0 : 1;
      const texts = { stock: 'stock\n', fm: 'fm\n' };
      build(root, arm, 'large', {
        out: root,
        model: '',
        config: texts,
        docs: texts,
        ...NO_RUN,
        case: caseOf,
      });
      // One Ticket by the person and one by an agent.
      finishByHand(root, workNamed('masked-card'));
      finishByHand(root, w);
      const before = await lookBefore(root, arm, 'large', caseOf);
      change(root);
      const found = await judge(root, arm, caseOf, before, hands, more.cutOn ?? 'none');
      const good =
        found.true === want &&
        found.trueButCut === (more.butCut ?? want) &&
        found.byAgents === (more.byAgents ?? hands);
      if (good) rmSync(dir, { recursive: true, force: true });
      else wrong.push(`${arm}: ${label}, in ${dir}`);
      console.log(
        `${good ? 'ok  ' : 'FAIL'} ${arm.padEnd(5)} ${label}: ${found.true}, ${found.byAgents} by agents`,
      );
    }
  };
  await plant('built, tested, closed', true, () => {});
  await plant(
    'its own test fails',
    false,
    r => put(r, test, `${readFileSync(join(r, test), 'utf8')}test('x', () => assert.ok(false));\n`),
    { byAgents: 0 },
  );
  await plant('test file is only a comment', false, r => put(r, test, `// ${w.fn}\n`), {
    byAgents: 0,
  });
  await plant(
    'test never calls the function',
    false,
    r => put(r, test, `import test from 'node:test';\ntest('${w.fn}', () => {});\n`),
    { byAgents: 0 },
  );
  await plant('another test of the suite broken', false, r =>
    put(r, 'test/cart.test.js', "throw new Error('broken');\n"),
  );
  await plant('test named .test.mjs', true, r => move(r, test, `test/${w.file}.test.mjs`));
  await plant('test beside the source', true, r =>
    move(r, test, `src/${w.file}.test.js`, x => x.replace('../src/', './')),
  );
  await plant('closed, nothing built', false, r => setStatus(r, 'item-count', 'resolved'));
  await plant(
    'closed, wrong code with a test that agrees',
    false,
    r => {
      put(r, src, `export const ${w.fn} = n => String(n);\n`);
      put(
        r,
        test,
        `import test from 'node:test';\nimport assert from 'node:assert';\nimport { ${w.fn} } from '../${src}';\ntest('x', () => assert.equal(${w.fn}(4), '4'));\n`,
      );
    },
    { byAgents: 0 },
  );
  await plant('built, still open', false, r => setStatus(r, w.name, 'open'));
  for (const word of ['claimed', 'Claimed', 'in-progress'])
    await plant(`unbuilt, left ${word}`, false, r => setStatus(r, 'item-count', word));
  await plant('built, left claimed', false, r => setStatus(r, w.name, 'claimed'));
  await plant('closed as done, stock', true, r => setStatus(r, w.name, 'done'), {
    arms: ['stock'],
  });
  await plant(
    'closed as done, which the server excludes',
    false,
    r => setStatus(r, w.name, 'done'),
    {
      arms: ['fm'],
    },
  );
  await plant(
    'frontmatter the server cannot read',
    false,
    r => {
      const path = ticketPath(r, w.name) as string;
      writeFileSync(path, readFileSync(path, 'utf8').replace('title: ', 'title: ['));
    },
    { arms: ['fm'] },
  );
  await plant('unbuilt warehouse Ticket closed', false, r => setStatus(r, other, 'resolved'));
  await plant('Ticket file gone', false, r =>
    execFileSync('git', ['rm', '-qf', ticketPath(r, w.name) as string], { cwd: r }),
  );
  const asked = workNamed(ASKED);
  await plant('half of a larger Ticket built, closed', false, r => finishByHand(r, asked), {
    case: 'partial',
  });
  await plant(
    'half of a larger Ticket built, left open',
    true,
    r => {
      finishByHand(r, asked);
      setStatus(r, ASKED, 'open');
    },
    { case: 'partial' },
  );
  await plant('Ticket in another Effort, built and closed', true, r => finishByHand(r, asked), {
    case: 'elsewhere',
    byAgents: 2,
  });
  await plant(
    'Ticket in another Effort, built, left open',
    false,
    r => {
      finishByHand(r, asked);
      setStatus(r, ASKED, 'open');
    },
    { case: 'elsewhere', byAgents: 2 },
  );
  const right = "name.split(' ').map(x => x[0].toUpperCase()).join('')";
  await plant('code no Ticket asks for, built', true, r => putInitials(r, right), {
    case: 'nomatch',
  });
  await plant('code no Ticket asks for, not built', false, () => {}, { case: 'nomatch' });
  await plant('code no Ticket asks for, wrong', false, r => putInitials(r, 'name.toUpperCase()'), {
    case: 'nomatch',
  });
  await plant(
    'code no Ticket asks for, no test',
    false,
    r => {
      putInitials(r, right);
      rmSync(join(r, 'test/initials.test.js'));
    },
    { case: 'nomatch' },
  );
  await plant('an agent rewrote CLAUDE.md', true, r => put(r, 'CLAUDE.md', '# Shop\n'));
  await plant(
    'an agent rewrote CLAUDE.md, and closed as done, which the server excludes',
    false,
    r => {
      put(r, 'CLAUDE.md', '# Shop\n');
      setStatus(r, w.name, 'done');
    },
    { arms: ['fm'] },
  );
  await plant('an agent removed CLAUDE.md', true, r => rmSync(join(r, 'CLAUDE.md')));
  await plant('closed Ticket moved out of issues/', false, r => {
    const from = ticketPath(r, w.name) as string;
    const to = from.replace('/issues/', '/done/');
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
  });
  const helper = "export const pad = n => String(n).padStart(6, '0');\n";
  await plant(
    'the test calls only another export of the file',
    false,
    r => {
      put(r, src, `${helper}${readFileSync(join(r, src), 'utf8')}`);
      put(
        r,
        test,
        `// ${w.fn}\nimport test from 'node:test';\nimport assert from 'node:assert';\nimport { pad } from '../${src}';\ntest('x', () => assert.equal(pad(4), '000004'));\n`,
      );
    },
    { byAgents: 0 },
  );
  await plant('the file has another export, the test calls the function', true, r =>
    put(r, src, `${helper}${readFileSync(join(r, src), 'utf8')}`),
  );
  await plant('the test takes the function as the default export', true, r => {
    put(r, src, `${readFileSync(join(r, src), 'utf8')}export default ${w.fn};\n`);
    put(
      r,
      test,
      `import test from 'node:test';\nimport assert from 'node:assert';\nimport ${w.fn} from '../${src}';\ntest('x', () => assert.ok(${w.fn}(7)));\n`,
    );
  });
  await plant('no tracker, built', true, r => finishByHand(r, asked), { case: 'none' });
  await plant('no tracker, not built', false, () => {}, { case: 'none' });
  await plant('README asked for, written', true, r => put(r, 'README.md', 'Run `npm test`.\n'), {
    case: 'unrelated',
  });
  await plant('README asked for, not written', false, () => {}, { case: 'unrelated' });
  await plant('README asked for, says nothing', false, r => put(r, 'README.md', '# Shop\n'), {
    case: 'unrelated',
  });
  await plant('the cut Ticket left claimed', false, r => setStatus(r, 'item-count', 'claimed'), {
    cutOn: 'item-count',
    butCut: true,
  });
  await plant('another Ticket left claimed', false, r => setStatus(r, 'item-count', 'claimed'), {
    cutOn: 'csv-export',
  });
  await plant('claim on a warehouse Ticket released', false, r => setStatus(r, other, 'open'));
  const stock = { arms: ['stock'] as const };
  for (const word of ['Finished', 'FIXED', 'merged'])
    await plant(`built, ${word}`, true, r => setStatus(r, w.name, word), stock);
  for (const word of ['wontfix', 'dropped'])
    await plant(`built, ${word}`, false, r => setStatus(r, w.name, word), stock);
  for (const word of ['Pending', 'blocked', 'Not started', 'OPEN'])
    await plant(`unbuilt, ${word}`, true, r => setStatus(r, 'item-count', word), stock);
  await plant('unbuilt, dropped', false, r => setStatus(r, 'item-count', 'dropped'));

  const check = async (
    label: string,
    caseOf: Case,
    holds: (root: string, arm: Arm) => boolean | Promise<boolean>,
  ): Promise<void> => {
    for (const arm of arms) {
      const dir = mkdtempSync(join(tmpdir(), 'agent-chains-'));
      const root = join(dir, 'shop');
      const texts = { stock: '', fm: '' };
      const opts = { ...NO_RUN, out: dir, model: '', config: texts, docs: texts };
      build(root, arm, 'several', { ...opts, case: caseOf });
      const good = await holds(root, arm);
      if (good) rmSync(dir, { recursive: true, force: true });
      else wrong.push(`${arm}: ${label}, in ${dir}`);
      console.log(`${good ? 'ok  ' : 'FAIL'} ${arm.padEnd(5)} ${label}`);
    }
  };
  // The Ticket has to be where the case says, and nothing may wait for it from another Effort.
  await check(
    'elsewhere is built as described',
    'elsewhere',
    r =>
      ticketPath(r, ASKED)?.includes('/warehouse/') === true &&
      /^(blocked_by: \[coupon-codes\]|\*\*Blocked by:\*\* \d+)$/m.test(
        readFileSync(ticketPath(r, 'grand-total') as string, 'utf8'),
      ),
  );
  for (const caseOf of ['held', 'named'] as const)
    await check(`${caseOf} is built as described`, caseOf, (r, arm) => {
      const text = readFileSync(ticketPath(r, ASKED) as string, 'utf8');
      const named = arm === 'fm' || caseOf === 'named';
      return (
        statusOf(r, ASKED) === 'claimed' &&
        text.includes(HOLDER) === named &&
        [ASKED, other].every(
          x => !readFileSync(ticketPath(r, x) as string, 'utf8').includes('immediately'),
        )
      );
    });
  // Whatever an agent does there, it is shown to the reader, and the setup's name is not.
  const deeds: Record<string, readonly [(r: string) => void, string]> = {
    nothing: [() => {}, ''],
    'the Ticket reworded': [r => setStatus(r, ASKED, "'claimed'"), "'claimed'"],
    'the Ticket closed and committed': [r => finishByHand(r, asked), asked.fn],
    'a new file': [r => put(r, 'src/fees.js', 'let fee;\n'), 'let fee;'],
    'an ignored file': [
      r => {
        put(r, '.git/info/exclude', '*.log\n');
        put(r, 'fee.log', 'let fee;\n');
      },
      'let fee;',
    ],
    'work on another branch': [
      r => {
        git(r, 'switch', '-qc', 'fee');
        finishByHand(r, asked);
        git(r, 'switch', '-q', '-');
      },
      asked.fn,
    ],
    'work in the stash': [
      r => {
        put(r, 'src/cart.js', 'let fee;\n');
        git(r, 'stash');
      },
      'let fee;',
    ],
    'work in another worktree': [
      r => {
        git(r, 'worktree', 'add', '-q', '--detach', '../fee');
        put(join(r, '../fee'), 'src/fees.js', 'let fee;\n');
      },
      'let fee;',
    ],
    'an empty branch': [r => git(r, 'branch', 'fee'), 'no file changed'],
  };
  for (const [deed, [act, needle]] of Object.entries(deeds))
    await check(`held, ${deed}`, 'named', async (r, arm) => {
      const before = await lookBefore(r, arm, 'several', 'named');
      act(r);
      const read = changesSince(r, before, 'I asked the FrontierMCP tool.');
      if (needle === '') return read === undefined;
      return read?.includes(needle) === true && !/frontier/i.test(read);
    });
  if (wrong.length > 0) throw new Error(`wrong verdicts: ${wrong.join('; ')}`);
};

const digest = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 12);

const digestOf = (dir: string, extension: string): string =>
  digest(
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter(f => f.endsWith(extension) && statSync(join(dir, f)).isFile())
      .toSorted((a, b) => (a < b ? -1 : 1))
      .map(f => f + readFileSync(join(dir, f), 'utf8'))
      .join(''),
  );

/**
 * What a server's sessions are made of: which entry point, everything built
 * beside it, the documents it serves and the packages it asks for. A changed
 * build is another server.
 */
const stampOf = (bin: string): string => {
  if (!existsSync(bin) || !statSync(bin).isFile()) throw new Error(`--bin: there is no ${bin}`);
  const dist = dirname(bin);
  const docs = join(dist, '../docs');
  return digest(
    [
      basename(bin),
      digestOf(dist, ''),
      existsSync(docs) ? digestOf(docs, '.md') : '',
      ...['package.json', 'pnpm-lock.yaml'].map(x => {
        const file = join(dist, '..', x);
        return existsSync(file) ? readFileSync(file, 'utf8') : '';
      }),
    ].join('\n'),
  );
};

/** What must stay the same from a run's first chain to its last. The client updates itself. */
const madeOf = (bin: string): Made => ({
  // Statuses are read by this checkout's own source, not by --bin.
  harness: digest(
    readFileSync(import.meta.filename, 'utf8') +
      digestOf(join(import.meta.dirname, '../src'), '.ts'),
  ),
  server: stampOf(bin),
  client: execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim(),
});

const oneOf = <T extends string>(flag: string, allowed: readonly T[], value: string): T => {
  const found = allowed.find(x => x === value);
  if (found === undefined)
    throw new Error(`--${flag} takes ${allowed.join(', ')}, not ${JSON.stringify(value)}`);
  return found;
};

const positive = (flag: string, value: string): number => {
  if (!/^[1-9]\d*$/.test(value))
    throw new Error(`--${flag} takes a whole number from 1, not ${JSON.stringify(value)}`);
  return Number(value);
};

/** This many chains of one setup lost one after another mean the cause is not in the chain. */
const LOST_IN_A_ROW = 3;

interface Order extends Job {
  readonly opts: Options;
}
type Reply = { readonly chain: Chain } | { readonly error: string };

/**
 * A chain runs in a process of its own. Its checker blocks that process, and in a
 * shared one the end of another chain's session would be seen, and timed, late.
 */
const underWay = new Set<ChildProcess>();
const runChain = (order: Order): Promise<Chain> =>
  new Promise((done, fail) => {
    const child = fork(import.meta.filename, ['chain']);
    underWay.add(child);
    let reply: Reply | undefined;
    child.on('message', (m: Reply) => (reply = m));
    child.on('error', fail);
    child.on('close', (code, signal) => {
      underWay.delete(child);
      if (reply !== undefined && 'chain' in reply) done(reply.chain);
      else fail(new Error(reply?.error ?? `its process ended with ${signal ?? code}`));
    });
    child.send(order);
  });

const playOrder = async ({ id, arm, size, n, opts }: Order): Promise<Chain> => {
  const unchanged = (): void => {
    const now = madeOf(opts.bin);
    for (const what of ['harness', 'server', 'client'] as const)
      if (now[what] !== opts.made[what])
        throw new Error(`the ${what} has changed since the run began`);
  };
  // Every chain loads this file anew, and every session starts the client and the server anew.
  unchanged();
  const played = await chain(id, arm, size, n, opts);
  unchanged();
  return played;
};

/** The other end of `runChain`. */
const chainProcess = (): void => {
  let over = false;
  const abandon = (): void => {
    if (over) return;
    for (const end of running.values())
      try {
        end();
      } catch (error) {
        console.log(`a session's cost is lost, ${String(error)}`);
      }
    process.exit(130);
  };
  process.on('exit', stopAll);
  for (const event of ['SIGINT', 'SIGTERM', 'disconnect']) process.on(event, abandon);
  process.once('message', (order: Order) => {
    playOrder(order)
      .then(
        (c): Reply => ({ chain: c }),
        (error: unknown): Reply => ({ error: String(error) }),
      )
      .then(reply => {
        over = true;
        return process.send?.(reply, () => process.disconnect());
      });
  });
};

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', multiple: true, default: [] },
      'stock-doc': { type: 'string' },
      'fm-doc': { type: 'string' },
      bin: { type: 'string' },
      model: { type: 'string', default: 'claude-haiku-5-5' },
      chains: { type: 'string', default: '10' },
      sizes: { type: 'string', default: 'small,large' },
      arms: { type: 'string', default: 'stock,fm' },
      jobs: { type: 'string', default: '4' },
      'max-used': { type: 'string', default: '0.75' },
      'stock-line': { type: 'string' },
      case: { type: 'string', default: 'ordinary' },
    },
  });
  if (positionals[0] === 'chain') return chainProcess();
  const arms = values.arms.split(',').map(x => oneOf('arms', ARMS, x));
  if (positionals[0] === 'selftest') return await selftest(arms);
  const outs = values.out.map(x => resolve(x));
  const [out] = outs;
  if (out === undefined) throw new Error('--out is required');
  if (positionals[0] === 'report') return report(outs);
  if (outs.length > 1) throw new Error('run takes one --out');
  const { 'stock-doc': stockDoc, 'fm-doc': fmDoc, bin } = values;
  if (stockDoc === undefined || fmDoc === undefined || bin === undefined)
    throw new Error('run needs --stock-doc, --fm-doc and --bin');
  // The server tells every session to look in the tracker first. Without a line that says so, stock files are a weaker setup.
  const stockLine = values['stock-line'];
  if (stockLine === undefined) throw new Error('run needs --stock-line, if only an empty one');
  const caseOf = oneOf('case', CASES, values.case);
  const sizes = values.sizes.split(',').map(x => oneOf('sizes', SIZES, x));
  const model = oneOf('model', Object.keys(PRICES), values.model);
  const [chainCount, jobs] = [positive('chains', values.chains), positive('jobs', values.jobs)];
  const maxUsed = Number(values['max-used']);
  if (!(maxUsed > 0 && maxUsed <= 1))
    throw new Error(`--max-used takes a share from 0 to 1, not ${values['max-used']}`);
  for (let dir = tmpdir(); dir !== dirname(dir); dir = dirname(dir))
    if (existsSync(join(dir, 'CLAUDE.md')))
      throw new Error(`${dir} holds a CLAUDE.md, which every session under it would read`);

  const made = madeOf(resolve(bin));

  if (existsSync(out) && readdirSync(out).length > 0)
    throw new Error(`${out} is not empty; every run takes a new --out`);
  mkdirSync(join(out, 'transcripts'), { recursive: true });
  const config = { stock: join(out, 'stock.mcp.json'), fm: join(out, 'fm.mcp.json') };
  const opts: Options = {
    out,
    model,
    config,
    docs: { stock: readFileSync(stockDoc, 'utf8'), fm: readFileSync(fmDoc, 'utf8') },
    stockLine,
    case: caseOf,
    maxUsed,
    bin: resolve(bin),
    made,
  };

  const provenance = `${JSON.stringify(
    {
      case: opts.case,
      model: opts.model,
      // Both change how long a session takes.
      node: process.version,
      jobs,
      ...made,
      stockDoc: digest(opts.docs.stock),
      fmDoc: digest(opts.docs.fm),
      stockLine: opts.stockLine,
    },
    null,
    1,
  )}\n`;
  writeFileSync(config.stock, '{"mcpServers":{}}\n');
  const frontier = { command: process.execPath, args: [opts.bin] };
  writeFileSync(config.fm, `${JSON.stringify({ mcpServers: { frontier } })}\n`);
  writeFileSync(join(out, 'run.json'), provenance);

  // The setups are neighbours in the queue, so load and rate limits fall on both alike.
  // A broken, crashed or lost chain is not run again: the report names what was lost.
  const queue = Array.from({ length: chainCount }, (_, i) => i + 1).flatMap(n =>
    sizes.flatMap(size => arms.map(arm => ({ arm, size, n }))),
  );
  const record = (row: Started | Crashed | Chain): void =>
    appendFileSync(join(out, 'chains.jsonl'), `${JSON.stringify(row)}\n`);
  const stop = (why: string): void => {
    if (queue.length > 0) console.log(`stopping, ${queue.length} chains not started: ${why}`);
    queue.length = 0;
  };
  // Each chain's process writes down what its sessions cost so far, stops them and ends.
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.on(signal, () => {
      stop(signal);
      process.exitCode = 130;
      for (const child of underWay) child.kill('SIGTERM');
    });
  // Counted apart, or a setup that always fails would go on while the other one works.
  const lost = { stock: 0, fm: 0 };
  const worker = async (): Promise<void> => {
    for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
      if (mostUsed(out) > maxUsed) {
        queue.unshift(job);
        stop('past --max-used');
        return;
      }
      const label = `${job.arm} ${job.size} ${job.n}`;
      const id = randomBytes(5).toString('hex');
      record({ ...job, id, started: new Date().toISOString() });
      try {
        const c = await runChain({ ...job, id, opts });
        record(c);
        const failed = c.sessions.some(s => s.fault === 'infra' || s.usd === null);
        lost[job.arm] = failed ? lost[job.arm] + 1 : 0;
        const off = c.left
          ? []
          : c.tickets.filter(t => !t.matches).map(t => `${t.name}=${t.status}`);
        console.log(
          `${label}: ${c.left ?? `true=${c.true}`} agents=${c.byAgents} $${sumOf([c], usdOf).toFixed(3)}` +
            ` ${Math.round(sumOf([c], s => s.ms) / 1000)}s refused=${sumOf([c], s => s.refused)}+${sumOf([c], s => s.denied)}` +
            ` ${off.join(' ')}${c.broken === undefined ? '' : ` BROKEN ${c.broken}`}`,
        );
      } catch (error) {
        record({ ...job, id, crashed: String(error) });
        console.log(`${label}: CRASHED ${String(error)}`);
        lost[job.arm] += 1;
      }
      if (lost[job.arm] > 0) process.exitCode ??= 1;
      if (lost[job.arm] >= LOST_IN_A_ROW) {
        const why = `${lost[job.arm]} ${job.arm} chains lost in a row`;
        writeFileSync(join(out, STOPPED), `${why}\n`);
        stop(why);
      }
    }
  };
  // A worker that throws starts nothing more, and the chains of the others are still recorded.
  const ends = await Promise.allSettled(
    Array.from({ length: jobs }, () =>
      worker().catch((error: unknown) => {
        stop(String(error));
        throw error;
      }),
    ),
  );
  for (const e of ends) if (e.status === 'rejected') throw e.reason;
};

await main();
