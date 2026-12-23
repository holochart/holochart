import {
  createChart,
  createChartRegistry,
  type Chart,
} from '../../../../packages/runtime/src/index.ts';
import { scatter } from '../../../../packages/traces-basic/src/index.ts';
import { histogram2d } from '../../../../packages/traces-stats/src/index.ts';
import { axesComponent } from '../../../../packages/components/src/index.ts';
import type { CaseId } from './policy.ts';

declare global {
  interface Window {
    __ciBench: {
      run(
        samples: number,
        /** The cases to measure: all without it. */
        only?: readonly CaseId[],
      ): Promise<{ renderer: string; cases: { id: CaseId; samples: number[] }[] }>;
    };
  }
}
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

window.__ciBench = {
  async run(samples, only) {
    const wanted = (id: CaseId) => !only || only.includes(id);
    const host = document.getElementById('chart')!;
    const registry = createChartRegistry().register(scatter, histogram2d, axesComponent);
    const results: { id: CaseId; samples: number[] }[] = [];
    let renderer = '';
    let chart: Chart | undefined;
    async function measure(
      id: CaseId,
      work: (i: number) => unknown | PromiseLike<unknown>,
      { warmup = 2, count = samples } = {},
    ) {
      if (!wanted(id)) return;
      const values: number[] = [];
      for (let i = 0; i < count + warmup; i++) {
        await frame();
        const before = performance.now();
        await work(i);
        const elapsed = performance.now() - before;
        if (i >= warmup) values.push(Math.max(elapsed, 0.001));
      }
      results.push({ id, samples: values });
    }
    try {
      const charts = [
        { count: 100_000, ids: ['scatter.calc.100k', 'histogram2d.calc.100k'] },
        { count: 1_000_000, ids: ['scatter.calc.1m', 'scatter.pan.1m', 'cartesian.layout.1m'] },
      ] as const;
      for (const { count, ids } of charts) {
        if (!ids.some(wanted)) continue;
        const x = Float64Array.from({ length: count }, (_, i) => i % 1000);
        const y = Float64Array.from(
          { length: count },
          (_, i) => ((i * 16807) % 2147483647) / 2147483647,
        );
        chart = createChart(
          host,
          {
            data: [{ type: 'scatter', mode: 'markers', x, y, marker: { size: 2 } }],
            layout: {
              width: 640,
              height: 400,
              showlegend: false,
              xaxis: { range: [0, 1000], showticklabels: false },
              yaxis: { range: [0, 1], showticklabels: false },
            },
            config: {
              staticPlot: true,
              responsive: false,
              worker: false,
              a11y: { summaries: false, dataTable: false },
            },
          },
          { registry },
        );
        await chart.ready;
        const gl = chart.three.renderer.getContext();
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        renderer = String(
          debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        );
        const context = {
          fullLayout: chart.fullLayout!,
          index: 0,
          xaxis: chart.axes.get('x'),
          yaxis: chart.axes.get('y'),
        };
        // Calc shares a Float64Array column as it is, in no time at all. Plain arrays, what most
        // figures hold, make it convert the coordinates; the chart keeps its typed columns.
        const plain = { ...chart.fullData[0]!, x: Array.from(x), y: Array.from(y) };
        await measure(count === 100_000 ? 'scatter.calc.100k' : 'scatter.calc.1m', () =>
          scatter.calc!(plain, context),
        );
        if (count === 100_000) {
          // Use the real defaults/axes of a histogram chart, not scatter defaults for its bin options.
          await chart.react({
            data: [{ type: 'histogram2d', x, y }],
            layout: {
              width: 640,
              height: 400,
              showlegend: false,
              xaxis: { showticklabels: false },
              yaxis: { showticklabels: false },
            },
            config: {
              staticPlot: true,
              worker: false,
              a11y: { summaries: false, dataTable: false },
            },
          });
          const histContext = {
            fullLayout: chart.fullLayout!,
            index: 0,
            xaxis: chart.axes.get('x'),
            yaxis: chart.axes.get('y'),
          };
          // A 5 ms case that garbage collection and JIT tiering move by 40% at 2 warm-ups and 7
          // samples (first samples 14 to 18 ms, then 4 to 6 ms). More of both are cheap here; the
          // 1M-point cases redraw between samples and keep the defaults.
          await measure(
            'histogram2d.calc.100k',
            () => histogram2d.calc!(chart!.fullData[0]!, histContext),
            { warmup: 8, count: Math.max(samples, 21) },
          );
        } else {
          await measure('scatter.pan.1m', (i) =>
            chart!.previewRanges({ x: [i * 10, i * 10 + 500] }),
          );
          await measure('cartesian.layout.1m', (i) =>
            chart!.relayout({ 'xaxis.range': [i * 10, i * 10 + 500] }),
          );
        }
        chart.destroy();
        chart = undefined;
      }
      return { renderer, cases: results };
    } finally {
      chart?.destroy();
    }
  },
};
