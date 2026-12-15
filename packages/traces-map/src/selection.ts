import { attr, getIn, type FullTrace } from '@mk7s/holochart-core';
import { pointInPolygon, type Viewport } from '@mk7s/holochart-render';
import type { SelectionQuery } from '@mk7s/holochart-runtime';
import { projectMapPoint } from './view.ts';

export const DESELECT_DIM = 0.2;

const opacity = attr.number({
  min: 0,
  max: 1,
  editType: 'style',
  description: 'Opacity of these marks during a selection.',
});

export const regionSelectionStyle = attr.object(
  {
    marker: attr.object(
      { opacity },
      { editType: 'style', description: 'Region marker style during a selection.' },
    ),
  },
  { editType: 'style', description: 'Region style during a selection.' },
);

export const scatterSelectionStyle = attr.object(
  {
    marker: attr.object(
      {
        opacity,
        color: attr.color({ editType: 'style', description: 'Marker color during a selection.' }),
        size: attr.number({
          min: 0,
          editType: 'style',
          description: 'Marker diameter in pixels during a selection.',
        }),
      },
      { editType: 'style', description: 'Marker style during a selection.' },
    ),
  },
  { editType: 'style', description: 'Point style during a selection.' },
);

export function selectionMarker(trace: FullTrace, which: 'selected' | 'unselected') {
  return getIn(trace, `${which}.marker`) as
    { opacity?: number; size?: number; color?: string } | undefined;
}

/** Build the pixel hit test once per drag, using the same native projection as the map. */
export function mapSelection(viewport: Viewport, query: SelectionQuery) {
  const { rect } = viewport;
  const { x, y, polygon } = query.pixels ?? query;
  const left = Math.max(rect.x, Math.min(...x));
  const right = Math.min(rect.x + rect.width, Math.max(...x));
  const top = Math.max(rect.y, Math.min(...y));
  const bottom = Math.min(rect.y + rect.height, Math.max(...y));
  const lasso = polygon?.flat();
  return (lon: number, lat: number) => {
    const p = projectMapPoint(viewport, lon, lat);
    if (!p) return false;
    const cx = rect.x + p[0];
    const cy = rect.y + p[1];
    return (
      cx >= left &&
      cx <= right &&
      cy >= top &&
      cy <= bottom &&
      (!lasso || pointInPolygon(cx, cy, lasso))
    );
  };
}

export type GeoRings = readonly (readonly (readonly number[])[])[];
type Point = [number, number];

function openLength(ring: GeoRings[number]): number {
  const last = ring.at(-1)!;
  return ring[0]![0] === last[0] && ring[0]![1] === last[1] ? ring.length - 1 : ring.length;
}

function sphericalArea(ring: GeoRings[number]): number {
  const n = openLength(ring);
  let total = 0;
  let previous = ring[n - 1]!;
  for (let i = 0; i < n; i++) {
    const point = ring[i]!;
    total +=
      (point[0]! - previous[0]!) *
      (Math.sin((previous[1]! * Math.PI) / 180) + Math.sin((point[1]! * Math.PI) / 180));
    previous = point;
  }
  return Math.abs(total);
}

/** The mean of the vertices of the largest polygon, excluding duplicated ring end points. */
export function regionCenter(polygons: readonly GeoRings[]): Point | null {
  let largest: GeoRings | undefined;
  let maxArea = 0;
  for (const rings of polygons) {
    const area = rings.reduce(
      (sum, ring, i) => sum + (i === 0 ? sphericalArea(ring) : -sphericalArea(ring)),
      0,
    );
    if (area <= maxArea) continue;
    maxArea = area;
    largest = rings;
  }
  if (!largest) return null;
  let lon = 0,
    lat = 0,
    count = 0;
  for (const ring of largest) {
    const n = openLength(ring);
    for (let i = 0; i < n; i++) {
      lon += ring[i]![0]!;
      lat += ring[i]![1]!;
    }
    count += n;
  }
  return [lon / count, lat / count];
}
