import type { FullTrace } from '@mk7s/holochart-core';

/**
 * Plotly ignores the `opacity` of an area filled to an axis or to another trace, and of the trace
 * before a `tonext…` one (plotly.js `scatter/cross_trace_defaults.js`): use `fillcolor`'s alpha.
 * The `holochart` look applies it.
 */
export function dropFillOpacity(fullData: readonly FullTrace[]): void {
  const last = new Map<string, FullTrace>();
  for (const trace of fullData) {
    if (trace.type !== 'scatter') continue;
    const subplot = `${String(trace['xaxis'])}${String(trace['yaxis'])}`;
    const fill = String(trace['fill'] ?? 'none');
    if (fill !== 'none' && fill !== 'toself') {
      delete trace['opacity'];
      if (fill.startsWith('tonext')) delete last.get(subplot)?.['opacity'];
    }
    last.set(subplot, trace);
  }
}
