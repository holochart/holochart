import type { FullTrace } from '@mk7s/holochart-core';
import { numberIn, type CellLayout } from '../shared/hierarchy-rect/geometry.ts';
import { treemapPartition, type TreemapPacking } from './tiling.ts';

function flags(trace: FullTrace, key: string): string {
  const v = (trace['tiling'] as Record<string, unknown> | undefined)?.[key];
  return typeof v === 'string' ? v : '';
}

/** The treemap partition of a trace (Plotly's `partition` options from `tiling` and `marker.pad`). */
export const treemapCells: CellLayout = (entry, trace, width, height) => {
  const tiling = trace['tiling'] as Record<string, unknown> | undefined;
  const pad = (trace['marker'] as { pad?: unknown } | undefined)?.pad;
  const flip = flags(trace, 'flip');
  return treemapPartition(entry, width, height, {
    packing: (tiling?.['packing'] as TreemapPacking | undefined) ?? 'squarify',
    squarifyratio: numberIn(tiling, 'squarifyratio') || 1,
    flipX: flip.includes('x'),
    flipY: flip.includes('y'),
    pad: {
      inner: numberIn(tiling, 'pad'),
      top: numberIn(pad, 't'),
      left: numberIn(pad, 'l'),
      right: numberIn(pad, 'r'),
      bottom: numberIn(pad, 'b'),
    },
  });
};
