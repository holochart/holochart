/**
 * Playwright reporter: marks failures of the tests listed in `tests/known-flaky.ts` (backlog
 * V3-AR3). It only prints; the suites keep their own `retries`.
 */
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { flakyNote, knownFlaky, type KnownFlaky } from '../known-flaky.ts';

export default class KnownFlakyReporter implements Reporter {
  readonly #failed = new Map<string, KnownFlaky>();

  printsToStdio(): boolean {
    return false;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.status === 'passed' || result.status === 'skipped') return;
    // titlePath(): ['', project, file, ...describes, name].
    const title = test.titlePath().slice(3).join(' > ');
    const entry = knownFlaky('playwright', test.location.file, title);
    if (entry) this.#failed.set(`${entry.file} > ${entry.title}`, entry);
  }

  onEnd(): void {
    if (this.#failed.size === 0) return;
    console.error(`\n${[...this.#failed.values()].map(flakyNote).join('\n')}`);
  }
}
