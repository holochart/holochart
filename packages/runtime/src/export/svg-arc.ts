import type { ArcShape } from '@mk7s/holochart-render';
import { n } from './svg-paint.ts';

/** SVG contour of the renderer's annular sector, including pad offsets and tangent corners. */
export function svgArcPath(x: number, y: number, shape: Readonly<ArcShape>): string {
  const { mid, half, r0, r1, h, cornerInner, cornerOuter } = shape;
  const point = (radius: number, angle: number): string =>
    `${n(x + radius * Math.cos(mid + angle))} ${n(y - radius * Math.sin(mid + angle))}`;

  if (half >= Math.PI) {
    const circle = (r: number, sweep: number): string =>
      `M${point(r, -Math.PI)}${arc(r, point(r, 0), sweep)}${arc(r, point(r, -Math.PI), sweep)}Z`;
    return circle(r1, 0) + (r0 > 0 ? circle(r0, 1) : '');
  }

  const outer = tangent(r1, -cornerOuter, h, half);
  let path = `M${point(outer.sideRadius, -outer.sideAngle)}`;
  if (cornerOuter > 0) path += arc(cornerOuter, point(r1, -outer.arcAngle), 0);
  if (outer.arcAngle > 0) path += arc(r1, point(r1, outer.arcAngle), 0, 2 * outer.arcAngle);
  if (cornerOuter > 0) path += arc(cornerOuter, point(outer.sideRadius, outer.sideAngle), 0);

  if (half <= Math.PI / 2 && r0 * Math.sin(half) <= h) {
    // The inner circle does not reach either padded side. Their intersection is the pie apex.
    return `${path}L${point(h / Math.sin(half), 0)}Z`;
  }

  // At a reflex angle, the padded sides join around the ray origins along a circle of radius h.
  const innerRadius = Math.max(r0, h);
  if (innerRadius === 0) return `${path}L${point(0, 0)}Z`;
  const inner = tangent(innerRadius, cornerInner, h, half);
  path += `L${point(inner.sideRadius, inner.sideAngle)}`;
  if (cornerInner > 0) path += arc(cornerInner, point(innerRadius, inner.arcAngle), 0);
  if (inner.arcAngle > 0)
    path += arc(innerRadius, point(innerRadius, -inner.arcAngle), 1, 2 * inner.arcAngle);
  if (cornerInner > 0) path += arc(cornerInner, point(inner.sideRadius, -inner.sideAngle), 0);
  return path + 'Z';
}

/** Contour at distance width inside the original edge, where the GPU switches to the fill. */
export function svgInsetArcPath(x: number, y: number, shape: ArcShape, width: number): string {
  const { r0, r1, half, h } = shape;
  const inner = r0 > 0 ? r0 + width : 0;
  const outer = r1 - width;
  const pad = h < 0 ? h : h + width;
  if (outer <= inner || pad >= outer || (half < Math.PI / 2 && pad >= outer * Math.sin(half)))
    return '';

  // Insetting moves the side and arc by the same amount, so fillet centers stay fixed.
  return svgArcPath(x, y, {
    ...shape,
    r0: inner,
    r1: outer,
    h: pad,
    cornerOuter: Math.max(0, shape.cornerOuter - width),
    cornerInner: Math.max(0, shape.cornerInner - width),
  });
}

function tangent(radius: number, corner: number, h: number, half: number) {
  // The fillet center is radius ± corner from the wedge center and h + |corner| from the ray.
  // Its projection along the ray is the same as that of the tangency on the padded side.
  const centerRadius = radius + corner;
  const normal = h + Math.abs(corner);
  const along = Math.sqrt(Math.max(0, centerRadius ** 2 - normal ** 2));
  return {
    sideRadius: Math.hypot(along, h),
    sideAngle: half - Math.atan2(h, along),
    arcAngle: Math.max(0, half - Math.atan2(normal, along)),
  };
}

function arc(radius: number, end: string, sweep: number, extent = 0): string {
  const r = n(radius);
  return `A${r} ${r} 0 ${extent > Math.PI ? 1 : 0} ${sweep} ${end}`;
}
