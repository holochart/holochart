import { test } from '@playwright/test';
import { checkFixtureWorkers } from './workers-page.ts';
import { runIn } from './run.ts';

test('packed webpack workers: native/export parity and attached inputs', async ({ page }, info) => {
  runIn('webpack', 'webpack', []);
  await checkFixtureWorkers(page, '/webpack/index.html', info);
});

for (const mode of ['webpack', 'turbopack']) {
  test(`packed Next ${mode} workers: native/export parity and attached inputs`, async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    runIn('next', 'next', ['build', `--${mode}`]);
    await checkFixtureWorkers(page, '/next/out/index.html', info);
  });
}
