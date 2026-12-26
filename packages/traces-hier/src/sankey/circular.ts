/**
 * Layout of sankeys with cycles: a port of `@plotly/d3-sankey-circular` 0.33, which plotly.js uses
 * for them. Same frame and conventions as `layout.ts`.
 *
 * An edge `u → v` is circular when `v` reaches `u` through nodes with an index ≥ `v`: the closing
 * edge of every elementary cycle at its lowest node, as the library's Johnson enumeration marks
 * them. The rest is acyclic and gives the layers. Then:
 *
 * 1. each loop runs below or above the diagram (`circularType`, shared by the loops of a node);
 * 2. the scale is 0.3 of what fits, and the node area shrinks by the room the loops need;
 * 3. nodes on a cycle go to the edge their loops run along and stay there, the others are pulled to
 *    the mean center of their neighbours;
 * 4. links are sorted at their nodes, and nodes that a link passes over are moved out of its way,
 *    four times over;
 * 5. with loops on one side only, everything is stretched back to the height of the node area;
 * 6. each loop gets a route ({@link CircularPath}): out of the source's right side, around a corner,
 *    along a lane beyond the nodes, around the target's column and into its left side. Lanes of
 *    overlapping loops stack outwards, shortest spans innermost; the corner radii of the loops of
 *    one column nest the same way.
 */
import {
  placeLayers,
  scaleOf,
  shiftNode,
  type CircularType,
  type SankeyGraph,
  type SankeyLayoutOptions,
  type SankeyLink,
  type SankeyLinkInput,
  type SankeyNode,
} from './layout.ts';

/** d3-sankey-circular's constants (Plotly sets `circularLinkGap` to 0). */
export const BASE_RADIUS = 10;
export const NODE_BUFFER = 5;
export const VERTICAL_MARGIN = 25;
export const CIRCULAR_GAP = 0;
/** Share of the largest scale that fits, so that loops have room. */
const SCALE = 0.3;
/** Rounds of sorting links and moving nodes out of their way. */
const SORT_ROUNDS = 4;

/**
 * Which links close a cycle (see the module comment): self links, and `u → v` when `v` reaches `u`
 * through nodes with indices ≥ `v`. Removing them leaves an acyclic graph.
 */
export function circularLinks(nodeCount: number, links: readonly SankeyLinkInput[]): boolean[] {
  const out: number[][] = Array.from({ length: nodeCount }, () => []);
  for (const l of links) out[l.source]?.push(l.target);
  const reaches = (from: number, to: number, min: number): boolean => {
    const seen = new Uint8Array(nodeCount);
    const stack = [from];
    seen[from] = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      if (u === to) return true;
      for (const v of out[u]!) {
        if (v < min || seen[v]) continue;
        seen[v] = 1;
        stack.push(v);
      }
    }
    return false;
  };
  const memo = new Map<number, boolean>();
  return links.map((l) => {
    if (l.source === l.target) return true;
    if (l.source < l.target) return false;
    const key = l.source * nodeCount + l.target;
    let hit = memo.get(key);
    if (hit === undefined) memo.set(key, (hit = reaches(l.target, l.source, l.target)));
    return hit;
  });
}

/** Assign circular links to the bottom or top (the library's `selectCircularLinkTypes`). */
function selectCircularTypes(links: readonly SankeyLink[]): void {
  let tops = 0;
  let bottoms = 0;
  for (const link of links) {
    if (!link.circular) continue;
    const { source, target } = link;
    const type: CircularType =
      source.circularType ?? target.circularType ?? (tops < bottoms ? 'top' : 'bottom');
    if (type === 'top') tops++;
    else bottoms++;
    link.circularType = source.circularType = target.circularType = type;
  }
  for (const link of links) {
    if (link.circular && link.source.circularType === link.target.circularType) {
      link.circularType = link.source.circularType;
    }
  }
}

const center = (n: SankeyNode): number => (n.y0 + n.y1) / 2;

/** Top to bottom; a node on a cycle goes to the side its loops run on. */
function byBreadth(a: SankeyNode, b: SankeyNode): number {
  if (a.partOfCycle === b.partOfCycle) return a.y0 - b.y0;
  return a.circularType === 'top' || b.circularType === 'bottom' ? -1 : 1;
}

