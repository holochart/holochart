import { fileURLToPath } from 'node:url';

export const SCRIPT_ASSET_BASE = 'holochart:script-asset-base';
const FONT_SCRIPT = fileURLToPath(
  new URL('../../packages/render/src/fonts/default-font-files.script.ts', import.meta.url),
);

/** All 2D script companions share the URL already captured for the default fonts. */
export function scriptAssetBasePlugin(fromHost = false) {
  return {
    name: 'holochart:script-asset-base',
    resolveId(source: string) {
      if (source === SCRIPT_ASSET_BASE) return `\0${SCRIPT_ASSET_BASE}`;
    },
    load(id: string) {
      if (id === `\0${SCRIPT_ASSET_BASE}`)
        return fromHost
          ? 'export const scriptAssetURL = (file, doc) => Holochart.__iife.assetURL(file, doc);'
          : `import { SCRIPT_URL } from ${JSON.stringify(FONT_SCRIPT)};
export function scriptAssetURL(file, doc = document) { return new URL(file, SCRIPT_URL ?? doc.baseURI); }`;
    },
  };
}
