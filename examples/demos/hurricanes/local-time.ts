import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { CATEGORIES, colorOf, mph, storm } from './analysis.mts';
import { LOOK, mountViews } from './ui.mts';

/**
 * Hurricane Milton on two clocks. The track is recorded in UTC, where the landfall falls on October
 * 10; `layout.timezone` puts the axis and the hover labels on Florida time, where it was still the
 * evening of the 9th. The data is the same in both views.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: Milton in local time',
  description:
    'Wind of Hurricane Milton in October 2024, recorded in UTC and shown in Florida time, with a toggle between the two.',
  tags: ['demo', 'line', 'date', 'timezone', 'time-series', 'weather', 'hurricanes', 'react'],
  size: { width: 960, height: 460 },
  testTolerance: 0.004,
};

/** When the center crossed the coast near Sarasota, from the National Hurricane Center. */
const LANDFALL = Date.UTC(2024, 9, 10, 0, 30);
const DAY = 86_400_000;

export function run(el: HTMLElement): ExampleHandle {
  const fixes = storm('Milton', 2024).fixes.filter((fix) => fix.t <= Date.UTC(2024, 9, 11));
  const zones = [
    { value: 'America/New_York', text: 'Florida' },
    { value: 'UTC', text: 'UTC' },
  ];
  return mountViews(el, 'Clock', zones, (timezone, narrow) => ({
    data: [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Milton',
        x: fixes.map((fix) => fix.t),
        y: fixes.map((fix) => fix.wind),
        customdata: fixes.map((fix) => [mph(fix.wind), fix.pressure]),
        line: { color: LOOK.zero, width: 2 },
        marker: {
          size: 9,
          color: fixes.map((fix) => (fix.wind < 34 ? LOOK.tick : colorOf(fix.wind))),
        },
        hovertemplate:
          '%{x|%a %b %-d, %H:%M}<br><b>%{y} kt</b> (%{customdata[0]} mph), ' +
          '%{customdata[1]} mb<extra></extra>',
        showlegend: false,
      },
    ],
    layout: {
      timezone,
      title: { text: narrow ? '' : 'Milton: 80 knots stronger in 24 hours' },
      margin: { t: narrow ? 24 : 64, r: narrow ? 16 : 56 },
      xaxis: {
        type: 'date',
        dtick: DAY,
        tickformat: narrow ? '%-d' : '%a %b %-d',
        ticklabelmode: 'period',
        showgrid: true,
      },
      yaxis: {
        title: { text: 'Highest sustained wind, knots' },
        range: [20, 172],
        tickvals: [34, 64, 83, 96, 113, 137],
        zeroline: false,
      },
      shapes: [
        {
          type: 'line',
          x0: LANDFALL,
          x1: LANDFALL,
          y0: 0,
          y1: 1,
          yref: 'paper',
          line: { color: '#eceef4', width: 1, dash: 'dash' },
        },
      ],
      annotations: [
        {
          x: LANDFALL,
          y: 162,
          xanchor: 'left',
          xshift: 6,
          showarrow: false,
          text: 'Landfall',
          font: { color: '#eceef4' },
        },
        ...CATEGORIES.map(({ short, color }, c) => ({
          xref: 'paper' as const,
          x: 1,
          xanchor: 'left' as const,
          xshift: 6,
          y: [34, 64, 83, 96, 113, 137][c]!,
          yanchor: 'bottom' as const,
          showarrow: false,
          text: short,
          font: { size: 11, color },
        })).filter(() => !narrow),
      ],
    },
  }));
}
