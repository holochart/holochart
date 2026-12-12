import { afterEach, describe, expect, it } from 'vitest';
import { setMapBasemapCredentials } from './basemaps.ts';
import { mapLayers } from './layers.ts';
import { mercator, readMapLayout } from './layout.ts';
import { resolveMapStyle } from './map-style.ts';

const BASE = 'https://dashboard.example.test/widgets/';
describe('tile map layout', () => {
  it('projects Mercator, wraps longitudes, retains the positive world edge and leaves invalid latitudes as gaps', () => {
    expect(mercator(0, 0)).toEqual([0.5, 0.5]);
    expect(mercator(180, 0)).toEqual([1, 0.5]);
    expect(mercator(-180, 0)).toEqual([0, 0.5]);
    expect(mercator(360, 0)).toEqual([0.5, 0.5]);
    expect(mercator(0, 90)[1]).toBeCloseTo(0);
    expect(mercator(0, 91)).toEqual([NaN, NaN]);
  });

  it('clamps camera values and defaults invalid domains', () => {
    expect(
      readMapLayout({
        center: { lon: 5, lat: 90 },
        pitch: 90,
        zoom: -1,
        bearing: -20,
        domain: { x: [0.8, 0.2], y: [0.2, 0.5] },
      }),
    ).toMatchObject({
      center: [5, 85.0511287798066],
      pitch: 85,
      zoom: 0,
      bearing: -20,
      domain: { x: [0, 1], y: [0.2, 0.5] },
    });
  });

  it('defaults to a local blank style and resolves network style URLs only for trusted figures', () => {
    const blank = resolveMapStyle(undefined, false, BASE).style;
    for (const style of [
      '../style.json',
      'open-street-map',
      { version: 8, sources: { a: {} }, layers: [] },
    ]) {
      expect(resolveMapStyle(style, true, BASE).style).toEqual(blank);
    }
    expect(resolveMapStyle('../style.json', false, BASE).style).toBe(
      'https://dashboard.example.test/style.json',
    );
    expect(
      resolveMapStyle('https://user:password@other.example.test/style.json', false, BASE).style,
    ).toEqual(blank);
    const osm = resolveMapStyle('open-street-map', false, BASE).style;
    expect(osm).toMatchObject({
      sources: {
        osm: {
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          attribution: expect.stringContaining('OpenStreetMap'),
        },
      },
    });
  });

  it('converts explicit Plotly raster layers, preserving tile placeholders and attribution', () => {
    const blank = resolveMapStyle(undefined, false, BASE).style;
    if (typeof blank === 'string') throw new Error('Blank style must be local');
    const styled = mapLayers(
      blank,
      [
        {
          sourcetype: 'raster',
          source: ['./tiles/{z}/{x}/{y}.png'],
          sourceattribution: 'Local',
          opacity: 0.4,
        },
        { sourcetype: 'raster', source: ['file:///no/{z}/{x}/{y}.png'] },
      ],
      BASE,
      false,
    );
    expect(styled.sources).toEqual({
      'holochart-raster-0': {
        type: 'raster',
        tileSize: 256,
        tiles: ['https://dashboard.example.test/widgets/tiles/{z}/{x}/{y}.png'],
        attribution: 'Local',
      },
    });
    expect(styled.layers.at(-1)).toMatchObject({ paint: { 'raster-opacity': 0.4 } });
    expect(blank.sources).toEqual({});
  });

  it('orders GeoJSON and WMS layers by basemap id and leaves the source style intact', () => {
    const style = resolveMapStyle(undefined, false, BASE).style;
    if (typeof style === 'string') throw new Error('Blank style must be local');
    const source = { type: 'Point', coordinates: [0, 0] };
    const styled = mapLayers(
      style,
      [
        { source, below: 'background', minzoom: 2, circle: { radius: 6 }, color: 'blue' },
        { type: 'fill', source: '../regions.geojson' },
        { sourcetype: 'raster', source: './wms?bbox={bbox-epsg-3857}' },
        { type: 'symbol', source: 'https://user:secret@example.test/data.geojson' },
        { type: 'fill', source: '/hidden.geojson', visible: false },
      ],
      BASE,
      false,
    );
    expect(styled.layers.map(({ id }) => id)).toEqual([
      'holochart-geojson-0',
      'background',
      'holochart-geojson-1',
      'holochart-raster-2',
    ]);
    expect(styled.layers[0]).toMatchObject({
      type: 'circle',
      minzoom: 2,
      paint: { 'circle-color': 'rgb(0, 0, 255)', 'circle-radius': 6 },
    });
    expect(styled.sources).toEqual({
      'holochart-geojson-0': { type: 'geojson', data: source },
      'holochart-geojson-1': {
        type: 'geojson',
        data: 'https://dashboard.example.test/regions.geojson',
      },
      'holochart-raster-2': {
        type: 'raster',
        tileSize: 256,
        tiles: ['https://dashboard.example.test/widgets/wms?bbox={bbox-epsg-3857}'],
      },
    });
    expect(style.layers).toHaveLength(1);
    expect(style.sources).toEqual({});
  });

  it('escapes attribution on untrusted inline GeoJSON layers', () => {
    const style = resolveMapStyle(undefined, true, BASE).style;
    if (typeof style === 'string') throw new Error('Blank style must be local');
    const source = { type: 'Point', coordinates: [0, 0] };
    const styled = mapLayers(
      style,
      [
        {
          source,
          sourceattribution: 'Credit <img src=x> & contributors',
        },
      ],
      BASE,
      true,
    );
    expect(styled.sources['holochart-geojson-0']).toMatchObject({
      attribution: 'Credit &lt;img src=x&gt; &amp; contributors',
    });
  });
});