/** Is on a cycle of more than one node. */
const onLoop = (n: SankeyNode): boolean =>
  [...n.sourceLinks, ...n.targetLinks].some((l) => l.circular && l.source !== l.target);

/** Mean center of the nodes at the other end of `links`, `undefined` without any. */
function meanCenter(links: readonly SankeyLink[], end: 'source' | 'target'): number | undefined {
  if (links.length === 0) return undefined;
  return links.reduce((s, l) => s + center(l[end]), 0) / links.length;
}

/** Push overlapping nodes of a column down, then back up from the bottom. */
function resolveCollisions(column: SankeyNode[], y0: number, y1: number, padding: number): void {
  column.sort(byBreadth);
  let y = y0;
  for (const node of column) {
    if (y > node.y0) shiftNode(node, y - node.y0);
    y = node.y1 + padding;
  }
  y = y1 + padding;
  for (let i = column.length - 1; i >= 0; i--) {
    const node = column[i]!;
    const dy = node.y1 + padding - y;
    if (dy > 0) shiftNode(node, -dy);
    else if (i === column.length - 1) break;
    y = node.y0;
  }
}

/** The node area once the loops have their room (the library's `scaleSankeySize`). */
function areaFor(
  links: readonly SankeyLink[],
  last: number,
  W: number,
  H: number,
): SankeyGraph['extent'] {
  let [top, bottom, left, right] = [0, 0, 0, 0];
  for (const l of links) {
    if (!l.circular) continue;
    if (l.circularType === 'top') top += l.width;
    else bottom += l.width;
    if (l.target.layer === 0) left += l.width;
    if (l.source.layer === last) right += l.width;
  }
  const room = (v: number): number => (v > 0 ? v + VERTICAL_MARGIN + BASE_RADIUS : 0);
  const fx = W / (W + room(left) + room(right));
  const fy = H / (H + room(top) + room(bottom));
  // As in the library, the start of the area is the room itself and not its scaled size.
  return { x0: room(left), x1: right > 0 ? W * fx : W, y0: room(top), y1: H * fy };
}

/** Node positions of a graph with cycles, and the area they are laid out in. */
export function layoutCircular(
  nodes: readonly SankeyNode[],
  links: readonly SankeyLink[],
  columns: readonly SankeyNode[][],
  layers: number,
  W: number,
  H: number,
  options: SankeyLayoutOptions,
): Pick<SankeyGraph, 'padding' | 'ky' | 'extent'> {
  selectCircularTypes(links);
  // Unlike the library's, the padding is capped, so nodes always have a height.
  const { padding: py, ky: fit } = scaleOf(columns, H, options.nodePadding);
  let ky = fit * SCALE;
  for (const l of links) l.width = l.value * ky;
  const area = areaFor(links, layers - 1, W, H);
  placeLayers(nodes, layers, area, options.nodeWidth);
  // The scale shrinks by the ratio of the heights before and after loops got their room.
  const { y0, y1 } = area;
  ky *= H > 0 ? y1 / H : 0;
  for (const l of links) l.width = l.value * ky;

  const end = columns.length - 1;
  // The first loop runs below, so loops above mean loops on both sides.
  const bothSides = y0 > 0;
  for (const column of columns) {
    const n = column.length;
    column.forEach((node, i) => {
      const h = node.value * ky;
      if (n === 1 && (node.depth === end || node.depth === 0)) node.y0 = y1 / 2 - h;
      else if (node.partOfCycle) {
        if (!onLoop(node)) node.y0 = y1 / 2 + i;
        else node.y0 = node.circularType === 'top' ? y0 + i : y1 - h - i;
      } else node.y0 = bothSides ? (y1 - y0) / 2 - n / 2 + i : ((y1 - y0) / n) * i;
      node.y1 = node.y0 + h;
    });
  }

  // The library visits layers in the order of their numbers as text (10 before 2).
  const visits = [...columns].sort((a, b) => (String(a[0]!.layer) < String(b[0]!.layer) ? -1 : 1));
  const resolve = (): void => {
    for (const column of visits) resolveCollisions(column, y0, y1, py);
  };
  const byLayer = columns.map((c) => [...c]);
  const loops = new Set(nodes.filter(onLoop));
  resolve();
  let alpha = 1;
  for (let i = options.iterations ?? 50; i > 0; i--) {
    alpha *= 0.99;
    for (const column of visits) {
      const { depth } = column[0]!;
      const alone = column.length === 1 && (depth === 0 || depth === end);
      for (const node of column) {
        if (loops.has(node) || node.sourceLinks.length + node.targetLinks.length === 0) continue;
        if (alone) {
          shiftNode(node, y1 / 2 - center(node));
          continue;
        }
        const target = meanCenter(node.sourceLinks, 'target');
        const source = meanCenter(node.targetLinks, 'source');
        const goal = target && source ? (target + source) / 2 : target || source || 0;
        shiftNode(node, (goal - center(node)) * alpha);
      }
    }
    resolve();
  }

  stackAtNodes(nodes);
  const spans = links.filter((l) => !l.circular && l.target.layer - l.source.layer > 1);
  const layerNodes: SankeyNode[][] = [];
  for (const column of byLayer) layerNodes[column[0]!.layer] = column;
  for (let i = 0; i < SORT_ROUNDS; i++) {
    sortLinks(nodes);
    for (const l of spans) clearWay(l, layerNodes, y0, y1);
    sortLinks(nodes);
  }
  ky *= fillHeight(nodes, links, y0, y1);
  return { padding: py, ky, extent: area };
}

