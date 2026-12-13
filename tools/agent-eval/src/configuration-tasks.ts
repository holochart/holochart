import type { Dataset, EvalTask } from './tasks.ts';

interface ConfiguredTask {
  readonly id: string;
  readonly family: EvalTask['family'];
  readonly request: string;
  readonly dataset: Dataset;
  readonly columns: NonNullable<EvalTask['expect']['columns']>;
  readonly properties: NonNullable<EvalTask['expect']['properties']>;
  readonly trace: { readonly type: string } & Readonly<Record<string, unknown>>;
  readonly layout?: Readonly<Record<string, unknown>>;
  readonly config?: Readonly<Record<string, unknown>>;
}

/** These tasks map columns to top-level trace attributes and grade explicitly requested options. */
function configured({
  columns,
  properties,
  trace,
  layout,
  config,
  ...task
}: ConfiguredTask): EvalTask {
  const data = Object.fromEntries(
    Object.entries(columns).map(([attribute, column]) => [attribute, task.dataset.columns[column]]),
  );
  return {
    ...task,
    expect: { types: [trace.type], columns, properties },
    reference: {
      data: [{ ...data, ...trace }],
      ...(layout && { layout }),
      ...(config && { config }),
    },
  };
}

const readings = {
  name: 'survey_sample',
  columns: {
    east: [0.2, 1.4, 1.5, 1.5, 1.7, 1.8, 3.1, 3.2, 3.4, 4.7],
    north: [1.0, 2.1, 1.9, 2.3, 2.3, 2.4, 3.5, 3.7, 3.8, 4.2],
  },
};
const pressure = {
  name: 'pressure_samples',
  columns: { second: [0, 1, 2, 3, 4, 5, 6], kpa: [14, 16, 13, 19, 17, 22, 21] },
};
const depot = {
  name: 'depot_inventory',
  columns: { depot: ['East', 'North', 'South', 'West'], parcels: [128, 276, 112, 94] },
};
const attendance = {
  name: 'course_attendance',
  columns: { course: ['Web', 'Data', 'Design', 'Writing'], people: [58, 41, 29, 16] },
};
const settlement = {
  name: 'settlement_log',
  columns: {
    date: ['2026-02-05', '2026-02-06', '2026-02-09', '2026-02-10', '2026-02-11'],
    amount: [100, 103, 111, 109, 113],
  },
};
const signal = {
  name: 'receiver_signal',
  columns: {
    kilometer: [0.2, 0.5, 1, 2, 5],
    dbm: [-38, -46, -54, -64, -78],
    reliability: ['circle', 'circle', 'diamond', 'diamond', 'x'],
  },
};
const deposits = {
  name: 'deposit_samples',
  columns: {
    depth: [2, 6, 10, 14, 18],
    concentration: [60, 47, 41, 39, 29],
  },
};

