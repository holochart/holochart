/**
 * Placement of a `decisiontree` (ADR-030), once the cards are measured: a tidy tree across
 * (`tidyTreeLayout`, siblings `nodeGap` apart, subtrees packed as closely as their cards allow)
 * and levels top-aligned down the page, each as tall as its tallest card and `levelGap` below the
 * last. Pure: CSS px in, CSS px out, origin at the top left of the drawing.
 */
import { tidyTreeLayout } from '../layout/tree/tidy.ts';
import type { DecisionNode } from './calc.ts';

/** Room around the drawing, for card outlines and focus rings. */
export const TREE_MARGIN = 4;

export interface DecisionTreeLayout {
  /** Size of the drawing. */
  readonly width: number;
  readonly height: number;
  readonly cardWidth: number;
  /** Top left corner of each card. */
  readonly left: Float64Array;
  readonly top: Float64Array;
  readonly heights: Float64Array;
}

/** One link: from the middle of the parent's bottom edge to the middle of the child's top edge. */
export interface EdgeGeometry {
  readonly child: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** The y of the two control points of the S-curve (halfway down the gap). */
  readonly ym: number;
}

export interface LayoutOptions {
  readonly cardWidth: number;
  readonly levelGap: number;
  readonly nodeGap: number;
}

export function layoutDecisionTree(
  nodes: readonly DecisionNode[],
  heights: ArrayLike<number>,
  options: LayoutOptions,
): DecisionTreeLayout {
  const n = nodes.length;
  const { cardWidth, levelGap, nodeGap } = options;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = nodes[i]!.parent;
  const half = new Float64Array(n).fill(cardWidth / 2);
  const tidy = tidyTreeLayout(
    {
      nodes: n,
      source: new Int32Array(0),
      target: new Int32Array(0),
      weight: new Float64Array(0),
      halfWidth: half,
      halfHeight: new Float64Array(n).fill(1),
      x: new Float64Array(n).fill(NaN),
      y: new Float64Array(n).fill(NaN),
      parent,
    },
    { orientation: 'TB', nodesep: nodeGap, subtreesep: nodeGap, ranksep: levelGap },
  );
  // Levels: top-aligned rows, each as tall as its tallest card.
  let levels = 0;
  for (const node of nodes) levels = Math.max(levels, node.depth + 1);
  const rowHeight = new Float64Array(levels);
  for (let i = 0; i < n; i++) {
    const d = nodes[i]!.depth;
    rowHeight[d] = Math.max(rowHeight[d]!, heights[i] ?? 0);
  }
  const rowTop = new Float64Array(levels);
  for (let d = 1; d < levels; d++) rowTop[d] = rowTop[d - 1]! + rowHeight[d - 1]! + levelGap;
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, tidy.x[i]! - cardWidth / 2);
    maxX = Math.max(maxX, tidy.x[i]! + cardWidth / 2);
  }
  if (n === 0) minX = maxX = 0;
  const left = new Float64Array(n);
  const top = new Float64Array(n);
  const h = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    left[i] = Math.round(tidy.x[i]! - cardWidth / 2 - minX + TREE_MARGIN);
    top[i] = Math.round(rowTop[nodes[i]!.depth]! + TREE_MARGIN);
    h[i] = heights[i] ?? 0;
  }
  const height = levels > 0 ? rowTop[levels - 1]! + rowHeight[levels - 1]! : 0;
  return {
    width: Math.ceil(maxX - minX + 2 * TREE_MARGIN),
    height: Math.ceil(height + 2 * TREE_MARGIN),
    cardWidth,
    left,
    top,
    heights: h,
  };
}

/** The links of the tree, one per node with a parent, in node order. */
export function edgeGeometry(
  nodes: readonly DecisionNode[],
  layout: DecisionTreeLayout,
): EdgeGeometry[] {
  const edges: EdgeGeometry[] = [];
  const mid = layout.cardWidth / 2;
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i]!.parent;
    if (p < 0) continue;
    const x0 = layout.left[p]! + mid;
    const y0 = layout.top[p]! + layout.heights[p]!;
    const x1 = layout.left[i]! + mid;
    const y1 = layout.top[i]!;
    edges.push({ child: i, x0, y0, x1, y1, ym: (y0 + y1) / 2 });
  }
  return edges;
}

/** Arrowhead length and half width, in CSS px. */
export const ARROW = { length: 7, halfWidth: 4 } as const;

/** Center a tree narrower than the viewport in whole CSS pixels. */
export function centerOffset(layout: DecisionTreeLayout, width: number): number {
  return Math.max(0, Math.floor((width - layout.width) / 2));
}

/** Put the first root of a tree wider than the viewport in the middle. */
export function startScroll(
  nodes: readonly DecisionNode[],
  layout: DecisionTreeLayout,
  width: number,
): number {
  const first = nodes.findIndex((n) => n.parent < 0);
  if (first < 0) return 0;
  const center = layout.left[first]! + layout.cardWidth / 2;
  return Math.max(0, Math.min(layout.width - width, Math.round(center - width / 2)));
}