/** Links by the nodes at their other end: plain ones from a node's top, loops from its bottom. */
function stackAtNodes(nodes: readonly SankeyNode[]): void {
  for (const node of nodes) {
    node.sourceLinks.sort((a, b) => byBreadth(a.target, b.target) || a.index - b.index);
    node.targetLinks.sort((a, b) => byBreadth(a.source, b.source) || a.index - b.index);
  }
  for (const node of nodes) {
    for (const [list, end] of [
      [node.sourceLinks, 'y0'],
      [node.targetLinks, 'y1'],
    ] as const) {
      let top = node.y0;
      let bottom = node.y1;
      for (const l of list) {
        if (l.circular) {
          l[end] = bottom - l.width / 2;
          bottom -= l.width;
        } else {
          l[end] = top + l.width / 2;
          top += l.width;
        }
      }
    }
  }
}

const goesUp = (l: SankeyLink): boolean => l.y0 > l.y1;

/** How far a link rises or falls (taken as a straight line) over the horizontal extent of `other`. */
function rise(link: SankeyLink, other: SankeyLink): number {
  const slope = Math.abs(link.y1 - link.y0) / Math.abs(link.target.x0 - link.source.x1);
  return (other.target.x0 - other.source.x1) * slope;
}

/**
 * Order of two plain links at a node, `far` being their other end. When they slope the same way and
 * end in different layers, one is moved along its slope to be compared where the other ends (the
 * library's `linkPerpendicularYToLinkTarget` and `linkPerpendicularYToLinkSource`).
 */
function comparePlain(a: SankeyLink, b: SankeyLink, far: 'source' | 'target'): number {
  const out = far === 'target';
  const at = out ? 'y1' : 'y0';
  const layers = a[far].layer - b[far].layer;
  if (layers === 0 || goesUp(a) !== goesUp(b)) return a[at] - b[at];
  const [moved, other] = layers > 0 ? [b, a] : [a, b];
  const y = moved.y1 + (goesUp(moved) === out ? -1 : 1) * rise(moved, other);
  return moved === a ? y - b[at] : a[at] - y;
}

/** Order of two links at a node: top loops, plain links, bottom loops. */
function compareLinks(a: SankeyLink, b: SankeyLink, far: 'source' | 'target'): number {
  if (!a.circular && !b.circular) return comparePlain(a, b, far);
  if (a.circular !== b.circular) {
    return ((a.circular ? a : b).circularType === 'top') === a.circular ? -1 : 1;
  }
  if (a.circularType !== b.circularType) return a.circularType === 'top' ? -1 : 1;
  const sign = a.circularType === 'top' ? 1 : -1;
  const layers = a[far].layer - b[far].layer;
  if (far === 'target') return layers === 0 ? sign * (a.target.y1 - b.target.y1) : -sign * layers;
  return layers === 0 ? a.source.y1 - b.source.y1 : sign * layers;
}

