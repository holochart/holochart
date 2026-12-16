/**
 * The agent eval's tasks (backlogv3 V3-AG9): a plain-language request, a small dataset, what a
 * right answer must contain, and a known-good answer.
 *
 * The reference answer is there so the harness can check itself: `fakeModel` answers with it, and
 * `pnpm agent-eval --self-check` runs every check on it in headless Chromium. A task whose
 * reference fails its own checks is a broken task, not a model failure.
 */

import { CARTESIAN_TASKS } from './cartesian-tasks.ts';
import { CONFIGURATION_TASKS } from './configuration-tasks.ts';
import { FIELD_TASKS } from './field-tasks.ts';
import { GEOGRAPHIC_TASKS } from './geographic-tasks.ts';
import { HIERARCHY_AND_TABLE_TASKS } from './hierarchy-and-table-tasks.ts';
import { INTEROP_TASKS } from './interop-tasks.ts';
import { OPTIONAL_TRACE_TASKS } from './optional-trace-tasks.ts';
import { SPECIALTY_TASKS } from './specialty-tasks.ts';
import { STATISTICAL_TASKS } from './statistical-tasks.ts';

/** A chart family, for the per-family pass rates. */
export type Family =
  | 'line'
  | 'bar'
  | 'scatter'
  | 'histogram'
  | 'box'
  | 'pie'
  | 'heatmap'
  | '3d'
  | 'finance'
  | 'map'
  | 'polar'
  | 'multivariate'
  | 'flow'
  | 'graph'
  | 'table';

export type Column = readonly (string | number)[];

/** A table given to the model, as named columns. */
export interface Dataset {
  readonly name: string;
  readonly columns: Readonly<Record<string, Column>>;
}

/**
 * What the chart must say about the data, read from `chart.insights()` (V3-AG8) and, failing
 * that, from the description's summary and overview.
 */
export type InsightExpectation =
  /** A series goes up or down from its first point to its last. */
  | { readonly trend: 'rises' | 'falls' }
  /** The largest part (slice, bar, region): one of these labels, case ignored. */
  | { readonly largest: readonly string[] }
  /** A scatter cloud's correlation sign. */
  | { readonly correlation: 'positive' | 'negative' }
  /** The highest point: a series' `x`, a grid's column or row, a box's label. */
  | { readonly highest: string }
  /** A price series or an indicator ends above or below where it starts. */
  | { readonly change: 'up' | 'down' };

/** What a right answer contains. */
export interface Expectation {
  /** Trace types that must all appear; `'a|b'` accepts either. */
  readonly types: readonly string[];
  /** Trace attribute path → dataset column it must show (`{ 'marker.color': 'revenue' }`). */
  readonly columns?: Readonly<Record<string, string>>;
  /** Separate column mappings for each visible trace type in a combined chart. */
  readonly columnsByType?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Figure property paths whose scalar values the request specifies explicitly. */
  readonly properties?: Readonly<Record<string, string | number | boolean>>;
  /**
   * Dataset column whose distinct values must each appear as a separate trace.
   */
  readonly groupBy?: string;
  readonly insight?: InsightExpectation;
}

export interface EvalTask {
  readonly id: string;
  readonly family: Family;
  /** What a person would ask for. */
  readonly request: string;
  readonly dataset: Dataset;
  readonly expect: Expectation;
  /**
   * Why no answer can pass today (a Holochart gap, not a model failure). `--self-check` expects
   * the reference to fail and says so when it passes, so the note can be removed.
   */
  readonly knownGap?: string;
  /** A known-good answer: a figure or an Express spec. Never shown to a real model. */
  readonly reference: unknown;
}

// --- Shared data -------------------------------------------------------------------------------

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const days = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-09'];

/** `{ dataset, datasets }` for a figure that refers to the task's table by name. */
function withDataset(d: Dataset): { datasets: Record<string, Dataset['columns']> } {
  return { datasets: { [d.name]: d.columns } };
}

// --- Tasks -------------------------------------------------------------------------------------

const revenue: Dataset = {
  name: 'revenue',
  columns: {
    month: months,
    revenue: [12, 14, 13, 17, 19, 22, 24, 23, 27, 30, 33, 38],
  },
};

const temperature: Dataset = {
  name: 'weather',
  columns: {
    day: days,
    temperature: [21.5, 19.8, 18.2, 16.9, 14.1, 11.7],
  },
};

const visitors: Dataset = {
  name: 'visitors',
  columns: {
    week: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
    site: [
      'docs',
      'docs',
      'docs',
      'docs',
      'docs',
      'docs',
      'blog',
      'blog',
      'blog',
      'blog',
      'blog',
      'blog',
    ],
    visits: [120, 135, 160, 190, 230, 260, 80, 78, 75, 70, 66, 61],
  },
};

