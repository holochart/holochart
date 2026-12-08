import { createChart } from '@mk7s/holochart';
import type { ExampleHandle } from './types.ts';

declare global {
  interface Window {
    __startupPerf?: { generateMs: number; firstDrawMs: number };
  }
}
/** No data-generation cost: measure chart/context/text startup with a tiny trace or none. */
export function startupBaseline(
  el: HTMLElement,
  kind: 'empty' | 'heatmap' | 'surface',
): ExampleHandle {
  const z = [new Float64Array([-1, 0]), new Float64Array([1, 2])];
  const figure =
    kind === 'empty'
      ? { data: [] }
      : kind === 'heatmap'
        ? {
            data: [{ type: 'heatmap' as const, z, colorbar: { title: { text: 'amplitude' } } }],
            layout: { title: { text: '4096 × 4096 heatmap (16.7M cells)' } },
          }
        : {
            data: [
              {
                type: 'surface' as const,
                x: [-4, 4],
                y: [-4, 4],
                z,
                colorbar: { title: { text: 'z' } },
              },
            ],
            layout: {
              title: { text: '1024 × 1024 surface' },
              margin: { l: 10, r: 10, t: 40, b: 10 },
              scene: { aspectmode: 'manual' as const, aspectratio: { x: 1, y: 1, z: 0.4 } },
            },
          };
  const started = performance.now();
  const chart = createChart(el, figure);
  const perf = { generateMs: 0, firstDrawMs: NaN };
  window.__startupPerf = perf;
  return {
    renderer: chart.three.renderer,
    ready: chart.ready.then(() => {
      perf.firstDrawMs = performance.now() - started;
    }),
    dispose: () => chart.destroy(),
  };
}
