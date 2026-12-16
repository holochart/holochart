import type { EvalTask } from './tasks.ts';
import { traceFixture } from './trace-fixture.ts';

const ports = {
  name: 'west_coast_ports',
  columns: {
    longitude: [-122.33, -122.68, -122.27, -118.27],
    latitude: [47.6, 45.52, 37.8, 33.74],
    port: ['Seattle', 'Portland', 'Oakland', 'Los Angeles'],
    vessels: [8, 3, 7, 11],
  },
};
const portCoordinates = { lon: 'longitude', lat: 'latitude' };
const coastMap = { style: 'white-bg', center: { lon: -121, lat: 41 }, zoom: 3 };
const districts = {
  name: 'harbor_district_totals',
  columns: { district: ['east', 'west'], cargo: [32, 12] },
};
const districtMap = { style: 'white-bg', center: { lon: 0, lat: 0 }, zoom: 4 };
const districtGeometry = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { code: 'west' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-4, -2],
            [-1, -2],
            [-1, 2],
            [-4, 2],
            [-4, -2],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { code: 'east' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [1, -2],
            [4, -2],
            [4, 2],
            [1, 2],
            [1, -2],
          ],
        ],
      },
    },
  ],
};
const pacificTrack = {
  name: 'pacific_voyage',
  columns: { longitude: [165, 172, 179, -175, -166], latitude: [37, 40, 43, 44, 46] },
};
const states = {
  name: 'housing_state_rates',
  columns: {
    state: ['WA', 'OR', 'CA', 'ID'],
    rate: [0.43, 0.61, 0.84, 0.68],
    title: ['Washington', 'Oregon', 'California', 'Idaho'],
  },
};
const signal = {
  name: 'directional_signal',
  columns: {
    degrees: [0, 45, 90, 135, 180, 225, 270, 315],
    radians: Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4),
    gain: [2, 5, 9, 8, 4, 3, 6, 7],
    spread: [22, 30, 42, 36, 29, 21, 42, 40],
    background: [2, 2, 3, 3, 4, 4, 3, 2],
  },
};
const polarColumns = { theta: 'degrees', r: 'gain' };
const positions = {
  name: 'scanner_waypoints',
  columns: {
    x: [0, 0.5, 1, 1.5, 2, 2.5],
    y: [0, 1, 1, 2, 2, 1.5],
    z: [0.4, 0.7, 0.3, 1.2, 1.3, 1.6],
    reading: [11, 13, 14, 20, 19, 23],
  },
};
const xyz = { x: 'x', y: 'y', z: 'z' };
const shell = {
  name: 'housing_temperature',
  columns: {
    x: [0, 2, 1, 1],
    y: [0, 0, 2, 1],
    z: [0, 0, 0, 1.8],
    face_a: [0, 0, 0, 1],
    face_b: [1, 2, 3, 3],
    face_c: [2, 3, 1, 2],
    temperature: [29, 33, 31, 42],
  },
};
const surface = {
  name: 'test_surface',
  columns: { x: [0, 1, 2], y: [0, 1, 2], south: [2, 3, 5], middle: [4, 6, 7], north: [5, 7, 9] },
};
const surfaceColumns = { x: 'x', y: 'y', 'z.0': 'south', 'z.1': 'middle', 'z.2': 'north' };
const vectors = {
  name: 'velocity_targets',
  columns: {
    x: [0, 1, 2, 0, 1, 2],
    y: [0, 0, 0, 1, 1, 1],
    z: [0, 0, 0, 1, 1, 1],
    u: [1, 0.7, 0.3, 1.2, 1.6, 0.9],
    v: [0, 0.3, 0.5, 0.7, 0.4, 0.1],
    w: [0.3, 0.1, 0.2, 0.3, 0.4, 0.7],
  },
};

