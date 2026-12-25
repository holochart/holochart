/** The registry hook of `@mk7s/holochart/auto`: `/core`'s, and the trace types of the figure. */
import type { AnyFigure } from '@mk7s/holochart-core';
import type { ChartRegistry, OnDemandModules } from '@mk7s/holochart-runtime';
import { CORE_PARTS, has, onDemand } from './index.ts';
import { dataTraces, layoutTraces, loadTraces } from './traces.ts';

export const autoOnDemand: OnDemandModules = {
  ...onDemand,
  forFigure(registry, figure) {
    const traces = loadTraces(registry, dataTraces(figure));
    const parts = onDemand.forFigure(registry, figure);
    const rest = (): void | Promise<void> => loadTraces(registry, layoutTraces(registry, figure));
    return traces || parts ? Promise.all([traces, parts]).then(rest) : rest();
  },
};

/** What a complete check of the figure still needs, by the names `preload` takes. */
export function missingFor(registry: ChartRegistry, figure: AnyFigure): string[] {
  const types = [...dataTraces(figure), ...layoutTraces(registry, figure)];
  return [
    ...types.filter((type) => !registry.getTrace(type)),
    ...CORE_PARTS.filter((part) => !has(registry, part)),
  ];
}
