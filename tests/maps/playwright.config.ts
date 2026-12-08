import { defineConfig } from '@playwright/test';
import { browserProject } from '../browsers.ts';

const port = 5266;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/maps',
  workers: 1,
  use: { baseURL },
  projects: [
    browserProject(['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
  webServer: {
    cwd: '../..',
    url: baseURL + '/packages/traces-map/test/harness.html',
    command: `node node_modules/vite/bin/vite.js --config tests/maps/vite.config.mts --host 127.0.0.1 --port ${port} --strictPort`,
    reuseExistingServer: !process.env.CI,
  },
});
