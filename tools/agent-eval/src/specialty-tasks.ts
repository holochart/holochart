import type { Column, Dataset, EvalTask, Family } from './tasks.ts';

function mapped(
  id: string,
  family: Family,
  request: string,
  dataset: Dataset,
  columns: NonNullable<EvalTask['expect']['columns']>,
  trace: { type: string } & Record<string, unknown>,
): EvalTask {
  return {
    id,
    family,
    request,
    dataset,
    expect: { types: [trace.type], columns },
    reference: { data: [trace] },
  };
}

const wind = {
  name: 'wind',
  columns: {
    direction: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    readings: [14, 27, 19, 7, 9, 36, 21, 11],
  },
};

const antenna = {
  name: 'antenna',
  columns: { degrees: [0, 45, 90, 135, 180, 225, 270, 315], gain_db: [6, 9, 12, 7, 3, 2, 3, 5] },
};

const reviews = {
  name: 'reviews',
  columns: {
    criterion: ['Reliability', 'Speed', 'Documentation', 'Accessibility', 'Support'],
    rating: [4.8, 4.3, 3.7, 4.1, 4.5],
  },
};

const performance = {
  name: 'measurements',
  columns: {
    concurrency: [1, 2, 4, 8, 16, 32],
    requests: [92, 180, 335, 590, 711, 708],
    p95_ms: [7, 8, 12, 32, 113, 259],
  },
};

const journeys = {
  name: 'journeys',
  columns: {
    entry: ['Search', 'Referral', 'Email', 'Search', 'Email'],
    plan: ['Trial', 'Trial', 'Pro', 'Pro', 'Trial'],
    renewal: ['Kept', 'Left', 'Kept', 'Kept', 'Left'],
    accounts: [21, 8, 13, 16, 7],
  },
};

const materials = {
  name: 'samples',
  columns: {
    stiffness: [29, 31, 42, 46, 60, 63],
    density: [2.6, 2.7, 3.1, 3.2, 4.5, 4.5],
    strength: [61, 66, 84, 90, 114, 118],
  },
};

const ramp = {
  name: 'freight',
  columns: { week: ['W1', 'W2', 'W3', 'W4'], tonnes: [42, 49, 51, 68] },
};

const calibration = {
  name: 'calibration',
  columns: { degrees_c: [5, 10, 20, 30, 40], volts: [0.6, 1.1, 2.0, 2.9, 3.9] },
};

const channels = {
  name: 'traffic',
  columns: { channel: ['Search', 'Direct', 'Referral', 'Email'], visits: [411, 228, 134, 81] },
};

function flow(
  id: string,
  request: string,
  labels: string[],
  columns: { source: number[]; target: number[]; value: number[] },
): EvalTask {
  return mapped(
    id,
    'flow',
    `${request} Node IDs in order are ${labels.join(', ')}.`,
    { name: id, columns },
    {
      'link.source': 'source',
      'link.target': 'target',
      'link.value': 'value',
    },
    { type: 'sankey', node: { label: labels }, link: columns },
  );
}

function table(
  id: string,
  request: string,
  headers: string[],
  columns: Record<string, Column>,
): EvalTask {
  const names = Object.keys(columns);
  const mapping = Object.fromEntries(names.map((name, i) => [`cells.values.${i}`, name]));
  return mapped(id, 'table', request, { name: id, columns }, mapping, {
    type: 'table',
    header: { values: headers },
    cells: { values: Object.values(columns) },
  });
}

