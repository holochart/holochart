/**
 * What the polar and ternary subplots have in common (plan E11.4, CHART-3): a region drawn around a
 * center in the overlay, with a view that drags change in place. Positions, clipping, fills and the
 * scatter views and hover of `scatterpolar` work on this, so `scatterternary` shares them.
 *
 * Geometric px have the subplot's center at the origin and y up.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { ScatterCalc } from '@mk7s/holochart-traces-basic';
import type { PolarRegion, RegionTester } from './geometry.ts';

/** A laid-out subplot of either kind. `K` is what its traces' calc holds for each point. */
export interface PlanarSubplot<
  K extends { readonly length: number } = { readonly length: number },
> {
  readonly id: string;
  /** Center, container px. */
  readonly cx: number;
  readonly cy: number;
  /** Incremented by every view change: views and caches compare it. */
  readonly version: number;
  readonly region: PolarRegion;
  readonly tester: RegionTester;
  inside(x: number, y: number): boolean;
  /** Write the geometric px of every point (NaN where it can't be placed). */
  place(coords: K, x: Float64Array, y: Float64Array): void;
  /** Call `fn` after every view change; returns the unsubscribe function. */
  onChange(fn: () => void): () => void;
}

/** What the calc of a trace on such a subplot carries. */
export interface PlanarCalc<K extends { readonly length: number } = { readonly length: number }> {
  readonly coords: K;
  /** Set by the subplots' `crossTraceLayout`. */
  subplot: PlanarSubplot<K> | undefined;
  /** `fill: 'tonext'`: the previous scatter trace on the subplot. */
  previous?: { readonly calc: PlanarCalc<K>; readonly trace: FullTrace; readonly index: number };
}

/** The calc of a scatter trace on such a subplot. */
export interface PlanarScatterCalc<
  K extends { readonly length: number } = { readonly length: number },
> extends PlanarCalc<K> {
  /** Drawn marker diameters in px (one value, or per point), as scatter's calc gives them. */
  readonly markerSize: ScatterCalc['markerSize'];
  readonly ppad: ScatterCalc['ppad'];
}

/** Subscribers to view changes, for the subplot classes. */
export class ViewListeners {
  readonly #listeners = new Set<() => void>();

  add(fn: () => void): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  notify(): void {
    for (const fn of [...this.#listeners]) fn();
  }
}
