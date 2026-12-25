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
    // Code a chart draws without. The modebar's view and the exports save figures.
    outputOptions: {
      ...(config['outputOptions'] as Record<string, unknown>),
      codeSplitting: {
        includeDependenciesRecursively: false,
        groups: [
          { name: 'figure-json', test: /[\\/]src[\\/]json\.ts$/ },
          // Hover, gestures and labels: one chunk, fetched once the chart is drawn.
          {
            name: 'interactions',
            test: /[\\/]src[\\/](?:pipeline[\\/]interaction-host|fx[\\/](?:interaction|hover|geometry|gestures|labels|interactions[\\/](?!draw-spikes)[\w-]+))\.ts$/,
          },
        ],
      },
    },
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
