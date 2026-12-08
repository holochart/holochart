import './src/port.ts';
import { defineConfig } from '@playwright/test';
import visualConfig from '../../playwright.config.ts';

/**
 * Gallery figures as JSON (backlogv3 V3-AG7): the visual suite's Playwright setup with
 * `figures.spec.ts`, which writes `apps/docs/public/gallery/figures/<id>.json` and leaves the
 * thumbnails and the manifest alone.
 *
 *   pnpm exec playwright test -c tools/gallery-gen/playwright.figures.config.ts
 *   pnpm exec playwright test -c tools/gallery-gen/playwright.figures.config.ts -g scatter/
 */
export default defineConfig({
  ...visualConfig,
  testDir: 'src',
  testMatch: 'figures.spec.ts',
  outputDir: '../../test-results/gallery-figures',
  retries: 1,
  workers: process.env['CI'] ? 2 : 4,
  reporter: [['dot']],
});
