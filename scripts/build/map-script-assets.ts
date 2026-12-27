import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

/** MapLibre's files as published, in a folder next to the script. */
const MAPLIBRE_FILES = {
  'maplibre-gl.mjs': 'dist/maplibre-gl.mjs',
  'maplibre-gl-worker.mjs': 'dist/maplibre-gl-worker.mjs',
  'maplibre-gl.css': 'dist/maplibre-gl.css',
  'LICENSE.txt': 'LICENSE.txt',
} as const;

/** What the classic script replaces in the map package, by source file. */
const REPLACEMENTS: Readonly<
  Record<string, readonly (readonly [source: string, replacement: string])[]>
> = {
  'map-overlay.ts': [
    ["import('maplibre-gl').catch", '__hcLoadMapLibre(this.#element).catch'],
    [
      'Install the optional maplibre-gl peer to render tile maps.',
      'MapLibre did not load: serve the maplibre folder next to holochart-map.iife.min.js.',
    ],
    ["import('./layers.ts')", "import(scriptAssetURL('./holochart-map-layers.js').href)"],
  ],
  'map-scatter-details.ts': [
    [
      "import('./maki-icons.ts').catch",
      "import(scriptAssetURL('./holochart-map-icons.js').href).catch",
    ],
    [
      "import('./clusters.ts').catch",
      "import(scriptAssetURL('./holochart-map-clusters.js').href).catch",
    ],
  ],
};

/**
 * MapLibre is an ES module with a worker of its own, so the classic map script imports it from
 * `dist/maplibre/` when the first map is drawn, with its stylesheet. It finds its worker next to
 * itself, also when the scripts come from another origin.
 */
const LOAD_MAPLIBRE = `
const __hcLoadMapLibre = async (element) => {
  const root = element.getRootNode();
  const parent = root.head ?? root;
  const href = scriptAssetURL('./maplibre/maplibre-gl.css').href;
  const styled = [...parent.querySelectorAll('link')].some((link) => link.href === href) ||
    new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = link.onerror = resolve;
      parent.append(link);
    });
  const [library] = await Promise.all([
    import(scriptAssetURL('./maplibre/maplibre-gl.mjs').href),
    styled,
  ]);
  return library;
};
`;

export function mapScriptAssetsPlugin() {
  const rewritten = new Set<string>();
  return {
    name: 'holochart:map-script-assets',
    transform(code: string, id: string) {
      const file = /[\\/]traces-map[\\/]src[\\/]([^\\/]+)$/.exec(id)?.[1];
      const replacements = file && REPLACEMENTS[file];
      if (!replacements) return undefined;
      for (const [source, replacement] of replacements) {
        if (code.split(source).length !== 2)
          throw new Error(`Expected one \`${source}\` in ${file} to replace in the map script.`);
        code = code.replace(source, replacement);
      }
      rewritten.add(file);
      return (
        `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` +
        code +
        (file === 'map-overlay.ts' ? LOAD_MAPLIBRE : '')
      );
    },
    buildEnd(error?: Error) {
      if (!error && rewritten.size !== Object.keys(REPLACEMENTS).length)
        throw new Error('A tile-map import was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      const require = createRequire(
        new URL('../../packages/traces-map/package.json', import.meta.url),
      );
      const library = dirname(require.resolve('maplibre-gl/package.json'));
      for (const [fileName, file] of Object.entries(MAPLIBRE_FILES)) {
        this.emitFile({
          type: 'asset',
          fileName: `maplibre/${fileName}`,
          source: readFileSync(join(library, file), 'utf8').replace(
            /\n\/\/# sourceMappingURL=.*$/m,
            '',
          ),
        });
      }
    },
  };
}
