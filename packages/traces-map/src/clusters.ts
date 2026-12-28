// Point clusters for `scattermap`, the way MapLibre groups a GeoJSON source: fixed groups for each
// whole zoom level, built from the groups of the level below. Free of imports with state, because
// the script-tag build fetches this file on its own.
import type { RGBA } from '@mk7s/holochart-render';
import type { PlacedLabels } from './map-labels.ts';

/** MapLibre's `clusterRadius` in pixels, on a world of 512 pixels at zoom 0. */
const RADIUS = 50 / 512;
/** MapLibre cuts its GeoJSON tiles down to this level, and enlarges them beyond it. */
const TILE_MAX_ZOOM = 18;
const MAX_ZOOM = 24;

interface Level {
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** Points in each group. */
  readonly count: Uint32Array;
  /** Index of the point of a group of one. */
  readonly point: Uint32Array;
}

/** The points as groups of one, without the gaps. */
function single(x: Float64Array, y: Float64Array): Level {
  const point = new Uint32Array(x.length);
  let n = 0;
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]! + y[i]!)) point[n++] = i;
  const kept = point.subarray(0, n);
  return {
    x: Float64Array.from(kept, (i) => x[i]!),
    y: Float64Array.from(kept, (i) => y[i]!),
    count: new Uint32Array(n).fill(1),
    point: kept,
  };
}

/** Join groups that are at most `radius` apart. The first group of the input leads each join. */
function join(from: Level, radius: number): Level {
  const { x, y, count, point } = from;
  const size = x.length;
  // Linked lists of the groups in each grid cell. Cells that share a hash only cost time.
  let buckets = 16;
  while (buckets < size) buckets *= 2;
  const first = new Int32Array(buckets).fill(-1);
  const next = new Int32Array(size);
  const cell = (cx: number, cy: number) =>
    ((Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) >>> 0) & (buckets - 1);
  for (let i = size - 1; i >= 0; i--) {
    const at = cell(Math.floor(x[i]! / radius), Math.floor(y[i]! / radius));
    next[i] = first[at]!;
    first[at] = i;
  }

  const outX = new Float64Array(size);
  const outY = new Float64Array(size);
  const outCount = new Uint32Array(size);
  const outPoint = new Uint32Array(size);
  const joined = new Uint8Array(size);
  let n = 0;
  for (let i = 0; i < size; i++) {
    if (joined[i]) continue;
    joined[i] = 1;
    const x0 = x[i]!;
    const y0 = y[i]!;
    let total = count[i]!;
    let sumX = x0 * total;
    let sumY = y0 * total;
    const cx = Math.floor(x0 / radius);
    const cy = Math.floor(y0 / radius);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let k = first[cell(cx + dx, cy + dy)]!; k >= 0; k = next[k]!) {
          if (joined[k] || (x[k]! - x0) ** 2 + (y[k]! - y0) ** 2 > radius * radius) continue;
          joined[k] = 1;
          total += count[k]!;
          sumX += x[k]! * count[k]!;
          sumY += y[k]! * count[k]!;
        }
      }
    }
    const alone = total === count[i];
    outX[n] = alone ? x0 : sumX / total;
    outY[n] = alone ? y0 : sumY / total;
    outCount[n] = total;
    outPoint[n++] = point[i]!;
  }
  // Nothing joined: share the arrays instead of keeping a copy for every level.
  if (n === size) return from;
  return {
    x: outX.slice(0, n),
    y: outY.slice(0, n),
    count: outCount.slice(0, n),
    point: outPoint.slice(0, n),
  };
}

interface Points {
  readonly x: Float64Array;
  readonly y: Float64Array;
}

const cache = new WeakMap<Points, { maxzoom: number; levels: Level[] }>();

