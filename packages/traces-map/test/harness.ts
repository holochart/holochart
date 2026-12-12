import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { contextBudget } from '@mk7s/holochart-render';
import { createChart, register } from '@mk7s/holochart-runtime';
import { setMapBasemapCredentials, tracesMap } from '../src/index.ts';

setWorkerUrl(worker);
register(...tracesMap);
const params = new URLSearchParams(location.search);
if (params.has('providerAuth')) {
  setMapBasemapCredentials({ cartoKey: 'fixture-carto-key', arcgisToken: 'fixture-arcgis-token' });
}
const style = {
  version: 8,
  sources: {
    fixture: {
      type: 'raster',
      tiles: [location.origin + '/fixture-tiles/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: 'Local tile fixture',
    },
  },
  layers: [
    {
      id: 'raster',
      type: 'raster',
      source: 'fixture',
      // Screenshot the tile color without a presentation fade.
      paint: { 'raster-fade-duration': 0 },
    },
  ],
};
const region = {
  type: 'Feature',
  id: 'district',
  properties: { name: 'District' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-12, -12],
        [12, -12],
        [12, 12],
        [-12, 12],
        [-12, -12],
      ],
      [
        [-2, -2],
        [-2, 2],
        [2, 2],
        [2, -2],
        [-2, -2],
      ],
    ],
  },
};
const filledExample = params.get('polygon') === 'example';
const scatterType = params.has('legacy') ? ('scattermapbox' as const) : ('scattermap' as const);
const polygon = filledExample
  ? {
      type: scatterType,
      fill: 'toself' as const,
      lon: [-74, -70, -70, -74],
      lat: [47, 47, 45, 45],
      marker: { size: 10, color: 'orange' },
    }
  : {
      type: scatterType,
      mode: 'lines' as const,
      fill: 'toself' as const,
      fillcolor: '#02729b',
      lon: [-6, -18, -18, -6, null, 6, 18, 18, 6],
      lat: [7, 7, -7, -7, null, -7, -7, 7, 7],
      line: { color: '#821ac4', width: 6 },
    };
const chart = createChart(document.querySelector<HTMLElement>('#chart')!, {
  data: params.has('region')
    ? [
        {
          type: params.has('legacy') ? 'choroplethmapbox' : 'choroplethmap',
          locations: ['district'],
          z: [1],
          geojson: params.get('geojson') ?? region,
          colorscale: [
            [0, '#02729b'],
            [1, '#02729b'],
          ],
        },
      ]
    : params.has('density')
      ? [
          {
            type: params.has('legacy') ? 'densitymapbox' : 'densitymap',
            lon: [0, '0', '', '20'],
            lat: [0, '0', '', '12'],
            z: [0.35, '0.35', 1, '0.6'],
            text: ['Origin A', 'Origin B', 'Gap', 'Sample'],
            ...(params.has('template') && {
              hovertemplate: '%{text}: %{lat}, %{lon}; %{z:.2f}<extra></extra>',
            }),
            zmax: 1,
            radius: 30,
            colorscale: [
              [0, '#004000'],
              [1, '#00ff00'],
            ],
            ...(params.has('radii') && {
              lon: [-38, '', -13, 13, 37],
              lat: [0, '', 0, 0, 0],
              z: [1, 1, 0, 1, 1],
              radius: [10, 90, 60, 76],
              hovertemplate: 'Radius %{radius}px<extra></extra>',
            }),
          },
        ]
      : [
          params.has('polygon')
            ? polygon
            : {
                type: scatterType,
                lon: ['0', -5, 5, ''],
                lat: ['0', 10, 10, ''],
                mode: 'markers',
                text: ['Origin', 'West', 'East', 'Missing coordinates'],
                marker: { color: '#e00024', size: 18 },
              },
        ],
  layout: {
    width: 640,
    height: 420,
    margin: { t: 20, b: 20, l: 20, r: 20 },
    map: {
      zoom: 2,
      ...(filledExample && { center: { lon: -73, lat: 46 }, zoom: 5 }),
      ...(params.has('style') && { style: params.get('style') }),
      ...(params.has('tiles') && { style }),
      ...(params.has('layers') && {
        layers: [
          {
            sourcetype: 'raster',
            source: [location.origin + '/fixture-tiles/{z}/{x}/{y}.png'],
            sourceattribution: 'Raster layer fixture',
          },
        ],
      }),
    },
    ...(params.has('select') && { dragmode: 'select' as const }),
  },
  config: { untrusted: params.has('untrusted'), sharedRenderer: true, pixelRatio: 1 },
});
const events: Record<string, unknown[]> = {
  relayout: [],
  relayouting: [],
  hover: [],
  hoveredSamples: [],
  selected: [],
};
chart.on('relayout', (e) => events.relayout!.push(e));
chart.on('relayouting', (e) => events.relayouting!.push(e));
chart.on('hover', ({ points }) => {
  events.hover!.push(points.map(({ pointNumber }) => pointNumber));
  events.hoveredSamples!.push(
    points.map(({ pointNumber, lon, lat, z }) => ({ pointNumber, lon, lat, z })),
  );
});
chart.on('selected', (e) => events.selected!.push(e.points.map(({ pointNumber }) => pointNumber)));
Object.assign(window, {
  mapHarness: {
    ready: chart.ready,
    events,
    camera: (update: Record<string, number>) => chart.relayout(update),
    restyle: (update: Record<string, unknown>) => chart.restyle(update, [0]),
    remove: () => {
      chart.destroy();
      return contextBudget().map;
    },
  },
});
