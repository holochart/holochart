import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { CATEGORIES, categoryOf, COAST, HOUR, mph, storm, type Storm } from './analysis.mts';
import { LOOK, mountViews } from './ui.mts';

/**
 * Four storms that did not follow the arrows of `steering.ts`. The line is every fix; the markers,
 * one a day, are arrows turned away from the day before (`angleref: 'previous'`) in the color of
 * the wind at the time.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: storms that lost their way',
  description:
    'Tracks of Nadine, Leslie, Paulette and Ivan with an arrow for each day, colored by the strength of the wind.',
  tags: ['demo', 'line', 'arrows', 'map', 'weather', 'hurricanes', 'react'],
  size: { width: 960, height: 560 },
  testTolerance: 0.004,
};

const PICKS = {
  nadine: { of: () => storm('Nadine', 2012), x: [-62, -8], y: [14, 46] },
  leslie: { of: () => storm('Leslie', 2018), x: [-68, 0], y: [22, 58] },
  paulette: { of: () => storm('Paulette', 2020), x: [-72, -8], y: [10, 50] },
  ivan: { of: () => storm('Ivan', 2004), x: [-101, -18], y: [5, 45] },
};
type Pick = keyof typeof PICKS;

const daily = (s: Storm) => s.fixes.filter((fix) => (fix.t - s.fixes[0]!.t) % (24 * HOUR) === 0);
const date = (t: number): string =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function run(el: HTMLElement): ExampleHandle {
  const views = (Object.keys(PICKS) as Pick[]).map((value) => {
    const { name, season } = PICKS[value].of();
    return { value, text: `${name} ${season}` };
  });
  return mountViews(el, 'Storm', views, (pick, narrow) => {
    const { of, x, y } = PICKS[pick];
    const { name, season, fixes } = of();
    const days = daily(of());
    const color = days.map((fix) =>
      fix.tropical && fix.wind >= 34 ? CATEGORIES[categoryOf(fix.wind)]!.color : LOOK.tick,
    );
    const length = Math.round((fixes.at(-1)!.t - fixes[0]!.t) / (24 * HOUR));
    return {
      data: [
        {
          type: 'scatter',
          mode: 'lines',
          x: COAST.lon,
          y: COAST.lat,
          line: { color: '#4a4b5a', width: 1 },
          hoverinfo: 'skip',
          showlegend: false,
        },
        {
          type: 'scatter',
          mode: 'lines',
          x: fixes.map((fix) => fix.lon),
          y: fixes.map((fix) => fix.lat),
          line: { color: '#80838f', width: 1.5 },
          hoverinfo: 'skip',
          showlegend: false,
        },
        {
          type: 'scatter',
          mode: 'markers',
          name,
          x: days.map((fix) => fix.lon),
          y: days.map((fix) => fix.lat),
          text: days.map((fix) => `${date(fix.t)}: ${fix.wind} kt (${mph(fix.wind)} mph)`),
          marker: { symbol: 'arrow', size: 15, angleref: 'previous', color },
          hovertemplate: '%{text}<extra></extra>',
          showlegend: false,
        },
      ],
      layout: {
        title: { text: narrow ? '' : `${name}, ${season}: ${length} days, an arrow for each` },
        margin: { l: 44, r: 16, t: narrow ? 24 : 56, b: 36 },
        xaxis: { range: x, ticksuffix: '°', zeroline: false, showgrid: false },
        yaxis: { range: y, ticksuffix: '°', zeroline: false, showgrid: false },
      },
    };
  });
}
