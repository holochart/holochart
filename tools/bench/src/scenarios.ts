import type { Drive, PanSweep, ZoomSweep } from './types.ts';

/** A plan performance target checked against one measurement of a scenario. */
export interface Target {
  /** Plan story, e.g. `E11.1`. */
  story: string;
  /** What the plan asks for, as written in the report. */
  goal: string;
  metric: 'firstDraw' | 'panFps' | 'zoomFps';
  /** Upper bound in ms (`firstDraw`) or lower bound in fps (`panFps`, `zoomFps`). */
  value: number;
  /** First-draw target is additional wall time above this matching tiny-trace scenario. */
  baseline?: string;
}

export interface Scenario {
  /** Example id (path under `examples/` without `.ts`). */
  example: string;
  label: string;
  drive: Drive;
  pan?: PanSweep;
  zoom?: ZoomSweep;
  /** `window` global where the example records `firstDrawMs` / `generateMs`. */
  perfGlobal?: string;
  targets: readonly Target[];
}

const DAY = 86_400_000;
const DECADE = 3653 * DAY;

/**
 * The real-GPU performance targets of the plan (§11.7): E12.1, E11.1, E12.3, E13.3, plus the M0
 * marker baseline (E2.4). The sweeps mirror the examples' own Pan / Zoom buttons, but move with
 * elapsed time so a slow frame does not slow the sweep.
 *
 * An fps target is met at 95 % of its value: headless Chromium paces animation frames at 60 Hz,
 * so a chart that keeps up measures 59–60 fps, never more.
 */
