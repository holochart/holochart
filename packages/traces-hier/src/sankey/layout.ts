/**
 * Sankey layout: a deterministic port of `@plotly/d3-sankey` 0.12 (the d3-sankey fork plotly.js
 * lays sankeys out with). Graphs with cycles are laid out by `circular.ts`. Pure: plain objects in,
 * plain objects out, no DOM, no d3.
 *
 * Coordinates are the "flow frame": x runs along the flow (layers left to right), y across it (top
 * to bottom). A vertical sankey is laid out in this frame with the domain's height as `width` and
 * transposed by the caller.
 *
 * Steps:
 * 1. node values: the larger of the in- and outflow;
 * 2. depth (longest path from a source) and height (longest path to a sink), then the layer from
 *    `align` (`justify`, `left`, `right`, `center`), spread evenly over the width;
 * 3. breadths: nodes stacked per layer at the scale `ky` that fits the fullest layer and spread
 *    over the height, the padding capped at 2/3 of the room per gap (the Plotly fork); then
 *    `iterations` rounds of relaxation, right to left towards the targets and left to right towards
 *    the sources, where each node aims for the position that makes its links straight. Links are
 *    re-sorted as nodes move, and overlaps are resolved from the middle of a layer outwards, a
 *    little more firmly each round;
 * 4. link breadths: each node's links stacked in the order of the nodes at their other end.
 */
import { circularLinks, layoutCircular, routeCircularLinks, updateCircular } from './circular.ts';

export type SankeyAlign = 'justify' | 'left' | 'right' | 'center';

/** A link between two node indices. */
export interface SankeyLinkInput {
  readonly source: number;
  readonly target: number;
  readonly value: number;
}

/** @experimental */
export interface SankeyLayoutOptions {
  /** Extent along the flow (px). */
  readonly width: number;
  /** Extent across the flow (px). */
  readonly height: number;
  /** Node thickness along the flow (Plotly `node.thickness`). */
  readonly nodeWidth: number;
  /** Space between the nodes of a layer (Plotly `node.pad`); reduced when it does not fit. */
  readonly nodePadding: number;
  /** Default `'justify'`. */
  readonly align?: SankeyAlign;
  /** Relaxation rounds (Plotly: 50). Default 50. */
  readonly iterations?: number;
  /** Keep the nodes of a layer in input order (Plotly `node.sort`). Not with cycles. */
  readonly nodeInputOrder?: boolean;
  /** Keep the links of a node in input order (Plotly `link.sort`). Not with cycles. */
  readonly linkInputOrder?: boolean;
}

export interface SankeyNode {
  /** Index in {@link SankeyGraph.nodes} (the caller's node order). */
  readonly index: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** The larger of the in- and outflow. */
  value: number;
  /** Longest path from a source (circular links left out). */
  depth: number;
  /** Longest path to a sink (circular links left out). */
  height: number;
  /** Column, 0 = leftmost. */
  layer: number;
  /** Has a circular link. */
  partOfCycle: boolean;
  /** Side of the diagram its loops run on. */
  circularType: CircularType | undefined;
  /** Outgoing links, top to bottom after {@link updateSankey}. */
  readonly sourceLinks: SankeyLink[];
  /** Incoming links, top to bottom after {@link updateSankey}. */
  readonly targetLinks: SankeyLink[];
}

export type CircularType = 'top' | 'bottom';

/**
 * The route of a circular link's center line: from (`sourceX`, `sourceY`) right to `rightX`, around
 * a corner of radius `rSource` to the lane at `extent`, along it to `leftX`, around a corner of
 * radius `rTarget` and right into (`targetX`, `targetY`). d3-sankey-circular's `circularPathData`.
 */
export interface CircularPath {
  readonly sourceX: number;
  readonly sourceY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly rightX: number;
  readonly leftX: number;
  readonly rSource: number;
  readonly rTarget: number;
  /** y of the lane (below the nodes for `bottom` links, above for `top`). */
  readonly extent: number;
}

export interface SankeyLink {
  /** Index in {@link SankeyGraph.links} (the caller's link order). */
  readonly index: number;
  readonly source: SankeyNode;
  readonly target: SankeyNode;
  readonly value: number;
  /** Breadth: `value × ky`. */
  width: number;
  /** Center across the flow where the link leaves its source / enters its target. */
  y0: number;
  y1: number;
  /** Closes a cycle: drawn as a loop around the diagram. */
  readonly circular: boolean;
  circularType: CircularType | undefined;
  /** The loop route of a circular link (after {@link updateSankey}). */
  path: CircularPath | undefined;
}

