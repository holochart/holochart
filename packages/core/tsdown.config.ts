import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * Code only some figures use, in chunks of its own: the named palettes and color scales, and the
 * figure serializer. `@mk7s/holochart/core` loads them on demand, and a bundler can only keep them
 * out of the first download if they aren't part of `index.js`.
 */
const codeSplitting = {
  includeDependenciesRecursively: false,
  groups: [
    {
      name: 'named-colors',
      test: /[\\/]src[\\/]colors[\\/](?:builtins|data[\\/](?!safe)[\w-]+)\.ts$/,
    },
    { name: 'time-zones', test: /[\\/]src[\\/]scales[\\/]time-zone\.ts$/ },
    { name: 'serialize', test: /[\\/]src[\\/]serialize[\\/]serialize\.ts$/ },
    // Read by linked axes and non-cartesian subplots only, which load on demand.
    { name: 'axis-constraints', test: /[\\/]src[\\/]scales[\\/]constraints\.ts$/ },
    { name: 'subplot-types', test: /[\\/]src[\\/]subplots[\\/]registry\.ts$/ },
  ],
};

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 */
export default defineConfig([
  ...libraryConfig({ development: true }).map((config) => ({
    ...config,
    outputOptions: { ...(config['outputOptions'] as Record<string, unknown>), codeSplitting },
    entry:
      config.dts === false
        ? {
            index: 'src/index.ts',
            load: 'src/data/load.ts',
            diagnostics: 'src/validate/diagnostics.ts',
            share: 'src/serialize/share.ts',
            untrusted: 'src/untrusted/untrusted.ts',
          }
        : {
            index: 'src/index.ts',
            load: 'src/data/load.ts',
            diagnostics: 'src/validate/diagnostics.ts',
            share: 'src/serialize/share.ts',
            untrusted: 'src/untrusted/untrusted.ts',
            worker: 'src/worker.ts',
          },
  })),
  {
    ...libraryConfig()[0],
    // Bundled into `load` too: shared, it would be one more file for every page that uses Express.
    entry: { csv: 'src/data/csv.ts' },
    clean: false,
  },
]);
