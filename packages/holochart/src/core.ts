/** An ESM starting point with cartesian axes and title, but no registered traces. */
import { axesComponent, titleComponent } from '@mk7s/holochart-components';
import type { FigureInput } from '@mk7s/holochart-core';
import {
  createChart as mount,
  register,
  type Chart,
  type ChartOptions,
} from '@mk7s/holochart-runtime';

register(axesComponent, titleComponent);

/**
 * Trace types contributed by the single-trace entry points included in a TypeScript program.
 * @public
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- Augmented by installed trace subpaths.
export interface RegisteredTraceTypes {}

/** A figure built from the traces imported in this TypeScript program. @public */
export type Figure = FigureInput<RegisteredTraceTypes[keyof RegisteredTraceTypes]>;

/** Create a chart using traces registered by the application's side-effect imports. @public */
export const createChart: (el: HTMLElement, figure?: Figure, options?: ChartOptions) => Chart =
  mount;

export { getChart } from '@mk7s/holochart-runtime';
export type { Chart, ChartOptions } from '@mk7s/holochart-runtime';
