/**
 * `@mk7s/holochart/distributions`: the `ridgeline`, `horizon` and `beeswarm` traces for the full
 * bundle (backlog V3-C2). They are not part of `@mk7s/holochart` itself, so an app without them
 * does not pay for them; this entry registers them from `@mk7s/holochart-traces-stats` into the
 * shared registry (ADR-019) and re-exports their modules and types:
 *
 * ```ts
 * import * as Holochart from '@mk7s/holochart';
 * import '@mk7s/holochart/distributions';
 * ```
 *
 * A partial bundle registers them itself: `register(...tracesDistributions)`.
 */
import { register } from '@mk7s/holochart-runtime';
import { tracesDistributions } from '@mk7s/holochart-traces-stats';
// The module augmented below: in the program wherever this entry is (an augmentation adds none).
import type {} from './core.ts';
import type { TraceTypes } from './generated/figure.ts';

register(...tracesDistributions);

export {
  beeswarm,
  beeswarmAttributes,
  beeswarmDodge,
  beeswarmDodgeSlots,
  horizon,
  horizonAttributes,
  ridgeline,
  ridgelineAttributes,
  tracesDistributions,
  type BeeswarmCalc,
  type BeeswarmRow,
  type BeeswarmSide,
  type BeeswarmTrace,
  type BeeswarmTraceMarker,
  type BeeswarmTraceMarkerLine,
  type HorizonCalc,
  type HorizonRow,
  type HorizonTrace,
  type HorizonTraceNegative,
  type HorizonTracePositive,
  type RidgelineCalc,
  type RidgelineRow,
  type RidgelineTrace,
  type RidgelineTraceLine,
} from '@mk7s/holochart-traces-stats';

// With `@mk7s/holochart/core`, these trace types join its figures (`CoreFigure`, backlog PL-R2).
declare module '@mk7s/holochart/core' {
  interface CoreTraceTypes {
    beeswarm: TraceTypes['beeswarm'];
    horizon: TraceTypes['horizon'];
    ridgeline: TraceTypes['ridgeline'];
  }
}
