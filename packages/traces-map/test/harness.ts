import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { colorbarComponent, colorbarEntries, modebarComponent } from '@mk7s/holochart-components';
import { contextBudget } from '@mk7s/holochart-render';
import { createChart, register, type ToImageOptions } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import { setMapBasemapCredentials, tracesMap } from '../src/index.ts';

setWorkerUrl(worker);
register(...tracesMap);
const params = new URLSearchParams(location.search);
const modebar = params.has('modebar');
if (modebar) register(modebarComponent);
const colorbars = params.get('colorbars');
const sharedAxis = colorbars === 'shared';
const markerScale = colorbars === 'marker';
const markerAxis = markerScale && params.has('linked');
const mixed = sharedAxis && params.has('mixed');
if (mixed) register(scatter);
let barEntries: ReturnType<typeof colorbarEntries> = [];
if (colorbars) {
  register({
    ...colorbarComponent,
    pushMargin(ctx) {
      barEntries = colorbarEntries(
        ctx.fullData,
        ctx.fullLayout,
        (t) => ctx.traceModule?.(t.type),
        ctx.calcdata,
      );
      return colorbarComponent.pushMargin?.(ctx);
    },
  });
}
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
const symbols = params.has('symbols');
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
const bar = {
  x: 0.86,
  xref: 'container',
  xanchor: 'left',
  yref: 'container',
  len: 0.4,
  thickness: 20,
  xpad: 0,
  ypad: 0,
  outlinewidth: 0,
};
const lightDensity = [
  {
    type: 'densitymap',
    lon: [10, 20, 30],
    lat: [15, 25, 35],
    z: [1, 3, 2],
    radius: 50,
    colorscale: [
      [0, '#cc4b21'],
      [1, '#cc4b21'],
    ],
    colorbar: { ...bar, y: 1, yanchor: 'top' },
  },
  {
    type: 'densitymapbox',
    lon: [-10, -20, -30],
    lat: [15, 25, 35],
    radius: [50, 100, 10],
    colorscale: [
      [0, '#02729b'],
      [1, '#02729b'],
    ],
    colorbar: { ...bar, y: 0, yanchor: 'bottom' },
  },
];
const sharedMaps = [
  {
    type: 'choroplethmapbox',
    coloraxis: 'coloraxis2',
    locations: ['district'],
    geojson: region,
    z: [8],
    showscale: false,
  },
  {
    type: 'densitymap',
    coloraxis: 'coloraxis2',
    lon: [-25, -25],
    lat: [0, 0],
    z: [3, 3],
    radius: 50,
    zmax: 100,
    colorscale: 'Greens',
  },
  ...(mixed
    ? [
        {
          type: 'scatter',
          mode: 'markers',
          x: [0.5],
          y: [0.5],
          marker: { color: [6], coloraxis: 'coloraxis2', size: 18 },
        },
      ]
    : []),
];
const mapBarTraces = sharedAxis ? sharedMaps : colorbars === 'density' ? lightDensity : undefined;
const geojsonLayers = [
  {
    type: 'fill',
    source: {
      type: 'Polygon',
      coordinates: [
        [
          [-38, -9],
          [-20, -9],
          [-20, 9],
          [-38, 9],
          [-38, -9],
        ],
      ],
    },
    color: '#0c9571',
    fill: { outlinecolor: '#006c57' },
    sourceattribution: 'Inline GeoJSON fixture',
  },
  {
    sourcetype: 'geojson',
    type: 'line',
    source: {
      type: 'LineString',
      coordinates: [
        [12, 13],
        [34, 13],
      ],
    },
    line: { width: 8 },
    color: '#7820a0',
  },
  {
    source: { type: 'Point', coordinates: [25, -13] },
    circle: { radius: 9 },
    color: '#e19719',
    minzoom: 1,
    maxzoom: 3,
  },
  {
    type: 'symbol',
    source: { type: 'Point', coordinates: [-26, -14] },
    color: '#251cd0',
    symbol: {
      text: 'Local label',
      textposition: 'bottom center',
      textfont: { size: 16, color: '#251cd0', family: 'sans-serif' },
    },
  },
  {
    sourcetype: 'geojson',
    type: 'fill',
    source: '/fixture-geojson/layer.json',
    color: '#b71348',
    sourceattribution: 'Remote GeoJSON fixture',
  },
];
const selectingRegions = params.has('regionSelection');
const box = (west: number, south: number, east: number, north: number) => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];
const selectionRegions = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'east',
      properties: { label: 'East' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [[box(35, -2, 39, 2)], [box(10, -8, 26, 8)]],
      },
    },
    {
      type: 'Feature',
      id: 'west',
      properties: { label: 'West' },
      geometry: {
        type: 'Polygon',
        coordinates: [box(-28, -8, -12, 8), box(-22, -2, -18, 2)],
      },
    },
  ],
};
const traceOrder = params.has('traceOrder');
// A whole figure from the test, on the harness's canvas size.
const figure = JSON.parse(params.get('figure') ?? 'null') as {
  data: Record<string, unknown>[];
  layout?: Record<string, unknown>;
} | null;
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
          ...(selectingRegions && {
            locations: ['east', 'missing', 'west'],
            z: [5, 100, 1],
            geojson: params.get('geojson') ?? selectionRegions,
            colorscale: [
              [0, '#ba3119'],
              [1, '#1871bc'],
            ],
            marker: { opacity: [0.8, 0, 1] },
            selected: { marker: { opacity: 1 } },
            unselected: { marker: { opacity: 0.25 } },
            showscale: false,
          }),
          ...(colorbars === 'region' && {
            locations: ['district', 'east', 'missing'],
            z: [1, 3, 90],
            colorscale: [
              [0, '#cc4b21'],
              [1, '#02729b'],
            ],
            colorbar: { ...bar, x: 1.02, xref: 'paper', y: 0.5, yanchor: 'middle' },
          }),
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
      : mapBarTraces
        ? mapBarTraces
        : [
            params.has('polygon')
              ? polygon
              : {
                  type: scatterType,
                  lon: ['0', -5, 5, ''],
                  lat: ['0', 10, 10, ''],
                  mode: 'markers',
                  text: ['Origin', 'West', 'East', 'Missing coordinates'],
                  marker: markerScale
                    ? {
                        color: ['0', '1.4', 'purple', '999'],
                        size: 18,
                        colorscale: [
                          [0, '#148045'],
                          [1, '#fe8300'],
                        ],
                        cmin: 0,
                        cmax: 1.4,
                        reversescale: true,
                        colorbar: bar,
                        ...(markerAxis && { coloraxis: 'coloraxis2' }),
                      }
                    : { color: '#e00024', size: 18 },
                  ...(symbols && {
                    mode: 'markers+text+lines' as const,
                    lon: [0, -16, 16, ''],
                    lat: [0, 10, 10, ''],
                    text: ['Bus', 'Harbor', 'Airport', 'Missing coordinates'],
                    textposition: 'bottom right' as const,
                    textfont: { size: 20, color: '#156c39' },
                    marker: {
                      color: ['#e00024', '#305ed0', '#8826b3'],
                      size: 36,
                      symbol: ['bus', 'harbor', 'airport', 'school-JP'],
                    },
                    line: { color: '#444444' },
                  }),
                  ...(params.has('markerSelection') && {
                    selectedpoints: [1],
                    selected: { marker: { color: '#146e30', opacity: 1, size: 30 } },
                    unselected: { marker: { color: '#48298c', opacity: 0.4, size: 10 } },
                  }),
                },
          ],
  ...(traceOrder && {
    data: [
      { type: scatterType, lon: [-6], lat: [0], marker: { size: 18 } },
      { type: scatterType, lon: [6], lat: [0], marker: { size: 18 } },
      {
        type: 'densitymap',
        lon: [6],
        lat: [0],
        radius: 30,
        colorscale: [
          [0, 'green'],
          [1, 'green'],
        ],
        showscale: false,
      },
      {
        type: 'choroplethmap',
        locations: ['district'],
        z: [1],
        geojson: region,
        colorscale: [
          [0, '#02729b'],
          [1, '#02729b'],
        ],
        showscale: false,
      },
    ],
  }),
  ...(params.has('keyboard') && {
    data: [
      {
        type: scatterType,
        name: 'Ports',
        lon: [0, null, 6, 130],
        lat: [0, 0, 0, 0],
        text: ['Pier A', 'Gap', 'Pier B', 'Distant pier'],
        hoverinfo: 'text',
      },
      {
        type: params.has('legacy') ? 'choroplethmapbox' : 'choroplethmap',
        name: 'Cargo',
        locations: ['missing', 'district'],
        z: [50, 8],
        geojson: region,
        showscale: false,
      },
      {
        type: params.has('legacy') ? 'densitymapbox' : 'densitymap',
        name: 'Density',
        lon: [0, 5, 9, 12, 110],
        lat: [9, 9, 9, 9, 9],
        z: [5, 0, 7, 9, 11],
        radius: [20, 20, 20, 0, 20],
        hovertemplate: 'Weight: %{z}<extra></extra>',
        showscale: false,
      },
    ],
  }),
  ...(params.has('aggregation') && {
    data: [
      {
        type: scatterType,
        lon: [0, 0, 35, 35, 35, 35, -35, -35, -35, -35, -35, -35],
        lat: new Float64Array(12),
        marker: {
          size: 28,
          color: '#e00024',
          colorscale: [
            [0, '#148045'],
            [1, '#148045'],
          ],
          aggregate: 'auto' as const,
          aggregatethreshold: 0.00004,
        },
      },
    ],
  }),
  ...(modebar && {
    data: [
      { type: scatterType, lon: [1], lat: [2] },
      { type: scatterType, subplot: 'map2', lon: [-3], lat: [-4] },
    ],
  }),
  layout: {
    width: 640,
    ...(traceOrder && { colorway: ['#e00024', '#8826b3'] }),
    height: 420,
    margin: {
      t: 20,
      b: 20,
      l: 20,
      r: mapBarTraces ? 100 : 20,
    },
    map: {
      zoom: 2,
      ...(modebar && { center: { lon: 1, lat: 2 }, domain: { x: [0, 0.48], y: [0, 1] } }),
      ...(filledExample && { center: { lon: -73, lat: 46 }, zoom: 5 }),
      ...(colorbars === 'density' && { center: { lat: 20 }, zoom: 0 }),
      ...(params.has('style') && { style: params.get('style') }),
      ...(params.has('tiles') && { style }),
      ...(params.has('geojsonLayers') && { layers: geojsonLayers }),
      ...(params.has('layers') && {
        layers: [
          {
            sourcetype: 'raster',
            source: params.has('wms')
              ? location.origin + '/fixture-tiles/wms.png?BBOX={bbox-epsg-3857}'
              : [location.origin + '/fixture-tiles/{z}/{x}/{y}.png'],
            sourceattribution: 'Raster layer fixture',
          },
        ],
      }),
    },
    ...(modebar && {
      map2: {
        center: { lon: -3, lat: -4 },
        zoom: 4,
        bearing: 10,
        pitch: 15,
        domain: { x: [0.52, 1], y: [0, 1] },
      },
      ...(params.has('remove') && { modebar: { remove: ['ZOOMOutMapBox'] } }),
    }),
    ...(mixed && {
      xaxis: { domain: [0.85, 0.95], range: [0, 1] },
      yaxis: { domain: [0.1, 0.2], range: [0, 1] },
    }),
    ...(markerAxis && {
      coloraxis2: {
        cmin: 0,
        cmax: 1.4,
        colorscale: [
          [0, '#2a558c'],
          [1, '#bc0923'],
        ],
        colorbar: bar,
      },
    }),
    ...(sharedAxis && {
      coloraxis2: {
        colorscale: [
          [0, '#d22a30'],
          [0.45, '#d22a30'],
          [0.55, '#295cdb'],
          [1, '#295cdb'],
        ],
        colorbar: { ...bar, y: 1, yanchor: 'top' },
      },
    }),
    ...(params.has('lasso') && { dragmode: 'lasso' as const }),
    ...(params.has('select') && { dragmode: 'select' as const }),
  },
  ...(figure && {
    data: figure.data,
    layout: { width: 640, height: 420, margin: { t: 20, b: 20, l: 20, r: 20 }, ...figure.layout },
  }),
  config: {
    untrusted: params.has('untrusted'),
    sharedRenderer: true,
    pixelRatio: 1,
    ...(modebar && { displayModeBar: true, modeBarButtonsToAdd: ['zoomInMapbox'] }),
    ...(params.has('remove') && { modeBarButtonsToRemove: ['resetViewMapbox'] }),
  },
});
const events: Record<string, unknown[]> = {
  click: [],
  relayout: [],
  relayouting: [],
  hover: [],
  hoveredSamples: [],
  selected: [],
  selectedSamples: [],
};
chart.on('click', ({ points }) => {
  events.click!.push(
    points.map(({ pointNumber, lon, lat, location, z }) => ({
      pointNumber,
      lon,
      lat,
      location,
      z,
    })),
  );
});
chart.on('relayout', (e) => events.relayout!.push(e));
chart.on('relayouting', (e) => events.relayouting!.push(e));
chart.on('hover', ({ points }) => {
  events.hover!.push(points.map(({ pointNumber }) => pointNumber));
  events.hoveredSamples!.push(
    points.map(({ pointNumber, lon, lat, z }) => ({ pointNumber, lon, lat, z })),
  );
});
chart.on('selected', ({ points }) => {
  events.selected!.push(points.map(({ pointNumber }) => pointNumber));
  events.selectedSamples!.push(
    points.map(({ pointNumber, lon, lat, location, z }) => ({
      pointNumber,
      lon,
      lat,
      location,
      z,
    })),
  );
});
Object.assign(window, {
  mapHarness: {
    ready: chart.ready,
    image: (options: ToImageOptions) => chart.toImage(options),
    mapContexts: () => contextBudget().map,
    events,
    bars: () => barEntries,
    camera: (update: Record<string, unknown>) => chart.relayout(update),
    restyle: (update: Record<string, unknown>) => chart.restyle(update, [0]),
    react: (data: Record<string, unknown>[], layout: Record<string, unknown>) =>
      chart.react({ data, layout: { ...chart.layout, ...layout } }),
    fullMap: () => chart.fullLayout?.['map'],
    remove: () => {
      chart.destroy();
      return contextBudget().map;
    },
  },
});
