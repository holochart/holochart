import { componentsReady, createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';
import { exposeInteraction } from './spikes-hook.mts';

/**
 * `layout.timezone` with range breaks (CHART-8): New York market sessions, 09:30 to 16:00, as UTC
 * times across the start of daylight saving on Sunday 10 March 2024. Sessions start at 14:30 UTC
 * before it and 13:30 after it, and must be the same width, with ticks at each open.
 */
export const meta: ExampleMeta = {
  title: 'Time zone: market hours across a clock change',
  description: 'New York trading sessions with nights and weekends hidden, before and after DST.',
  tags: ['dev', 'axes', 'rangebreaks', 'date', 'timezone', 'scatter'],
  size: { width: 760, height: 380 },
  testTolerance: 0.004,
};

const DAY = 86_400_000;

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(29));
  const x: (number | null)[] = [];
  const y: (number | null)[] = [];
  let price = 100;
  for (let day = Date.UTC(2024, 2, 6); day < Date.UTC(2024, 2, 14); day += DAY) {
    if ([0, 6].includes(new Date(day).getUTCDay())) continue;
    const open = day + (day < Date.UTC(2024, 2, 10) ? 14.5 : 13.5) * 3_600_000;
    for (let k = 0; k < 26; k++) {
      price += normal() * 0.2;
      x.push(open + k * 15 * 60_000);
      y.push(Math.round(price * 100) / 100);
    }
    x.push(null);
    y.push(null);
  }

  const chart = createChart(el, {
    data: [{ type: 'scatter', mode: 'lines', x, y }],
    layout: {
      title: { text: 'New York sessions, 6 to 13 March 2024' },
      timezone: 'America/New_York',
      xaxis: {
        type: 'date',
        range: ['2024-03-06 14:30', '2024-03-13 20:00'],
        dtick: DAY,
        tick0: '2024-03-06 09:30',
        tickformat: '%a %H:%M',
        minor: { dtick: 3_600_000, ticks: 'outside' },
        ticks: 'outside',
        rangebreaks: [{ bounds: ['sat', 'mon'] }, { bounds: [16, 9.5], pattern: 'hour' }],
      },
    },
  });
  const dispose = exposeInteraction(chart);
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => {
      dispose();
      chart.destroy();
    },
  };
}
