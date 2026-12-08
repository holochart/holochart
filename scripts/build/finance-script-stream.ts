import { readFileSync } from 'node:fs';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

/** Classic script captures its URL; streaming math stays in an optional ESM companion. */
export function financeScriptStreamPlugin() {
  let rewritten = false;
  return {
    name: 'holochart:finance-stream',
    transform(code: string, id: string) {
      if (!/[\\/]traces-finance[\\/]src[\\/]shared[\\/]stream-loader\.ts$/.test(id)) return;
      const expression = "return import('./calc-stream.ts')";
      if (!code.includes(expression)) throw new Error('Finance stream import changed');
      rewritten = true;
      return (
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code.replace(expression, "return import(scriptAssetURL('./holochart-finance-stream.js'))")
      );
    },
    buildEnd() {
      if (!rewritten) throw new Error('The finance script stream boundary was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      this.emitFile({
        type: 'asset',
        fileName: 'holochart-finance-stream.js',
        source: readFileSync(
          new URL('../../packages/traces-finance/dist/script-stream.js', import.meta.url),
          'utf8',
        ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
      });
    },
  };
}
