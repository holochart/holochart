import '@mk7s/holochart/distributions';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { DAYS, LEAD, SEASONS } from './analysis.mts';
import { mount } from './ui.mts';

/**
 * Fifty line charts in the height of one (`horizon`): each row is a season's running total of
 * cyclone energy, less the average total by the same day. Red rows ran ahead of the average, blue
 * ones behind; darker bands are further away from it.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: fifty seasons against the average',
  description:
    'Running cyclone energy of each Atlantic season from 1975 to 2024 against the average, as a horizon chart with a row per year.',
  tags: ['demo', 'horizon', 'time-series', 'weather', 'hurricanes'],
  size: { width: 960, height: 760 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  // The first row is at the bottom: list the newest season first to read downwards in time.
  const seasons = [...SEASONS].reverse();
  return mount(el, (narrow) => ({
    data: [
      {
        type: 'horizon',
        name: 'Energy',
        x: DAYS.map((day) => Date.UTC(2023, 0, 1 + day)),
        y: seasons.map((s) => String(s.year)),
        z: [...LEAD].reverse(),
        bands: 4,
        rowgap: 0.06,
        positive: { color: '#ea2a37' },
        negative: { color: '#5e74d5' },
        hovertemplate: '<b>%{y}</b>, %{x|%b %-d}<br>%{z:+.0f} against the average<extra></extra>',
      },
    ],
    layout: {
      title: { text: narrow ? '' : 'Ahead of an average season, or behind it' },
      showlegend: false,
      margin: { l: 48, t: narrow ? 24 : 52 },
      xaxis: { type: 'date', tickformat: '%b', dtick: 'M1', showgrid: false },
      yaxis: {
        type: 'category',
        showgrid: false,
        tickvals: seasons.filter((s) => s.year % 5 === 0).map((s) => String(s.year)),
      },
    },
  }));
}
