/**
 * Vitest setup file: gives the tests listed in `tests/known-flaky.ts` extra attempts, and prints
 * the entry when one still fails (backlog V3-AR3).
 */
import { beforeAll, beforeEach, onTestFailed } from 'vitest';
import { flakyNote, knownFlaky, VITEST_RETRIES } from '../known-flaky.ts';

interface TaskLike {
  readonly type: string;
  readonly name: string;
  readonly suite?: TaskLike;
  readonly file?: { readonly filepath: string };
  readonly tasks?: readonly TaskLike[];
  retry?: number;
}

/** `describe > … > test`, the title `tests/known-flaky.ts` lists. */
function titleOf(task: TaskLike): string {
  const names: string[] = [];
  for (let t: TaskLike | undefined = task; t && t.type !== 'file'; t = t.suite) {
    if (t.name) names.unshift(t.name);
  }
  return names.join(' > ');
}

function entryOf(task: TaskLike) {
  const file = task.file?.filepath;
  // Absolute: `import.meta.url` is not a file URL in every test environment (jsdom), so the
  // root is not computed here.
  return file ? knownFlaky('vitest', file, titleOf(task)) : undefined;
}

// Runs after the file's tests are collected and before any runs: the retry count is read per
// attempt, so setting it here takes effect.
// eslint-disable-next-line no-empty-pattern -- Vitest requires a destructuring pattern here.
beforeAll(({}, suite) => {
  const visit = (task: TaskLike): void => {
    if (task.type === 'test' && entryOf(task) && (task.retry ?? 0) < VITEST_RETRIES) {
      task.retry = VITEST_RETRIES;
    }
    task.tasks?.forEach(visit);
  };
  visit(suite as unknown as TaskLike);
});

beforeEach(({ task }) => {
  const entry = entryOf(task as unknown as TaskLike);
  if (!entry) return;
  onTestFailed(({ task: failed }) => {
    // Once, after the last attempt.
    const retries = typeof failed.retry === 'number' ? failed.retry : (failed.retry?.count ?? 0);
    if ((failed.result?.retryCount ?? 0) >= retries) console.error(flakyNote(entry));
  });
});