/** Sort the links at each node and stack them (`sortSourceLinks`, then `sortTargetLinks`). */
function sortLinks(nodes: readonly SankeyNode[]): void {
  for (const far of ['target', 'source'] as const) {
    const at = far === 'target' ? 'y0' : 'y1';
    for (const node of nodes) {
      const list = far === 'target' ? node.sourceLinks : node.targetLinks;
      list.sort((a, b) => a.index - b.index).sort((a, b) => compareLinks(a, b, far));
      let y = node.y0;
      for (const l of list) {
        l[at] = y + l.width / 2;
        y += l.width;
      }
      // Bottom loops hug the bottom of the node.
      y = node.y1;
      for (let i = list.length - 1; i >= 0; i--) {
        const l = list[i]!;
        if (l.circularType === 'bottom') l[at] = y - l.width / 2;
        y -= l.width;
      }
    }
  }
}

/** Move a node and its links, unless it would leave the node area. */
function moveNode(node: SankeyNode, dy: number, y0: number, y1: number): void {
  if (node.y0 + dy < y0 || node.y1 + dy > y1) return;
  shiftNode(node, dy);
  for (const l of node.targetLinks) l.y1 += dy;
  for (const l of node.sourceLinks) l.y0 += dy;
}

/** Move the nodes that a long link passes over (the library's `resolveNodeLinkOverlaps`). */
function clearWay(
  link: SankeyLink,
  layers: readonly (readonly SankeyNode[] | undefined)[],
  y0: number,
  y1: number,
): void {
  const span = link.target.layer - link.source.layer;
  for (let i = 1; i < span; i++) {
    const t = i / span;
    const u = 1 - t;
    const column = layers[link.source.layer + i] ?? [];
    for (const node of column) {
      const y = (u * u * u + 3 * t * u * u) * link.y0 + (3 * t * t * u + t * t * t) * link.y1;
      const top = y - link.width / 2;
      const bottom = y + link.width / 2;
      const up = top > node.y0 && top < node.y1;
      const down =
        !up && ((bottom > node.y0 && bottom < node.y1) || (top < node.y0 && bottom > node.y1));
      if (!up && !down) continue;
      let dy = up ? node.y1 - top + 10 : bottom - node.y0 + 10;
      if (up && node.circularType !== 'bottom') dy = -dy;
      moveNode(node, dy, y0, y1);
      for (const other of column) {
        if (other === node) continue;
        const hit = up
          ? (node.y0 > other.y0 && node.y0 < other.y1) ||
            (node.y1 > other.y0 && node.y1 < other.y1) ||
            (node.y0 < other.y0 && node.y1 > other.y1)
          : other.y0 < node.y1 && other.y1 > node.y1;
        if (hit) moveNode(other, dy, y0, y1);
      }
    }
  }
}

/** With loops on one side only, stretch the nodes over the height of their area; the factor. */
function fillHeight(
  nodes: readonly SankeyNode[],
  links: readonly SankeyLink[],
  y0: number,
  y1: number,
): number {
  const sides = new Set(links.map((l) => l.circularType));
  if (sides.has('top') && sides.has('bottom')) return 1;
  let min = Infinity;
  let max = -Infinity;
  for (const n of nodes) {
    min = Math.min(min, n.y0);
    max = Math.max(max, n.y1);
  }
  if (!(max > min)) return 1;
  const ratio = (y1 - y0) / (max - min);
  for (const item of [...nodes, ...links]) {
    item.y0 = (item.y0 - min) * ratio;
    item.y1 = (item.y1 - min) * ratio;
  }
  for (const l of links) l.width *= ratio;
  return ratio;
}