export const GEOGRAPHIC_TASKS: readonly EvalTask[] = [
  traceFixture({
    id: 'scattergeo-west-coast-hover-names',
    family: 'map',
    request:
      'Mark the West Coast port positions on a geographic map. On hover, show just the port name.',
    dataset: ports,
    type: 'scattergeo',
    columns: { ...portCoordinates, text: 'port' },
    trace: { mode: 'markers', hoverinfo: 'text' },
  }),
  traceFixture({
    id: 'scattergeo-pacific-track-flat',
    family: 'map',
    request:
      'Connect the Pacific voyage fixes in table order on an equirectangular map. Hide the land shading.',
    dataset: pacificTrack,
    type: 'scattergeo',
    columns: portCoordinates,
    trace: { mode: 'lines' },
    layout: { geo: { projection: { type: 'equirectangular' }, showland: false } },
  }),
  traceFixture({
    id: 'scattergeo-ports-orthographic',
    family: 'map',
    request:
      'Map the ports in an orthographic projection with longitude rotation −125 degrees and latitude rotation 43 degrees.',
    dataset: ports,
    type: 'scattergeo',
    columns: portCoordinates,
    trace: { mode: 'markers' },
    layout: { geo: { projection: { type: 'orthographic', rotation: { lon: -125, lat: 43 } } } },
  }),
  traceFixture({
    id: 'scattergeo-ports-fit-usa',
    family: 'map',
    request:
      'Mark the West Coast ports on a USA map, automatically fitting the view to the port locations and showing state boundaries.',
    dataset: ports,
    type: 'scattergeo',
    columns: portCoordinates,
    trace: { mode: 'markers' },
    layout: { geo: { scope: 'usa', fitbounds: 'locations', showsubunits: true } },
  }),
  traceFixture({
    id: 'choropleth-housing-fixed-rate-scale',
    family: 'map',
    request:
      'Shade the US states by housing rate using Blues, with the color scale fixed from 0 to 1.',
    dataset: states,
    type: 'choropleth',
    columns: { locations: 'state', z: 'rate' },
    trace: { locationmode: 'USA-states', zmin: 0, zmax: 1, colorscale: 'Blues' },
  }),
  traceFixture({
    id: 'choropleth-housing-horizontal-legend',
    family: 'map',
    request:
      'Make a US-state choropleth of housing rates with a horizontal color bar titled “Rate”. Use each state’s full name for its hover text.',
    dataset: states,
    type: 'choropleth',
    columns: { locations: 'state', z: 'rate', text: 'title' },
    trace: { locationmode: 'USA-states', colorbar: { orientation: 'h', title: { text: 'Rate' } } },
  }),
  traceFixture({
    id: 'choropleth-housing-white-boundaries',
    family: 'map',
    request:
      'Plot housing rates on a US-state choropleth, with two-pixel white (#ffffff) boundaries around the colored states.',
    dataset: states,
    type: 'choropleth',
    columns: { locations: 'state', z: 'rate' },
    trace: { locationmode: 'USA-states', marker: { line: { width: 2, color: '#ffffff' } } },
  }),
  traceFixture({
    id: 'scattergeo-ports-vessel-area',
    family: 'map',
    request:
      'Show the ports as bubbles on a map and make bubble area proportional to the number of vessels.',
    dataset: ports,
    type: 'scattergeo',
    columns: { ...portCoordinates, 'marker.size': 'vessels' },
    trace: { mode: 'markers', marker: { sizemode: 'area' } },
  }),
  traceFixture({
    id: 'scattermap-offline-port-markers',
    family: 'map',
    request:
      'Use a tile map with a network-free white-bg basemap. Mark each port and show just the port name on hover. Center at longitude −121 and latitude 41, with zoom 3.',
    dataset: ports,
    type: 'scattermap',
    columns: { ...portCoordinates, text: 'port' },
    trace: { mode: 'markers', hoverinfo: 'text' },
    layout: { map: coastMap },
  }),
  traceFixture({
    id: 'choroplethmap-inline-harbor-districts',
    family: 'map',
    request:
      'Shade harbor districts by cargo on a white-bg tile map centered at longitude 0 and latitude 0 with zoom 4. Keep the table row order for the district codes and cargo values. Embed a GeoJSON FeatureCollection in the trace, with west first and east second, and join on properties.code. West spans longitudes −4 to −1, and east spans 1 to 4. Both span latitudes −2 to 2. Write the polygon rings in longitude-latitude order starting at the southwest corner and going counterclockwise back to the start. Use Blues.',
    dataset: districts,
    type: 'choroplethmap',
    columns: { locations: 'district', z: 'cargo' },
    trace: { geojson: districtGeometry, featureidkey: 'properties.code', colorscale: 'Blues' },
    layout: { map: districtMap },
  }),
  traceFixture({
    id: 'densitymap-weighted-port-vessels',
    family: 'map',
    request:
      'Draw a heatmap on a tile map using vessel count as each port’s weight. Use a radius of 28 pixels and the Viridis color scale. Use a white-bg basemap centered at longitude −121 and latitude 41, with zoom 3.',
    dataset: ports,
    type: 'densitymap',
    columns: { ...portCoordinates, z: 'vessels' },
    trace: { radius: 28, colorscale: 'Viridis' },
    layout: { map: coastMap },
  }),
  traceFixture({
    id: 'scatterpolar-signal-filled-radar',
    family: 'polar',
    request:
      'Draw a radar line for directional gain and fill inside the closed loop. Set the angular axis to run clockwise.',
    dataset: signal,
    type: 'scatterpolar',
    columns: polarColumns,
    trace: { mode: 'lines', fill: 'toself' },
    layout: { polar: { angularaxis: { direction: 'clockwise' } } },
  }),
  traceFixture({
    id: 'scatterpolar-signal-radians',
    family: 'polar',
    request: 'Plot gain as points on polar axes, using the radians column as the angle in radians.',
    dataset: signal,
    type: 'scatterpolar',
    columns: { theta: 'radians', r: 'gain' },
    trace: { mode: 'markers', thetaunit: 'radians' },
  }),
  traceFixture({
    id: 'barpolar-signal-angular-width',
    family: 'polar',
    request:
      'Plot one radial bar per bearing. Size its height by gain and its angular width by spread in degrees.',
    dataset: signal,
    type: 'barpolar',
    columns: { ...polarColumns, width: 'spread' },
    trace: { thetaunit: 'degrees' },
  }),
  traceFixture({
    id: 'scatterpolar-signal-log-radius',
    family: 'polar',
    request: 'Plot directional gain as points on polar axes and use a logarithmic radial scale.',
    dataset: signal,
    type: 'scatterpolar',
    columns: polarColumns,
    trace: { mode: 'markers' },
    layout: { polar: { radialaxis: { type: 'log' } } },
  }),
  traceFixture({
    id: 'barpolar-signal-half-circle',
    family: 'polar',
    request:
      'Chart directional gain as radial bars, showing only the 0–180 degree sector. Fix the radial range at 0 to 12.',
    dataset: signal,
    type: 'barpolar',
    columns: polarColumns,
    layout: { polar: { sector: [0, 180], radialaxis: { range: [0, 12] } } },
  }),
  traceFixture({
    id: 'barpolar-signal-background-offset',
    family: 'polar',
    request: 'Draw the gain as radial bars starting at each direction’s background level.',
    dataset: signal,
    type: 'barpolar',
    columns: { ...polarColumns, base: 'background' },
  }),
  traceFixture({
    id: 'scatterpolar-signal-right-panel',
    family: 'polar',
    request:
      'Use polar markers for directional gain and reserve the left half of the figure. Put this polar plot’s x domain from 0.5 to 1.',
    dataset: signal,
    type: 'scatterpolar',
    columns: polarColumns,
    trace: { mode: 'markers' },
    layout: { polar: { domain: { x: [0.5, 1] } } },
  }),
  traceFixture({
    id: 'scatterpolar-signal-reversed-radius',
    family: 'polar',
    request:
      'Connect directional gain readings with a polar line and reverse the automatically chosen radial range.',
    dataset: signal,
    type: 'scatterpolar',
    columns: polarColumns,
    trace: { mode: 'lines' },
    layout: { polar: { radialaxis: { autorange: 'reversed' } } },
  }),
  traceFixture({
    id: 'scatter3d-scanner-orthographic',
    family: '3d',
    request: 'Make a 3D scatter of scanner waypoints with an orthographic camera.',
    dataset: positions,
    type: 'scatter3d',
    columns: xyz,
    trace: { mode: 'markers' },
    layout: { scene: { camera: { projection: { type: 'orthographic' } } } },
  }),
  traceFixture({
    id: 'scatter3d-scanner-data-aspect',
    family: '3d',
    request:
      'Show the scanner waypoints as 3D markers and size the scene axes in proportion to their data ranges.',
    dataset: positions,
    type: 'scatter3d',
    columns: xyz,
    trace: { mode: 'markers' },
    layout: { scene: { aspectmode: 'data' } },
  }),
  traceFixture({
    id: 'line3d-scanner-readings',
    family: '3d',
    request: 'Connect the scanner waypoints in 3D. Color the line from the readings using Viridis.',
    dataset: positions,
    type: 'scatter3d',
    columns: { ...xyz, 'line.color': 'reading' },
    trace: { mode: 'lines', line: { colorscale: 'Viridis' } },
  }),
  traceFixture({
    id: 'mesh3d-housing-temperature',
    family: '3d',
    request:
      'Construct the housing mesh from the zero-based triangle indices. Give it flat shading and color it by per-vertex temperature.',
    dataset: shell,
    type: 'mesh3d',
    columns: { ...xyz, i: 'face_a', j: 'face_b', k: 'face_c', intensity: 'temperature' },
    trace: { flatshading: true, intensitymode: 'vertex' },
  }),
  traceFixture({
    id: 'surface-test-grid-projected-contours',
    family: '3d',
    request:
      'Draw the grid as a surface with its input rows south to north. Show x contours and project them onto the x plane.',
    dataset: surface,
    type: 'surface',
    columns: surfaceColumns,
    trace: { contours: { x: { show: true, project: { x: true } } } },
  }),
  traceFixture({
    id: 'surface-test-grid-contours-only',
    family: '3d',
    request:
      'Use the surface trace for the grid, with its rows south to north. Hide the surface faces and show z contours.',
    dataset: surface,
    type: 'surface',
    columns: surfaceColumns,
    trace: { hidesurface: true, contours: { z: { show: true } } },
  }),
  traceFixture({
    id: 'cone-velocity-tip-anchor',
    family: '3d',
    request:
      'Map velocities to 3D cones with their tips at the target points. Use absolute cone sizing with reference length 0.8.',
    dataset: vectors,
    type: 'cone',
    columns: { ...xyz, u: 'u', v: 'v', w: 'w' },
    trace: { anchor: 'tip', sizemode: 'absolute', sizeref: 0.8 },
  }),
  traceFixture({
    id: 'scatter3d-scanner-manual-aspect',
    family: '3d',
    request:
      'Show scanner waypoint markers with a manual scene aspect ratio of 1:1:0.5 and an x-axis range from 0 to 3.',
    dataset: positions,
    type: 'scatter3d',
    columns: xyz,
    trace: { mode: 'markers' },
    layout: {
      scene: {
        aspectmode: 'manual',
        aspectratio: { x: 1, y: 1, z: 0.5 },
        xaxis: { range: [0, 3] },
      },
    },
  }),
];
