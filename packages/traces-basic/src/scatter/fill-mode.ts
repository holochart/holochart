import type { FullTrace } from '@mk7s/holochart-core';

/** Plotly `fill`. */
export type FillMode = 'none' | 'tozeroy' | 'tozerox' | 'tonexty' | 'tonextx' | 'toself' | 'tonext';

/** Whether `mode` links to the previous trace (`tonext`, `tonextx`, `tonexty`). */
export function linksToPrevious(mode: unknown): boolean {
  return mode === 'tonext' || mode === 'tonextx' || mode === 'tonexty';
}

/** The fill mode of a trace (`'none'` when unset). */
export function fillMode(trace: FullTrace): FillMode {
  const fill = trace['fill'];
  return typeof fill === 'string' ? (fill as FillMode) : 'none';
}
