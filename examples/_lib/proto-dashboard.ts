import { createChart } from '@mk7s/holochart';
import { registerFont } from '@mk7s/holochart-render';
import { useExampleFonts } from './fonts.ts';
import { registerProtoThemes } from './proto-themes.ts';
import { gaussian, rng } from './rng.ts';
import type { ExampleModule } from './types.ts';

/** Temporary: a dense 2×2 dashboard in a prototype theme, for review. Not committed. */
export function protoDashboard(theme: string): ExampleModule {
  return {
    meta: {
      title: `Proto dashboard: ${theme}`,
      description: 'Dense 2x2 dashboard for reviewing a candidate default look.',
      tags: ['proto'],
      size: { width: 900, height: 520 },
      testTolerance: 0.01,
    },
    run(el) {
      registerProtoThemes();
      useExampleFonts();
      const url = (f: string): string => new URL(`./fonts/${f}`, import.meta.url).href;
      for (const [file, weight, style] of [
        ['texgyreheros-regular.otf', 400, 'normal'],
        ['texgyreheros-bold.otf', 700, 'normal'],
        ['texgyreheros-italic.otf', 400, 'italic'],
        ['texgyreheros-bolditalic.otf', 700, 'italic'],
      ] as const) {
        registerFont({ family: 'TeX Gyre Heros', url: url(file), weight, style });
      }
      const normal = gaussian(rng(7));
      const t = Array.from({ length: 240 }, (_, i) => i);
      const series = ['api', 'auth', 'db', 'cache', 'queue', 'edge'].map((name, k) => {
        let v = 40 + k * 12;
        return {
          type: 'scatter',
          mode: 'lines',
          name,
          x: t,
          y: t.map(() => (v += normal() * 2.2)),
        };
      });
      const regions = ['us-e', 'us-w', 'eu-c', 'eu-w', 'ap-s', 'ap-n', 'sa-e', 'af-s', 'me-c', 'ca-c'];
      const bars = ['p50', 'p95', 'p99'].map((name, k) => ({
        type: 'bar',
        name,
        x: regions,
        y: regions.map(() => Math.round((20 + normal() * 4) * (1 + k * 0.8))),
        xaxis: 'x2',
        yaxis: 'y2',
      }));
      const px = Array.from({ length: 500 }, () => normal() * 10 + 50);
      const py = px.map((v) => v * 0.8 + normal() * 8);
      const scatter = {
        type: 'scatter',
        mode: 'markers',
        name: 'req',
        x: px,
        y: py,
        marker: { color: py, colorscale: undefined, size: 3 },
        xaxis: 'x3',
        yaxis: 'y3',
        showlegend: false,
      };
      const area = ['read', 'write', 'delete'].map((name, k) => ({
        type: 'scatter',
        mode: 'lines',
        name,
        stackgroup: 'io',
        x: t.slice(0, 120),
        y: t.slice(0, 120).map((i) => 10 + k * 6 + Math.sin(i / (8 + k * 3)) * 4 + normal()),
        xaxis: 'x4',
        yaxis: 'y4',
      }));
      const chart = createChart(el, {
        data: [...series, ...bars, scatter, ...area],
        layout: {
          template: theme,
          font: { family: 'TeX Gyre Heros' },
          title: { text: 'cluster/prod-eu · last 4h' },
          grid: { rows: 2, columns: 2, pattern: 'independent', xgap: 0.07, ygap: 0.16 },
          barmode: 'group',
          xaxis: { title: { text: 'min' } },
          yaxis: { title: { text: 'rps' } },
          yaxis2: { title: { text: 'ms' } },
          xaxis3: { title: { text: 'cpu %' } },
          yaxis3: { title: { text: 'mem %' } },
          xaxis4: { title: { text: 'min' } },
          yaxis4: { title: { text: 'MB/s' } },
          legend: { orientation: 'h', x: 0, y: 1.06, yanchor: 'bottom' },
        },
      });
      return {
        ready: chart.ready.then(() => undefined),
        renderer: chart.three.renderer,
        dispose: () => chart.destroy(),
      };
    },
  };
}
