import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/** Keep a literal source URL for app bundlers and point published clients at the standalone file. */
function workerUrl(fileName = 'calc-worker.js') {
  let rewritten = false;
  return {
    name: 'holochart:3d-worker-url',
    transform(code: string, id: string) {
      if (!/[\\/]src[\\/]worker[\\/]client\.ts$/.test(id)) return undefined;
      const expression = "new URL('./calc-worker.ts', import.meta.url)";
      if (!code.includes(expression)) return undefined;
      rewritten = true;
      return code.replace(expression, `new URL('./${fileName}', import.meta.url)`);
    },
    buildEnd() {
      if (!rewritten) throw new Error('3D worker URL was not found in src/worker/client.ts');
    },
  };
}

function standalone(declarations = true) {
  return {
    name: 'holochart:standalone-3d-worker',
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
          source: '/** Standalone 3D calc worker script. */\nexport {};\n',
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
      scene: 'src/scene/component.ts',
      bar3d: 'src/bar3d/index.ts',
      cone: 'src/cone/index.ts',
      isosurface: 'src/isosurface/index.ts',
      mesh3d: 'src/mesh3d/index.ts',
      scatter3d: 'src/scatter3d/index.ts',
      streamtube: 'src/streamtube/index.ts',
      surface: 'src/surface/index.ts',
      volume: 'src/volume/index.ts',
    },
    development: true,
  }).map((config) => ({
    ...config,
    plugins: [...((config.plugins as unknown[] | undefined) ?? []), workerUrl()],
  })),
  {
    // The script-tag build loads this opt-in ESM client; no package imports are needed on a CDN.
    entry: { 'calc-client': 'src/worker/client.ts' },
    noExternal: [/^@mk7s\/holochart-(core(?:\/worker)?|runtime\/worker|render\/geometry)$/],
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    minify: true,
    sourcemap: false,
    dts: false,
    clean: false,
    plugins: [workerUrl('holochart-3d-worker.js'), standalone(false)],
  },
  {
    entry: { 'calc-worker': 'src/worker/calc-worker.ts' },
    noExternal: [/^@mk7s\/holochart-(core(?:\/worker)?|runtime\/worker|render\/geometry)$/],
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
