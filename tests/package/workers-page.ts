import { expect, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expectWorkerResults } from './fixtures/shared/worker-assertions.js';
import { BASE } from './server.ts';

interface WorkerReport {
  rows: { type: string; comparison: 'png' | 'position-bytes'; equal: boolean; attached: boolean }[];
  completed: string[];
  warnings: string[];
  graphDefault: Record<'small' | 'large' | 'disabled', { mode: boolean | 'auto'; jobs: number }>;
}

export async function checkFixtureWorkers(page: Page, path: string, info: TestInfo): Promise<void> {
  const errors: string[] = [],
    workers: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('worker', (worker) => workers.push(worker.url()));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(
    (url) => url.origin !== BASE,
    (route) => route.abort('internetdisconnected'),
  );
  await page.goto(`${BASE}${path}`);
  await page.waitForFunction(
    () => 'holochartWorkerFixture' in window || 'runHolochartWorkerFixture' in window,
  );
  const report = await page.evaluate(() => {
    const w = window as unknown as {
      holochartWorkerFixture?: Promise<WorkerReport>;
      runHolochartWorkerFixture?: () => Promise<WorkerReport>;
    };
    return (w.holochartWorkerFixture ??= w.runHolochartWorkerFixture!());
  });
  const reportFile = info.outputPath('worker-report.json');
  mkdirSync(dirname(reportFile), { recursive: true });
  writeFileSync(
    reportFile,
    JSON.stringify(
      {
        title: info.title,
        ...report,
        workers: workers.map((url) => url.replace(BASE, '')),
        node: process.version,
      },
      null,
      2,
    ),
  );
  await info.attach('worker-report', { path: reportFile, contentType: 'application/json' });
  expectWorkerResults(report, expect);
  expect(new Set(workers.filter((url) => !url.startsWith('blob:'))).size).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
}
