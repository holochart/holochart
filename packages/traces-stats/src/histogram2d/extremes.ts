import { linearExtremes, type TraceExtremes } from '@mk7s/holochart-runtime';
import type { Histogram2dCalc } from '../shared/binned-grid/binning.ts';

/** Autorange: the whole grid, edge to edge, without padding (Plotly heatmaps). */
export function histogram2dExtremes(calc: Histogram2dCalc): TraceExtremes {
  if (calc.nx === 0 || calc.ny === 0) return {};
  const x = calc.x.edges;
  const y = calc.y.edges;
  return {
    x: linearExtremes([x[0]!, x[calc.nx]!]),
    y: linearExtremes([y[0]!, y[calc.ny]!]),
  };
}
