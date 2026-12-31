import { defineConfig } from 'vitest/config';

/**
 * Run after every in-process test, one file at a time: each is load enough to
 * starve the tests beside it on a slow core — spawned processes, or a
 * 1,502-Ticket batch held open as a race window. Timeouts are wall-clock.
 */
const HEAVY = [
  'test/cross-process-claim.test.ts',
  'test/cross-process-create.test.ts',
  'test/create-mid-batch.test.ts',
];

/**
 * Two files at a time, not vitest's one per core less one. Under `taskpolicy -b`
 * macOS gives the whole suite a few efficiency cores and shares those with its
 * own background jobs, so more workers finish no sooner and only stretch each
 * test's wall-clock time past its timeout. On the ordinary cores of the machine
 * this was measured on, the suite took 22 to 23s either way: `watcher.test.ts`,
 * which mostly waits, outlasts all the other files together.
 */
const IN_PROCESS_WORKERS = 2;

/** Last and alone: it bounds a spawned process's exit in wall-clock time, which any load stretches. */
const TIMED = ['test/exit-on-disconnect.test.ts'];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'in-process',
          include: ['test/**/*.test.ts'],
          exclude: [...HEAVY, ...TIMED],
          maxWorkers: IN_PROCESS_WORKERS,
          sequence: { groupOrder: 0 },
        },
      },
      {
        test: {
          name: 'heavy',
          include: HEAVY,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        test: { name: 'timed', include: TIMED, sequence: { groupOrder: 2 } },
      },
    ],
  },
});
