import type { AxisInfo } from '../../contracts.ts';
import { pointColor, type Found } from '../hover.ts';
import { anchorOf } from '../event-point.ts';
import type { Hovermode } from '../settings.ts';
import { selectSpikePoint, spikeGeometry, type SpikeFrame, type SpikePoint } from '../spikes.ts';
import type { InteractionState } from './state.ts';

/**
 * Draw the spike lines for the current hover result (Plotly's spike pass in `_hover`): the
 * hovered points first; when nothing is hovered and `search` is set, the closest point within
 * `spikedistance` on axes whose `spikesnap` is not `hovered data`.
 */
export function drawSpikes(
  state: InteractionState,
  mode: Exclude<Hovermode, false>,
  x: number,
  y: number,
  search: boolean,
): void {
  const host = state.host;
  const fullLayout = host.fullLayout();
  const maxDistance = state.settings.spikedistance;
  if (!fullLayout || maxDistance === 0) {
    host.layer.hideSpikes();
    return;
  }
  const finder = state.finder;
  let found = finder.found;
  let count = finder.count;
  let preferFirst = false;
  if (count > 0) {
    const first = found[0] as Found;
    // Plotly: in x / y modes a bar-like winner keeps the spikes.
    preferFirst = mode !== 'closest' && first.entry.module.categories.includes('bar-like');
  } else if (search) {
    const spikeFinder = state.spikeFinder;
    spikeFinder.reset();
    spikeFinder.find(
      host.subplots(),
      (sp) =>
        (sp.xaxis.full as { spikesnap?: unknown }).spikesnap === 'hovered data' &&
        (sp.yaxis.full as { spikesnap?: unknown }).spikesnap === 'hovered data'
          ? []
          : state.entriesFor(sp),
      x,
      y,
      'closest',
      maxDistance < 0 ? Infinity : maxDistance,
    );
    found = spikeFinder.found;
    count = spikeFinder.count;
  }
  const pick = (letter: 'x' | 'y'): SpikePoint | undefined => {
    const f = selectSpikePoint(found, count, letter, maxDistance, x, y, preferFirst);
    if (!f) return undefined;
    if (finder.count === 0) {
      // Found by the spike search: only axes that spike data they don't hover.
      const axis = letter === 'x' ? f.entry.subplot?.xaxis : f.entry.subplot?.yaxis;
      if ((axis?.full as { spikesnap?: unknown } | undefined)?.spikesnap === 'hovered data') {
        return undefined;
      }
    }
    const a = anchorOf(f.entry, f.point);
    return {
      entry: f.entry,
      point: f.point,
      x: a.x,
      y: a.y,
      color: pointColor(f.entry, f.point, fullLayout),
    };
  };
  const v = pick('x');
  const h = pick('y');
  if (!v && !h) {
    host.layer.hideSpikes();
    return;
  }
  const size = host.size();
  const frame: SpikeFrame = {
    fullLayout,
    axes: host.axes?.() ?? subplotAxes(state),
    subplots: host.subplots(),
    plotArea: host.plotArea?.() ?? { x: 0, y: 0, width: size.width, height: size.height },
  };
  host.layer.showSpikes(spikeGeometry(frame, { v, h }, { x, y }));
}

function subplotAxes(state: InteractionState): Map<string, AxisInfo> {
  const out = new Map<string, AxisInfo>();
  for (const sp of state.host.subplots()) {
    out.set(sp.xaxis.id, sp.xaxis);
    out.set(sp.yaxis.id, sp.yaxis);
  }
  return out;
}