const storage: Dataset = {
  name: 'storage',
  columns: {
    quarter: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'],
    terabytes: [4, 6, 9, 13, 18, 25],
  },
};

const signups: Dataset = {
  name: 'signups',
  columns: {
    date: [
      '2026-01-05',
      '2026-01-12',
      '2026-01-19',
      '2026-01-26',
      '2026-02-02',
      '2026-02-09',
      '2026-02-16',
    ],
    signups: [340, 310, 290, 260, 240, 205, 180],
  },
};

const fruit: Dataset = {
  name: 'fruit',
  columns: {
    fruit: ['Apples', 'Bananas', 'Cherries', 'Grapes', 'Mangoes'],
    sold: [420, 610, 150, 380, 270],
  },
};

const languages: Dataset = {
  name: 'languages',
  columns: {
    language: ['Python', 'TypeScript', 'Go', 'Rust', 'Java', 'C#'],
    developers: [48, 39, 14, 12, 30, 27],
  },
};

const regionSales: Dataset = {
  name: 'sales',
  columns: {
    quarter: ['Q1', 'Q2', 'Q3', 'Q4', 'Q1', 'Q2', 'Q3', 'Q4'],
    region: ['North', 'North', 'North', 'North', 'South', 'South', 'South', 'South'],
    sales: [30, 34, 41, 45, 22, 25, 23, 28],
  },
};

const energy: Dataset = {
  name: 'energy',
  columns: {
    year: ['2022', '2023', '2024', '2025', '2022', '2023', '2024', '2025'],
    source: ['Solar', 'Solar', 'Solar', 'Solar', 'Wind', 'Wind', 'Wind', 'Wind'],
    gigawatts: [10, 14, 19, 26, 21, 23, 26, 28],
  },
};

const tickets: Dataset = {
  name: 'tickets',
  columns: {
    team: ['Platform', 'Mobile', 'Web', 'Data', 'Support'],
    open: [14, 31, 22, 9, 47],
  },
};

const bodies: Dataset = {
  name: 'people',
  columns: {
    height: [175, 152, 186, 163, 171, 158, 191, 167, 182, 178],
    weight: [71, 51, 84, 60, 68, 55, 90, 62, 79, 75],
  },
};

const demand: Dataset = {
  name: 'demand',
  columns: {
    price: [6, 2, 9, 4, 10, 3, 7, 5, 8],
    units: [610, 950, 390, 760, 300, 870, 520, 700, 470],
  },
};

const cities: Dataset = {
  name: 'cities',
  columns: {
    city: ['Oslo', 'Lima', 'Pune', 'Accra', 'Perth', 'Quito'],
    gdp: [120, 210, 95, 60, 150, 70],
    happiness: [7.6, 5.9, 5.1, 5.4, 7.2, 6.0],
    population: [0.7, 10.7, 7.4, 2.6, 2.1, 2.0],
  },
};

const iris: Dataset = {
  name: 'flowers',
  columns: {
    petal_length: [1.4, 1.3, 1.5, 4.7, 4.5, 4.9, 6.0, 5.9, 5.6],
    petal_width: [0.2, 0.2, 0.3, 1.4, 1.5, 1.5, 2.5, 2.1, 1.8],
    species: [
      'setosa',
      'setosa',
      'setosa',
      'versicolor',
      'versicolor',
      'versicolor',
      'virginica',
      'virginica',
      'virginica',
    ],
  },
};

const latency: Dataset = {
  name: 'latency',
  columns: {
    minute: [0, 1, 2, 3, 4, 5, 6, 7],
    ms: [210, 190, 175, 160, 150, 140, 128, 120],
  },
};

const ages: Dataset = {
  name: 'ages',
  columns: {
    age: [23, 25, 27, 28, 29, 30, 31, 31, 32, 33, 33, 34, 34, 34, 35, 36, 37, 38, 41, 45, 52, 58],
  },
};

const responseTimes: Dataset = {
  name: 'responses',
  columns: {
    ms: [80, 85, 90, 92, 95, 96, 98, 100, 101, 103, 104, 106, 110, 115, 120, 140, 180, 260, 400],
  },
};

const scores: Dataset = {
  name: 'scores',
  columns: {
    score: [55, 61, 64, 68, 70, 71, 72, 74, 75, 77, 78, 80, 81, 83, 85, 88, 92],
  },
};

