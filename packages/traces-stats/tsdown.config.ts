import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/** Keep a literal source URL for app bundlers and point published clients at the standalone file. */
function workerUrl(fileName = 'calc-worker.js') {
  let rewritten = false;
  return {
    name: 'holochart:stats-worker-url',
    transform(code: string, id: string) {
      if (!/[\\/]src[\\/]worker[\\/]client\.ts$/.test(id)) return undefined;
      const expression = "new URL('./calc-worker.ts', import.meta.url)";
      if (!code.includes(expression)) return undefined;
      rewritten = true;
      return code.replace(expression, `new URL('./${fileName}', import.meta.url)`);
    },
    buildEnd() {
      if (!rewritten) throw new Error('Stats worker URL was not found in src/worker/client.ts');
    },
  };
}

function standalone(declarations = true) {
  return {
    name: 'holochart:standalone-stats-worker',
    generateBundle(
      this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown },
      _options: unknown,
      bundle: Record<
        string,
        {
          type: string;
          fileName: string;
          imports?: readonly string[];
          dynamicImports?: readonly string[];
        }
      >,
    ) {
      if (declarations)
        this.emitFile({
          type: 'asset',
          fileName: 'calc-worker.d.ts',
          source: '/** Standalone statistical calc worker script. */\nexport {};\n',
        });
      for (const chunk of Object.values(bundle)) {
        if (
          chunk.type === 'chunk' &&
          (chunk.imports?.length ?? 0) + (chunk.dynamicImports?.length ?? 0) > 0
        ) {
          throw new Error(`${chunk.fileName} must be a standalone worker without imports`);
        }
      }
    },
  };
}

export default defineConfig([
  ...libraryConfig({
    types: {
      'contour-gaps': 'src/shared/contour/gaps.ts',
      'contour-grid': 'src/shared/contour/grid.ts',
      box: 'src/box/index.ts',
      beeswarm: 'src/beeswarm/index.ts',
      histogram: 'src/histogram/index.ts',
      histogram2d: 'src/histogram2d/index.ts',
      histogram2dcontour: 'src/histogram2dcontour/index.ts',
      horizon: 'src/horizon/index.ts',
      parcats: 'src/parcats/index.ts',
      parcoords: 'src/parcoords/index.ts',
      ridgeline: 'src/ridgeline/index.ts',
      splom: 'src/splom/index.ts',
      violin: 'src/violin/index.ts',
    },
    development: true,
  }).map((config) => ({
    ...config,
    outputOptions: {
      ...(config.outputOptions as Record<string, unknown> | undefined),
      chunkFileNames: (chunk: { facadeModuleId: string | null }) => {
        const family = /[\\/](contour|parcoords|parcats)[\\/]plot\.ts$/.exec(
          chunk.facadeModuleId ?? '',
        )?.[1];
        const suffix = config.dts === false ? '.development.js' : '.js';
        return family ? `${family}-view-[hash]${suffix}` : `[name]-[hash]${suffix}`;
      },
    },
    plugins: [...((config.plugins as unknown[] | undefined) ?? []), workerUrl()],
  })),
  {
    // The script-tag build loads this opt-in ESM client; no package imports are needed on a CDN.
    entry: { 'calc-client': 'src/worker/client.ts' },
    noExternal: [/^@mk7s\/holochart-(core(?:\/worker)?|runtime\/worker)$/],
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    minify: true,
    sourcemap: false,
    dts: false,
    clean: false,
    plugins: [workerUrl('holochart-stats-worker.js'), standalone(false)],
  },
  {
    entry: { 'calc-worker': 'src/worker/calc-worker.ts' },
    noExternal: [/^@mk7s\/holochart-(core(?:\/worker)?|runtime\/worker)$/],
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    plugins: [standalone()],
  },
]);
