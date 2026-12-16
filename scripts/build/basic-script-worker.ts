import { readFileSync } from 'node:fs';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

const CLIENT = "import('../worker/client.ts')";

/**
 * The files that load the worker client, and the call each one makes. In the script build the
 * client is a file beside the script, and it gets the script's own shared worker and signal, so
 * one worker serves both (and `setBasicWorkerUrl` reaches it).
 */
const BOUNDARIES: readonly {
  file: RegExp;
  client?: string;
  call: string;
  args: string;
  imports: string;
}[] = [
  {
    // Interaction preparation (`config.worker`).
    file: /[\\/]traces-basic[\\/]src[\\/]scatter[\\/]preparation\.ts$/,
    call: 'spatialInWorker({ x, y, markerSize, length }, work.signal)',
    args: 'spatialInWorker({ x, y, markerSize, length }, work.signal, sharedBasicWorker(createBasicWorker), prepareBasicSignal)',
    imports: "import { sharedBasicWorker } from '../worker/shared.ts';\n",
  },
  {
    // Generic renderer 2D picks in the full chart bundle.
    file: /[\\/]traces-basic[\\/]src[\\/]worker[\\/]picker\.ts$/,
    client: "import('./client.ts')",
    call: 'spatialInWorker({ x, y, markerSize, length }, signal)',
    args: 'spatialInWorker({ x, y, markerSize, length }, signal, sharedBasicWorker(createBasicWorker), prepareBasicSignal)',
    imports: "import { sharedBasicWorker, prepareBasicSignal } from './shared.ts';\n",
  },
  {
    // The hover index of 1M+ point traces, whatever `config.worker` says (ADR-031).
    file: /[\\/]traces-basic[\\/]src[\\/]scatter[\\/]spatial\.ts$/,
    call: 'spatialInWorker({ x, y, markerSize, length })',
    args: 'spatialInWorker({ x, y, markerSize, length }, undefined, sharedBasicWorker(createBasicWorker), prepareBasicSignal)',
    imports: "import { sharedBasicWorker, prepareBasicSignal } from '../worker/shared.ts';\n",
  },
];

/** The basic add-on loads calc transport/fallback on demand, beside its own script. */
export function basicScriptWorkerPlugin() {
  const rewritten = new Set<RegExp>();
  return {
    name: 'holochart:basic-script-worker',
    transform(code: string, id: string) {
      const boundary = BOUNDARIES.find((b) => b.file.test(id));
      if (!boundary) return undefined;
      const client = boundary.client ?? CLIENT;
      if (!code.includes(client) || !code.includes(boundary.call))
        throw new Error(`basic calc dynamic import changed in ${id}`);
      rewritten.add(boundary.file);
      return (
        boundary.imports +
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code
          .replace(client, "import(scriptAssetURL('./holochart-basic-calc.js'))")
          .replace('{ spatialInWorker }', '{ spatialInWorker, createBasicWorker }')
          .replace(boundary.call, boundary.args)
      );
    },
    buildEnd() {
      for (const boundary of BOUNDARIES)
        if (!rewritten.has(boundary.file))
          throw new Error(`The basic script calc boundary was not found: ${boundary.file}`);
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const [from, to] of [
        ['calc-client.js', 'holochart-basic-calc.js'],
        ['calc-worker.js', 'holochart-basic-worker.js'],
      ] as const) {
        this.emitFile({
          type: 'asset',
          fileName: to,
          source: readFileSync(
            new URL(`../../packages/traces-basic/dist/${from}`, import.meta.url),
            'utf8',
          ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
        });
      }
    },
  };
}
