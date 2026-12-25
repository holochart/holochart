import { createChart } from '@mk7s/holochart';
import type { InteractionHook } from './interaction-scatter.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Ternary interaction playground (CHART-3): hover labels, the zoom triangle (`dragmode: 'zoom'`),
 * panning (`'pan'`), box / lasso selection and the double-click reset. Every chart event is logged
 * to `window.__interaction.events`, which tests/interaction/ternary.spec.ts reads.
 *
 * The geometry is fixed so the tests can find points without internals: 560×460 px and margins that
 * leave a 400×(200·√3) px plot area at (80, 60), which the triangle fills: its corners are at
 * (280, 60), (80, 406.4) and (480, 406.4).
 *
 * Not a visual test: its point is the pointer behavior, covered by the interaction suite.
 */
export const meta: ExampleMeta = {
  title: 'Interaction: ternary',
  description:
    'Hover, zoom triangle, pan, box / lasso selection and double-click on a ternary subplot; events are logged to window.__interaction.',
  tags: ['dev', 'ternary', 'interaction', 'no-visual-test'],
  size: { width: 560, height: 460 },
};

const EVENTS = ['hover', 'click', 'doubleclick', 'relayout', 'relayouting', 'selected'] as const;

/** Keep what tests assert on (points without their trace objects). */
function summarize(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload;
  const { points } = payload as { points?: Record<string, unknown>[] };
  if (!Array.isArray(points)) return JSON.parse(JSON.stringify(payload)) as unknown;
  return {
    points: points.map(({ curveNumber, pointNumber, a, b, c }) => ({
      curveNumber,
      pointNumber,
      a,
      b,
      c,
    })),
  };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scatterternary',
        name: 'A',
        mode: 'markers',
        a: [60, 20, 20, 4],
        b: [20, 60, 20, 4],
        c: [20, 20, 60, 2],
        marker: { size: 12, color: '#ea2a37' },
      },
    ],
    layout: {
      margin: { l: 80, r: 80, t: 60, b: 53.6 },
      ternary: { sum: 100, aaxis: { title: { text: 'Clay' } } },
    },
  });
  const hook: InteractionHook = { chart, events: [] };
  for (const name of EVENTS) {
    chart.on(name, (payload: unknown) => {
      hook.events.push({ name, payload: summarize(payload) });
    });
  }
  window.__interaction = hook;
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      if (window.__interaction === hook) delete window.__interaction;
      chart.destroy();
    },
  };
}
