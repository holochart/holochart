/**
 * Client-only runtime for `<Example>`: the example registry and the highlighted sources. Imported
 * dynamically from the component after mount, so neither three.js nor any example module is
 * bundled into (or executed during) server-side rendering.
 */
import { isPlainObject } from '@mk7s/holochart-core';
import { getChart, type Chart } from '@mk7s/holochart';

export { loadExample } from '@mk7s/holochart-examples/index.ts';
export type { ExampleHandle, ExampleModule } from '@mk7s/holochart-examples/_lib/types.ts';

function* exampleCharts(stage: HTMLElement) {
  const direct = getChart(stage);
  if (direct) yield direct;
  // Some demos place each chart in a child panel instead of using the stage as its element.
  for (const element of stage.querySelectorAll<HTMLElement>('*')) {
    const chart = getChart(element);
    if (chart) yield chart;
  }
}

export function getExampleChart(stage: HTMLElement) {
  for (const chart of exampleCharts(stage)) return chart;
  return undefined;
}

function addShareButton(chart: Chart) {
  const config = chart.fullConfig;
  if (!config || config.untrusted || config.staticPlot || config.displayModeBar === false) return;
  if (config.shareable || (isPlainObject(chart.config) && chart.config['shareable'] === false))
    return;
  const modebar = chart.fullLayout?.['modebar'];
  const add = isPlainObject(modebar) && Array.isArray(modebar['add']) ? modebar['add'] : [];
  if (add.some((name) => typeof name === 'string' && name.toLowerCase() === 'share')) return;
  // Update the toolbar without re-mounting the chart or changing its view.
  return chart.relayout({ 'modebar.add': [...add, 'share'] });
}

export async function enableExampleSharing(stage: HTMLElement): Promise<void> {
  await Promise.allSettled(
    Array.from(exampleCharts(stage), (chart) => {
      // A live example can replace its figure with react. Destroying the chart clears the listener.
      chart.on('afterplot', () => void addShareButton(chart)?.catch(() => undefined));
      return addShareButton(chart);
    }),
  );
}
