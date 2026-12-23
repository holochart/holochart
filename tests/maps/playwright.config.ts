import { defineConfig } from '@playwright/test';
import { browserProject } from '../browsers.ts';

const port = 5266;
const baseURL = `http://127.0.0.1:${port}`;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/maps',
  timeout: 60_000,
  forbidOnly: CI,
  retries: 0,
  workers: 1,
  reporter: CI
    ? [['list'], ['github'], ['../flaky/playwright-reporter.ts']]
    : [['list'], ['../flaky/playwright-reporter.ts']],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    browserProject(['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
  webServer: {
    cwd: '../..',
    url: baseURL + '/packages/traces-map/test/harness.html',
    command: `node node_modules/vite/bin/vite.js --config tests/maps/vite.config.mts --host 127.0.0.1 --port ${port} --strictPort`,
    reuseExistingServer: !CI,
  },
});
