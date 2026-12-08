/**
 * Tests known to fail for reasons outside the change under test (backlog V3-AR3), so that an agent
 * or a reviewer does not chase them.
 *
 * - Vitest retries a listed test ({@link VITEST_RETRIES} more times) and, when it still fails,
 *   prints the entry's reason and how to tell the flake from a real failure
 *   (`tests/flaky/vitest-setup.ts`).
 * - Playwright marks a failed listed test the same way in its output
 *   (`tests/flaky/playwright-reporter.ts`). It does not retry: the suites keep their own `retries`.
 *
 * Add an entry only with a reason and a way to tell the flake apart (`check`); remove it when the
 * cause is fixed. `known-flaky.test.ts` checks that every listed file and test exists.
 */

export interface KnownFlaky {
  /** Which runner runs the test. */
  readonly runner: 'vitest' | 'playwright';
  /** Test file, relative to the repository root. */
  readonly file: string;
  /** Full test title: its describe blocks and its name, joined with `' > '`. */
  readonly title: string;
  /** Why it fails without a code change. */
  readonly reason: string;
  /** How to tell this flake from a real failure. */
  readonly check: string;
  /** ISO date the entry was added. */
  readonly since: string;
}

/** Extra attempts Vitest gives a listed test. */
export const VITEST_RETRIES = 2;

export const KNOWN_FLAKY: readonly KnownFlaky[] = [
  {
    runner: 'vitest',
    file: 'packages/holochart/src/geo.test.ts',
    title: '@mk7s/holochart/geo > the main entry alone leaves the geo package out',
    reason:
      'Cold-imports the whole bundle from TypeScript sources; under a full parallel `pnpm test` ' +
      'on a busy machine that passes the 30 s test timeout.',
    check: 'Passes in a few seconds alone: `pnpm test packages/holochart/src/geo.test.ts`.',
    since: '2026-12-07',
  },
  {
    runner: 'vitest',
    file: 'packages/holochart/src/graph.test.ts',
    title: '@mk7s/holochart/graph > the main entry alone leaves the graph package out',
    reason:
      'Cold-imports the whole bundle from TypeScript sources; under a full parallel `pnpm test` ' +
      'on a busy machine that passes the 30 s test timeout.',
    check: 'Passes in a few seconds alone: `pnpm test packages/holochart/src/graph.test.ts`.',
    since: '2026-12-07',
  },
];

/**
 * The entry for a test, if it is listed. `file` is relative to the repository root or absolute
 * (matched by its end, so the runners need not know where the root is).
 */
export function knownFlaky(
  runner: KnownFlaky['runner'],
  file: string,
  title: string,
): KnownFlaky | undefined {
  const normalized = file.split('\\').join('/');
  return KNOWN_FLAKY.find(
    (entry) =>
      entry.runner === runner &&
      entry.title === title &&
      (normalized === entry.file || normalized.endsWith(`/${entry.file}`)),
  );
}

/** What the runners print when a listed test fails. */
export function flakyNote(entry: KnownFlaky): string {
  return (
    `Known flaky (tests/known-flaky.ts): ${entry.file} > ${entry.title}\n` +
    `  Why: ${entry.reason}\n  Check: ${entry.check}`
  );
}
