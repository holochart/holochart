import '@mk7s/holochart';
import { createChart } from '@mk7s/holochart-runtime';
import { registerElement } from './element/register.ts';

export type { HoloChartElement, HoloChartEventMap } from './element/register.ts';

/**
 * Register the `<holo-chart>` element in the current browser. Calling this again, or in Node
 * during server rendering, is safe.
 */
export function defineHoloChart(): void {
  registerElement(createChart);
}
