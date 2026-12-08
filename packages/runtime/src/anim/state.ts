import type { Scale, SupplyDefaultsResult } from '@mk7s/holochart-core';
import type { Plan } from '../chart.ts';
import type { Easing } from './easing.ts';
import type { TargetFrame } from './frames.ts';
import type { Tween } from './interpolate.ts';
import type { FrameOptions, TransitionOptions } from './types.ts';

/** One animating attribute of a trace (`trace ≥ 0`) or of the layout (`trace = -1`). */
export interface Track {
  trace: number;
  readonly path: string;
  readonly tween: Tween;
  /** Its value doesn't change during the transition (snapped, or held): written once. */
  readonly constant: boolean;
  /** Animates in the phase `ordering` puts second: holds its old value, then snaps at the end. */
  held: boolean;
  /** Outside `ordering` (a component's own tween: a 3D camera): always animates. */
  readonly free?: boolean;
  /** The input value restored at the end (`null`: unset). */
  readonly end: unknown;
  /** The value written last; anything else there means another update replaced it. */
  last: unknown;
  dropped: boolean;
}

export interface Running {
  readonly tracks: Track[];
  readonly ease: Easing;
  readonly duration: number;
  start: number;
  started: boolean;
  settle(completed: boolean): void;
  /** Applied after the end values (a 3D → 2D morph swaps the 2D figure in). */
  after?: ((plan: Plan) => void) | undefined;
}

/** What is drawn when a transition starts. */
export interface Snapshot {
  readonly full: SupplyDefaultsResult;
  readonly axes: readonly {
    readonly id: string;
    readonly name: string;
    readonly type: string;
    readonly scale: Scale;
    readonly range: readonly [number, number];
  }[];
}

/** A frame in the queue (Plotly's `_frameQueue` entries). */
export interface Entry extends TargetFrame {
  readonly frameOpts: Required<FrameOptions>;
  readonly transitionOpts: Required<TransitionOptions>;
  /** The last frame of an `animate` call: settles its promise. */
  complete?: () => void;
  interrupt?: (error: Error) => void;
}
