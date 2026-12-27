/**
 * A force layout that goes on from a picture instead of starting over (backlog G5): `force.start`.
 *
 * A force layout starts from a spiral, and where it ends depends on that start. A figure that
 * differs from another by one pinned node (a node the user dragged) would be laid out afresh and
 * come out as another picture altogether: turned, mirrored, its parts swapped. And a layout that
 * has cooled is not at its rest: it stopped on a schedule, so simulating it any further moves
 * every node, not only those near the pin (on graphs of a few hundred nodes, by tens of px for a
 * third of a run). So what a drag leaves on screen cannot be had again from the pins alone.
 *
 * `force.start` says it outright: where every node is (`x`, `y`), and how warm the layout still is
 * there (`alpha`).
 *
 * - `alpha: 0`: at rest. The positions are the layout and nothing is simulated; pinned nodes are
 *   where `node.x` / `node.y` say. This is what the chart writes when a node is dropped: the
 *   picture on screen, with that node where it was let go.
 * - `0 < alpha ≤ 1`: the simulation goes on from the positions, cooling from `alpha` at the rate
 *   of a full run (`force.ticks`), so it takes that share of one. The chart writes 0.3 when a
 *   pinned node is released: the layout warms up again and the node finds its place. 1 is a full
 *   run from the given positions, to refine a layout that was computed elsewhere.
 *
 * Nodes that `start` has no place for start beside their neighbours, and warm the layout up to 0.3
 * at least ({@link completeStart}).
 *
 * What differs from a layout that starts cold (`forceLayout`), whatever the `alpha`:
 *
 * - a node that is not held starts at its `start` position (one without a place or a
 *   placed neighbour, at its place in the spiral);
 * - the layout is centered on the middle of the start positions, not on the mean of the pins, so
 *   the parts of the graph that are not linked to a pin stay where they are instead of following
 *   it;
 * - the result is not moved to the center afterwards, and no pass removes the last overlaps: the
 *   positions mean what they say.
 *
 * `forceRunOf` is the one place that decides between the two, for calc (to rest), for the view
 * (in steps: `simulate.ts`, and while a node is dragged) and for the layout worker. The runs
 * themselves are in `../layout/force/warm.ts`, which the worker can import; this file reads the
 * attribute.
 */
import { isArrayLike } from '@mk7s/holochart-core';
import type { ForceStart } from '../layout/force/warm.ts';
import type { LayoutGraph } from '../layout/types.ts';

export { forceRunOf, warmForceLayout, warmForceRun } from '../layout/force/warm.ts';
export type { ForceStart } from '../layout/force/warm.ts';

/** How warm a layout is when a pinned node is released, and while a node is dragged (d3's 0.3). */
export const REHEAT_ALPHA = 0.3;

type Container = Readonly<Record<string, unknown>>;

function numbers(values: unknown, nodes: number): Float64Array | undefined {
  if (!isArrayLike(values) || typeof values === 'string') return undefined;
  const given = values as ArrayLike<unknown>;
  const out = new Float64Array(nodes).fill(NaN);
  let any = false;
  for (let i = 0; i < Math.min(nodes, given.length); i++) {
    const v = given[i];
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[i] = v;
      any = true;
    }
  }
  return any ? out : undefined;
}

/** `force.start` of a defaulted trace, for `nodes` nodes; `undefined` when it gives no position. */
export function forceStartOf(trace: Container, nodes: number): ForceStart | undefined {
  const force = trace['force'];
  if (force === null || typeof force !== 'object') return undefined;
  const start = (force as Container)['start'];
  if (start === null || typeof start !== 'object') return undefined;
  const x = numbers((start as Container)['x'], nodes);
  const y = numbers((start as Container)['y'], nodes);
  if (!x || !y) return undefined;
  const alpha = (start as Container)['alpha'];
  return { x, y, alpha: typeof alpha === 'number' && alpha >= 0 && alpha <= 1 ? alpha : 1 };
}

/** How far from the middle of its neighbours a node without a start position is put. */
const BESIDE = 10;

/**
 * `start` with a place for the nodes of `graph` it has none for, when it has one for others: the
 * middle of the neighbours that have a place. Such nodes were not in the picture the positions
 * were written from (their group was hidden through the legend, or they are new in the data), so
 * the layout is at least as warm as after a release, for them to find their own. A node without a
 * placed neighbour stays without, and starts in the spiral. The same object when none is missing.
 */
export function completeStart(start: ForceStart, graph: LayoutGraph): ForceStart {
  const n = graph.nodes;
  const known = (value: number, given: number): number => (Number.isFinite(given) ? given : value);
  const x = start.x.map((v, i) => known(v, graph.x[i]!));
  const y = start.y.map((v, i) => known(v, graph.y[i]!));
  const placed = (i: number): boolean => Number.isFinite(x[i]) && Number.isFinite(y[i]);
  let missing = 0;
  for (let i = 0; i < n; i++) if (!placed(i)) missing++;
  if (missing === 0 || missing === n) return start;
  // Wave by wave from the nodes with a place, so that a chain of new nodes is placed too.
  for (let before = -1; missing > 0 && missing !== before;) {
    before = missing;
    const sumX = new Float64Array(n);
    const sumY = new Float64Array(n);
    const count = new Int32Array(n);
    const lean = (from: number, to: number): void => {
      if (!placed(from) || placed(to)) return;
      sumX[to]! += x[from]!;
      sumY[to]! += y[from]!;
      count[to]!++;
    };
    for (let k = 0; k < graph.source.length; k++) {
      lean(graph.source[k]!, graph.target[k]!);
      lean(graph.target[k]!, graph.source[k]!);
    }
    for (let i = 0; i < n; i++) {
      if (count[i] === 0) continue;
      // Turned by the golden angle from node to node: no two start on one point.
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      x[i] = sumX[i]! / count[i]! + BESIDE * Math.cos(angle);
      y[i] = sumY[i]! / count[i]! + BESIDE * Math.sin(angle);
      missing--;
    }
  }
  return { x, y, alpha: Math.max(start.alpha, REHEAT_ALPHA) };
}
