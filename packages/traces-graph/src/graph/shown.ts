/**
 * The part of a graph that shows: what is left of it without the groups hidden through the legend
 * (`layout.hiddenlabels`). A computed arrangement lays out this part alone, so hiding a group
 * closes the gap it leaves, and the others are placed as if the figure had never had it.
 *
 * A layout numbers nodes, links and groups from 0 without gaps, so the part is a graph of its own
 * ({@link shownGraph}), and what the layout returns is put back under the numbers of the model
 * ({@link wholeResult}): a node of a hidden group gets `NaN` and `hidden`, a link to one is left
 * out. Everything after the layout (the calc, the view, hover, events) knows only the model's
 * numbers. A force layout in steps is wrapped the same way ({@link forceRun}).
 *
 * Two arrangements are not cut down: `'preset'`, whose positions are the figure's, and `'custom'`,
 * whose options may name nodes by their index.
 */
import type { ForceRun } from '../layout/force/index.ts';
import { forceRunOf, type ForceStart } from '../layout/force/warm.ts';
import type { LayoutGraph, LayoutResult } from '../layout/types.ts';
import type { GraphForce } from './calc.ts';
import type { GraphModel } from './model.ts';

/** The nodes, links and groups that show, each by its index in the model, in ascending order. */
export interface ShownPart {
  readonly nodes: Int32Array;
  readonly links: Int32Array;
  readonly groups: Int32Array;
  /** How many the model has of each. */
  readonly of: { readonly nodes: number; readonly links: number; readonly groups: number };
}

/** What shows of `model`; `undefined` when that is all of it, or nothing. */
export function shownPart(
  model: Pick<GraphModel, 'nodes' | 'links' | 'source' | 'target' | 'group' | 'groupNames'>,
  hiddenGroups: ReadonlySet<number>,
): ShownPart | undefined {
  if (hiddenGroups.size === 0) return undefined;
  const { group, source, target } = model;
  const shows = (i: number): boolean => !hiddenGroups.has(group[i]!);
  const indices = (count: number, keep: (i: number) => boolean): Int32Array => {
    const out: number[] = [];
    for (let i = 0; i < count; i++) if (keep(i)) out.push(i);
    return Int32Array.from(out);
  };
  const nodes = indices(model.nodes, shows);
  if (nodes.length === 0 || nodes.length === model.nodes) return undefined;
  const groups = model.groupNames.length;
  return {
    nodes,
    links: indices(model.links, (k) => shows(source[k]!) && shows(target[k]!)),
    groups: indices(groups, (g) => !hiddenGroups.has(g)),
    of: { nodes: model.nodes, links: model.links, groups },
  };
}

type Column = Float64Array | Int32Array | Uint8Array;

/** The entries of `values` at `indices`. */
export function pick<T extends Column>(values: T, indices: Int32Array): T {
  const out = new (values.constructor as new (length: number) => T)(indices.length);
  for (let j = 0; j < indices.length; j++) out[j] = values[indices[j]!]!;
  return out;
}

/** `values` put back at `indices` of a column of `count` entries that are `none` elsewhere. */
export function spreadOut<T extends Column>(
  values: T,
  indices: Int32Array,
  count: number,
  none: number,
): T {
  const out = new (values.constructor as new (length: number) => T)(count).fill(none) as T;
  for (let j = 0; j < indices.length; j++) out[indices[j]!] = values[j]!;
  return out;
}

/** The new number of each old one: `indices` read backwards, -1 where there is none. */
function numbering(indices: Int32Array, count: number): Int32Array {
  const out = new Int32Array(count).fill(-1);
  for (let j = 0; j < indices.length; j++) out[indices[j]!] = j;
  return out;
}

/** `graph` (of the whole model) without what is hidden. */
export function shownGraph(graph: LayoutGraph, part: ShownPart): LayoutGraph {
  const { nodes, links, groups, of } = part;
  const nodeNumber = numbering(nodes, of.nodes);
  const renumber = (values: Int32Array, at: Int32Array, numbers: Int32Array): Int32Array =>
    pick(values, at).map((v) => (v >= 0 ? numbers[v]! : -1));
  return {
    nodes: nodes.length,
    source: renumber(graph.source, links, nodeNumber),
    target: renumber(graph.target, links, nodeNumber),
    weight: pick(graph.weight, links),
    halfWidth: pick(graph.halfWidth, nodes),
    halfHeight: pick(graph.halfHeight, nodes),
    x: pick(graph.x, nodes),
    y: pick(graph.y, nodes),
    ...(graph.z ? { z: pick(graph.z, nodes) } : {}),
    // Still a graph with groups when only nodes without one are left.
    ...(graph.group
      ? {
          group: renumber(graph.group, nodes, numbering(groups, of.groups)),
          groups: Math.max(1, groups.length),
        }
      : {}),
    // The child of a hidden node is a root.
    ...(graph.parent ? { parent: renumber(graph.parent, nodes, nodeNumber) } : {}),
    ...(graph.value ? { value: pick(graph.value, nodes) } : {}),
  };
}

