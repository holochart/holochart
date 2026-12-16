import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A horizon chart (V3-C2, `@mk7s/holochart/distributions`): 120 servers' latency against the
 * fleet's baseline over a day, one thin row each. Values above the baseline are blue, below red;
 * each row is folded into three bands, so a row 4 px tall still shows how far off it is. The
 * whole chart is at most six fills, whatever the number of rows.
 */
export const meta: ExampleMeta = {
  title: 'Horizon: 120 servers over a day',
  description:
    'Latency of 120 seeded servers against the fleet baseline, every five minutes for a day, folded into three bands per row.',
  tags: ['horizon', 'timeseries', 'many series', 'small multiples'],
  size: { width: 900, height: 640 },
};

const SERVERS = 120;
const STEPS = 288;

function latency() {
  const normal = gaussian(rng(7));
  const random = rng(8);
  const start = Date.UTC(2026, 10, 3);
  const x = Array.from({ length: STEPS }, (_, i) => new Date(start + i * 5 * 60_000).toISOString());
  const y: string[] = [];
  const z: number[][] = [];
  for (let s = 0; s < SERVERS; s++) {
    y.push(`srv-${String(s + 1).padStart(3, '0')}`);
    const row: number[] = [];
    let drift = 0;
    // Some servers have an incident: a jump and a slow recovery.
    const incident = random() < 0.18 ? 30 + Math.floor(random() * (STEPS - 60)) : -1;
    const amplitude = 4 + random() * 10;
    const phase = (random() - 0.5) * 40;
    for (let t = 0; t < STEPS; t++) {
      drift = drift * 0.92 + normal() * 0.35;
      const load = amplitude * Math.sin(((t - 96 + phase) / STEPS) * 2 * Math.PI);
      const spike = incident >= 0 && t >= incident ? 34 * Math.exp(-(t - incident) / 24) : 0;
      row.push(load + drift * 2 + spike);
    }
    z.push(row);
  }
  return { x, y, z };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'horizon',
        name: 'Latency vs baseline',
        ...latency(),
        bands: 3,
        // 6 ms a band: the daily swing reaches the second band, incidents fill the third.
        bandsize: 6,
        hovertemplate: '%{y} %{x|%H:%M}: %{z:+.1f} ms<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'p95 latency vs fleet baseline (ms), 120 servers' },
      yaxis: { showticklabels: false, showgrid: false, autorange: 'reversed', zeroline: false },
      xaxis: { showgrid: false },
      showlegend: false,
      margin: { l: 24 },
    },
    config: { responsive: true },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
