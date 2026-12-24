import type { AxisInfo, SubplotInfo } from '../../contracts.ts';
import type { Hovermode } from '../settings.ts';
import type { InteractionState } from './state.ts';

/** Whether an axis draws spikes. */
export function showsSpikes(axis: AxisInfo | undefined): boolean {
  return (axis?.full as { showspikes?: unknown } | undefined)?.showspikes === true;
}

let draw: typeof import('./draw-spikes.ts').drawSpikes | undefined;
let loading: Promise<void> | undefined;

/** Charts with no spiked axes do not fetch the optional hover geometry. */
export function prepareSpikes(subplots: readonly SubplotInfo[]): Promise<void> | undefined {
  if (draw || !subplots.some((sp) => showsSpikes(sp.xaxis) || showsSpikes(sp.yaxis))) return;
  loading ??= import('./draw-spikes.ts').then(
    (mod) => {
      draw = mod.drawSpikes;
    },
    (error: unknown) => {
      loading = undefined;
      console.warn('holochart: loading spike lines failed', error);
    },
  );
  return loading;
}

export function drawSpikes(
  state: InteractionState,
  mode: Exclude<Hovermode, false>,
  x: number,
  y: number,
  search: boolean,
): void {
  draw?.(state, mode, x, y, search);
}
