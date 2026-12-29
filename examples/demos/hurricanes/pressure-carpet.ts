import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { CATEGORIES, categoryOf, deepest, mph, PRESSURE_FIT } from './analysis.mts';
import { LOOK, mount } from './ui.mts';

/**
 * What pressure to expect at a given wind and latitude, as a `carpet`: a regression over every
 * reading of the fifty seasons, with a line for each wind and one for each latitude. Five storms are
 * on it twice, at their lowest pressure: `scattercarpet` puts a ring where the fit expects them, by
 * wind and latitude alone, and `scatter` a dot at the pressure they had.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: wind, latitude and pressure',
  description:
    'Expected pressure by wind and latitude as a carpet plot, with five hurricanes at their lowest pressure against what the fit expects.',
  tags: ['demo', 'carpet', 'scattercarpet', 'regression', 'weather', 'hurricanes'],
  size: { width: 960, height: 600 },
  testTolerance: 0.004,
};

const WINDS = [40, 60, 80, 100, 120, 140, 160];
const LATITUDES = [10, 20, 30, 40];
const STORMS = [
  ['Wilma', 2005],
  ['Andrew', 1992],
  ['Katrina', 2005],
  ['Sandy', 2012],
  ['Ophelia', 2017],
] as const;

/** The carpet's x only spreads its lines out: right with the wind, left with the latitude. */
const place = (wind: number, lat: number): number => wind - 2 * lat;

export function run(el: HTMLElement): ExampleHandle {
  const picks = STORMS.map(([name, season]) => deepest(name, season));
  const expected = picks.map((s) => PRESSURE_FIT.at(s.fix.wind, s.fix.lat));
  const x = picks.map(({ fix }) => place(fix.wind, fix.lat));
  const color = picks.map(({ fix }) => CATEGORIES[categoryOf(fix.wind)]!.color);
  return mount(el, (narrow) => ({
    data: [
      {
        type: 'carpet',
        a: WINDS,
        b: LATITUDES,
        x: LATITUDES.map((lat) => WINDS.map((wind) => place(wind, lat))),
        y: LATITUDES.map((lat) => WINDS.map((wind) => PRESSURE_FIT.at(wind, lat))),
        aaxis: {
          title: { text: 'Wind' },
          labelprefix: 'Wind ',
          ticksuffix: narrow ? '' : ' kt',
          color: '#8fa3e6',
          gridcolor: '#3c4a86',
        },
        baxis: {
          title: { text: 'Latitude' },
          labelprefix: 'Latitude ',
          ticksuffix: '° N',
          color: '#36b3a8',
          gridcolor: '#1f6b65',
        },
      },
      {
        type: 'scatter',
        mode: 'lines',
        x: x.flatMap((at) => [at, at, null]),
        y: picks.flatMap(({ fix }, i) => [expected[i]!, fix.pressure, null]),
        line: { color: LOOK.tick, width: 1.5, dash: 'dot' },
        hoverinfo: 'skip',
        showlegend: false,
      },
      {
        type: 'scattercarpet',
        name: 'Expected',
        mode: 'markers',
        a: picks.map(({ fix }) => fix.wind),
        b: picks.map(({ fix }) => fix.lat),
        customdata: expected,
        marker: { symbol: 'circle-open', size: 11, color: '#eceef4', line: { width: 1.5 } },
        hovertemplate: '%{customdata:.0f} mb expected at %{a} kt, %{b}° N<extra></extra>',
      },
      {
        type: 'scatter',
        name: 'Measured',
        mode: 'markers+text',
        x,
        y: picks.map(({ fix }) => fix.pressure),
        text: picks.map((s) => (narrow ? s.name : `${s.name} ${s.season}`)),
        textposition: picks.map(({ fix }, i) =>
          fix.pressure > expected[i]! ? 'top center' : 'bottom center',
        ),
        textfont: { color: '#eceef4', size: 12 },
        customdata: picks.map(({ fix }) => [fix.wind, mph(fix.wind), fix.lat]),
        marker: { size: 11, color },
        hovertemplate:
          '<b>%{y} mb</b> at %{customdata[0]} kt (%{customdata[1]} mph), ' +
          '%{customdata[2]}° N<extra>%{text}</extra>',
      },
    ],
    layout: {
      title: { text: narrow ? '' : 'The same wind needs a lower pressure farther north' },
      margin: { l: 64, t: narrow ? 40 : 72, b: 40, r: 24 },
      legend: { x: 1, xanchor: 'right', y: 1 },
      xaxis: { ticks: '', showticklabels: false, showgrid: false, zeroline: false },
      yaxis: { title: { text: 'Lowest pressure, millibars' }, zeroline: false },
    },
  }));
}