export const SPECIALTY_TASKS: readonly EvalTask[] = [
  mapped(
    'polar-wind-direction-counts',
    'polar',
    'Make a wind rose with one radial bar per compass direction, sized by its reading count.',
    wind,
    { theta: 'direction', r: 'readings' },
    { type: 'barpolar', theta: wind.columns.direction, r: wind.columns.readings },
  ),
  mapped(
    'polar-antenna-gain',
    'polar',
    'Show gain around the antenna as connected points at these bearings in degrees.',
    antenna,
    { theta: 'degrees', r: 'gain_db' },
    {
      type: 'scatterpolar',
      mode: 'lines+markers',
      theta: antenna.columns.degrees,
      r: antenna.columns.gain_db,
    },
  ),
  mapped(
    'polar-product-scores',
    'polar',
    'Draw a radar chart of the product scores with each criterion on its own spoke.',
    reviews,
    { theta: 'criterion', r: 'rating' },
    {
      type: 'scatterpolar',
      fill: 'toself',
      theta: reviews.columns.criterion,
      r: reviews.columns.rating,
    },
  ),
  mapped(
    'parallel-load-test-metrics',
    'multivariate',
    'Use parallel coordinates to compare concurrency, throughput and p95 latency for each load test.',
    performance,
    {
      'dimensions.0.values': 'concurrency',
      'dimensions.1.values': 'requests',
      'dimensions.2.values': 'p95_ms',
    },
    {
      type: 'parcoords',
      dimensions: [
        { label: 'Concurrent requests', values: performance.columns.concurrency },
        { label: 'Requests per second', values: performance.columns.requests },
        { label: 'p95 latency (ms)', values: performance.columns.p95_ms },
      ],
    },
  ),
  mapped(
    'parallel-categories-renewal',
    'multivariate',
    'Show the paths from signup channel through plan to renewal outcome. Weight each path by its number of accounts.',
    journeys,
    {
      'dimensions.0.values': 'entry',
      'dimensions.1.values': 'plan',
      'dimensions.2.values': 'renewal',
      counts: 'accounts',
    },
    {
      type: 'parcats',
      counts: journeys.columns.accounts,
      dimensions: [
        { label: 'Signup channel', values: journeys.columns.entry },
        { label: 'Plan', values: journeys.columns.plan },
        { label: 'Renewal', values: journeys.columns.renewal },
      ],
    },
  ),
  mapped(
    'scatter-matrix-material-tests',
    'multivariate',
    'Build a scatterplot matrix in the order stiffness, density, then strength so I can spot relationships between all three.',
    materials,
    {
      'dimensions.0.values': 'stiffness',
      'dimensions.1.values': 'density',
      'dimensions.2.values': 'strength',
    },
    {
      type: 'splom',
      dimensions: [
        { label: 'Stiffness', values: materials.columns.stiffness },
        { label: 'Density', values: materials.columns.density },
        { label: 'Strength', values: materials.columns.strength },
      ],
    },
  ),
  flow(
    'flow-depot-shipments',
    'Use a Sankey diagram to show shipment counts.',
    ['East dock', 'West dock', 'Main depot', 'Local delivery', 'North carrier', 'South carrier'],
    { source: [0, 0, 1, 1, 2, 2], target: [2, 3, 2, 3, 4, 5], value: [18, 7, 13, 4, 19, 12] },
  ),
  flow(
    'flow-repair-orders',
    'Visualize the number of tickets moving between repair stages in a Sankey diagram.',
    ['Web', 'Phone', 'Inspection', 'Returned', 'Fixed', 'Replaced'],
    { source: [0, 0, 1, 2, 2], target: [2, 3, 2, 4, 5], value: [80, 14, 22, 69, 33] },
  ),
  flow(
    'flow-budget-allocations',
    'Draw a Sankey showing allocations from revenue through budgets to spending.',
    ['Revenue', 'Programs', 'Operations', 'Reserve', 'Training', 'Outreach', 'Hosting'],
    { source: [0, 0, 0, 1, 1, 2], target: [1, 2, 3, 4, 5, 6], value: [55, 35, 10, 32, 23, 35] },
  ),
  table(
    'table-stock-reorder',
    'Put inventory in a table with Item, On hand and Reorder level columns in that order.',
    ['Item', 'On hand', 'Reorder level'],
    {
      item: ['Hex bolts', 'Gaskets', 'Brackets', 'Springs'],
      on_hand: [180, 31, 13, 96],
      reorder: [30, 40, 18, 25],
    },
  ),
  table(
    'table-conference-schedule',
    'Make a conference agenda table with the start time, session title and room for each event.',
    ['Start time', 'Session title', 'Room'],
    {
      start: ['09:00', '10:30', '13:00'],
      session: ['Opening', 'Workshop', 'Review'],
      room: ['Birch', 'Maple', 'Birch'],
    },
  ),
  table(
    'table-network-speeds',
    'Create a comparison table with the connection name followed by download and upload speeds in Mbps.',
    ['Connection', 'Download (Mbps)', 'Upload (Mbps)'],
    { network: ['Fibre', 'Cable', 'Mobile'], down_mbps: [972, 282, 82], up_mbps: [925, 31, 9] },
  ),
  {
    id: 'view3d-freight-bars',
    family: '3d',
    request:
      'Show freight tonnage by week as a Cartesian bar chart with 24 px of depth and a 30° tilted plot.',
    dataset: ramp,
    expect: {
      types: ['bar'],
      columns: { x: 'week', y: 'tonnes' },
      properties: { 'data.0.depth': 24, 'layout.view3d.enabled': true, 'layout.view3d.tilt': 30 },
    },
    reference: {
      data: [{ type: 'bar', depth: 24, x: ramp.columns.week, y: ramp.columns.tonnes }],
      layout: { view3d: { enabled: true, tilt: 30 } },
    },
  },
  {
    id: 'view3d-calibration-plane',
    family: '3d',
    request:
      'Plot voltage against temperature with scatter markers on a plane tilted 35° with a rotation of −15°.',
    dataset: calibration,
    expect: {
      types: ['scatter'],
      columns: { x: 'degrees_c', y: 'volts' },
      properties: {
        'layout.view3d.enabled': true,
        'layout.view3d.tilt': 35,
        'layout.view3d.rotation': -15,
      },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: calibration.columns.degrees_c,
          y: calibration.columns.volts,
        },
      ],
      layout: { view3d: { enabled: true, tilt: 35, rotation: -15 } },
    },
  },
  {
    id: 'view3d-traffic-pie-frames',
    family: '3d',
    request:
      'Make a traffic-share pie 32 px deep. Define a front frame named front with zero tilt, then a frame named tilted at 55°.',
    dataset: channels,
    expect: {
      types: ['pie'],
      columns: { labels: 'channel', values: 'visits' },
      properties: {
        'data.0.depth': 32,
        'frames.0.name': 'front',
        'frames.0.data.0.tilt': 0,
        'frames.1.name': 'tilted',
        'frames.1.data.0.tilt': 55,
      },
    },
    reference: {
      data: [
        {
          type: 'pie',
          depth: 32,
          labels: channels.columns.channel,
          values: channels.columns.visits,
        },
      ],
      frames: [
        { name: 'front', data: [{ tilt: 0 }] },
        { name: 'tilted', data: [{ tilt: 55 }] },
      ],
    },
  },
];