const salaries: Dataset = {
  name: 'salaries',
  columns: {
    department: [
      'Eng',
      'Eng',
      'Eng',
      'Eng',
      'Eng',
      'Sales',
      'Sales',
      'Sales',
      'Sales',
      'Sales',
      'Ops',
      'Ops',
      'Ops',
      'Ops',
      'Ops',
    ],
    salary: [95, 110, 120, 130, 150, 60, 70, 75, 82, 140, 50, 55, 58, 62, 66],
  },
};

const sleep: Dataset = {
  name: 'sleep',
  columns: {
    group: [
      'Coffee',
      'Coffee',
      'Coffee',
      'Coffee',
      'Coffee',
      'Coffee',
      'Tea',
      'Tea',
      'Tea',
      'Tea',
      'Tea',
      'Tea',
    ],
    hours: [5.5, 6.0, 6.2, 5.8, 6.5, 5.9, 7.1, 7.4, 6.9, 7.8, 7.2, 7.5],
  },
};

const lapTimes: Dataset = {
  name: 'laps',
  columns: {
    driver: ['Ada', 'Ada', 'Ada', 'Ada', 'Ada', 'Ben', 'Ben', 'Ben', 'Ben', 'Ben'],
    seconds: [81.2, 80.9, 81.5, 80.7, 81.0, 83.4, 82.9, 84.1, 83.0, 83.7],
  },
};

const share: Dataset = {
  name: 'browsers',
  columns: {
    browser: ['Chrome', 'Safari', 'Edge', 'Firefox', 'Other'],
    share: [64, 19, 5, 3, 9],
  },
};

const budget: Dataset = {
  name: 'budget',
  columns: {
    item: ['Rent', 'Food', 'Transport', 'Savings', 'Fun'],
    amount: [1400, 600, 250, 500, 300],
  },
};

const org: Dataset = {
  name: 'org',
  columns: {
    team: ['Engineering', 'Design', 'Sales', 'Marketing', 'Backend', 'Frontend'],
    parent: ['', '', '', '', 'Engineering', 'Engineering'],
    people: [0, 8, 14, 6, 22, 15],
  },
};

const grid: Dataset = {
  name: 'activity',
  columns: {
    hour: ['9', '12', '15', '18'],
    weekday: ['Mon', 'Tue', 'Wed'],
    // Rows are weekdays, columns are hours.
    commits: [...[3, 7, 5, 2], ...[4, 9, 12, 3], ...[2, 6, 4, 1]],
  },
};

const correlations: Dataset = {
  name: 'correlations',
  columns: {
    metric: ['cpu', 'memory', 'disk'],
    cpu: [1, 0.62, 0.15],
    memory: [0.62, 1, 0.33],
    disk: [0.15, 0.33, 1],
  },
};

const elevation: Dataset = {
  name: 'elevation',
  columns: {
    x: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3],
    y: [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2],
    height: [1, 2, 3, 2, 2, 4, 6, 4, 1, 3, 4, 2],
  },
};

const taxi: Dataset = {
  name: 'trips',
  columns: {
    distance: [1, 1.5, 2, 2.2, 3, 3.1, 4, 4.4, 5, 6, 2.5, 1.2],
    fare: [6, 7, 8, 9, 11, 11, 14, 15, 17, 20, 10, 6.5],
  },
};

const points3d: Dataset = {
  name: 'points',
  columns: {
    x: [1, 2, 3, 4, 5, 6],
    y: [2, 1, 4, 3, 6, 5],
    z: [0.5, 1.2, 1.9, 2.4, 3.3, 3.9],
  },
};

const helix: Dataset = {
  name: 'helix',
  columns: {
    x: [1, 0, -1, 0, 1, 0, -1, 0],
    y: [0, 1, 0, -1, 0, 1, 0, -1],
    z: [0, 1, 2, 3, 4, 5, 6, 7],
  },
};

const mesh: Dataset = {
  name: 'tetra',
  columns: {
    x: [0, 1, 0, 0],
    y: [0, 0, 1, 0],
    z: [0, 0, 0, 1],
    i: [0, 0, 0, 1],
    j: [1, 1, 2, 2],
    k: [2, 3, 3, 3],
  },
};

const stock: Dataset = {
  name: 'stock',
  columns: {
    date: days,
    open: [100, 102, 104, 103, 107, 110],
    high: [103, 105, 106, 108, 111, 114],
    low: [99, 101, 102, 102, 106, 109],
    close: [102, 104, 103, 107, 110, 113],
  },
};

const falling: Dataset = {
  name: 'fund',
  columns: {
    date: days,
    open: [50, 48.5, 47, 46.2, 44, 42.5],
    high: [51, 49, 47.6, 46.8, 44.5, 43],
    low: [48, 46.5, 45.8, 43.6, 42, 40.8],
    close: [48.4, 47.1, 46.1, 44.2, 42.6, 41.2],
  },
};

