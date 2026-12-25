// `@mk7s/holochart/core` with per-type entries: the figure types narrow to the
// trace types imported. No other file of this fixture imports a per-type entry, so the program's
// `CoreTraceTypes` holds `scatter` and `bar` only.
import {
  createChart,
  preload,
  registry,
  type Chart,
  type CoreData,
  type CoreFigure,
} from '@mk7s/holochart/core';
import type { Figure } from '@mk7s/holochart/auto';
import '@mk7s/holochart/scatter';
import '@mk7s/holochart/bar';
import { validate, type Issue } from '@mk7s/holochart/validate';

export function lineChart(el: HTMLElement): Chart {
  const figure: CoreFigure = {
    data: [
      { type: 'scatter', x: [1, 2, 3], y: [2, 1, 3], mode: 'lines' },
      { type: 'bar', x: [1, 2, 3], y: [1, 1, 2], depth: 12 },
    ],
    layout: { title: { text: 'Core and two entries' } },
  };
  return createChart(el, figure);
}

// @ts-expect-error `pie` has no entry imported here, so it is not a trace of this program.
export const notImported: CoreData = { type: 'pie', values: [1, 2] };

/** `/auto` loads every type, so its figures take them all, whatever is imported. */
export const anyType: Figure = { data: [{ type: 'pie', values: [1, 2] }] };

/** The parts of the core that load on demand, fetched ahead, and the check with its own entry. */
export async function checked(figure: { data: CoreData[] }): Promise<Issue[]> {
  await preload(['legend', 'themes']);
  return validate(figure.data, {}, registry.core);
}
