/**
 * The chart canvas' `touch-action` (plan E6.6). Kept apart from the gesture code, which loads once
 * the chart is drawn: a finger can land before that.
 *
 * ## `touch-action`
 *
 * The browser reads `touch-action` when a finger lands, so a chart states up front which touch
 * gestures it keeps; everything else stays with the page (scrolling, page zoom). From least to most
 * restrictive:
 *
 * - `manipulation`: the chart only takes taps (hover, click, double-tap reset). One-finger swipes
 *   scroll the page, pinches zoom the page. For `dragmode: false` (and 3D-only `orbit` /
 *   `turntable`), for charts whose axes are all `fixedrange`, and for charts without cartesian
 *   subplots (pie, sunburst, …) unless a trace asks for more.
 * - `pan-y`: a swipe that starts vertically scrolls the page; one that starts sideways is the
 *   chart's drag (then in any direction), and two-finger gestures are the chart's. For
 *   `dragmode: 'zoom'` (the default), `'pan'` when only x axes can move, and traces that declare
 *   it (`TraceModule.touchAction`: sankey node drags, polar axis drags).
 * - `none`: every touch gesture is the chart's. For `dragmode` `'pan'` (a movable y axis),
 *   `'select'`, `'lasso'` and the draw modes — tools a user picks on purpose — and traces whose
 *   drags go every way (table scrolling, parcoords brushing, parcats reordering).
 */
import type { ChartState } from '../pipeline/state.ts';
import type { AxisInfo, SubplotInfo } from '../contracts.ts';
import { isDrawDragmode, type Dragmode } from './settings.ts';

/** The canvas `touch-action` values the chart uses, least restrictive first. */
export type TouchAction = 'manipulation' | 'pan-y' | 'none';

const ORDER: readonly TouchAction[] = ['manipulation', 'pan-y', 'none'];

/**
 * The canvas `touch-action` (see the module comment). `x` / `y`: some cartesian axis of that
 * letter can zoom and pan (not `fixedrange`), `false` both without cartesian subplots;
 * `subplots`: the chart has cartesian subplots; `traces`: the most restrictive
 * `TraceModule.touchAction` of the visible traces.
 */
export function touchActionFor(
  dragmode: Dragmode,
  subplots: boolean,
  x: boolean,
  y: boolean,
  traces: TouchAction | undefined,
): TouchAction {
  let own: TouchAction = 'manipulation';
  if (subplots) {
    if (dragmode === 'select' || dragmode === 'lasso' || isDrawDragmode(dragmode)) own = 'none';
    else if (dragmode === 'pan') own = y ? 'none' : x ? 'pan-y' : 'manipulation';
    else if (dragmode === 'zoom' && (x || y)) own = 'pan-y';
  }
  return traces && ORDER.indexOf(traces) > ORDER.indexOf(own) ? traces : own;
}

/** {@link touchActionFor} the axes of `subplots`. */
export function subplotsTouchAction(
  dragmode: Dragmode,
  subplots: readonly SubplotInfo[],
  isFixed: (axis: AxisInfo) => boolean,
  traces: TouchAction | undefined,
): TouchAction {
  const free = (axis: 'xaxis' | 'yaxis'): boolean => subplots.some((sp) => !isFixed(sp[axis]));
  return touchActionFor(dragmode, subplots.length > 0, free('xaxis'), free('yaxis'), traces);
}

/** The most restrictive `TraceModule.touchAction` of the chart's visible traces. */
export function traceTouchAction(runtime: ChartState): TouchAction | undefined {
  let out: 'pan-y' | 'none' | undefined;
  // Selecting on a polar subplot takes every swipe, as on cartesian ones.
  const selecting = /^(select|lasso)$/.test(String(runtime.chart.interaction.dragmode));
  runtime.full?.fullData.forEach((trace, i) => {
    const m = runtime.traces[i]?.module;
    const need =
      trace.visible !== true ? undefined : selecting && m?.selectPoints ? 'none' : m?.touchAction;
    if (need && out !== 'none') out = need;
  });
  return out;
}
