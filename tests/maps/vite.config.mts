import { defineConfig } from 'vite';
export default defineConfig({
  optimizeDeps: { entries: ['packages/traces-map/test/harness.html'] },
  resolve: { conditions: ['source', 'module', 'browser', 'development|production'] },
});
