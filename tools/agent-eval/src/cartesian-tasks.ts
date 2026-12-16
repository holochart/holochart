import type { EvalTask } from './tasks.ts';
import { traceFixture as cartesianTask } from './trace-fixture.ts';

const sensor = {
  name: 'valve_opening',
  columns: { minute: [0, 2, 4, 5, 7, 10], percent: [0, 20, 30, 20, 45, 60] },
};
const air = {
  name: 'air_test',
  columns: {
    distance: [1, 2, 4, 6, 8],
    concentration: [18, 15, 11, 7, 5],
    uncertainty: [1.4, 1, 0.8, 0.6, 0.5],
    upper: [0.4, 0.5, 0.6, 0.7, 0.8],
    lower: [0.2, 0.3, 0.4, 0.5, 0.7],
  },
};
const capacity = {
  name: 'capacity_planning',
  columns: {
    date: ['2026-01-01', '2026-01-15', '2026-02-01', '2026-02-15', '2026-03-01', '2026-03-15'],
    capacity: [200, 230, 250, 244, 280, 310],
  },
};
const quality = {
  name: 'call_quality',
  columns: { week: [1, 2, 3, 4, 5, 6], success_fraction: [0.91, 0.93, 0.86, 0.94, 0.95, 0.96] },
};
const queues = {
  name: 'queue_depth',
  columns: { queue: ['High', 'Normal', 'Low'], jobs: [35, 87, 19] },
};
const devices = {
  name: 'device_throughput',
  columns: { iteration: [1, 2, 3, 4, 5], calls: [1, 10, 20, 75, 500] },
};