/** The groups at a zoom level, or `undefined` above `maxzoom`. */
function groupsAt(points: Points, zoom: number, maxzoom: number): Level | undefined {
  const top = Math.min(Math.round(maxzoom), MAX_ZOOM);
  const level = clusterLevel(zoom);
  if (level > top) return;
  let known = cache.get(points);
  if (known?.maxzoom !== top) cache.set(points, (known = { maxzoom: top, levels: [] }));
  const { levels } = known;
  while (levels.length <= top - level) {
    const from = levels.at(-1) ?? single(points.x, points.y);
    levels.push(join(from, RADIUS / 2 ** (top - levels.length)));
  }
  return levels[top - level];
}

/** The zoom level whose groups the map shows. */
export const clusterLevel = (zoom: number) =>
  Math.min(Math.max(Math.floor(zoom), 0), TILE_MAX_ZOOM);

/** A count as MapLibre shortens it: 950, 1.2k, 12k. */
export function shortCount(count: number): string {
  if (count < 1000) return String(count);
  return (count < 10000 ? Math.round(count / 100) / 10 : Math.round(count / 1000)) + 'k';
}

/** The entry of a `cluster` array for a group. A number as `step` advances at its multiples. */
export function stepped(value: unknown, step: unknown, count: number): unknown {
  if (!Array.isArray(value)) return value;
  let index = 0;
  if (Array.isArray(step)) while (index < step.length && count >= Number(step[index])) index++;
  else if (Number(step) > 0) index = Math.floor(count / Number(step));
  return value[Math.min(index, value.length - 1)];
}

export interface ClusterDrawing {
  /** Mercator x of the points, with `NaN` for those inside a cluster. */
  readonly shown: Float64Array;
  readonly markers: {
    readonly x: Float64Array;
    readonly y: Float64Array;
    readonly size: Float32Array;
    readonly color: Float32Array;
    readonly opacity: Float32Array;
  };
  readonly counts: PlacedLabels['labels'];
}

export interface ClusterStyle {
  readonly cluster: Readonly<Record<string, unknown>>;
  readonly opacity: number;
  /** The rest is the map package's code, passed in to keep this file on its own. */
  color(value: unknown): RGBA;
  latitude(y: number): number;
  /** The color of a count on its circle, unless the trace sets one. */
  contrast?(color: RGBA): RGBA;
}

/** What a map draws at `zoom`, or `undefined` where every point stands on its own. */
export function drawClusters(
  points: Points,
  zoom: number,
  { cluster, opacity, color, latitude, contrast }: ClusterStyle,
): ClusterDrawing | undefined {
  const groups = groupsAt(points, zoom, Number(cluster['maxzoom'] ?? MAX_ZOOM));
  if (!groups) return;
  const shown = new Float64Array(points.x.length).fill(NaN);
  const clusters: number[] = [];
  groups.count.forEach((count, i) => {
    const point = groups.point[i]!;
    if (count > 1) clusters.push(i);
    else shown[point] = points.x[point]!;
  });
  const of = (key: string, i: number) => stepped(cluster[key], cluster['step'], groups.count[i]!);
  const number = (key: string, dflt: number) => (i: number) => Number(of(key, i) ?? dflt);
  const size = number('size', 20);
  const alpha = number('opacity', 1);
  const colors = new Float32Array(clusters.length * 4);
  const counts = clusters.map((i, at) => {
    const fill = color(of('color', i));
    colors.set(fill, at * 4);
    const text = shortCount(groups.count[i]!);
    const [r, g, b] = contrast?.(fill) ?? [];
    return {
      lon: groups.x[i]! * 360 - 180,
      lat: latitude(groups.y[i]!),
      label: { text, x: NaN, y: NaN, ...(contrast && { color: [r!, g!, b!, opacity] as const }) },
    };
  });
  return {
    shown,
    markers: {
      x: Float64Array.from(clusters, (i) => groups.x[i]!),
      y: Float64Array.from(clusters, (i) => groups.y[i]!),
      size: Float32Array.from(clusters, (i) => 2 * size(i)),
      color: colors,
      opacity: Float32Array.from(clusters, (i) => opacity * alpha(i)),
    },
    counts,
  };
}