const cashflow: Dataset = {
  name: 'cashflow',
  columns: {
    step: ['Revenue', 'Costs', 'Tax', 'Other income'],
    amount: [500, -280, -60, 40],
  },
};

const pipeline: Dataset = {
  name: 'pipeline',
  columns: {
    stage: ['Visited', 'Signed up', 'Activated', 'Paid'],
    users: [5000, 1800, 900, 240],
  },
};

const capitals: Dataset = {
  name: 'capitals',
  columns: {
    city: ['Paris', 'Tokyo', 'Nairobi', 'Lima', 'Ottawa'],
    lat: [48.86, 35.68, -1.29, -12.05, 45.42],
    lon: [2.35, 139.69, 36.82, -77.04, -75.7],
    population: [2.1, 14, 4.4, 9.7, 1],
  },
};

const countries: Dataset = {
  name: 'countries',
  columns: {
    iso3: ['USA', 'BRA', 'IND', 'DEU', 'NGA'],
    country: ['United States', 'Brazil', 'India', 'Germany', 'Nigeria'],
    coffee_kg: [4.4, 6.1, 0.1, 5.5, 0.05],
  },
};

const route: Dataset = {
  name: 'route',
  columns: {
    stop: ['London', 'Reykjavik', 'New York'],
    lat: [51.5, 64.15, 40.71],
    lon: [-0.13, -21.94, -74.0],
  },
};

const quakes: Dataset = {
  name: 'quakes',
  columns: {
    lat: [35.7, 38.3, -33.4, 61.2, 19.4, -6.2],
    lon: [139.7, 142.4, -70.6, -149.9, -155.3, 106.8],
    magnitude: [5.1, 7.0, 6.2, 5.8, 4.9, 6.4],
  },
};

const months12 = revenue.columns['month'] as Column;