/** @experimental */
export interface SankeyGraph {
  readonly nodes: SankeyNode[];
  readonly links: SankeyLink[];
  /** Number of layers (max depth + 1). */
  readonly layers: number;
  /** Node padding used (≤ the requested one). */
  readonly padding: number;
  /** Px per unit of value. */
  readonly ky: number;
  /** The area nodes are laid out in: the whole size, minus the room reserved for loops. */
  readonly extent: {
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
  };
  readonly width: number;
  readonly height: number;
  /** Some link is circular. */
  readonly circular: boolean;
  /** Links are stacked at their nodes in input order. */
  readonly linkInputOrder?: boolean;
}

/** Node column from its depth / height (d3-sankey's `sankeyJustify`, …), before clamping. */
function alignOf(align: SankeyAlign, node: SankeyNode, layers: number): number {
  switch (align) {
    case 'left':
      return node.depth;
    case 'right':
      return layers - 1 - node.height;
    case 'center': {
      if (node.targetLinks.length > 0) return node.depth;
      if (node.sourceLinks.length === 0) return 0;
      let min = Infinity;
      for (const l of node.sourceLinks) min = Math.min(min, l.target.depth);
      return min - 1;
    }
    default:
      return node.sourceLinks.length > 0 ? node.depth : layers - 1;
  }
}

/**
 * Set the `field` of each node to its longest path towards `end` along plain links (d3-sankey's
 * breadth-first relabelling); returns the number of passes.
 */
function longestPaths(
  nodes: readonly SankeyNode[],
  field: 'depth' | 'height',
  end: 'source' | 'target',
): number {
  let current = new Set(nodes);
  let x = 0;
  for (; current.size > 0 && x <= nodes.length; x++) {
    const next = new Set<SankeyNode>();
    for (const node of current) {
      node[field] = x;
      for (const l of end === 'target' ? node.sourceLinks : node.targetLinks) {
        if (!l.circular) next.add(l[end]);
      }
    }
    current = next;
  }
  return x;
}

const byY = (a: SankeyNode, b: SankeyNode): number => a.y0 - b.y0;
const byTargetY = (a: SankeyLink, b: SankeyLink): number =>
  byY(a.target, b.target) || a.index - b.index;
const bySourceY = (a: SankeyLink, b: SankeyLink): number =>
  byY(a.source, b.source) || a.index - b.index;

/** Move a node across the flow. */
export function shiftNode(node: SankeyNode, dy: number): void {
  node.y0 += dy;
  node.y1 += dy;
}

/** Spread the layers evenly over the extent. */
export function placeLayers(
  nodes: readonly SankeyNode[],
  layers: number,
  { x0, x1 }: SankeyGraph['extent'],
  nodeWidth: number,
): void {
  const kx = layers > 1 ? (x1 - x0 - nodeWidth) / (layers - 1) : 0;
  for (const node of nodes) {
    node.x0 = x0 + node.layer * kx;
    node.x1 = node.x0 + nodeWidth;
  }
}

/** Stack the links of each node from its top, in their current order. */
function stackLinks(nodes: readonly SankeyNode[]): void {
  for (const node of nodes) {
    let y0 = node.y0;
    let y1 = node.y0;
    for (const l of node.sourceLinks) {
      l.y0 = y0 + l.width / 2;
      y0 += l.width;
    }
    for (const l of node.targetLinks) {
      l.y1 = y1 + l.width / 2;
      y1 += l.width;
    }
  }
}

/**
 * The `y0` of the node at the far end of a link that would make the link straight. `ahead` are the
 * links leaving `node` towards the far end, which are fanned out by the padding, and `back` the far
 * end's links on the side facing `node`.
 */
function straightTop(
  node: SankeyNode,
  far: SankeyNode,
  ahead: readonly SankeyLink[],
  back: readonly SankeyLink[],
  end: 'source' | 'target',
  padding: number,
): number {
  const start = end === 'target' ? 'source' : 'target';
  let y = node.y0 - ((ahead.length - 1) * padding) / 2;
  for (const l of ahead) {
    if (l[end] === far) break;
    y += l.width + padding;
  }
  for (const l of back) {
    if (l[start] === node) break;
    y -= l.width;
  }
  return y;
}

