import { readFileSync } from 'node:fs';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

/** Keep worker transport and sliced fallback outside the script's initial bundle. */
export function statsScriptWorkerPlugin() {
  let rewritten = false;
  return {
    name: 'holochart:stats-script-worker',
    transform(code: string, id: string) {
      if (
        !/[\\/]traces-stats[\\/]src[\\/]shared[\\/](?:binned-grid[\\/]pending|contour[\\/](?:gaps|compute|grid))\.ts$/.test(
          id,
        )
      )
        return undefined;
      const expression = "import('../../worker/client.ts')";
      if (!code.includes(expression)) throw new Error('Stats calc dynamic import changed');
      rewritten = true;
      return (
        "import { sharedStatsWorker, prepareStatsSignal } from '../../worker/shared.ts';\n" +
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code
          .replace(expression, "import(scriptAssetURL('./holochart-stats-calc.js'))")
          .replace('{ histogramInWorker }', '{ histogramInWorker, createStatsWorker }')
          .replace('{ gapsInWorker }', '{ gapsInWorker, createStatsWorker }')
          .replace('{ contourInWorker }', '{ contourInWorker, createStatsWorker }')
          .replace('{ contourGridInWorker }', '{ contourGridInWorker, createStatsWorker }')
          .replace(
            'histogramInWorker(trace, ctx)',
            'histogramInWorker(trace, ctx, sharedStatsWorker(createStatsWorker), prepareStatsSignal)',
          )
          .replace(
            'contourGridInWorker(trace, ctx)',
            'contourGridInWorker(trace, ctx, sharedStatsWorker(createStatsWorker), prepareStatsSignal)',
          )
          .replace(
            'gapsInWorker(z, nx, ny, options.signal)',
            'gapsInWorker(z, nx, ny, options.signal, sharedStatsWorker(createStatsWorker), prepareStatsSignal)',
          )
          .replace(
            'contourInWorker(input, options.signal)',
            'contourInWorker(input, options.signal, sharedStatsWorker(createStatsWorker), prepareStatsSignal)',
          )
      );
    },
    buildEnd() {
      if (!rewritten) throw new Error('The IIFE stats calc boundary was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const [built, shipped] of [
        ['calc-worker.js', 'holochart-stats-worker.js'],
        ['calc-client.js', 'holochart-stats-calc.js'],
      ] as const) {
        this.emitFile({
          type: 'asset',
          fileName: shipped,
          source: readFileSync(
            new URL(`../../packages/traces-stats/dist/${built}`, import.meta.url),
            'utf8',
          ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
        });
      }
    },
  };
}
