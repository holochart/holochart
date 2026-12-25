import type { EvalTask } from './tasks.ts';
import { traceFixture } from './trace-fixture.ts';

const waits = {
  name: 'clinic_waits',
  columns: { minute: [3, 3, 4, 6, 8, 8, 9, 11, 12, 14, 16, 21] },
};
const calls = {
  name: 'call_samples',
  columns: {
    shift: ['AM', 'AM', 'AM', 'AM', 'AM', 'PM', 'PM', 'PM', 'PM', 'PM', 'PM', 'PM'],
    duration: [3, 4, 4, 6, 25, 5, 6, 6, 8, 8, 9, 32],
  },
};
const quartiles = {
  name: 'shift_quartiles',
  columns: {
    shift: ['AM', 'PM', 'Night'],
    lower_fence: [1, 3, 2],
    q1: [3, 6, 4],
    median: [5, 8, 6],
    q3: [7, 11, 8],
    upper_fence: [9, 14, 10],
  },
};
const sensorGrid = {
  name: 'air_quality_grid',
  columns: {
    east_m: [0, 5, 10],
    north_m: [0, 10, 20],
    south: [0.15, 0.25, 0.38],
    middle: [0.32, 0.54, 0.57],
    north: [0.42, 0.71, 0.92],
  },
};
const gridColumns = { x: 'east_m', y: 'north_m', 'z.0': 'south', 'z.1': 'middle', 'z.2': 'north' };
const positions = {
  name: 'pickup_positions',
  columns: {
    east: [0.1, 0.3, 0.5, 0.6, 1.1, 1.2, 1.5, 1.9, 2.1, 2.2, 2.9, 3.1, 3.5],
    north: [1.8, 1.9, 2.1, 2.2, 2.1, 2.8, 1.5, 2.6, 2.0, 2.2, 2.8, 3.8, 3.3],
  },
};

