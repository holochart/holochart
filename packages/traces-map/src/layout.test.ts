import { describe, expect, it } from 'vitest';
import { mercator, rasterLayers, readMapLayout, resolveMapStyle } from './layout.ts';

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
    const styled = rasterLayers(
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
});