/** Push nodes down from index `i` on so that none starts above `y`; `beta` is how firmly. */
function pushDown(column: SankeyNode[], y: number, i: number, beta: number, py: number): void {
  for (; i < column.length; i++) {
    const node = column[i]!;
    const dy = (y - node.y0) * beta;
    if (dy > 1e-6) shiftNode(node, dy);
    y = node.y1 + py;
  }
}

/** Push nodes up from index `i` back so that none ends below `y`; `beta` is how firmly. */
function pushUp(column: SankeyNode[], y: number, i: number, beta: number, py: number): void {
  for (; i >= 0; i--) {
    const node = column[i]!;
    const dy = (node.y1 - y) * beta;
    if (dy > 1e-6) shiftNode(node, -dy);
    y = node.y0 - py;
  }
}

/** Sort the links of each node by the position of the node at their other end. */
function sortByEnds(nodes: readonly SankeyNode[]): void {
  for (const node of nodes) {
    node.sourceLinks.sort(byTargetY);
    node.targetLinks.sort(bySourceY);
  }
}

/**
 * The scale at which the fullest layer fits the height, and the padding: at most 2/3 of the room
 * per gap.
 */
export function scaleOf(
  columns: readonly SankeyNode[][],
  height: number,
  nodePadding: number,
): { padding: number; ky: number } {
  const most = columns.reduce((m, c) => Math.max(m, c.length), 0);
  const padding = most > 1 ? Math.min(nodePadding, ((2 / 3) * height) / (most - 1)) : nodePadding;
  let ky = Infinity;
  for (const column of columns) {
    const sum = column.reduce((s, n) => s + n.value, 0);
    if (sum > 0) ky = Math.min(ky, (height - (column.length - 1) * padding) / sum);
  }
  return { padding, ky: Number.isFinite(ky) ? ky : 0 };
}

/** Node breadths of an acyclic graph (step 3 of the module comment); returns padding and scale. */
function layoutBreadths(
  columns: readonly SankeyNode[][],
  links: readonly SankeyLink[],
  H: number,
  options: SankeyLayoutOptions,
): { padding: number; ky: number } {
  const iterations = options.iterations ?? 50;
  const sortNodes = options.nodeInputOrder !== true;
  const sortLinks = options.linkInputOrder !== true;
  const { padding: py, ky } = scaleOf(columns, H, options.nodePadding);
  for (const l of links) l.width = l.value * ky;
  for (const column of columns) {
    const used = column.reduce((s, n) => s + n.value * ky + py, -py);
    const gap = (H - used) / (column.length + 1);
    let y = gap;
    for (const node of column) {
      node.y0 = y;
      node.y1 = y + node.value * ky;
      y = node.y1 + py + gap;
    }
    if (sortLinks) sortByEnds(column);
  }

  const relax = (column: SankeyNode[], alpha: number, beta: number, forward: boolean): void => {
    for (const node of column) {
      let sum = 0;
      let weight = 0;
      for (const l of forward ? node.targetLinks : node.sourceLinks) {
        const w = l.value * (l.target.layer - l.source.layer);
        const top = forward
          ? straightTop(l.source, node, l.source.sourceLinks, node.targetLinks, 'target', py)
          : straightTop(l.target, node, l.target.targetLinks, node.sourceLinks, 'source', py);
        sum += top * w;
        weight += w;
      }
      if (!(weight > 0)) continue;
      shiftNode(node, (sum / weight - node.y0) * alpha);
      if (!sortLinks) continue;
      for (const l of node.targetLinks) l.source.sourceLinks.sort(byTargetY);
      for (const l of node.sourceLinks) l.target.targetLinks.sort(bySourceY);
    }
    if (sortNodes) column.sort(byY);
    const mid = column.length >> 1;
    const subject = column[mid]!;
    pushUp(column, subject.y0 - py, mid - 1, beta, py);
    pushDown(column, subject.y1 + py, mid + 1, beta, py);
    pushUp(column, H, column.length - 1, beta, py);
    pushDown(column, 0, 0, beta, py);
  };
  for (let i = 0; i < iterations; i++) {
    const alpha = 0.99 ** i;
    const beta = Math.max(1 - alpha, (i + 1) / iterations);
    for (let c = columns.length - 2; c >= 0; c--) relax(columns[c]!, alpha, beta, false);
    for (let c = 1; c < columns.length; c++) relax(columns[c]!, alpha, beta, true);
  }
  return { padding: py, ky };
}