export const CONFIGURATION_TASKS: readonly EvalTask[] = [
  configured({
    id: 'scatter-survey-auto-density',
    family: 'scatter',
    request:
      'Make a scatter view of the survey. At more than two points per pixel use density, and at close zoom show the individual points.',
    dataset: readings,
    columns: { x: 'east', y: 'north' },
    trace: {
      type: 'scatter',
      mode: 'markers',
      marker: { aggregate: 'auto', aggregatethreshold: 2 },
    },
    properties: { 'data.0.marker.aggregate': 'auto', 'data.0.marker.aggregatethreshold': 2 },
  }),
  configured({
    id: 'scatter-survey-persistent-density',
    family: 'scatter',
    request:
      'Use a scatter density view for the survey at every zoom level. Color density with Viridis.',
    dataset: readings,
    columns: { x: 'east', y: 'north' },
    trace: {
      type: 'scatter',
      mode: 'markers',
      marker: { aggregate: 'density', colorscale: 'Viridis' },
    },
    properties: { 'data.0.marker.aggregate': 'density', 'data.0.marker.colorscale': 'Viridis' },
  }),
  configured({
    id: 'line-pressure-decimation',
    family: 'line',
    request:
      'Plot pressure over time as a line. Enable line simplification for the full-resolution stream.',
    dataset: pressure,
    columns: { x: 'second', y: 'kpa' },
    trace: { type: 'scatter', mode: 'lines', line: { simplify: true } },
    properties: { 'data.0.mode': 'lines', 'data.0.line.simplify': true },
  }),
  configured({
    id: 'line-pressure-every-vertex',
    family: 'line',
    request:
      'Plot pressure over time as a line for a calibration review. Disable line simplification so every vertex is drawn.',
    dataset: pressure,
    columns: { x: 'second', y: 'kpa' },
    trace: { type: 'scatter', mode: 'lines', line: { simplify: false } },
    properties: { 'data.0.mode': 'lines', 'data.0.line.simplify': false },
  }),
  configured({
    id: 'histogram2d-survey-worker',
    family: 'heatmap',
    request:
      'Bin east and north into a 2D histogram, with east on x. Run the binning in a worker and use one-unit bins from 0 to 5 on both axes.',
    dataset: readings,
    columns: { x: 'east', y: 'north' },
    trace: {
      type: 'histogram2d',
      xbins: { start: 0, end: 5, size: 1 },
      ybins: { start: 0, end: 5, size: 1 },
    },
    config: { worker: true },
    properties: {
      'config.worker': true,
      'data.0.xbins.start': 0,
      'data.0.xbins.end': 5,
      'data.0.xbins.size': 1,
      'data.0.ybins.start': 0,
      'data.0.ybins.end': 5,
      'data.0.ybins.size': 1,
    },
  }),
  configured({
    id: 'bar-depots-readable-table',
    family: 'bar',
    request:
      'Chart parcel counts by depot. Title it “Parcels by depot” and show a visible data table with the same values.',
    dataset: depot,
    columns: { x: 'depot', y: 'parcels' },
    trace: { type: 'bar' },
    layout: { title: { text: 'Parcels by depot' } },
    config: { a11y: { dataTable: 'visible' } },
    properties: { 'layout.title.text': 'Parcels by depot', 'config.a11y.dataTable': 'visible' },
  }),
  configured({
    id: 'bar-depots-high-contrast',
    family: 'bar',
    request: 'Compare parcel counts by depot using Holochart’s dark high-contrast theme.',
    dataset: depot,
    columns: { x: 'depot', y: 'parcels' },
    trace: { type: 'bar' },
    layout: { template: 'high-contrast-dark' },
    properties: { 'layout.template': 'high-contrast-dark' },
  }),
  configured({
    id: 'pie-attendance-safe-palette',
    family: 'pie',
    request:
      'Show each course’s share of attendance using the Safe palette. Write the course name and percentage on each slice.',
    dataset: attendance,
    columns: { labels: 'course', values: 'people' },
    trace: { type: 'pie', textinfo: 'label+percent' },
    layout: { piecolorway: 'Safe' },
    properties: { 'layout.piecolorway': 'Safe', 'data.0.textinfo': 'label+percent' },
  }),
  configured({
    id: 'pie-attendance-redundant-patterns',
    family: 'pie',
    request:
      'Make a course attendance pie for grayscale print. Enable accessibility patterns so slices have different hatch marks.',
    dataset: attendance,
    columns: { labels: 'course', values: 'people' },
    trace: { type: 'pie' },
    config: { a11y: { patterns: true } },
    properties: { 'config.a11y.patterns': true },
  }),
  configured({
    id: 'line-settlement-reduced-motion',
    family: 'line',
    request:
      'Chart daily settlement amounts as a line. Force reduced motion so updates always snap to their final positions.',
    dataset: settlement,
    columns: { x: 'date', y: 'amount' },
    trace: { type: 'scatter', mode: 'lines' },
    config: { a11y: { reducedMotion: true } },
    properties: { 'data.0.mode': 'lines', 'config.a11y.reducedMotion': true },
  }),
  configured({
    id: 'scatter-signal-visible-focus',
    family: 'scatter',
    request:
      'Plot receiver signal against distance as points. Enable keyboard navigation, and make the data table visible.',
    dataset: signal,
    columns: { x: 'kilometer', y: 'dbm' },
    trace: { type: 'scatter', mode: 'markers' },
    config: { a11y: { keyboard: true, dataTable: 'visible' } },
    properties: {
      'data.0.mode': 'markers',
      'config.a11y.keyboard': true,
      'config.a11y.dataTable': 'visible',
    },
  }),
  configured({
    id: 'scatter-signal-log-distance',
    family: 'scatter',
    request:
      'Show how signal strength falls with distance. Put distance on a logarithmic x axis and lock the signal strength y range when zooming.',
    dataset: signal,
    columns: { x: 'kilometer', y: 'dbm' },
    trace: { type: 'scatter', mode: 'markers' },
    layout: { xaxis: { type: 'log' }, yaxis: { fixedrange: true } },
    properties: { 'layout.xaxis.type': 'log', 'layout.yaxis.fixedrange': true },
  }),
  configured({
    id: 'line-settlement-weekday-calendar',
    family: 'line',
    request:
      'Plot settlement amounts on a date axis and omit the Saturday-to-Monday weekend spans.',
    dataset: settlement,
    columns: { x: 'date', y: 'amount' },
    trace: { type: 'scatter', mode: 'lines' },
    layout: { xaxis: { type: 'date', rangebreaks: [{ bounds: ['sat', 'mon'] }] } },
    properties: {
      'layout.xaxis.type': 'date',
      'layout.xaxis.rangebreaks.0.bounds.0': 'sat',
      'layout.xaxis.rangebreaks.0.bounds.1': 'mon',
    },
  }),
  configured({
    id: 'scatter-deposits-reversed-depth',
    family: 'scatter',
    request:
      'Plot concentration against depth, putting depth on the vertical axis and increasing depth downward.',
    dataset: deposits,
    columns: { x: 'concentration', y: 'depth' },
    trace: { type: 'scatter', mode: 'markers' },
    layout: { yaxis: { autorange: 'reversed' } },
    properties: { 'layout.yaxis.autorange': 'reversed' },
  }),
  configured({
    id: 'bar-depots-primary-labels',
    family: 'bar',
    request:
      'Make a horizontal parcel chart, with depot names along the vertical axis. Limit the parcel-count axis to 0 through 300.',
    dataset: depot,
    columns: { x: 'parcels', y: 'depot' },
    trace: { type: 'bar', orientation: 'h' },
    layout: { xaxis: { range: [0, 300] } },
    properties: {
      'data.0.orientation': 'h',
      'layout.xaxis.range.0': 0,
      'layout.xaxis.range.1': 300,
    },
  }),
];
