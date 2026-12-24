/* global ADDON_TRACES, GEO_DETAIL -- build_assets.py defines both, from _addons.py */
/**
 * The add-ons: geographic maps, network graphs and tile maps, which most figures don't need.
 *
 * Each is an ES module, `addon-<name>.js`: its default export installs it into this bundle's
 * library, and `assets` holds the text of the files it would read next to its script on a web
 * page (MapLibre with its worker and stylesheet, the detailed basemap).
 *
 * A notebook has no address to load them from. Python puts the ones a figure needs in the model's
 * `_addons` (name to source), so they also work while the kernel is busy and in a saved notebook.
 * Hosts that serve this script (Streamlit, Dash) load the file next to it.
 */

/** Files of the installed add-ons by name, and the blob: URLs made for them so far. */
const assets = new Map();
const assetURLs = new Map();
/** Add-ons by name: a promise while one loads, then `true`. */
const installed = new Map();
/** Whether `provideAssets` has run: the bundle has one library. */
let providing = false;

const moduleURL = (source) => URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));

function assetURL(name) {
  let url = assetURLs.get(name);
  if (url) return url;
  if (name === 'maplibre/maplibre-gl.mjs') {
    // MapLibre looks for its worker next to itself, which a blob: URL doesn't have.
    const library = JSON.stringify(moduleURL(assets.get(name)));
    const worker = JSON.stringify(assetURL('maplibre/maplibre-gl-worker.mjs'));
    url = moduleURL(
      `import { setWorkerUrl } from ${library}; setWorkerUrl(${worker}); export * from ${library};`,
    );
  } else {
    const type = name.endsWith('.css') ? 'text/css' : 'text/javascript';
    url = URL.createObjectURL(new Blob([assets.get(name)], { type }));
  }
  assetURLs.set(name, url);
  return url;
}

/** `fetch` for the add-ons: their own data files, or else the network (a GeoJSON address). */
function fetchAsset(input, init) {
  const text = assets.get(String(input).split('/').pop());
  return text === undefined ? fetch(input, init) : Promise.resolve(new Response(text));
}

/** Answer the scripts' requests for a file next to them from `assets`. */
function provideAssets(host) {
  providing = true;
  const { assetURL: besideScript } = host;
  host.assetURL = (file, doc) => {
    const name = file.replace(/^\.\//, '');
    return assets.has(name) ? new URL(assetURL(name)) : besideScript(file, doc);
  };
}

/**
 * The page's global object for a script that reads `globalThis.Holochart`, without setting that
 * on the page. Its functions (`globalThis.matchMedia()`) only work when called on the page's own.
 */
function globalScope(holochart) {
  return new Proxy(Object.create(null), {
    get(_, key) {
      if (key === 'Holochart') return holochart;
      const value = globalThis[key];
      return typeof value === 'function' && /^[a-z]/.test(String(key))
        ? value.bind(globalThis)
        : value;
    },
  });
}

async function install(holochart, name, source) {
  const url =
    source === undefined ? new URL(`addon-${name}.js`, import.meta.url).href : moduleURL(source);
  try {
    const addon = await import(url);
    if (!providing) provideAssets(holochart.__iife);
    for (const [file, text] of Object.entries(addon.assets ?? {})) assets.set(file, text);
    addon.default(holochart, globalScope(holochart), fetchAsset);
    installed.set(name, true);
  } catch (error) {
    // The next figure tries a served file again. A source from Python would only fail again.
    if (source === undefined) installed.delete(name);
    else installed.set(name, true);
    throw new Error(
      `The code for ${name === GEO_DETAIL ? 'detailed geo' : name} charts did not load: ${error instanceof Error ? error.message : error}`,
      { cause: error },
    );
  } finally {
    if (source !== undefined) URL.revokeObjectURL(url);
  }
}

/** The add-ons a figure needs, as `needed_addons` in _addons.py finds them. */
export function neededAddons(figure) {
  const frames = figure?.frames ?? [];
  const types = new Set(
    [figure, ...frames].flatMap((part) => (part?.data ?? []).map((trace) => trace?.type)),
  );
  const names = Object.keys(ADDON_TRACES).filter((name) =>
    ADDON_TRACES[name].some((type) => types.has(type)),
  );
  const detailed = [figure, ...frames].some((part) =>
    Object.entries(part?.layout ?? {}).some(
      ([key, value]) => /^geo\d*$/.test(key) && Number(value?.resolution) === 50,
    ),
  );
  return detailed ? [...names, GEO_DETAIL] : names;
}

/**
 * Install the add-ons in `sources`, or those `figure` needs where Python didn't send any.
 * Returns undefined when there is nothing to wait for.
 */
export function loadAddons(holochart, figure, sources) {
  let names = [];
  if (sources) names = Object.keys(sources);
  else if (/^https?:/.test(import.meta.url)) names = neededAddons(figure);
  const waiting = names.filter((name) => installed.get(name) !== true);
  if (waiting.length === 0) return undefined;
  return Promise.all(
    waiting.map((name) => {
      if (!installed.has(name)) installed.set(name, install(holochart, name, sources?.[name]));
      return installed.get(name);
    }),
  );
}