/**
 * Lay out a sankey (see the module comment). `links` refer to node indices `0 … nodeCount − 1`;
 * links whose value is not positive, or whose ends are not nodes, must be filtered by the caller.
 * @experimental
 */
export function sankeyLayout(
  nodeCount: number,
  input: readonly SankeyLinkInput[],
  options: SankeyLayoutOptions,
): SankeyGraph {
  const W = Math.max(0, options.width);
  const H = Math.max(0, options.height);
  const align = options.align ?? 'justify';
  const marks = circularLinks(nodeCount, input);

  const nodes: SankeyNode[] = Array.from({ length: nodeCount }, (_, index) => ({
    index,
    x0: 0,
    x1: 0,
    y0: 0,
    y1: 0,
    value: 0,
    depth: 0,
    height: 0,
    layer: 0,
    partOfCycle: false,
    circularType: undefined,
    sourceLinks: [],
    targetLinks: [],
  }));
  const links: SankeyLink[] = input.map((l, index) => {
    const link: SankeyLink = {
      index,
      source: nodes[l.source]!,
      target: nodes[l.target]!,
      value: l.value,
      width: 0,
      y0: 0,
      y1: 0,
      circular: marks[index]!,
      circularType: undefined,
      path: undefined,
    };
    link.source.sourceLinks.push(link);
    link.target.targetLinks.push(link);
    if (link.circular) link.source.partOfCycle = link.target.partOfCycle = true;
    return link;
  });
  const circular = links.some((l) => l.circular);

  // 1. Values.
  for (const node of nodes) {
    let out = 0;
    let into = 0;
    for (const l of node.sourceLinks) out += l.value;
    for (const l of node.targetLinks) into += l.value;
    node.value = Math.max(out, into);
  }

  // 2. Depths, heights and layers.
  const layers = Math.max(1, longestPaths(nodes, 'depth', 'target'));
  longestPaths(nodes, 'height', 'source');
  const all: SankeyNode[][] = Array.from({ length: layers }, () => []);
  for (const node of nodes) {
    node.layer = Math.max(0, Math.min(layers - 1, Math.floor(alignOf(align, node, layers))));
    all[node.layer]!.push(node);
  }
  const columns = all.filter((c) => c.length > 0);

  // 3. Breadths (and with cycles, the room their loops need).
  let extent = { x0: 0, x1: W, y0: 0, y1: H };
  let scale: { padding: number; ky: number };
  if (circular)
    ({ extent, ...scale } = layoutCircular(nodes, links, columns, layers, W, H, options));
  else {
    scale = layoutBreadths(columns, links, H, options);
    placeLayers(nodes, layers, extent, options.nodeWidth);
  }

  const graph: SankeyGraph = {
    nodes,
    links,
    layers,
    ...scale,
    extent,
    width: W,
    height: H,
    circular,
    linkInputOrder: options.linkInputOrder === true && !circular,
  };
  // 4. Link breadths and loop routes.
  if (circular) routeCircularLinks(graph);
  else stackLinks(nodes);
  return graph;
}

/**
 * Recompute link breadths (and loop routes) after nodes moved: the libraries' `sankey.update`. Each
 * node's links are stacked top to bottom in the order of the nodes at their other end, or by index
 * with `linkInputOrder`. In a graph with cycles, loops are moved to the side they are nearer to.
 */
export function updateSankey(graph: SankeyGraph): void {
  if (graph.circular) {
    updateCircular(graph);
    return;
  }
  if (!graph.linkInputOrder) sortByEnds(graph.nodes);
  stackLinks(graph.nodes);
}

/**
 * A deep copy of a laid-out graph (nodes and links re-linked), so a drag can move nodes without
 * touching the cached layout.
 */
export function cloneGraph(graph: SankeyGraph): SankeyGraph {
  const nodes: SankeyNode[] = graph.nodes.map((n) => ({
    ...n,
    sourceLinks: [],
    targetLinks: [],
  }));
  const links: SankeyLink[] = graph.links.map((l) => ({
    ...l,
    source: nodes[l.source.index]!,
    target: nodes[l.target.index]!,
  }));
  graph.nodes.forEach((n, i) => {
    const copy = nodes[i]!;
    for (const l of n.sourceLinks) copy.sourceLinks.push(links[l.index]!);
    for (const l of n.targetLinks) copy.targetLinks.push(links[l.index]!);
  });
  return { ...graph, nodes, links };
}
