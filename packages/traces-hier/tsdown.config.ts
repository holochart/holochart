import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 */
export default defineConfig(
  libraryConfig({
    types: {
      icicle: 'src/icicle/index.ts',
      sankey: 'src/sankey/index.ts',
      sunburst: 'src/sunburst/index.ts',
      treemap: 'src/treemap/index.ts',
    },
    development: true,
  }).map((config) => ({
    ...config,
    outputOptions: {
      ...(config.outputOptions as Record<string, unknown> | undefined),
      chunkFileNames: (chunk: { facadeModuleId: string | null }) => {
        const family = /[\\/](hierarchy-rect|sunburst|sankey)[\\/]plot\.ts$/.exec(
          chunk.facadeModuleId ?? '',
        )?.[1];
        const suffix = config.dts === false ? '.development.js' : '.js';
        return family
          ? `${family === 'hierarchy-rect' ? 'treemap' : family}-view-[hash]${suffix}`
          : `[name]-[hash]${suffix}`;
      },
    },
  })),
);