export const CARTESIAN_TASKS: readonly EvalTask[] = [
  cartesianTask({
    id: 'line-valve-hold-steps',
    family: 'line',
    request:
      'Draw valve opening against time as a step line. Hold each reading horizontally until the next time, then jump vertically.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines', line: { shape: 'hv' } },
  }),
  cartesianTask({
    id: 'line-valve-spline',
    family: 'line',
    request: 'Draw a smooth spline through the valve samples, with smoothing set to 0.8.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines', line: { shape: 'spline', smoothing: 0.8 } },
  }),
  cartesianTask({
    id: 'line-valve-dashes',
    family: 'line',
    request: 'Draw valve opening as a standard dashed line that is four pixels wide.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines', line: { dash: 'dash', width: 4 } },
  }),
  cartesianTask({
    id: 'area-valve-solid-color',
    family: 'line',
    request: 'Fill between the valve opening line and y = 0 with solid #365e88.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines', fill: 'tozeroy', fillcolor: '#365e88' },
  }),
  cartesianTask({
    id: 'area-valve-horizontal-gradient',
    family: 'line',
    request:
      'Fill the valve opening area down to zero with a horizontal gradient from #002244 on the left to #11cc88 on the right.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: {
      fill: 'tozeroy',
      fillgradient: {
        type: 'horizontal',
        colorscale: [
          [0, '#002244'],
          [1, '#11cc88'],
        ],
      },
    },
  }),
  cartesianTask({
    id: 'area-valve-hatching',
    family: 'line',
    request:
      'Fill the area under the valve opening line down to zero using the forward-slash hatch pattern.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { fill: 'tozeroy', fillpattern: { shape: '/' } },
  }),
  cartesianTask({
    id: 'scatter-air-symmetric-error',
    family: 'scatter',
    request:
      'Plot concentration against distance, with symmetric vertical error bars from the uncertainty column.',
    dataset: air,
    type: 'scatter',
    columns: { x: 'distance', y: 'concentration', 'error_y.array': 'uncertainty' },
    trace: { mode: 'markers', error_y: { type: 'data', symmetric: true } },
  }),
  cartesianTask({
    id: 'scatter-air-asymmetric-error',
    family: 'scatter',
    request:
      'Show each concentration measurement as a point. Add asymmetric horizontal error bars using the upper and lower distance error columns.',
    dataset: air,
    type: 'scatter',
    columns: {
      x: 'distance',
      y: 'concentration',
      'error_x.array': 'upper',
      'error_x.arrayminus': 'lower',
    },
    trace: { mode: 'markers', error_x: { type: 'data', symmetric: false } },
  }),
  cartesianTask({
    id: 'line-device-log-throughput',
    family: 'line',
    request: 'Plot calls per iteration as a line, with calls on a logarithmic y axis.',
    dataset: devices,
    type: 'scatter',
    columns: { x: 'iteration', y: 'calls' },
    trace: { mode: 'lines' },
    layout: { yaxis: { type: 'log' } },
  }),
  cartesianTask({
    id: 'bar-queue-explicit-order',
    family: 'bar',
    request:
      'Plot horizontal job totals for each queue. Set the y-axis categories from bottom to top: Low, Normal, High.',
    dataset: queues,
    type: 'bar',
    columns: { x: 'jobs', y: 'queue' },
    trace: { orientation: 'h' },
    layout: { yaxis: { categoryorder: 'array', categoryarray: ['Low', 'Normal', 'High'] } },
  }),
  cartesianTask({
    id: 'line-capacity-range-slider',
    family: 'line',
    request: 'Chart the capacity plan over time and show a range slider below the date axis.',
    dataset: capacity,
    type: 'scatter',
    columns: { x: 'date', y: 'capacity' },
    trace: { mode: 'lines' },
    layout: { xaxis: { type: 'date', rangeslider: { visible: true } } },
  }),
  cartesianTask({
    id: 'line-capacity-range-shortcuts',
    family: 'line',
    request:
      'Chart capacity on a date axis with two range buttons in order: “1m” to go back one month and “All” for the full range.',
    dataset: capacity,
    type: 'scatter',
    columns: { x: 'date', y: 'capacity' },
    trace: { mode: 'lines' },
    layout: {
      xaxis: {
        type: 'date',
        rangeselector: {
          buttons: [
            { label: '1m', count: 1, step: 'month', stepmode: 'backward' },
            { label: 'All', step: 'all' },
          ],
        },
      },
    },
  }),
  cartesianTask({
    id: 'line-capacity-vertical-crosshair',
    family: 'line',
    request:
      'Plot capacity against date with unified x hover. Show an x-axis spike across the chart and snap it to the cursor.',
    dataset: capacity,
    type: 'scatter',
    columns: { x: 'date', y: 'capacity' },
    trace: { mode: 'lines' },
    layout: {
      hovermode: 'x unified',
      xaxis: { showspikes: true, spikemode: 'across', spikesnap: 'cursor' },
    },
  }),
  cartesianTask({
    id: 'line-quality-percent-format',
    family: 'line',
    request:
      'Plot weekly call success as a line. Format the y axis as whole percentages and use the hover template “Success: %{y:.1%}<extra></extra>”.',
    dataset: quality,
    type: 'scatter',
    columns: { x: 'week', y: 'success_fraction' },
    trace: { mode: 'lines', hovertemplate: 'Success: %{y:.1%}<extra></extra>' },
    layout: { yaxis: { tickformat: '.0%' } },
  }),
  cartesianTask({
    id: 'line-valve-labelled-ticks',
    family: 'line',
    request:
      'Plot valve opening as a line. Only show time ticks at 0, 5, and 10 minutes, labelled Start, Midpoint, and End.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines' },
    layout: {
      xaxis: { tickmode: 'array', tickvals: [0, 5, 10], ticktext: ['Start', 'Midpoint', 'End'] },
    },
  }),
  cartesianTask({
    id: 'scatter-air-mirrored-axis',
    family: 'scatter',
    request:
      'Scatter concentration against distance. Show the y axis line on both sides with ticks on the outside of the plot.',
    dataset: air,
    type: 'scatter',
    columns: { x: 'distance', y: 'concentration' },
    trace: { mode: 'markers' },
    layout: { yaxis: { showline: true, mirror: true, ticks: 'outside' } },
  }),
  cartesianTask({
    id: 'line-capacity-zero-baseline',
    family: 'line',
    request:
      'Plot dated capacity as a line. Include zero in its automatically chosen y-axis range.',
    dataset: capacity,
    type: 'scatter',
    columns: { x: 'date', y: 'capacity' },
    trace: { mode: 'lines' },
    layout: { yaxis: { rangemode: 'tozero' } },
  }),
  cartesianTask({
    id: 'scatter-air-default-lasso',
    family: 'scatter',
    request:
      'Plot concentration against distance as points and make lasso selection the initial drag tool.',
    dataset: air,
    type: 'scatter',
    columns: { x: 'distance', y: 'concentration' },
    trace: { mode: 'markers' },
    layout: { dragmode: 'lasso' },
  }),
  cartesianTask({
    id: 'scatter-air-preselect-samples',
    family: 'scatter',
    request:
      'Scatter concentration against distance. Start with the second and fifth rows selected, in the same order as the table.',
    dataset: air,
    type: 'scatter',
    columns: { x: 'distance', y: 'concentration' },
    trace: { mode: 'markers', selectedpoints: [1, 4] },
  }),
  cartesianTask({
    id: 'line-quality-annotate-dip',
    family: 'line',
    request:
      'Plot weekly call success as a line. Point an annotation reading “Week 3 dip” at the third week’s data point.',
    dataset: quality,
    type: 'scatter',
    columns: { x: 'week', y: 'success_fraction' },
    trace: { mode: 'lines' },
    layout: { annotations: [{ x: 3, y: 0.86, text: 'Week 3 dip', showarrow: true }] },
  }),
  cartesianTask({
    id: 'line-valve-review-window',
    family: 'line',
    request:
      'Plot the valve readings and highlight minutes 4 through 7 with a rectangle spanning the entire plot height.',
    dataset: sensor,
    type: 'scatter',
    columns: { x: 'minute', y: 'percent' },
    trace: { mode: 'lines' },
    layout: { shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: 4, x1: 7, y0: 0, y1: 1 }] },
  }),
  cartesianTask({
    id: 'bar-queue-horizontal-legend',
    family: 'bar',
    request:
      'Show jobs per queue as vertical bars. Name the bar series “Waiting”, show its legend, and title the horizontal legend “Job state”.',
    dataset: queues,
    type: 'bar',
    columns: { x: 'queue', y: 'jobs' },
    trace: { name: 'Waiting', orientation: 'v' },
    layout: { showlegend: true, legend: { orientation: 'h', title: { text: 'Job state' } } },
  }),
];
