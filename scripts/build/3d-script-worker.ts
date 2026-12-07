import { readFileSync } from 'node:fs';
/** The 3D add-on loads calc transport/fallback on demand, beside its own script. */
export function worker3DScriptPlugin() {
  let rewritten = false;
  return {
    name: 'holochart:3d-script-worker',
    transform(code: string, id: string) {
      if (!/[\\/]traces-3d[\\/]src[\\/](?:isosurface|streamtube)[\\/]pending\.ts$/.test(id))
        return undefined;
      const expression = "import('../worker/client.ts')";
      if (!code.includes(expression)) throw new Error('3D calc dynamic import changed');
      rewritten = true;
      return (
        "import { shared3DWorker, worker3DScriptUrl, prepareSignal } from '../worker/shared.ts';\n" +
        code
          .replace(
            expression,
            "import(new URL('./holochart-3d-calc.js', worker3DScriptUrl()).href)",
          )
          .replace('{ isoInWorker }', '{ isoInWorker, create3DWorker }')
          .replace('{ streamInWorker }', '{ streamInWorker, create3DWorker }')
          .replace(
            'isoInWorker(trace, ctx, extract)',
            'isoInWorker(trace, ctx, extract, shared3DWorker(create3DWorker), prepareSignal)',
          )
          .replace(
            'streamInWorker(trace, ctx)',
            'streamInWorker(trace, ctx, shared3DWorker(create3DWorker), prepareSignal)',
          )
      );
    },
    buildEnd() {
      if (!rewritten) throw new Error('The 3D script calc boundary was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const [from, to] of [
        ['calc-client.js', 'holochart-3d-calc.js'],
        ['calc-worker.js', 'holochart-3d-worker.js'],
      ] as const) {
        this.emitFile({
          type: 'asset',
          fileName: to,
          source: readFileSync(
            new URL(`../../packages/traces-3d/dist/${from}`, import.meta.url),
            'utf8',
          ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
        });
      }
    },
  };
}