export const TASKS: readonly EvalTask[] = [
  // --- line ---
  {
    id: 'line-monthly-revenue',
    family: 'line',
    request: 'Plot monthly revenue as a line chart so I can see how it changed over the year.',
    dataset: revenue,
    expect: {
      types: ['scatter'],
      columns: { x: 'month', y: 'revenue' },
      insight: { trend: 'rises' },
    },
    reference: {
      data: [{ type: 'scatter', mode: 'lines', x: months12, y: revenue.columns['revenue'] }],
      layout: { title: { text: 'Monthly revenue' } },
    },
  },
  {
    id: 'line-temperature-dates',
    family: 'line',
    request: 'Show the daily temperature as a line over the dates, with markers on each day.',
    dataset: temperature,
    expect: {
      types: ['scatter'],
      columns: { x: 'day', y: 'temperature' },
      insight: { trend: 'falls' },
    },
    reference: {
      express: 'line',
      dataset: 'weather',
      ...withDataset(temperature),
      x: 'day',
      y: 'temperature',
      markers: true,
    },
  },
  {
    id: 'line-two-sites',
    family: 'line',
    request: 'Draw weekly visits with one line per site.',
    dataset: visitors,
    expect: { types: ['scatter'], columns: { x: 'week', y: 'visits' }, groupBy: 'site' },
    reference: {
      express: 'line',
      dataset: 'visitors',
      ...withDataset(visitors),
      x: 'week',
      y: 'visits',
      color: 'site',
    },
  },
  {
    id: 'area-storage',
    family: 'line',
    request: 'Make a filled area chart of storage used per quarter.',
    dataset: storage,
    expect: {
      types: ['scatter'],
      columns: { x: 'quarter', y: 'terabytes' },
      insight: { trend: 'rises' },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'lines',
          fill: 'tozeroy',
          x: storage.columns['quarter'],
          y: storage.columns['terabytes'],
        },
      ],
    },
  },
  {
    id: 'line-signups-dataset',
    family: 'line',
    request:
      'Chart weekly signups over time as a line. Keep the table in the figure once and refer to its columns.',
    dataset: signups,
    expect: {
      types: ['scatter'],
      columns: { x: 'date', y: 'signups' },
      insight: { trend: 'falls' },
    },
    reference: {
      ...withDataset(signups),
      data: [{ type: 'scatter', mode: 'lines', dataset: 'signups', x: '@date', y: '@signups' }],
    },
  },

  // --- bar ---
  {
    id: 'bar-fruit',
    family: 'bar',
    request: 'Make a bar chart of fruit sold, one bar per fruit.',
    dataset: fruit,
    expect: {
      types: ['bar'],
      columns: { x: 'fruit', y: 'sold' },
      insight: { largest: ['Bananas'] },
    },
    reference: {
      data: [{ type: 'bar', x: fruit.columns['fruit'], y: fruit.columns['sold'] }],
    },
  },
  {
    id: 'bar-horizontal-languages',
    family: 'bar',
    request:
      'Horizontal bar chart of developers per language, with the language names on the left.',
    dataset: languages,
    expect: {
      types: ['bar'],
      columns: { y: 'language', x: 'developers' },
      insight: { largest: ['Python'] },
    },
    reference: {
      express: 'bar',
      dataset: 'languages',
      ...withDataset(languages),
      x: 'developers',
      y: 'language',
      orientation: 'h',
    },
  },
  {
    id: 'bar-grouped-regions',
    family: 'bar',
    request: 'Grouped bar chart of sales per quarter, with a bar for each region side by side.',
    dataset: regionSales,
    expect: { types: ['bar'], columns: { x: 'quarter', y: 'sales' }, groupBy: 'region' },
    reference: {
      express: 'bar',
      dataset: 'sales',
      ...withDataset(regionSales),
      x: 'quarter',
      y: 'sales',
      color: 'region',
      barmode: 'group',
    },
  },
  {
    id: 'bar-stacked-energy',
    family: 'bar',
    request: 'Stacked bar chart of gigawatts per year, stacked by energy source.',
    dataset: energy,
    expect: { types: ['bar'], columns: { x: 'year', y: 'gigawatts' }, groupBy: 'source' },
    reference: {
      express: 'bar',
      dataset: 'energy',
      ...withDataset(energy),
      x: 'year',
      y: 'gigawatts',
      color: 'source',
      barmode: 'stack',
    },
  },
  {
    id: 'bar-tickets',
    family: 'bar',
    request: 'Which team has the most open tickets? Show it as a bar chart.',
    dataset: tickets,
    expect: {
      types: ['bar'],
      columns: { x: 'team', y: 'open' },
      insight: { largest: ['Support'] },
    },
    reference: {
      data: [{ type: 'bar', x: tickets.columns['team'], y: tickets.columns['open'] }],
      layout: { title: { text: 'Open tickets by team' } },
    },
  },
  {
    id: 'funnel-pipeline',
    family: 'bar',
    request: 'Show the signup pipeline as a funnel, from visits down to paying users.',
    dataset: pipeline,
    // No insight: funnels report no facts yet (V3-AG8 covers funnelarea, not funnel).
    expect: { types: ['funnel'], columns: { y: 'stage', x: 'users' } },
    reference: {
      data: [{ type: 'funnel', y: pipeline.columns['stage'], x: pipeline.columns['users'] }],
    },
  },

  // --- scatter ---
  {
    id: 'scatter-height-weight',
    family: 'scatter',
    request: 'Scatter plot of weight against height. Is there a relationship?',
    dataset: bodies,
    expect: {
      types: ['scatter'],
      columns: { x: 'height', y: 'weight' },
      insight: { correlation: 'positive' },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: bodies.columns['height'],
          y: bodies.columns['weight'],
        },
      ],
      layout: {
        xaxis: { title: { text: 'Height (cm)' } },
        yaxis: { title: { text: 'Weight (kg)' } },
      },
    },
  },
  {
    id: 'scatter-price-demand',
    family: 'scatter',
    request: 'Plot units sold against price as points.',
    dataset: demand,
    expect: {
      types: ['scatter'],
      columns: { x: 'price', y: 'units' },
      insight: { correlation: 'negative' },
    },
    reference: {
      express: 'scatter',
      dataset: 'demand',
      ...withDataset(demand),
      x: 'price',
      y: 'units',
    },
  },
  {
    id: 'scatter-bubbles',
    family: 'scatter',
    request:
      'Bubble chart: GDP on x, happiness on y, bubble size by population, and the city names on hover.',
    dataset: cities,
    expect: {
      types: ['scatter'],
      columns: { x: 'gdp', y: 'happiness', 'marker.size': 'population', text: 'city' },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: cities.columns['gdp'],
          y: cities.columns['happiness'],
          text: cities.columns['city'],
          marker: { size: cities.columns['population'], sizemode: 'area', sizeref: 0.02 },
        },
      ],
    },
  },
  {
    id: 'scatter-species',
    family: 'scatter',
    request: 'Scatter of petal width against petal length, coloured by species.',
    dataset: iris,
    expect: {
      types: ['scatter'],
      columns: { x: 'petal_length', y: 'petal_width' },
      groupBy: 'species',
    },
    reference: {
      express: 'scatter',
      dataset: 'flowers',
      ...withDataset(iris),
      x: 'petal_length',
      y: 'petal_width',
      color: 'species',
    },
  },
  {
    id: 'scatter-gl-latency',
    family: 'scatter',
    request: 'Plot latency in ms per minute with lines and markers.',
    dataset: latency,
    expect: {
      types: ['scatter|scattergl'],
      columns: { x: 'minute', y: 'ms' },
      insight: { trend: 'falls' },
    },
    reference: {
      data: [
        {
          type: 'scatter',
          mode: 'lines+markers',
          x: latency.columns['minute'],
          y: latency.columns['ms'],
        },
      ],
    },
  },

  // --- histogram ---
  {
    id: 'histogram-ages',
    family: 'histogram',
    request: 'Histogram of customer ages.',
    dataset: ages,
    expect: { types: ['histogram'], columns: { x: 'age' } },
    reference: { data: [{ type: 'histogram', x: ages.columns['age'] }] },
  },
  {
    id: 'histogram-responses-bins',
    family: 'histogram',
    request: 'Show the distribution of response times as a histogram with about 10 bins.',
    dataset: responseTimes,
    expect: { types: ['histogram'], columns: { x: 'ms' } },
    reference: {
      express: 'histogram',
      dataset: 'responses',
      ...withDataset(responseTimes),
      x: 'ms',
      nbins: 10,
    },
  },
  {
    id: 'histogram-horizontal-scores',
    family: 'histogram',
    request: 'Horizontal histogram of exam scores (bars going right).',
    dataset: scores,
    expect: { types: ['histogram'], columns: { y: 'score' } },
    reference: { data: [{ type: 'histogram', y: scores.columns['score'] }] },
  },

  // --- box ---
  {
    id: 'box-salaries',
    family: 'box',
    request: 'Box plot of salary by department.',
    dataset: salaries,
    expect: {
      types: ['box'],
      columns: { x: 'department', y: 'salary' },
      insight: { highest: 'Eng' },
    },
    reference: {
      data: [{ type: 'box', x: salaries.columns['department'], y: salaries.columns['salary'] }],
    },
  },
  {
    id: 'box-sleep-groups',
    family: 'box',
    request: 'Compare hours of sleep for the coffee and tea groups with one box each.',
    dataset: sleep,
    expect: {
      types: ['box'],
      columns: { y: 'hours' },
      groupBy: 'group',
      insight: { highest: 'Tea' },
    },
    reference: {
      express: 'box',
      dataset: 'sleep',
      ...withDataset(sleep),
      x: 'group',
      y: 'hours',
      color: 'group',
    },
  },
  {
    id: 'violin-laps',
    family: 'box',
    request: 'Violin plot of lap times per driver.',
    dataset: lapTimes,
    expect: {
      types: ['violin'],
      columns: { x: 'driver', y: 'seconds' },
      insight: { highest: 'Ben' },
    },
    reference: {
      data: [{ type: 'violin', x: lapTimes.columns['driver'], y: lapTimes.columns['seconds'] }],
    },
  },

  // --- pie and parts of a whole ---
  {
    id: 'pie-browsers',
    family: 'pie',
    request: 'Pie chart of browser market share.',
    dataset: share,
    expect: {
      types: ['pie'],
      columns: { labels: 'browser', values: 'share' },
      insight: { largest: ['Chrome'] },
    },
    reference: {
      data: [{ type: 'pie', labels: share.columns['browser'], values: share.columns['share'] }],
    },
  },
  {
    id: 'donut-budget',
    family: 'pie',
    request: 'Donut chart of the monthly budget by item.',
    dataset: budget,
    expect: {
      types: ['pie'],
      columns: { labels: 'item', values: 'amount' },
      insight: { largest: ['Rent'] },
    },
    reference: {
      express: 'pie',
      dataset: 'budget',
      ...withDataset(budget),
      names: 'item',
      values: 'amount',
      hole: 0.5,
    },
  },
  {
    id: 'treemap-org',
    family: 'pie',
    request: 'Treemap of people per team, with Backend and Frontend inside Engineering.',
    dataset: org,
    expect: { types: ['treemap'], columns: { labels: 'team', parents: 'parent' } },
    reference: {
      data: [
        {
          type: 'treemap',
          labels: org.columns['team'],
          parents: org.columns['parent'],
          values: org.columns['people'],
        },
      ],
    },
  },
  {
    id: 'sunburst-org',
    family: 'pie',
    request:
      'Sunburst of the teams, with Backend and Frontend inside Engineering, sized by people.',
    dataset: org,
    expect: { types: ['sunburst'], columns: { labels: 'team', parents: 'parent' } },
    reference: {
      data: [
        {
          type: 'sunburst',
          labels: org.columns['team'],
          parents: org.columns['parent'],
          values: org.columns['people'],
        },
      ],
    },
  },

  // --- heatmap and grids ---
  {
    id: 'heatmap-commits',
    family: 'heatmap',
    request:
      'Heatmap of commits by weekday (rows) and hour (columns). The commits column lists Mon first, then Tue, then Wed, four hours each.',
    dataset: grid,
    expect: {
      types: ['heatmap'],
      columns: { x: 'hour', y: 'weekday' },
      insight: { highest: 'Tue' },
    },
    reference: {
      data: [
        {
          type: 'heatmap',
          x: grid.columns['hour'],
          y: grid.columns['weekday'],
          z: [
            [3, 7, 5, 2],
            [4, 9, 12, 3],
            [2, 6, 4, 1],
          ],
        },
      ],
    },
  },
  {
    id: 'heatmap-correlations',
    family: 'heatmap',
    request:
      'Show this correlation matrix as a heatmap with a diverging colour scale from -1 to 1.',
    dataset: correlations,
    expect: { types: ['heatmap'], columns: { x: 'metric', y: 'metric' } },
    reference: {
      data: [
        {
          type: 'heatmap',
          x: correlations.columns['metric'],
          y: correlations.columns['metric'],
          z: [
            correlations.columns['cpu'],
            correlations.columns['memory'],
            correlations.columns['disk'],
          ],
          zmin: -1,
          zmax: 1,
          colorscale: 'RdBu',
        },
      ],
    },
  },
  {
    id: 'contour-elevation',
    family: 'heatmap',
    request: 'Contour plot of height over the x/y grid.',
    dataset: elevation,
    expect: { types: ['contour'] },
    reference: {
      data: [
        {
          type: 'contour',
          x: [0, 1, 2, 3],
          y: [0, 1, 2],
          z: [
            [1, 2, 3, 2],
            [2, 4, 6, 4],
            [1, 3, 4, 2],
          ],
        },
      ],
    },
  },
  {
    id: 'histogram2d-taxi',
    family: 'heatmap',
    request: 'Two-dimensional histogram (density heatmap) of fare against trip distance.',
    dataset: taxi,
    expect: { types: ['histogram2d|histogram2dcontour'], columns: { x: 'distance', y: 'fare' } },
    reference: {
      express: 'densityHeatmap',
      dataset: 'trips',
      ...withDataset(taxi),
      x: 'distance',
      y: 'fare',
    },
  },

  // --- 3D ---
  {
    id: 'scatter3d-points',
    family: '3d',
    request: 'Plot these points in 3D.',
    dataset: points3d,
    expect: { types: ['scatter3d'], columns: { x: 'x', y: 'y', z: 'z' } },
    reference: {
      data: [
        {
          type: 'scatter3d',
          mode: 'markers',
          x: points3d.columns['x'],
          y: points3d.columns['y'],
          z: points3d.columns['z'],
        },
      ],
    },
  },
  {
    id: 'surface-elevation',
    family: '3d',
    request: 'Show the height grid as a 3D surface.',
    dataset: elevation,
    expect: { types: ['surface'] },
    reference: {
      data: [
        {
          type: 'surface',
          z: [
            [1, 2, 3, 2],
            [2, 4, 6, 4],
            [1, 3, 4, 2],
          ],
        },
      ],
    },
  },
  {
    id: 'line3d-helix',
    family: '3d',
    request: 'Draw the helix as a 3D line.',
    dataset: helix,
    expect: { types: ['scatter3d'], columns: { x: 'x', y: 'y', z: 'z' } },
    reference: {
      express: 'line3d',
      dataset: 'helix',
      ...withDataset(helix),
      x: 'x',
      y: 'y',
      z: 'z',
    },
  },
  {
    id: 'mesh3d-tetrahedron',
    family: '3d',
    request: 'Draw the tetrahedron as a 3D mesh using the i, j, k triangle indices.',
    dataset: mesh,
    expect: { types: ['mesh3d'], columns: { x: 'x', y: 'y', z: 'z', i: 'i', j: 'j', k: 'k' } },
    reference: {
      data: [{ type: 'mesh3d', ...mesh.columns }],
    },
  },

  // --- finance ---
  {
    id: 'candlestick-stock',
    family: 'finance',
    request: 'Candlestick chart of the stock prices.',
    dataset: stock,
    expect: {
      types: ['candlestick'],
      columns: { x: 'date', open: 'open', high: 'high', low: 'low', close: 'close' },
      insight: { change: 'up' },
    },
    reference: {
      data: [
        {
          type: 'candlestick',
          x: stock.columns['date'],
          open: stock.columns['open'],
          high: stock.columns['high'],
          low: stock.columns['low'],
          close: stock.columns['close'],
        },
      ],
    },
  },
  {
    id: 'ohlc-fund',
    family: 'finance',
    request: 'OHLC bar chart of the fund prices.',
    dataset: falling,
    expect: {
      types: ['ohlc'],
      columns: { x: 'date', open: 'open', high: 'high', low: 'low', close: 'close' },
      insight: { change: 'down' },
    },
    reference: {
      ...withDataset(falling),
      data: [
        {
          type: 'ohlc',
          dataset: 'fund',
          x: '@date',
          open: '@open',
          high: '@high',
          low: '@low',
          close: '@close',
        },
      ],
    },
  },
  {
    id: 'waterfall-cashflow',
    family: 'finance',
    request: 'Waterfall chart of the cash flow steps, ending with a total.',
    dataset: cashflow,
    expect: { types: ['waterfall'] },
    reference: {
      data: [
        {
          type: 'waterfall',
          x: [...(cashflow.columns['step'] as Column), 'Total'],
          y: [...(cashflow.columns['amount'] as Column), 0],
          measure: ['relative', 'relative', 'relative', 'relative', 'total'],
        },
      ],
    },
  },
  {
    id: 'indicator-revenue',
    family: 'finance',
    request:
      'A big-number indicator showing the latest monthly revenue, with the change from the month before.',
    dataset: revenue,
    expect: { types: ['indicator'], insight: { change: 'up' } },
    reference: {
      data: [
        {
          type: 'indicator',
          mode: 'number+delta',
          value: 38,
          delta: { reference: 33 },
          title: { text: 'Revenue in Dec' },
        },
      ],
    },
  },

  // --- maps ---
  {
    id: 'scattergeo-capitals',
    family: 'map',
    request: 'Show the capitals on a world map, sized by population.',
    dataset: capitals,
    expect: {
      types: ['scattergeo'],
      columns: { lat: 'lat', lon: 'lon', 'marker.size': 'population' },
    },
    reference: {
      data: [
        {
          type: 'scattergeo',
          lat: capitals.columns['lat'],
          lon: capitals.columns['lon'],
          text: capitals.columns['city'],
          marker: { size: capitals.columns['population'], sizemode: 'area', sizeref: 0.02 },
        },
      ],
    },
  },
  {
    id: 'choropleth-coffee',
    family: 'map',
    request: 'World map shading each country by coffee consumed per person.',
    dataset: countries,
    expect: {
      types: ['choropleth'],
      columns: { locations: 'iso3', z: 'coffee_kg' },
      insight: { largest: ['Brazil', 'BRA'] },
    },
    reference: {
      express: 'choropleth',
      dataset: 'countries',
      ...withDataset(countries),
      locations: 'iso3',
      color: 'coffee_kg',
    },
  },
  {
    id: 'linegeo-route',
    family: 'map',
    request: 'Draw the flight route between the stops as a line on a map.',
    dataset: route,
    expect: { types: ['scattergeo'], columns: { lat: 'lat', lon: 'lon' } },
    reference: {
      data: [
        {
          type: 'scattergeo',
          mode: 'lines+markers',
          lat: route.columns['lat'],
          lon: route.columns['lon'],
          text: route.columns['stop'],
        },
      ],
    },
  },
  {
    id: 'scattergeo-quakes',
    family: 'map',
    request: 'Map the earthquakes, coloured by magnitude with a colour bar.',
    dataset: quakes,
    expect: { types: ['scattergeo'], columns: { lat: 'lat', lon: 'lon' } },
    reference: {
      express: 'scatterGeo',
      dataset: 'quakes',
      ...withDataset(quakes),
      lat: 'lat',
      lon: 'lon',
      color: 'magnitude',
    },
  },
  ...SPECIALTY_TASKS,
  ...FIELD_TASKS,
  ...CONFIGURATION_TASKS,
  ...CARTESIAN_TASKS,
  ...STATISTICAL_TASKS,
  ...HIERARCHY_AND_TABLE_TASKS,
  ...GEOGRAPHIC_TASKS,
  ...INTEROP_TASKS,
  ...OPTIONAL_TRACE_TASKS,
];

/** The families in the order reports list them. */
export const FAMILIES: readonly Family[] = [
  'line',
  'bar',
  'scatter',
  'histogram',
  'box',
  'pie',
  'heatmap',
  '3d',
  'finance',
  'map',
  'polar',
  'multivariate',
  'flow',
  'graph',
  'table',
];
