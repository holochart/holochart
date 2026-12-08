/**
 * Client-only runtime for `<Example>`: the example registry and the highlighted sources. Imported
 * dynamically from the component after mount, so neither three.js nor any example module is
 * bundled into (or executed during) server-side rendering.
 */
export { loadExample } from '@mk7s/holochart-examples/index.ts';
export type { ExampleHandle, ExampleModule } from '@mk7s/holochart-examples/_lib/types.ts';
import { getChart } from '@mk7s/holochart';

export function getExampleChart(stage: HTMLElement) {
  const direct = getChart(stage);
  if (direct) return direct;
  // Some demos place each chart in a child panel instead of using the stage as its element.
  for (const element of stage.querySelectorAll<HTMLElement>('*')) {
    const chart = getChart(element);
    if (chart) return chart;
  }
  return undefined;
}
