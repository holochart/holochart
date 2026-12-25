import '@mk7s/holochart/auto';
import { createChart, figureFromJSON } from '@mk7s/holochart-runtime';
import { registerElement } from './element/register.ts';

export type { HoloChartElement, HoloChartEventMap } from './element/register.ts';

/**
 * Register the `<holo-chart>` element in the current browser. Calling this again, or in Node
 * during server rendering, is safe. The element loads the code of the chart types its figures use
 * (`@mk7s/holochart/auto`).
 *
 * @example
 * ```ts
 * import { defineHoloChart } from '@mk7s/holochart/element';
 *
 * defineHoloChart();
 * const el = document.createElement('holo-chart');
 * el.figure = { data: [{ type: 'bar', x: ['a', 'b'], y: [3, 5] }] };
 * document.body.append(el);
 * ```
 */
export function defineHoloChart(): void {
  registerElement(createChart, figureFromJSON, () => import('./element/startup.ts'));
}
