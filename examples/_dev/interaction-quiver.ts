import { createChart } from '@mk7s/holochart';
import type { InteractionHook } from './interaction-scatter.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Quiver interaction playground (CHART-7): hover along the shafts, box selection and zoom. Events are
 * logged to `window.__interaction.events`, which tests/interaction/quiver.spec.ts reads.
 *
 * The geometry is fixed: 500×400 px with 50 px margins, so x 0–10 spans 400 px and y 0–10 300 px.
 *
 * Not a visual test: its point is the pointer behavior, covered by the interaction suite.
 */
export const meta: ExampleMeta = {
  title: 'Interaction: quiver',
  description:
    'Hover, box selection and zoom of arrows; events are logged to window.__interaction.',
  tags: ['dev', 'quiver', 'interaction', 'no-visual-test'],
  size: { width: 500, height: 400 },
};

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'quiver',
        x: [1, 1, 6],
        y: [2, 8, 2],
        u: [4, 4, 0],
        v: [0, 0, 5],
        lengthmode: 'raw',
        marker: { color: '#ea2a37' },
      },
    ],
    layout: {
      margin: { l: 50, r: 50, t: 50, b: 50 },
      xaxis: { range: [0, 10] },
      yaxis: { range: [0, 10] },
    },
  });
  const hook: InteractionHook = { chart, events: [] };
  for (const name of ['hover', 'selected'] as const) {
    chart.on(name, (payload: unknown) => {
      const { points } = payload as { points: Record<string, unknown>[] };
      hook.events.push({
        name,
        payload: { points: points.map(({ pointNumber, u, v }) => ({ pointNumber, u, v })) },
      });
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