/** `force.start` for the nodes that show. */
export function shownStart(start: ForceStart, part: ShownPart): ForceStart {
  return { ...start, x: pick(start.x, part.nodes), y: pick(start.y, part.nodes) };
}

/** What the layouts say of each node, each link and each axis beyond {@link LayoutResult}. */
interface Extras {
  readonly parent?: Int32Array;
  readonly angle?: Float64Array;
  readonly radius?: Float64Array;
  readonly axis?: Int32Array;
  readonly axisAngle?: Float64Array;
  readonly treeLinks?: Uint8Array;
  readonly omitted?: Uint8Array;
  readonly rank?: Int32Array;
}

/** The result of laying out the shown part, under the numbers of the whole graph. */
export function wholeResult<R extends LayoutResult & Extras>(result: R, part: ShownPart): R {
  const { nodes, links, groups, of } = part;
  const byNode = <T extends Column>(values: T, none: number): T =>
    spreadOut(values, nodes, of.nodes, none);
  const byLink = <T extends Column>(values: T, none: number): T =>
    spreadOut(values, links, of.links, none);
  // A hive plot has an axis for each group, and one more for the nodes without a group.
  const axisOf = (a: number): number => groups[a] ?? of.groups;
  const { z, routes, reversed, clusters, parent, angle, radius, axis, axisAngle } = result;
  const { treeLinks, omitted, rank } = result;
  let angles: Float64Array | undefined;
  if (axis && axisAngle) {
    angles = new Float64Array(of.groups + 1).fill(NaN);
    axisAngle.forEach((degrees, a) => (angles![axisOf(a)] = degrees));
  }
  let whole: LayoutResult['routes'];
  if (routes) {
    const out = new Array<(typeof routes)[number]>(of.links).fill(undefined);
    links.forEach((k, j) => (out[k] = routes[j]));
    whole = out;
  }
  return {
    ...result,
    x: byNode(result.x, NaN),
    y: byNode(result.y, NaN),
    hidden: byNode(result.hidden ?? new Uint8Array(nodes.length), 1),
    ...(z ? { z: byNode(z, NaN) } : {}),
    ...(whole ? { routes: whole } : {}),
    ...(reversed ? { reversed: byLink(reversed, 0) } : {}),
    ...(treeLinks ? { treeLinks: byLink(treeLinks, 1) } : {}),
    ...(omitted ? { omitted: byLink(omitted, 0) } : {}),
    ...(clusters ? { clusters: clusters.map((c) => ({ ...c, group: groups[c.group]! })) } : {}),
    ...(parent
      ? {
          parent: byNode(
            parent.map((p) => (p >= 0 ? nodes[p]! : -1)),
            -1,
          ),
        }
      : {}),
    ...(angle ? { angle: byNode(angle, 0) } : {}),
    ...(radius ? { radius: byNode(radius, 0) } : {}),
    ...(rank ? { rank: byNode(rank, 0) } : {}),
    ...(axis && angles ? { axis: byNode(axis.map(axisOf), of.groups), axisAngle: angles } : {}),
  };
}

/** Positions of the shown nodes as columns with an entry for every node (`NaN`: not shown). */
export function wholePositions(
  at: { readonly x: Float64Array; readonly y: Float64Array },
  part: ShownPart,
): { x: Float64Array; y: Float64Array } {
  const { nodes, of } = part;
  return { x: spreadOut(at.x, nodes, of.nodes, NaN), y: spreadOut(at.y, nodes, of.nodes, NaN) };
}

/** `run`, a force layout of the shown part, to step and to draw under the model's numbers. */
function wholeForceRun(run: ForceRun, part: ShownPart): ForceRun {
  const { simulation } = run;
  const number = numbering(part.nodes, part.of.nodes);
  const own = { x: new Float64Array(part.nodes.length), y: new Float64Array(part.nodes.length) };
  return {
    ticks: run.ticks,
    simulation: {
      get x() {
        return spreadOut(simulation.x, part.nodes, part.of.nodes, NaN);
      },
      get y() {
        return spreadOut(simulation.y, part.nodes, part.of.nodes, NaN);
      },
      get alpha() {
        return simulation.alpha;
      },
      tick: (steps) => simulation.tick(steps),
      reheat: (alpha) => simulation.reheat(alpha),
      pin(i, x, y) {
        if (number[i]! >= 0) simulation.pin(number[i]!, x, y);
      },
      unpin(i) {
        if (number[i]! >= 0) simulation.unpin(number[i]!);
      },
    },
    frame(x, y) {
      run.frame(own.x, own.y);
      const at = wholePositions(own, part);
      x.set(at.x);
      y.set(at.y);
    },
    finish: () => wholeResult(run.finish(), part),
  };
}

/**
 * The force layout of a calc in steps, under the model's numbers: from `from`, a picture with a
 * position for every node, or as the calc itself started.
 */
export function forceRun(force: GraphForce, from?: ForceStart): ForceRun {
  const { graph, options, part } = force;
  if (!part) return forceRunOf(graph, options, from ?? force.start);
  const start = from ? shownStart(from, part) : force.start;
  return wholeForceRun(forceRunOf(shownGraph(graph, part), options, start), part);
}
