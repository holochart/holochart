import './src/port.ts';
import { defineConfig } from '@playwright/test';
import visualConfig from '../../playwright.config.ts';

export default defineConfig({
  ...visualConfig,
  testDir: 'src',
  testMatch: 'doc-posters.spec.ts',
  outputDir: '../../test-results/doc-posters',
  workers: 1,
  reporter: [['list']],
});
