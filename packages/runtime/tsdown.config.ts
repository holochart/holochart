import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 */
export default defineConfig([
  ...libraryConfig({ development: true }).map((config) => ({
    ...config,
    entry:
      config.dts === false
        ? { index: 'src/index.ts', share: 'src/share.ts', view: 'src/lazy-view.ts' }
        : {
            index: 'src/index.ts',
            share: 'src/share.ts',
            worker: 'src/worker/index.ts',
            view: 'src/lazy-view.ts',
          },
  })),
  {
    ...libraryConfig()[0],
    entry: { 'describe-data': 'src/data-description.ts' },
    clean: false,
    // Keep the Node entry's description helpers out of the browser entry's shared chunks.
    outputOptions: { chunkFileNames: 'describe-data-[name]-[hash].js' },
  },
]);
