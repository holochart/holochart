import { test } from '@playwright/test';
import { checkFixtureWorkers } from './workers-page.ts';
import { runIn } from './run.ts';

test('packed webpack workers: native/export parity and attached inputs', async ({ page }, info) => {
  test.setTimeout(300_000);
  runIn('webpack', 'webpack', [], 240_000);
  await checkFixtureWorkers(page, '/webpack/index.html', info);
});

test('packed Rollup workers: native/export parity and attached inputs', async ({ page }, info) => {
  runIn('rollup', 'rollup', ['--config']);
  await checkFixtureWorkers(page, '/rollup/index.html', info);
});

test('packed esbuild workers: native/export parity and attached inputs', async ({ page }, info) => {
  runIn('esbuild', 'node', ['build.js']);
  await checkFixtureWorkers(page, '/esbuild/index.html', info);
});

test('packed Parcel workers: native/export parity and attached inputs', async ({ page }, info) => {
  runIn('parcel', 'parcel', ['build', 'index.html', '--public-url', './', '--no-autoinstall']);
  await checkFixtureWorkers(page, '/parcel/dist/index.html', info);
});

test('packed Vitest browser workers: native/export parity and attached inputs', () => {
  runIn('vitest', 'vitest', ['run']);
});

for (const mode of ['webpack', 'turbopack']) {
  test(`packed Next ${mode} workers: native/export parity and attached inputs`, async ({
    page,
  }, info) => {
    test.setTimeout(300_000);
    runIn('next', 'next', ['build', `--${mode}`], 240_000);
    await checkFixtureWorkers(page, '/next/out/index.html', info);
  });
}
