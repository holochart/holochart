import type { Dataset, EvalTask } from './tasks.ts';
import { traceFixture } from './trace-fixture.ts';

const floorPlan: Dataset = {
  name: 'floor-plan',
  columns: {
    room: ['Reception', 'Workshop', 'Store', 'Loading bay'],
    east: [0, 3, 3, 6],
    north: [0, 1, -2, -2],
    doorFrom: [0, 0, 1, 2],
    doorTo: [1, 2, 2, 3],
  },
};

const buildPlan: Dataset = {
  name: 'build-plan',
  columns: {
    step: ['Fetch sources', 'Compile', 'Run tests', 'Build docs', 'Archive'],
    before: [0, 1, 1, 2],
    after: [1, 2, 3, 4],
  },
};

const sensors: Dataset = {
  name: 'sensor-rack',
  columns: {
    sensor: ['Intake', 'Exhaust', 'Power', 'Backup'],
    rack: [0, 2, 1, 1],
    depth: [0, 0, 2, 2],
    height: [2, 2, 1, 3],
    circuit: ['Cooling', 'Cooling', 'Power', 'Power'],
    wireFrom: [0, 1, 2],
    wireTo: [2, 2, 3],
  },
};

const shipments: Dataset = {
  name: 'depot-transfers',
  columns: {
    depot: ['North', 'East', 'South'],
    northOut: [0, 13, 4],
    eastOut: [2, 0, 10],
    southOut: [8, 3, 0],
  },
};

const releaseReview: Dataset = {
  name: 'release-review',
  columns: {
    id: ['review', 'publish', 'hold', 'notes'],
    parent: ['', 'review', 'review', 'publish'],
    label: ['Review', 'Publish', 'Hold', 'Notes'],
    status: ['finished', 'in progress', 'not taken', 'queued'],
    text: [
      'Inspect the build',
      'Publish stable artifacts',
      'Hold the release',
      'Write release notes',
    ],
    outcome: ['', 'approved', 'needs changes', 'publication complete'],
  },
};

const latency: Dataset = {
  name: 'request-latency',
  columns: {
    region: ['East', 'East', 'East', 'East', 'East', 'West', 'West', 'West', 'West', 'West'],
    ms: [9, 10, 10, 11, 12, 13, 14, 14, 16, 17],
  },
};

const temperature: Dataset = {
  name: 'freezer-temperature',
  columns: {
    hour: [0, 1, 2, 3, 4],
    room: ['Freezer A', 'Freezer B'],
    freezerA: [-2, 1, 3, 0, -1],
    freezerB: [2, -1, -4, 1, 2],
  },
};

export const OPTIONAL_TRACE_TASKS: readonly EvalTask[] = [
  traceFixture({
    id: 'graph-floor-plan-doors',
    family: 'graph',
    request:
      'Draw the rooms and doors as a network with the preset arrangement. Place each room at its east and north coordinates, label it with the room name, and use doorFrom and doorTo as zero-based node indices.',
    dataset: floorPlan,
    type: 'graph',
    columns: {
      'node.label': 'room',
      'node.x': 'east',
      'node.y': 'north',
      'link.source': 'doorFrom',
      'link.target': 'doorTo',
    },
    trace: { arrangement: 'preset' },
  }),
  traceFixture({
    id: 'graph-build-tree-worker',
    family: 'graph',
    request:
      'Draw a tidy tree and label each node with its build step. The zero-based before and after indices name the parent and child. Use the layout worker.',
    dataset: buildPlan,
    type: 'graph',
    columns: { 'node.label': 'step', 'link.source': 'before', 'link.target': 'after' },
    trace: { arrangement: 'tree', worker: true },
  }),
  traceFixture({
    id: 'graph3d-sensor-rack',
    family: 'graph',
    request:
      'Draw the sensor wiring as a 3D graph with the preset arrangement at the recorded rack, depth and height coordinates. Label each sensor, group sensors by circuit, and connect the zero-based wireFrom and wireTo indices.',
    dataset: sensors,
    type: 'graph3d',
    columns: {
      'node.label': 'sensor',
      'node.x': 'rack',
      'node.y': 'depth',
      'node.z': 'height',
      'node.group': 'circuit',
      'link.source': 'wireFrom',
      'link.target': 'wireTo',
    },
    trace: { arrangement: 'preset' },
  }),
  traceFixture({
    id: 'chord-directed-depot-transfers',
    family: 'graph',
    request:
      'Show a directed chord diagram of shipments between the three depots. Use northOut, eastOut and southOut as the matrix rows in depot order, with destination columns in the same order. Give each ribbon a 6 px arrowhead.',
    dataset: shipments,
    type: 'chord',
    columns: {
      labels: 'depot',
      'matrix.0': 'northOut',
      'matrix.1': 'eastOut',
      'matrix.2': 'southOut',
    },
    trace: { directed: true, link: { arrowlen: 6 } },
  }),
  traceFixture({
    id: 'decisiontree-release-review',
    family: 'graph',
    request:
      'Draw the release review decision tree. Use id and parent to connect the steps, show each label, status and text in its card, and put the outcome on the connecting edge. Give the cards a width of 180 pixels.',
    dataset: releaseReview,
    type: 'decisiontree',
    columns: {
      ids: 'id',
      labels: 'label',
      parents: 'parent',
      status: 'status',
      text: 'text',
      edgeLabel: 'outcome',
    },
    trace: { card: { width: 180 } },
  }),
  traceFixture({
    id: 'ridgeline-region-latency',
    family: 'box',
    request:
      'Compare the latency distributions by region as ridgelines. Use a bandwidth of 1 ms, and stop each density curve at its lowest and highest observed value.',
    dataset: latency,
    type: 'ridgeline',
    columns: { x: 'ms', y: 'region' },
    trace: { bandwidth: 1, spanmode: 'hard' },
  }),
  traceFixture({
    id: 'horizon-freezer-deviations',
    family: 'line',
    request:
      'Draw one horizon row per freezer with hour on the x axis. The freezerA and freezerB columns give deviations from the target. Use four bands, with negative deviations hanging from the top of their row.',
    dataset: temperature,
    type: 'horizon',
    columns: { x: 'hour', y: 'room', 'z.0': 'freezerA', 'z.1': 'freezerB' },
    trace: { bands: 4, mode: 'offset' },
  }),
  traceFixture({
    id: 'beeswarm-region-latency',
    family: 'scatter',
    request:
      'Show each latency measurement as a dot in its region’s beeswarm row. Stack dots only above their row and leave 2 pixels between adjacent dots.',
    dataset: latency,
    type: 'beeswarm',
    columns: { x: 'ms', y: 'region' },
    trace: { side: 'positive', gap: 2 },
  }),
];