/** Restack links after nodes moved: loops go to the side of the diagram they are nearer to. */
export function updateCircular(graph: SankeyGraph): void {
  stackAtNodes(graph.nodes);
  for (const l of graph.links) {
    if (!l.circular) continue;
    const type = l.y0 + l.y1 < graph.extent.y1 ? 'top' : 'bottom';
    l.circularType = l.source.circularType = l.target.circularType = type;
  }
  sortLinks(graph.nodes);
  routeCircularLinks(graph);
}

/** Layers a loop spans back (0 for a self link). */
const span = (l: SankeyLink): number => l.source.layer - l.target.layer;

/** Only circular link at both its ends (d3-sankey-circular's `onlyCircularLink`). */
function onlyCircular(l: SankeyLink): boolean {
  let s = 0;
  let t = 0;
  for (const m of l.source.sourceLinks) if (m.circular) s++;
  for (const m of l.target.targetLinks) if (m.circular) t++;
  return s <= 1 && t <= 1;
}

/** Two loops whose layer spans overlap (their lanes must stack). */
function loopsCross(a: SankeyLink, b: SankeyLink): boolean {
  return !(a.source.layer < b.target.layer || a.target.layer > b.source.layer);
}

/** Loop routes (d3-sankey-circular's `addCircularPathData`, see {@link CircularPath}). */
export function routeCircularLinks(graph: SankeyGraph): void {
  const loops = graph.links.filter((l) => l.circular);
  const buffers = new Map<SankeyLink, number>();
  for (const type of ['bottom', 'top'] as const) {
    const sign = type === 'bottom' ? 1 : -1;
    // Shortest spans first (innermost lanes), then by where they leave their source.
    const list = loops
      .filter((l) => l.circularType === type)
      .sort((a, b) => span(a) - span(b) || sign * (b.y0 - a.y0) || a.index - b.index);
    list.forEach((l, i) => {
      let buffer = 0;
      if (!(l.source === l.target && onlyCircular(l))) {
        for (let j = 0; j < i; j++) {
          const m = list[j]!;
          if (loopsCross(l, m))
            buffer = Math.max(buffer, buffers.get(m)! + m.width / 2 + CIRCULAR_GAP);
        }
      }
      buffers.set(l, buffer + l.width / 2);
    });
  }
  const radius = (l: SankeyLink, side: 'source' | 'target'): number => {
    const sign = l.circularType === 'bottom' ? 1 : -1;
    const layer = side === 'source' ? l.source.layer : l.target.layer;
    const at = (m: SankeyLink): number => (side === 'source' ? m.y0 : m.y1);
    const same = loops
      .filter(
        (m) =>
          m.circularType === l.circularType &&
          (side === 'source' ? m.source.layer : m.target.layer) === layer,
      )
      .sort((a, b) => sign * (at(b) - at(a)) || a.index - b.index);
    let offset = 0;
    for (const m of same) {
      if (m === l) break;
      offset += m.width + CIRCULAR_GAP;
    }
    return BASE_RADIUS + l.width / 2 + offset;
  };
  const { y1 } = graph.extent;
  const top = graph.links.reduce((m, l) => Math.min(m, l.source.y0), Infinity);
  for (const l of loops) {
    const bottom = l.circularType !== 'top';
    const buffer = buffers.get(l)!;
    let rSource: number;
    let rTarget: number;
    let extent: number;
    if (l.source === l.target && onlyCircular(l)) {
      rSource = rTarget = BASE_RADIUS + l.width / 2;
      extent = bottom
        ? l.source.y1 + VERTICAL_MARGIN + buffer
        : l.source.y0 - VERTICAL_MARGIN - buffer;
    } else {
      rSource = radius(l, 'source');
      rTarget = radius(l, 'target');
      extent = bottom
        ? Math.max(y1, l.source.y1, l.target.y1) + VERTICAL_MARGIN + buffer
        : top - VERTICAL_MARGIN - buffer;
    }
    const sourceX = l.source.x1;
    const targetX = l.target.x0;
    l.path = {
      sourceX,
      sourceY: l.y0,
      targetX,
      targetY: l.y1,
      rightX: sourceX + NODE_BUFFER + rSource,
      leftX: targetX - NODE_BUFFER - rTarget,
      rSource,
      rTarget,
      extent,
    };
  }
}