export const STATISTICAL_TASKS: readonly EvalTask[] = [
  traceFixture({
    id: 'histogram-clinic-waits-percent',
    family: 'histogram',
    request:
      'Plot clinic wait times in five-minute bins from 0 to 25. Express each bin as a percent of visits.',
    dataset: waits,
    type: 'histogram',
    columns: { x: 'minute' },
    trace: { histnorm: 'percent', xbins: { start: 0, end: 25, size: 5 } },
  }),
  traceFixture({
    id: 'histogram-clinic-waits-density',
    family: 'histogram',
    request: 'Plot the probability density of clinic waits, using a bin width of two minutes.',
    dataset: waits,
    type: 'histogram',
    columns: { x: 'minute' },
    trace: { histnorm: 'probability density', xbins: { size: 2 } },
  }),
  traceFixture({
    id: 'histogram-clinic-longer-waits',
    family: 'histogram',
    request:
      'For each three-minute bin, show how many waits were in longer bins. Exclude the current bin from the cumulative total.',
    dataset: waits,
    type: 'histogram',
    columns: { x: 'minute' },
    trace: {
      cumulative: { enabled: true, direction: 'decreasing', currentbin: 'exclude' },
      xbins: { size: 3 },
    },
  }),
  traceFixture({
    id: 'histogram-shift-maximum-duration',
    family: 'histogram',
    request: 'Build a histogram with one bin per shift, showing the longest call for that shift.',
    dataset: calls,
    type: 'histogram',
    columns: { x: 'shift', y: 'duration' },
    trace: { histfunc: 'max' },
  }),
  traceFixture({
    id: 'histogram-shift-horizontal-average',
    family: 'histogram',
    request:
      'Show average call duration by shift in a horizontal histogram. Put shift on the vertical axis.',
    dataset: calls,
    type: 'histogram',
    columns: { x: 'duration', y: 'shift' },
    trace: { orientation: 'h', histfunc: 'avg' },
  }),
  traceFixture({
    id: 'histogram-clinic-auto-bin-limit',
    family: 'histogram',
    request:
      'Plot a histogram of clinic waits. Let the library pick automatic bins with an upper limit of six bins.',
    dataset: waits,
    type: 'histogram',
    columns: { x: 'minute' },
    trace: { nbinsx: 6 },
  }),
  traceFixture({
    id: 'histogram2d-pickup-probability-density',
    family: 'heatmap',
    request:
      'Make a two-dimensional histogram of pickup positions, normalized as probability density. Bin east in one-unit steps and north in half-unit steps.',
    dataset: positions,
    type: 'histogram2d',
    columns: { x: 'east', y: 'north' },
    trace: { histnorm: 'probability density', xbins: { size: 1 }, ybins: { size: 0.5 } },
  }),
  traceFixture({
    id: 'histogram2dcontour-pickup-hotspots',
    family: 'heatmap',
    request:
      'Make a density contour map of pickups. Shade the region where a one-unit bin contains at least ten percent of the pickups.',
    dataset: positions,
    type: 'histogram2dcontour',
    columns: { x: 'east', y: 'north' },
    trace: {
      histnorm: 'percent',
      xbins: { size: 1 },
      ybins: { size: 1 },
      contours: { type: 'constraint', operation: '<', value: 10 },
    },
  }),
  traceFixture({
    id: 'box-shift-horizontal',
    family: 'box',
    request:
      'Make horizontal box plots of call duration by shift, with the shifts down the vertical axis.',
    dataset: calls,
    type: 'box',
    columns: { x: 'duration', y: 'shift' },
    trace: { orientation: 'h' },
  }),
  traceFixture({
    id: 'box-shift-inclusive-quartiles',
    family: 'box',
    request:
      'Compare call durations by shift using notched box plots. Include the median in both halves when computing quartiles of odd-sized groups.',
    dataset: calls,
    type: 'box',
    columns: { x: 'shift', y: 'duration' },
    trace: { quartilemethod: 'inclusive', notched: true },
  }),
  traceFixture({
    id: 'box-shift-suspected-outliers',
    family: 'box',
    request:
      'Make box plots for call durations by shift and use the suspected-outliers option to show and distinguish extreme calls.',
    dataset: calls,
    type: 'box',
    columns: { x: 'shift', y: 'duration' },
    trace: { boxpoints: 'suspectedoutliers' },
  }),
  traceFixture({
    id: 'box-shift-provided-quartiles',
    family: 'box',
    request:
      'Draw one box per shift from the provided quartiles, medians and whisker endpoints. Use the statistics as provided.',
    dataset: quartiles,
    type: 'box',
    columns: {
      x: 'shift',
      q1: 'q1',
      median: 'median',
      q3: 'q3',
      lowerfence: 'lower_fence',
      upperfence: 'upper_fence',
    },
    insight: { highest: 'PM' },
  }),
  traceFixture({
    id: 'box-shift-mean-standard-deviation',
    family: 'box',
    request:
      'Make call-duration box plots by shift and show each shift’s mean and standard deviation.',
    dataset: calls,
    type: 'box',
    columns: { x: 'shift', y: 'duration' },
    trace: { boxmean: 'sd' },
  }),
  traceFixture({
    id: 'box-shift-all-samples',
    family: 'box',
    request:
      'Show call durations as box plots by shift. Overlay all calls as points with jitter set to 0.3.',
    dataset: calls,
    type: 'box',
    columns: { x: 'shift', y: 'duration' },
    trace: { boxpoints: 'all', jitter: 0.3 },
  }),
  traceFixture({
    id: 'violin-shift-positive-side',
    family: 'box',
    request:
      'Show call times by shift using only the right half of each violin. End each density at the extreme samples and show the inner box.',
    dataset: calls,
    type: 'violin',
    columns: { x: 'shift', y: 'duration' },
    trace: { side: 'positive', spanmode: 'hard', box: { visible: true } },
  }),
  traceFixture({
    id: 'violin-shift-manual-horizontal-span',
    family: 'box',
    request:
      'Place shift on the vertical axis of horizontal violins, calculating the visible density over a fixed span from 0 to 35 minutes.',
    dataset: calls,
    type: 'violin',
    columns: { x: 'duration', y: 'shift' },
    trace: { orientation: 'h', spanmode: 'manual', span: [0, 35] },
  }),
  traceFixture({
    id: 'violin-shift-mean-line',
    family: 'box',
    request:
      'Make a violin for each call-center shift with a visible mean line and a density bandwidth of 0.7 minutes.',
    dataset: calls,
    type: 'violin',
    columns: { x: 'shift', y: 'duration' },
    trace: { bandwidth: 0.7, meanline: { visible: true } },
  }),
  traceFixture({
    id: 'violin-shift-count-scaled-width',
    family: 'box',
    request:
      'Compare call-duration distributions as violins by shift. Scale the violin widths by the number of calls, within one scale group named “shift”.',
    dataset: calls,
    type: 'violin',
    columns: { x: 'shift', y: 'duration' },
    trace: { scalemode: 'count', scalegroup: 'shift' },
  }),
  traceFixture({
    id: 'heatmap-air-quality-transposed',
    family: 'heatmap',
    request:
      'Plot the air quality grid as a transposed heatmap, with input z rows south, middle, then north. Fix the color scale to 0 through 1.',
    dataset: sensorGrid,
    type: 'heatmap',
    columns: gridColumns,
    trace: { transpose: true, zmin: 0, zmax: 1 },
  }),
  traceFixture({
    id: 'heatmap-air-quality-spacing',
    family: 'heatmap',
    request:
      'Plot a heatmap of air quality at east and north positions. Keep input rows south to north and leave a two-pixel horizontal and four-pixel vertical gap between cells.',
    dataset: sensorGrid,
    type: 'heatmap',
    columns: gridColumns,
    trace: { xgap: 2, ygap: 4 },
  }),
  traceFixture({
    id: 'heatmap-air-quality-cell-labels',
    family: 'heatmap',
    request:
      'Plot air quality on an east-by-north heatmap, with rows from south to north. Use “%{z:.1f}” as the cell text and hide the color bar.',
    dataset: sensorGrid,
    type: 'heatmap',
    columns: gridColumns,
    trace: { texttemplate: '%{z:.1f}', showscale: false },
  }),
  traceFixture({
    id: 'contour-air-quality-intervals',
    family: 'heatmap',
    request:
      'Use labeled lines to show air-quality contours from 0.2 to 0.8 at intervals of 0.2. Map the grid rows from south to north.',
    dataset: sensorGrid,
    type: 'contour',
    columns: gridColumns,
    trace: {
      autocontour: false,
      contours: { start: 0.2, end: 0.8, size: 0.2, coloring: 'lines', showlabels: true },
    },
  }),
  traceFixture({
    id: 'contour-air-quality-horizontal-scale',
    family: 'heatmap',
    request:
      'Use the air-quality grid for a contour chart with smooth heatmap coloring and a horizontal color bar titled “Index”. Use rows south to north.',
    dataset: sensorGrid,
    type: 'contour',
    columns: gridColumns,
    trace: {
      contours: { coloring: 'heatmap' },
      colorbar: { orientation: 'h', title: { text: 'Index' } },
    },
  }),
  traceFixture({
    id: 'contour-air-quality-below-threshold',
    family: 'heatmap',
    request:
      'Draw a contour constraint that keeps locations with air quality index at or below 0.4 clear and shades the rest. Use east and north as the coordinates and grid rows south to north.',
    dataset: sensorGrid,
    type: 'contour',
    columns: gridColumns,
    trace: { contours: { type: 'constraint', operation: '<=', value: 0.4 } },
  }),
];
