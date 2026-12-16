import { isPlainObject } from '@mk7s/holochart-core';
import { describeDataFigure } from '@mk7s/holochart-runtime/describe-data';
import { loadRegistry } from './agent.ts';
import type { FigureDescription } from './browser.ts';
import { hasDataDescription } from './figure.ts';

/** Describe traces whose accessibility calculations are independent of the drawn view. */
export async function describePreparedData(json: string): Promise<FigureDescription | undefined> {
  const { data, layout } = JSON.parse(json) as { data: unknown[]; layout?: unknown };
  if (
    !data.every(
      (trace) =>
        isPlainObject(trace) &&
        hasDataDescription(trace['type']) &&
        typeof trace['geojson'] !== 'string' &&
        trace['styleRules'] === undefined,
    )
  )
    return;
  if (
    isPlainObject(layout) &&
    (layout['template'] === 'auto' ||
      layout['selections'] !== undefined ||
      Object.keys(layout).some((key) => /^[xy]axis\d*$/.test(key)))
  )
    return;
  const { h } = await loadRegistry();
  return describeDataFigure(h.figureFromJSON(json), h.registry);
}
