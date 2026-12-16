import type { EvalTask } from './tasks.ts';
import { traceFixture } from './trace-fixture.ts';

const prices = {
  name: 'weekly_security_prices',
  columns: {
    date: ['2026-02-27', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05'],
    open: [30, 34, 33, 36, 38],
    high: [35, 36, 37, 40, 41],
    low: [29, 31, 32, 35, 33],
    close: [34, 33, 36, 38, 35],
    volume: [1804, 2207, 2030, 2480, 3020],
  },
};
const priceColumns = { x: 'date', open: 'open', high: 'high', low: 'low', close: 'close' };
const target = {
  name: 'quarter_progress',
  columns: { current: [72], previous: [64], target: [80] },
};
const budget = {
  name: 'cashflow_bridge',
  columns: {
    line: ['Opening', 'Sales', 'Expenses', 'Closing'],
    amount: [90, 50, -33, 0],
    basis: ['absolute', 'relative', 'relative', 'total'],
  },
};
const work = {
  name: 'support_measurements',
  columns: {
    week: [1, 2, 3, 4, 5, 6],
    opened: [10, 9, 12, 15, 13, 19],
    backlog: [2, 3, 4, 7, 11, 14],
    resolved: [8, 8, 11, 12, 9, 16],
  },
};
const subscriber = {
  name: 'subscription_paths',
  columns: {
    entry: ['Email', 'Search', 'Referral', 'Search', 'Email', 'Referral'],
    tier: ['Free', 'Trial', 'Pro', 'Pro', 'Trial', 'Free'],
    status: ['Stayed', 'Stayed', 'Left', 'Stayed', 'Left', 'Stayed'],
    accounts: [12, 28, 8, 14, 19, 7],
  },
};

export const INTEROP_TASKS: readonly EvalTask[] = [
  traceFixture({
    id: 'candlestick-prices-direction-colors',
    family: 'finance',
    request:
      'Make a candlestick chart of these prices. Set rising candle outlines to #217a52 and falling outlines to #a34333.',
    dataset: prices,
    type: 'candlestick',
    columns: priceColumns,
    trace: {
      increasing: { line: { color: '#217a52' } },
      decreasing: { line: { color: '#a34333' } },
    },
  }),
  traceFixture({
    id: 'candlestick-prices-wide-whiskers',
    family: 'finance',
    request: 'Show the price candles with whisker width 0.6 relative to the candle width.',
    dataset: prices,
    type: 'candlestick',
    columns: priceColumns,
    trace: { whiskerwidth: 0.6 },
  }),
  traceFixture({
    id: 'candlestick-prices-no-slider',
    family: 'finance',
    request: 'Plot the price candles and explicitly hide the date-axis range slider.',
    dataset: prices,
    type: 'candlestick',
    columns: priceColumns,
    layout: { xaxis: { rangeslider: { visible: false } } },
  }),
  traceFixture({
    id: 'ohlc-prices-compact-ticks',
    family: 'finance',
    request: 'Show the prices as OHLC ticks, using tick width 0.4.',
    dataset: prices,
    type: 'ohlc',
    columns: priceColumns,
    trace: { tickwidth: 0.4 },
  }),
  traceFixture({
    id: 'ohlc-prices-date-hover',
    family: 'finance',
    request: 'Make an OHLC chart of the table. Use “%Y-%m-%d” as the hover date format.',
    dataset: prices,
    type: 'ohlc',
    columns: priceColumns,
    trace: { xhoverformat: '%Y-%m-%d' },
  }),
  traceFixture({
    id: 'indicator-quarter-relative-delta',
    family: 'finance',
    request:
      'Display the current quarter in a number+delta indicator. Show the relative change from the previous quarter, formatted as “.1%”.',
    dataset: target,
    type: 'indicator',
    columns: {},
    trace: {
      mode: 'number+delta',
      value: 72,
      delta: { reference: 64, relative: true, valueformat: '.1%' },
    },
    insight: { change: 'up' },
  }),
  traceFixture({
    id: 'indicator-quarter-bullet',
    family: 'finance',
    request:
      'Show current progress as a bullet gauge, with a scale from 0 to 100 and the target marked as a threshold.',
    dataset: target,
    type: 'indicator',
    columns: {},
    trace: {
      mode: 'gauge',
      value: 72,
      gauge: { shape: 'bullet', axis: { range: [0, 100] }, threshold: { value: 80 } },
    },
  }),
  traceFixture({
    id: 'indicator-quarter-threshold-line',
    family: 'finance',
    request:
      'Use a circular gauge for current progress, from 0 to 100, with the target line colored #ca5522 and three pixels wide.',
    dataset: target,
    type: 'indicator',
    columns: {},
    trace: {
      mode: 'gauge',
      value: 72,
      gauge: {
        shape: 'angular',
        axis: { range: [0, 100] },
        threshold: { value: 80, line: { color: '#ca5522', width: 3 } },
      },
    },
  }),
  traceFixture({
    id: 'waterfall-cashflow-explicit-measures',
    family: 'finance',
    request:
      'Draw a cashflow waterfall and use the basis column to distinguish absolute, relative, and total bars.',
    dataset: budget,
    type: 'waterfall',
    columns: { x: 'line', y: 'amount', measure: 'basis' },
  }),
  traceFixture({
    id: 'waterfall-cashflow-spanning-line',
    family: 'finance',
    request:
      'Bridge opening to closing cash using a waterfall. Use spanning connectors with a line width of two pixels.',
    dataset: budget,
    type: 'waterfall',
    columns: { x: 'line', y: 'amount', measure: 'basis' },
    trace: { connector: { mode: 'spanning', line: { width: 2 } } },
  }),
  traceFixture({
    id: 'waterfall-cashflow-horizontal',
    family: 'finance',
    request: 'Show the cashflow bridge across horizontal bars, with the cashflow items on y.',
    dataset: budget,
    type: 'waterfall',
    columns: { x: 'amount', y: 'line', measure: 'basis' },
    trace: { orientation: 'h' },
  }),
  {
    id: 'candlestick-prices-and-volume',
    family: 'finance',
    request:
      'Show price candlesticks and volume bars against the same dates. Put the candles first and volume bars second, using the secondary y2 axis on the right for volume.',
    dataset: prices,
    expect: {
      types: ['candlestick', 'bar'],
      columnsByType: { candlestick: priceColumns, bar: { x: 'date', y: 'volume' } },
      properties: {
        'data.1.yaxis': 'y2',
        'layout.yaxis2.overlaying': 'y',
        'layout.yaxis2.side': 'right',
      },
    },
    reference: {
      data: [
        {
          type: 'candlestick',
          x: prices.columns.date,
          open: prices.columns.open,
          high: prices.columns.high,
          low: prices.columns.low,
          close: prices.columns.close,
        },
        { type: 'bar', x: prices.columns.date, y: prices.columns.volume, yaxis: 'y2' },
      ],
      layout: { yaxis2: { overlaying: 'y', side: 'right' } },
    },
  },
  {
    id: 'line-work-named-data',
    family: 'line',
    request:
      'Plot opened support tickets by week as a line. Store the table as the support_measurements dataset and reference the data columns by name.',
    dataset: work,
    expect: {
      types: ['scatter'],
      columns: { x: 'week', y: 'opened' },
      properties: {
        'data.0.mode': 'lines',
        'data.0.dataset': 'support_measurements',
        'data.0.x': '@week',
        'data.0.y': '@opened',
      },
    },
    reference: {
      data: [{ type: 'scatter', mode: 'lines', dataset: work.name, x: '@week', y: '@opened' }],
      datasets: { [work.name]: work.columns },
    },
  },
  {
    id: 'scatter-work-named-marker-colors',
    family: 'scatter',
    request:
      'Scatter opened tickets against resolved tickets. Use backlog for marker color, with all three arrays referenced from the named support_measurements dataset.',
    dataset: work,
    expect: {
      types: ['scatter'],
      columns: { x: 'resolved', y: 'opened', 'marker.color': 'backlog' },
      properties: {
        'data.0.mode': 'markers',
        'data.0.dataset': 'support_measurements',
        'data.0.x': '@resolved',
        'data.0.y': '@opened',
        'data.0.marker.color': '@backlog',
      },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          dataset: work.name,
          x: '@resolved',
          y: '@opened',
          marker: { color: '@backlog' },
        },
      ],
      datasets: { [work.name]: work.columns },
    },
  },
  {
    id: 'bar-work-named-backlog',
    family: 'bar',
    request:
      'Use bars to plot weekly backlog. Reference week and backlog from a named support_measurements dataset.',
    dataset: work,
    expect: {
      types: ['bar'],
      columns: { x: 'week', y: 'backlog' },
      properties: {
        'data.0.dataset': 'support_measurements',
        'data.0.x': '@week',
        'data.0.y': '@backlog',
      },
    },
    reference: {
      data: [{ type: 'bar', dataset: work.name, x: '@week', y: '@backlog' }],
      datasets: { [work.name]: work.columns },
    },
  },
  {
    id: 'scatter-work-plotly-typed-trace',
    family: 'scatter',
    request:
      'Make a Plotly-compatible scattergl figure of opened tickets against resolved tickets.',
    dataset: work,
    expect: { types: ['scatter|scattergl'], columns: { x: 'resolved', y: 'opened' } },
    reference: {
      data: [
        { type: 'scattergl', mode: 'markers', x: work.columns.resolved, y: work.columns.opened },
      ],
    },
  },
  traceFixture({
    id: 'scatter-work-untrusted-input',
    family: 'scatter',
    request:
      'Plot opened support tickets as markers by week. Enable untrusted-figure mode because the data came from an outside report.',
    dataset: work,
    type: 'scatter',
    columns: { x: 'week', y: 'opened' },
    trace: { mode: 'markers' },
    config: { untrusted: true },
  }),
  traceFixture({
    id: 'parcoords-work-reverse-backlog',
    family: 'multivariate',
    request:
      'Show opened tickets, resolved tickets, and backlog on parallel axes, in that order. Reverse the backlog axis from 14 at the low end of the drawing to 2 at the high end.',
    dataset: work,
    type: 'parcoords',
    columns: {
      'dimensions.0.values': 'opened',
      'dimensions.1.values': 'resolved',
      'dimensions.2.values': 'backlog',
    },
    trace: {
      dimensions: [
        { label: 'Opened' },
        { label: 'Resolved' },
        { label: 'Backlog', range: [14, 2] },
      ],
    },
  }),
  traceFixture({
    id: 'parcats-subscriber-weighted-paths',
    family: 'multivariate',
    request:
      'Show paths through entry, tier, and status in that order with a parallel categories plot. Weight paths by the number of accounts.',
    dataset: subscriber,
    type: 'parcats',
    columns: {
      'dimensions.0.values': 'entry',
      'dimensions.1.values': 'tier',
      'dimensions.2.values': 'status',
      counts: 'accounts',
    },
  }),
  traceFixture({
    id: 'splom-support-lower-triangle',
    family: 'multivariate',
    request:
      'Compare opened, resolved, and backlog in that order in a scatterplot matrix. Show only the lower half, with no diagonal panels.',
    dataset: work,
    type: 'splom',
    columns: {
      'dimensions.0.values': 'opened',
      'dimensions.1.values': 'resolved',
      'dimensions.2.values': 'backlog',
    },
    trace: { showupperhalf: false, diagonal: { visible: false } },
  }),
  {
    id: 'line-work-named-frames',
    family: 'line',
    request:
      'Draw weekly opened tickets as a line and add two frames named opened and resolved, in that order, which switch the line’s y data.',
    dataset: work,
    expect: {
      types: ['scatter'],
      columns: { x: 'week', y: 'opened' },
      properties: {
        'data.0.mode': 'lines',
        'frames.0.name': 'opened',
        'frames.1.name': 'resolved',
        'frames.0.data.0.y.5': 19,
        'frames.1.data.0.y.5': 16,
      },
    },
    reference: {
      data: [{ type: 'scatter', mode: 'lines', x: work.columns.week, y: work.columns.opened }],
      frames: [
        { name: 'opened', data: [{ y: work.columns.opened }] },
        { name: 'resolved', data: [{ y: work.columns.resolved }] },
      ],
    },
  },
  {
    id: 'scatter-work-style-rule',
    family: 'scatter',
    request:
      'Plot opened tickets by week as markers. Use a declarative style rule to set marker size to 10 when opened tickets exceed 12.',
    dataset: work,
    expect: {
      types: ['scatter'],
      columns: { x: 'week', y: 'opened' },
      properties: {
        'data.0.mode': 'markers',
        'data.0.styleRules.0.when.y.gt': 12,
        'data.0.styleRules.0.set.marker.size': 10,
      },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: work.columns.week,
          y: work.columns.opened,
          styleRules: [{ when: { y: { gt: 12 } }, set: { 'marker.size': 10 } }],
        },
      ],
    },
  },
];
