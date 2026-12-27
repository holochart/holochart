import { componentsReady, createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Time zones (CHART-8): hourly visits to a shop in New York, stored in UTC, over the weekend its
 * clocks went forward. `layout.timezone` puts ticks and hover labels on New York time, so the
 * morning rush is at 08:00 on every day; in UTC it moves from 13:00 to 12:00. The buttons switch
 * the zone with `relayout`; the data stays the same.
 */
export const meta: ExampleMeta = {
  title: 'Time series: time zones and daylight saving',
  description:
    'Hourly visits stored in UTC and shown on New York clocks across the start of daylight saving, with buttons for other time zones.',
  tags: ['time-series', 'date', 'line', 'scatter', 'timezone', 'updatemenus'],
  testTolerance: 0.004,
};

const HOUR = 3_600_000;
/** Midnight in New York on Friday 8 March 2024, and when its clocks went forward. */
const START = Date.UTC(2024, 2, 8, 5);
const CHANGE = Date.UTC(2024, 2, 10, 7);

const ZONES: [string, string][] = [
  ['New York', 'America/New_York'],
  ['London', 'Europe/London'],
  ['Tokyo', 'Asia/Tokyo'],
  ['UTC', 'UTC'],
];

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(310));
  const x: number[] = [];
  const y: number[] = [];
  for (let t = START; t < START + 5 * 24 * HOUR; t += HOUR) {
    const hour = ((t - START) / HOUR + (t >= CHANGE ? 1 : 0)) % 24;
    const rush = 90 * Math.exp(-((hour - 8) ** 2) / 3) + 55 * Math.exp(-((hour - 17) ** 2) / 6);
    x.push(t);
    y.push(Math.max(0, Math.round(rush + 6 + normal() * 3)));
  }

  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Visits',
        x,
        y,
        fill: 'tozeroy',
        hovertemplate: '%{x|%a %H:%M} (UTC%{x|%Z})<br>%{y} visits<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Visits per hour' },
      timezone: 'America/New_York',
      showlegend: false,
      margin: { t: 85 },
      xaxis: { type: 'date', dtick: 12 * HOUR, tickformat: '%H:%M\n%a %-d %b' },
      yaxis: { rangemode: 'tozero' },
      updatemenus: [
        {
          type: 'buttons',
          direction: 'right',
          x: 0,
          y: 1.02,
          xanchor: 'left',
          yanchor: 'bottom',
          buttons: ZONES.map(([label, timezone]) => ({
            label,
            method: 'relayout',
            args: [{ timezone }],
          })),
        },
      ],
    },
  });

  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
