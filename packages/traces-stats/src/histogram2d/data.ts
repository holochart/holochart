import type { FullTrace } from '@mk7s/holochart-core';
import type { Histogram2dAxisBins, Histogram2dCalc } from './binning.ts';

const EMPTY_AXIS: Histogram2dAxisBins = {
  count: 0,
  edges: new Float64Array(0),
  calcEdges: new Float64Array(0),
  centers: new Float64Array(0),
  ranges: new Float64Array(0),
  type: 'linear',
  uniform: true,
};

/** An empty calc (no axes, no data, or too many cells). */
export function emptyHistogram2dCalc(): Histogram2dCalc {
  return {
    x: EMPTY_AXIS,
    y: EMPTY_AXIS,
    nx: 0,
    ny: 0,
    z: new Float64Array(0),
    zExtent: [NaN, NaN],
    cellStart: new Uint32Array(1),
    cellPoints: new Uint32Array(0),
    binned: 0,
    histfunc: 'count',
  };
}

/** The data `histfunc` aggregates: `z`, else a `marker.color` array (Plotly). */
export function aggregationData(trace: FullTrace): ArrayLike<unknown> | undefined {
  const z = trace['z'];
  if (z !== undefined && z !== null && typeof z === 'object' && 'length' in z) {
    return z as ArrayLike<unknown>;
  }
  const color = (trace['marker'] as { color?: unknown } | undefined)?.color;
  return color !== null && typeof color === 'object' && 'length' in color
    ? (color as ArrayLike<unknown>)
    : undefined;
}
