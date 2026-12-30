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
      polar: 'src/polar/component.ts',
      ternary: 'src/ternary/component.ts',
      smith: 'src/smith/component.ts',
      barpolar: 'src/barpolar/index.ts',
      carpet: 'src/carpet/index.ts',
      contour: 'src/contour/index.ts',
      contourcarpet: 'src/contourcarpet/index.ts',
      heatmap: 'src/heatmap/index.ts',
      image: 'src/image/index.ts',
      scattercarpet: 'src/scattercarpet/index.ts',
      scatterpolar: 'src/scatterpolar/index.ts',
      scattersmith: 'src/scattersmith/index.ts',
      scatterternary: 'src/scatterternary/index.ts',
    },
    development: true,
  }).map((config) => ({
    ...config,
    outputOptions: {
      ...(config.outputOptions as Record<string, unknown> | undefined),
      // Names for the drawing code that loads on first use, for the size report.
      chunkFileNames: (chunk: { facadeModuleId: string | null }) => {
        const family = /[\\/](\w+)[\\/]plot\.ts$/.exec(chunk.facadeModuleId ?? '')?.[1];
        const suffix = config.dts === false ? '.development.js' : '.js';
        return `${family ? `${family}-view` : '[name]'}-[hash]${suffix}`;
      },
    },
  })),
);
