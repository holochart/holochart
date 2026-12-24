import { readFileSync } from 'node:fs';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

/** The graph package's worker files, in a folder next to the script under their own names. */
const WORKERS = [
  { client: 'client.ts', worker: 'layout-worker' },
  { client: 'link-index-client.ts', worker: 'link-index-worker' },
] as const;

/** Start the graph workers from `dist/graph/` beside the classic script, and ship them there. */
export function graphScriptWorkersPlugin() {
  const rewritten = new Set<string>();
  return {
    name: 'holochart:graph-script-workers',
    transform(code: string, id: string) {
      if (!/[\\/]traces-graph[\\/]src[\\/]worker[\\/]/.test(id)) return undefined;
      const entry = WORKERS.find(({ client }) => id.split(/[\\/]/).at(-1) === client);
      if (!entry) return undefined;
      const source = `new URL('./${entry.worker}.ts', import.meta.url)`;
      if (!code.includes(source)) throw new Error(`${entry.client} no longer contains ${source}`);
      rewritten.add(entry.worker);
      return (
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code.replace(source, `scriptAssetURL('./graph/${entry.worker}.js')`)
      );
    },
    buildEnd(error?: Error) {
      if (!error && rewritten.size !== WORKERS.length)
        throw new Error('A graph worker URL was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const { worker } of WORKERS) {
        this.emitFile({
          type: 'asset',
          fileName: `graph/${worker}.js`,
          source: readFileSync(
            new URL(`../../packages/traces-graph/dist/${worker}.js`, import.meta.url),
            'utf8',
          ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
        });
      }
    },
  };
}
