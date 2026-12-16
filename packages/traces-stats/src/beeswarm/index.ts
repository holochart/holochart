/**
 * The `beeswarm` trace (backlog V3-C2, V2-E19): one marker per sample along x, pushed along y
 * until no two overlap. Not part of the default bundle: register it with
 * `@mk7s/holochart/distributions` or `register(...tracesDistributions)`.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { beeswarmAttributes } from './attributes.ts';
import { beeswarmExtremes, calcBeeswarm, type BeeswarmCalc } from './calc.ts';
import { supplyBeeswarmDefaults } from './defaults.ts';
import { describeBeeswarm } from './describe.ts';
import { beeswarmHoverPoints, beeswarmSelectPoints } from './hover.ts';
import { beeswarmRenderer } from './plot.ts';

export { beeswarmAttributes } from './attributes.ts';
export {
  dodge,
  dodgeSlots,
  EXACT_DODGE_LIMIT,
  type BeeswarmCalc,
  type BeeswarmRow,
  type BeeswarmSide,
} from './calc.ts';

export const beeswarm: SyncTraceModule<BeeswarmCalc, typeof beeswarmAttributes.children> = {
  type: 'beeswarm',
  categories: ['cartesian', 'showLegend'],
  schema: beeswarmAttributes,
  meta: {
    description:
      'Beeswarm: one marker per sample along x, each placed at the free offset nearest its row so no two markers overlap. Placement is in screen pixels and is redone on zoom.',
    docsPage: 'beeswarm',
  },
  supplyDefaults: supplyBeeswarmDefaults,
  calc: calcBeeswarm,
  extremes: beeswarmExtremes,
  plot: beeswarmRenderer,
  hoverPoints: beeswarmHoverPoints,
  selectPoints: beeswarmSelectPoints,
  describe: describeBeeswarm,
  legendIcon: (trace) => {
    const marker = (trace['marker'] ?? {}) as { color?: string };
    return { kind: 'marker', marker: { color: marker.color, size: 8 } };
  },
};
