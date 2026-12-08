/**
 * A small, SSR-safe entry for an HTML chart that starts on visibility or interaction.
 * @packageDocumentation
 */
import {
  registerElement,
  type ElementLoader,
  type HoloChartElementOptions,
} from './element/controller.ts';
import { mountFigure, neededModules } from './element/modules.ts';

export type { ElementChart, ElementLoader, HoloChartElementOptions } from './element/controller.ts';

const load: ElementLoader = async (figure) => {
  const needed = neededModules(figure);
  // Import the base only once a figure needs a live chart. Optional packs stay out of the
  // request graph unless the initial figure or its animation frames actually use them.
  const chart = await import('./index.ts');
  await Promise.all([
    needed.geo && import('./geo.ts'),
    needed.maps && import('./map.ts'),
    needed.graph && import('./graph.ts'),
    needed.decisiontree && import('./decisiontree.ts'),
    needed.distributions && import('./distributions.ts'),
  ]);
  return mountFigure(chart, figure, needed.types);
};

/** Register `<holo-chart>` once in the current browser. Safe to call or import on the server. @public */
export function defineHoloChart(options: HoloChartElementOptions = {}): void {
  registerElement(options.load ?? load, options.allowedOrigins);
}
