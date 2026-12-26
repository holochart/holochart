import {
  END_BEVEL,
  END_MITER,
  END_ROUND,
  END_SQUARE,
  OWN_EPS,
  quadReach,
  type LineJoin,
  type SegmentEnd,
  type SegmentFrame,
} from '@mk7s/holochart-render/line-geometry';
import { n } from './svg-paint.ts';

type Point = readonly [number, number];

export type LineProject = (along: number, across: number) => string;

export function lineProject(frame: SegmentFrame): LineProject {
  const [x, y] = frame.a;
  const [dx, dy] = frame.dir;
  return (along, across) => `${n(x + dx * along - dy * across)} ${n(y + dy * along + dx * across)}`;
}

/** Boundary in the segment's own frame, with A at (0, 0) and B at (length, 0). */
export function svgLineShape(
  frame: SegmentFrame,
  aa: number,
  join: LineJoin,
  project: LineProject,
) {
  const { startEnd, endEnd, dir, len, split, halfWidth } = frame;
  const left = -quadReach(startEnd, halfWidth, aa, join);
  const right = len + quadReach(endEnd, halfWidth, aa, join);
  const box: Point[] = [
    [left, -halfWidth],
    [right, -halfWidth],
    [right, halfWidth],
    [left, halfWidth],
  ];
  const along = (p: Point): number => p[0] * dir[0] + p[1] * dir[1];
  const across = (p: Point): number => p[1] * dir[0] - p[0] * dir[1];
  const owns = (polygon: Point[], end: SegmentEnd, offset: number, sign: number) => {
    const x = along(end.tangent);
    const y = across(end.tangent);
    // A cap has no neighbor to share the stroke with.
    return x || y ? clip(polygon, sign * x, sign * y, sign * (offset * x + OWN_EPS)) : polygon;
  };

  // At a join the two segments share a bisector. Keep the renderer's ownership offset so it
  // also applies where two different widths meet at a pixel center.
  const owned = owns(owns(box, startEnd, 0, -1), endEnd, split, 1);
  if (owned.length < 3) return undefined;

  const trim = (polygon: Point[], end: SegmentEnd, offset: number, sign: number) => {
    if (end.mode === END_BEVEL) {
      const x = along(end.outer);
      return clip(polygon, x, across(end.outer), offset * x + end.bevel);
    }
    if (end.mode === END_MITER) return polygon;
    return clip(polygon, sign, 0, sign * offset + (end.mode === END_SQUARE ? halfWidth : 0));
  };
  const main = trim(trim(owned, startEnd, 0, -1), endEnd, len, 1);
  const rounds =
    (startEnd.mode === END_ROUND ? disk(project, 0, halfWidth) : '') +
    (endEnd.mode === END_ROUND ? disk(project, len, halfWidth) : '');
  const path = polygonPath(project, main) + rounds;
  return path
    ? { path, ownership: rounds ? polygonPath(project, owned) : '', left, right }
    : undefined;
}

/** Intersect a polygon with x·px + y·py ≤ limit, preserving the winding of its contour. */
function clip(points: Point[], x: number, y: number, limit: number): Point[] {
  const result: Point[] = [];
  if (points.length === 0) return result;
  const beyond = (p: Point): number => x * p[0] + y * p[1] - limit;
  let prev = points.at(-1)!;
  let from = beyond(prev);
  for (const point of points) {
    const to = beyond(point);
    if (from * to < 0) {
      const fraction = from / (from - to);
      result.push([
        prev[0] + fraction * (point[0] - prev[0]),
        prev[1] + fraction * (point[1] - prev[1]),
      ]);
    }
    if (to <= 0) result.push(point);
    prev = point;
    from = to;
  }
  return result;
}

function polygonPath(project: LineProject, points: Point[]): string {
  return points.length < 3 ? '' : `M${points.map(([x, y]) => project(x, y)).join('L')}Z`;
}

function disk(project: LineProject, x: number, radius: number): string {
  const a = project(x - radius, 0);
  const b = project(x + radius, 0);
  const r = n(radius);
  return `M${a}A${r} ${r} 0 0 1 ${b}A${r} ${r} 0 0 1 ${a}Z`;
}
