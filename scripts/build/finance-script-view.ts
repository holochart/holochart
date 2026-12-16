import { readFileSync } from 'node:fs';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

/** Classic price charts fetch their drawing beside the main script on first use. */
export function financeScriptViewPlugin() {
  const found = new Set<string>();
  return {
    name: 'holochart:finance-view',
    transform(code: string, id: string) {
      const family = /[\\/]traces-finance[\\/]src[\\/](candlestick|ohlc)[\\/]renderer\.ts$/.exec(
        id,
      )?.[1];
      if (!family) return;
      const expression = "import('../shared/price-view.ts')";
      if (!code.includes(expression)) throw new Error('Price view dynamic import changed');
      found.add(family);
      return (
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code.replace(expression, "import(scriptAssetURL('./holochart-finance-view.js'))")
      );
    },
    buildEnd() {
      if (found.size !== 2) throw new Error('Both script price renderer boundaries are required');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      this.emitFile({
        type: 'asset',
        fileName: 'holochart-finance-view.js',
        source: readFileSync(
          new URL('../../packages/traces-finance/dist/script-price-view.js', import.meta.url),
          'utf8',
        ).replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
      });
    },
  };
}