export const SCENARIOS: readonly Scenario[] = [
  ...(['empty', 'heatmap', 'surface'] as const).map((kind): Scenario => ({
    example: `_dev/startup-${kind}`,
    label: `First-draw startup baseline: ${kind === 'empty' ? 'empty chart' : `2 × 2 ${kind}`}`,
    drive: { kind: 'none' },
    perfGlobal: '__startupPerf',
    targets: [],
  })),
  {
    example: '_dev/timeseries-2m6',
    label: 'Time series, 2.6M points (line, date axis)',
    drive: { kind: 'ranges' },
    // A one-month window through the decade; the decade down to one day and back.
    pan: { axes: ['x'], window: (30 * DAY) / DECADE },
    zoom: { axes: ['x'], min: DAY / DECADE },
    targets: [{ story: 'E12.1', goal: 'pan at 60 fps', metric: 'panFps', value: 60 }],
  },
  {
    example: 'heatmap/large',
    label: 'Heatmap, 4096 × 4096',
    drive: { kind: 'ranges' },
    // A 512-cell square window across the grid; the grid down to 16 cells and back.
    pan: { axes: ['x', 'y'], window: 512 / 4096 },
    zoom: { axes: ['x', 'y'], min: 16 / 4096 },
    perfGlobal: '__heatmapPerf',
    targets: [
      {
        story: 'E11.1',
        goal: '4096² grid adds < 100 ms above 2×2 heatmap startup (C2, 2026-10-12)',
        metric: 'firstDraw',
        value: 100,
        baseline: '_dev/startup-heatmap',
      },
      { story: 'E11.1', goal: 'pan at 60 fps', metric: 'panFps', value: 60 },
      { story: 'E11.1', goal: 'zoom at 60 fps', metric: 'zoomFps', value: 60 },
    ],
  },
  {
    example: 'candlestick/large',
    label: 'Candlestick, 100k candles (range breaks)',
    drive: { kind: 'ranges' },
    // A twentieth of the data across it; everything down to 1/500 and back.
    pan: { axes: ['x'], window: 1 / 20 },
    zoom: { axes: ['x'], min: 1 / 500 },
    perfGlobal: '__candlePerf',
    targets: [
      { story: 'E12.3', goal: 'pan at 60 fps (instanced)', metric: 'panFps', value: 60 },
      { story: 'E12.3', goal: 'zoom at 60 fps (instanced)', metric: 'zoomFps', value: 60 },
    ],
  },
  {
    example: 'treemap/large',
    label: 'Treemap, 100k nodes',
    drive: { kind: 'none' },
    perfGlobal: '__treemapPerf',
    targets: [{ story: 'E13.3', goal: 'renders < 500 ms', metric: 'firstDraw', value: 500 }],
  },
  {
    example: '_dev/markers-1m',
    label: '1M markers (render package)',
    drive: { kind: 'button', label: 'Pan' },
    targets: [{ story: 'E2.4', goal: 'pan ≥ 50 fps', metric: 'panFps', value: 50 }],
  },
  // E14.2 (M6 wave 0, render level): 1M 3D points orbiting; the camera moves every frame.
  ...(['sprites', 'spheres', 'lines'] as const).map((mode): Scenario => ({
    example: '_dev/scatter3d-1m',
    label: `1M 3D points, ${mode} (orbit)`,
    drive: { kind: 'button', label: `Orbit ${mode}` },
    targets: [
      {
        story: 'E14.2',
        goal: '1M points interactive orbit (≥ 30 fps)',
        metric: 'panFps',
        value: 30,
      },
    ],
  })),
  // E14.2 (M6 wave 1): the same through a chart: the `scatter3d` trace, its scene's axes redrawn
  // on every camera change and hover picking attached.
  ...(['sprites', 'spheres'] as const).map((mode): Scenario => ({
    example: 'scatter3d/perf-1m',
    label: `scatter3d chart, 1M points, ${mode} (orbit)`,
    drive: { kind: 'button', label: `Orbit ${mode}` },
    perfGlobal: '__scatter3dPerf',
    targets: [
      {
        story: 'E14.2',
        goal: '1M points interactive orbit (≥ 30 fps)',
        metric: 'panFps',
        value: 30,
      },
    ],
  })),
  // G7 (large graphs): a force layout of 10,000 nodes and 50,000 links computed in the layout
  // worker and drawn while it settles (the first draw ends when the layout has arrived and the
  // picture has glided to it), then panned and zoomed at its level of detail.
  {
    example: 'graph/large-10k',
    label: 'Graph, 10k nodes and 50k links (force layout in the worker)',
    drive: { kind: 'ranges' },
    // A quarter of the graph across it; the whole graph down to a fortieth and back, through
    // every threshold of the level of detail.
    pan: { axes: ['x', 'y'], window: 1 / 4 },
    zoom: { axes: ['x', 'y'], min: 1 / 40 },
    perfGlobal: '__graphPerf',
    targets: [
      { story: 'G7', goal: 'laid out in under 2 s', metric: 'firstDraw', value: 2000 },
      { story: 'G7', goal: 'pan at 60 fps', metric: 'panFps', value: 60 },
    ],
  },
  // G7: 100,000 nodes and 150,000 links at given positions.
  {
    example: '_dev/graph-100k',
    label: 'Graph, 100k nodes and 150k links (given positions)',
    drive: { kind: 'ranges' },
    pan: { axes: ['x', 'y'], window: 1 / 4 },
    zoom: { axes: ['x', 'y'], min: 1 / 100 },
    perfGlobal: '__graphPerf',
    targets: [
      { story: 'G7', goal: '100k nodes drawn at 60 fps (pan)', metric: 'panFps', value: 60 },
      { story: 'G7', goal: '100k nodes drawn at 60 fps (zoom)', metric: 'zoomFps', value: 60 },
    ],
  },
  // E14.3 (M6 wave 1): a 1024² surface built on the GPU from a height texture, orbiting.
  {
    example: 'surface/perf-1024',
    label: 'Surface, 1024 × 1024 (orbit)',
    drive: { kind: 'button', label: 'Orbit' },
    perfGlobal: '__surfacePerf',
    targets: [
      {
        story: 'E14.3',
        goal: '1024² grid adds < 50 ms above 2×2 surface startup (C2, 2026-10-12)',
        metric: 'firstDraw',
        value: 50,
        baseline: '_dev/startup-surface',
      },
      { story: 'E14.3', goal: 'orbit at 60 fps', metric: 'panFps', value: 60 },
    ],
  },
  // E14.7 (M6 wave 2): a 256³ volume ray-marched from a 3D texture, orbiting.
  {
    example: 'volume/perf-256',
    label: 'Volume, 256³ ray-marched (orbit)',
    drive: { kind: 'button', label: 'Orbit' },
    perfGlobal: '__volumePerf',
    targets: [
      {
        story: 'E14.7',
        goal: '256³ ray-marched volume interactive (≥ 30 fps)',
        metric: 'panFps',
        value: 30,
      },
    ],
  },
];

/** Share of an fps target that counts as met (see {@link SCENARIOS}). */
export const FPS_TOLERANCE = 0.95;
