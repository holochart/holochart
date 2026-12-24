import { fileURLToPath } from 'node:url';

export const SCRIPT_ASSET_BASE = 'holochart:script-asset-base';
const SCRIPT_URL_MODULE = fileURLToPath(
  new URL('../../packages/render/src/fonts/script-url.ts', import.meta.url),
);

/** All 2D script companions share the URL the default fonts use. */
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
          : `import { SCRIPT_URL } from ${JSON.stringify(SCRIPT_URL_MODULE)};
export function scriptAssetURL(file, doc = document) { return new URL(file, SCRIPT_URL ?? doc.baseURI); }`;
    },
  };
}
