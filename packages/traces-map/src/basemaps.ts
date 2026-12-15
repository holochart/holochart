/**
 * Provider credentials for the optional tile-map basemaps.
 *
 * @example
 * ```ts
 * const credentials: MapBasemapCredentials = { cartoKey: import.meta.env.VITE_CARTO_KEY };
 * setMapBasemapCredentials(credentials);
 * ```
 */
export interface MapBasemapCredentials {
  /** Browser API key issued by CARTO Basemaps. */
  readonly cartoKey?: string;
  /** ArcGIS access token with the Basemap Styles privilege. */
  readonly arcgisToken?: string;
}

let cartoKey: string | undefined;
let arcgisToken: string | undefined;

/**
 * Set the app's credentials before creating a chart with a named tile basemap.
 * The credentials are kept outside the figure and omitted from serialized figures.
 *
 * @example
 * ```ts
 * setMapBasemapCredentials({ arcgisToken: 'your-arcgis-token' });
 * ```
 */
export function setMapBasemapCredentials(credentials: MapBasemapCredentials): void {
  cartoKey = credentials.cartoKey?.trim();
  arcgisToken = credentials.arcgisToken?.trim();
}

const CARTO_HOST = 'basemaps.cartocdn.com';
const CARTO_CREDITS =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ' +
  '© <a href="https://carto.com/attribution/">CARTO</a>';
const ARCGIS_STYLES = 'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles';
const ARCGIS_CREDITS =
  'Powered by <a href="https://www.esri.com/">Esri</a> · ' +
  'Sources: Esri, Vantor, Earthstar Geographics and the GIS User Community';

const cartoStyles = new Map([
  ['basic', 'voyager'],
  ['streets', 'voyager'],
  ['outdoors', 'voyager'],
  ['light', 'positron'],
  ['dark', 'dark-matter'],
  ['carto-positron', 'positron'],
  ['carto-darkmatter', 'dark-matter'],
  ['carto-voyager', 'voyager'],
  ['carto-positron-nolabels', 'positron-nolabels'],
  ['carto-darkmatter-nolabels', 'dark-matter-nolabels'],
  ['carto-voyager-nolabels', 'voyager-nolabels'],
]);

interface BasemapSource {
  style: string;
  attribution?: string;
  transformRequest?: (url: string) => { url: string };
}

function parseUrl(value: string, base?: string): URL | undefined {
  try {
    return new URL(value, base);
  } catch {
    return undefined;
  }
}

function isCartoUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    !url.port &&
    !url.username &&
    !url.password &&
    (url.hostname === CARTO_HOST || url.hostname.endsWith(`.${CARTO_HOST}`))
  );
}

function cartoSource(url: URL): BasemapSource | { warning: string } {
  const key = url.searchParams.get('key')?.trim() || cartoKey;
  if (!key) return { warning: 'Set a CARTO Basemaps API key to use this map style.' };
  return {
    style: url.href,
    attribution: CARTO_CREDITS,
    transformRequest: (href) => {
      // Styles reference tiles, sprites and glyphs on CARTO's CDN. Other hosts never get its key.
      const request = parseUrl(href);
      if (!request || !isCartoUrl(request) || request.searchParams.get('key')?.trim())
        return { url: href };
      request.searchParams.set('key', key);
      return { url: request.href };
    },
  };
}

/** Resolve explicit network aliases and URLs after the caller checks the figure's trust setting. */
export function resolveNetworkBasemap(
  value: string,
  base: string,
): BasemapSource | { warning: string } | undefined {
  const carto = cartoStyles.get(value);
  if (carto) return cartoSource(new URL(`https://${CARTO_HOST}/gl/${carto}-gl-style/style.json`));
  if (value === 'satellite' || value === 'satellite-streets') {
    if (!arcgisToken)
      return { warning: 'Set an ArcGIS Basemap Styles token to use this map style.' };
    const style = new URL(
      `${ARCGIS_STYLES}/arcgis/imagery${value === 'satellite' ? '/standard' : ''}`,
    );
    // The Styles service includes the token in its returned resource URLs.
    style.searchParams.set('token', arcgisToken);
    return { style: style.href, attribution: ARCGIS_CREDITS };
  }
  if (!/^(?:https?:\/\/|\.{1,2}\/|\/[^/])/i.test(value)) return;
  const url = parseUrl(value, base);
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) return;
  return isCartoUrl(url) ? cartoSource(url) : { style: url.href };
}
