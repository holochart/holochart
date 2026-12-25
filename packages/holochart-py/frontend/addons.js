/* global ADDON_TRACES, ADDON_LAYOUT, ADDON_NEEDS, DEPTH_ATTRIBUTES, GEO_DETAIL -- build_assets.py defines them, from _addons.py */
/**
 * The add-ons: the chart families, which a figure needs one or two of at most. The bundle itself has
 * the basic types (scatter, bar, pie and table).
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
/** What an add-on hands to one that needs it. */
const handedOver = {};
/** Whether `provideAssets` has run: the bundle has one library. */
let providing = false;

const moduleURL = (source) => URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));

/** The page's name for this bundle's library, only for scripts that load from a blob: URL. */
const LIBRARY = `holochart-py:${Math.random()}`;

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
    // A module reads the library from the page, which doesn't have it under its usual name.
    const text = assets
      .get(name)
      .replaceAll('globalThis.Holochart', `globalThis[Symbol.for('${LIBRARY}')]`);
    url = URL.createObjectURL(new Blob([text], { type }));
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
function provideAssets(holochart) {
  providing = true;
  Object.defineProperty(globalThis, Symbol.for(LIBRARY), { value: holochart });
  const host = holochart.__iife;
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

async function install(holochart, name, sources) {
  const source = sources?.[name];
  const url =
    source === undefined ? new URL(`addon-${name}.js`, import.meta.url).href : moduleURL(source);
  try {
    const needs = (ADDON_NEEDS[name] ?? []).map((need) => installOnce(holochart, need, sources));
    const [addon] = await Promise.all([import(url), ...needs]);
    if (!providing) provideAssets(holochart);
    for (const [file, text] of Object.entries(addon.assets ?? {})) assets.set(file, text);
    addon.default(holochart, globalScope(holochart), fetchAsset, handedOver);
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

function installOnce(holochart, name, sources) {
  if (!installed.has(name)) installed.set(name, install(holochart, name, sources));
  return installed.get(name);
}

const hasDepth = (trace) => DEPTH_ATTRIBUTES.some((key) => trace?.[key]);

/** Whether a layout has something that only the 3D code draws. */
function drawsDepth(layout) {
  const { template } = layout;
  return (
    Object.entries(layout).some(
      ([key, value]) => /^geo\d*$/.test(key) && value?.projection?.type === 'globe3d',
    ) ||
    Boolean(template?.layout?.view3d || template?.layout?.effects) ||
    Object.values(template?.data ?? {}).some((traces) => traces?.some(hasDepth))
  );
}

/** The add-ons a figure needs, as `needed_addons` in _addons.py finds them. */
export function neededAddons(figure) {
  const frames = figure?.frames ?? [];
  const types = new Set(
    [figure, ...frames].flatMap((part) => (part?.data ?? []).map((trace) => trace?.type)),
  );
  const layouts = [figure, ...frames].map((part) => part?.layout ?? {});
  const attributes = new Set(
    layouts.flatMap((layout) =>
      Object.keys(layout)
        .filter((key) => layout[key] != null)
        .map((key) => key.replace(/\d+$/, '')),
    ),
  );
  const names = new Set(
    Object.keys(ADDON_TRACES).filter(
      (name) =>
        ADDON_TRACES[name].some((type) => types.has(type)) ||
        ADDON_LAYOUT[name]?.some((key) => attributes.has(key)),
    ),
  );
  if (
    [figure, ...frames].some((part) => (part?.data ?? []).some(hasDepth)) ||
    layouts.some(drawsDepth)
  ) {
    names.add('3d');
  }
  for (const name of [...names]) for (const need of ADDON_NEEDS[name] ?? []) names.add(need);
  const detailed = layouts.some((layout) =>
    Object.entries(layout).some(
      ([key, value]) => /^geo\d*$/.test(key) && Number(value?.resolution) === 50,
    ),
  );
  return detailed ? [...names, GEO_DETAIL] : [...names];
}

/**
 * A template without what add-ons that aren't here would draw. Plotly's templates style every chart
 * type, and the library would report each one it doesn't know.
 */
export function installedTemplate(holochart, template) {
  if (template === null || typeof template !== 'object') return template;
  const types = new Set(holochart.registry.core.traceTypes());
  const absent = new Set(
    Object.keys(ADDON_TRACES).filter((name) => !types.has(ADDON_TRACES[name][0])),
  );
  const without = (part, table) => {
    if (!part) return part;
    const keys = new Set([...absent].flatMap((name) => table[name] ?? []));
    return Object.fromEntries(Object.entries(part).filter(([key]) => !keys.has(key)));
  };
  return {
    ...template,
    ...(template.data && { data: without(template.data, ADDON_TRACES) }),
    ...(template.layout && { layout: without(template.layout, ADDON_LAYOUT) }),
  };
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
  return Promise.all(waiting.map((name) => installOnce(holochart, name, sources)));
}
