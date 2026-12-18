import { readFileSync } from 'node:fs';

/** Keep the normal calc worker and its main-thread fallback without companion requests. */
export function iifeAllWorkersPlugin() {
  const worker = /[\\/]packages[\\/]traces-(basic|stats|3d)[\\/]src[\\/]worker[\\/]client\.ts$/;
  const workerConstruction =
    /new Worker\(new URL\('\.\/calc-worker\.ts', import\.meta\.url\),\s*\{\s*type: 'module',?\s*\}\)/;
  const rewritten = new Set<string>();
  return {
    name: 'holochart:iife-all-workers',
    transform(code: string, id: string) {
      const family = worker.exec(id)?.[1];
      if (!family) return undefined;
      if (!workerConstruction.test(code))
        throw new Error(`The ${family} calc worker entry changed`);
      const source = readFileSync(
        new URL(`../../packages/traces-${family}/dist/calc-worker.js`, import.meta.url),
        'utf8',
      ).replace(/\n\/\/# sourceMappingURL=.*$/m, '');
      rewritten.add(family);
      // Worker construction snapshots the URL. Don't hold a Blob between native worker runs.
      return code.replace(
        workerConstruction,
        `(() => {
          const url = URL.createObjectURL(new Blob([${JSON.stringify(source)}], { type: 'text/javascript' }));
          try { return new Worker(url, { type: 'module' }); }
          finally { URL.revokeObjectURL(url); }
        })()`,
      );
    },
    buildEnd(error?: Error) {
      if (!error && rewritten.size !== 3)
        throw new Error('Expected the basic, stats and 3D workers in holochart-all.iife.min.js');
    },
  };
}