describe('named tile basemaps', () => {
  afterEach(() => setMapBasemapCredentials({}));

  it('resolves each CARTO alias and scopes the key to HTTPS requests on its CDN', () => {
    setMapBasemapCredentials({ cartoKey: 'demo key' });
    const styles = {
      basic: 'voyager',
      streets: 'voyager',
      outdoors: 'voyager',
      light: 'positron',
      dark: 'dark-matter',
      'carto-positron': 'positron',
      'carto-darkmatter': 'dark-matter',
      'carto-voyager': 'voyager',
      'carto-positron-nolabels': 'positron-nolabels',
      'carto-darkmatter-nolabels': 'dark-matter-nolabels',
      'carto-voyager-nolabels': 'voyager-nolabels',
    };
    for (const [alias, style] of Object.entries(styles)) {
      const resolved = resolveMapStyle(alias, false, BASE);
      expect(resolved.style).toBe(`https://basemaps.cartocdn.com/gl/${style}-gl-style/style.json`);
      expect(resolved.attribution).toContain('OpenStreetMap');
      expect(resolved.attribution).toContain('CARTO');
    }
    const transform = resolveMapStyle('dark', false, BASE).transformRequest!;
    expect(transform('https://a.basemaps.cartocdn.com/tiles/test?filter=road').url).toBe(
      'https://a.basemaps.cartocdn.com/tiles/test?filter=road&key=demo+key',
    );
    expect(transform('https://basemaps.cartocdn.com/style.json?key=other').url).toBe(
      'https://basemaps.cartocdn.com/style.json?key=other',
    );
    for (const url of [
      'https://basemaps.cartocdn.com.example.test/tiles',
      'https://example.test/?next=https://basemaps.cartocdn.com',
      'http://basemaps.cartocdn.com/tiles',
      'https://basemaps.cartocdn.com:8080/tiles',
    ]) {
      expect(transform(url).url).toBe(url);
    }
    const explicit = resolveMapStyle(
      'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json?key=explicit',
      false,
      BASE,
    );
    expect(explicit.transformRequest?.('https://a.basemaps.cartocdn.com/tiles').url).toBe(
      'https://a.basemaps.cartocdn.com/tiles?key=explicit',
    );
  });

  it('uses ArcGIS imagery with labels only for satellite-streets', () => {
    setMapBasemapCredentials({ arcgisToken: 'demo / token' });
    const endpoint =
      'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery';
    expect(resolveMapStyle('satellite', false, BASE)).toMatchObject({
      style: endpoint + '/standard?token=demo+%2F+token',
      attribution: expect.stringContaining('Powered by'),
    });
    expect(resolveMapStyle('satellite-streets', false, BASE).style).toBe(
      endpoint + '?token=demo+%2F+token',
    );
  });

  it('uses a local blank basemap when a key is missing or the figure is untrusted', () => {
    const blank = resolveMapStyle(undefined, false, BASE).style;
    expect(resolveMapStyle('dark', false, BASE)).toMatchObject({
      style: blank,
      warning: expect.stringContaining('CARTO'),
    });
    expect(resolveMapStyle('satellite', false, BASE)).toMatchObject({
      style: blank,
      warning: expect.stringContaining('ArcGIS'),
    });
    setMapBasemapCredentials({ cartoKey: 'demo', arcgisToken: 'demo' });
    expect(resolveMapStyle(undefined, false, BASE)).toEqual({ style: blank });
    for (const style of ['dark', 'satellite', 'open-street-map']) {
      const resolved = resolveMapStyle(style, true, BASE);
      expect(resolved.style).toEqual(blank);
      expect(resolved.transformRequest).toBeUndefined();
    }
  });
});
