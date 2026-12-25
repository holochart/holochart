import { defineConfig } from 'tsdown';
import { fileURLToPath } from 'node:url';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 */
export default defineConfig([
  ...libraryConfig({
    types: {
      candlestick: 'src/candlestick/index.ts',
      funnel: 'src/funnel/index.ts',
      funnelarea: 'src/funnelarea/index.ts',
      indicator: 'src/indicator/index.ts',
      ohlc: 'src/ohlc/index.ts',
      waterfall: 'src/waterfall/index.ts',
    },
    development: true,
  }).map((config) => ({
    ...config,
    outputOptions: {
      ...(config.outputOptions as Record<string, unknown> | undefined),
      chunkFileNames: (chunk: { facadeModuleId: string | null }) => {
        const suffix = config.dts === false ? '.development.js' : '.js';
        const price = /[\\/](candlestick|ohlc)[\\/]plot\.ts$/.exec(chunk.facadeModuleId ?? '')?.[1];
        return /[\\/]indicator[\\/]plot\.ts$/.test(chunk.facadeModuleId ?? '')
          ? `indicator-view-[hash]${suffix}`
          : /[\\/]shared[\\/]calc-stream\.ts$/.test(chunk.facadeModuleId ?? '')
            ? `price-stream-[hash]${suffix}`
            : price
              ? `${price}-view-[hash]${suffix}`
              : `[name]-[hash]${suffix}`;
      },
    },
  })),
  {
    entry: { 'script-stream': 'src/shared/calc-stream.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    minify: true,
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    plugins: [
      {
        name: 'holochart:finance-stream-globals',
        resolveId(source: string) {
          if (source === '@mk7s/holochart-runtime')
            return { id: 'finance-stream-global', external: false };
        },
        load(id: string) {
          if (id === 'finance-stream-global')
            return 'export const { linearExtremes } = globalThis.Holochart;';
        },
      },
    ],
  },
  {
    entry: { 'script-price-view': 'src/shared/price-view.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    minify: true,
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    plugins: [
      {
        name: 'holochart:price-view-globals',
        resolveId(source: string) {
          if (source === '@mk7s/holochart-render') return 'price-view-render';
          if (source === '@mk7s/holochart-core') return 'price-view-core';
          if (source === '@mk7s/holochart-traces-basic')
            return fileURLToPath(
              new URL('../traces-basic/src/shared/render-order.ts', import.meta.url),
            );
        },
        load(id: string) {
          if (id === 'price-view-render')
            return 'export const { LinePrimitive, createRectPrimitive } = globalThis.Holochart.render;';
          if (id === 'price-view-core') return 'export const { toRGBA } = globalThis.Holochart;';
        },
      },
    ],
  },
]);
