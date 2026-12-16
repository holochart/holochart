import * as hx from '@mk7s/holochart-express';
import type { ExpressFigure } from '@mk7s/holochart-express';
import type { FigureInput } from '@mk7s/holochart-core';
import type { ChartInput, Recipe } from './suggest.ts';

export function figureFor(input: ChartInput, recipe: Recipe): FigureInput {
  // chartInput constructs the appropriate options for each Express function. Calling the union
  // of their overloaded signatures directly would require options for *all* recipes at once.
  const make = hx[recipe.kind] as (
    rows: ChartInput['rows'],
    options: ChartInput['options'],
  ) => ExpressFigure;
  const figure = make(input.rows, input.options);
  if (recipe.density)
    for (const trace of figure.data) {
      trace['marker'] = {
        ...((trace['marker'] ?? {}) as object),
        aggregate: 'density',
        colorscale: 'Viridis',
      };
    }
  return { ...figure };
}
