import { describe, expect, it } from 'vitest';
import { geoRotation } from 'd3-geo';
import type { SelectionQuery } from '@mk7s/holochart-runtime';
import { Matrix4, Vector3 } from 'three';
import { layoutFigure, hoverContext, hoverQuery } from '../scattergeo/__testing__/figure.ts';
import { scattergeo } from '../scattergeo/index.ts';
import { geoCoordinateFrame } from './coordinate-frame.ts';
import { globePoint } from './globe-frame.ts';

function fixture(type: string) {
  return layoutFigure({
    data: [{ type: 'scattergeo', mode: 'markers', lon: [0, 10, 170], lat: [0, 20, 0] }],
    layout: {
      geo: {
        projection: { type },
        fitbounds: false,
        lonaxis: { range: [-180, 180] },
        lataxis: { range: [-90, 90] },
      },
    },
  } as never);
}

describe.each(['equirectangular', 'orthographic', 'globe3d'])(
  'geo coordinate frame (%s)',
  (type) => {
    it('roundtrips live view coordinates and carries the frame into hover/selection', () => {
      const f = fixture(type),
        sp = f.subplot(),
        mapping = geoCoordinateFrame(sp);
      expect(geoCoordinateFrame(sp)).toBe(mapping);
      expect(scattergeo.coordinateFrame!(f.calcs[0]!, f.fullData[0]!, hoverContext(f))).toBe(
        mapping,
      );
      const output: [number, number] = [0, 0],
        coordinates: Record<string, number> = {};
      const point = { lon: 10, lat: 20 };
      for (const scale of [1, 1.3]) {
        const state = sp.view!.state;
        sp.view!.set({ scale, translate: [state.translate[0] + 10, state.translate[1] - 5] });
        expect(mapping.toContainer(point, output)).toBe(true);
        expect(mapping.toCoordinates(...output, coordinates)).toBe(true);
        expect(coordinates.lon).toBeCloseTo(point.lon);
        expect(coordinates.lat).toBeCloseTo(point.lat);
        const found = scattergeo.hoverPoints!(
          f.calcs[0]!,
          f.fullData[0]!,
          { ...hoverQuery(...output), frame: mapping, coordinates },
          hoverContext(f),
        );
        expect(found[0]?.pointIndex).toBe(1);
        for (const kind of ['rect', 'lasso'] as const) {
          const [x, y] = output;
          const pixels = {
            kind,
            x: [x - 5, x + 5] as const,
            y: [y - 5, y + 5] as const,
            ...(kind === 'lasso'
              ? {
                  polygon: [
                    [x - 5, y - 5],
                    [x + 5, y - 5],
                    [x + 5, y + 5],
                    [x - 5, y + 5],
                  ] as [number, number][],
                }
              : {}),
          };
          const query: SelectionQuery = {
            kind,
            x: [-100, -90],
            y: [-100, -90],
            frame: mapping,
            pixels,
          };
          expect(
            scattergeo.selectPoints!(f.calcs[0]!, f.fullData[0]!, query, hoverContext(f)),
          ).toEqual([1]);
        }
      }
      expect(mapping.toContainer({ lon: NaN, lat: 0 }, output)).toBe(false);
      expect(mapping.toCoordinates(-100, -100, coordinates)).toBe(false);
      if (type !== 'equirectangular')
        expect(mapping.toContainer({ lon: 170, lat: 0 }, output)).toBe(false);
    });
  },
);

it('globe surface coordinates match its actual camera/world placement after rotation', () => {
  const f = fixture('globe3d'),
    sp = f.subplot(),
    mapping = geoCoordinateFrame(sp);
  sp.view!.set({ rotation: { lon: 20, lat: 10, roll: 15 }, scale: 1.1 });
  const output: [number, number] = [0, 0];
  expect(mapping.toContainer({ lon: 30, lat: 20 }, output)).toBe(true);
  const sphere = globePoint(30, 20, 1, [0, 0, 0]);
  const world = new Vector3(...(sphere as [number, number, number])).applyMatrix4(
    sp.globeMatrix(new Matrix4()),
  );
  const clip = sp.clipRect;
  expect(output[0]).toBeCloseTo(clip.x + world.x);
  expect(output[1]).toBeCloseTo(clip.y + clip.height - world.y);
});

it('finds the map antimeridian along a data segment and follows the live rotation', () => {
  const sp = fixture('equirectangular').subplot();
  const mapping = geoCoordinateFrame(sp);
  const west = { lon: 160, lat: 0 };
  const east = { lon: 200, lat: 0 };
  expect(mapping.seamBetween?.(west, east)).toBeCloseTo(0.5, 8);
  expect(mapping.seamBetween?.(east, west)).toBeCloseTo(0.5, 8);
  expect(mapping.seamBetween?.({ lon: -110, lat: 0 }, { lon: 110, lat: 0 })).toBeUndefined();
  expect(mapping.seamBetween?.(west, west)).toBeUndefined();
  expect(mapping.seamBetween?.(west, { lon: 550, lat: 0 })).toBeUndefined();

  const rotation = { lon: 10, lat: 20, roll: 12 };
  sp.view!.set({ rotation });
  const cut = mapping.seamBetween?.(west, east);
  expect(cut).not.toBeUndefined();
  const rotate = geoRotation([-rotation.lon, -rotation.lat, rotation.roll]);
  expect(Math.abs(rotate([west.lon + 40 * cut!, 0])[0])).toBeCloseTo(180, 5);
  const globe = geoCoordinateFrame(fixture('orthographic').subplot());
  expect(globe.seamBetween?.(west, east)).toBeUndefined();
});

it('can project outside a viewport rectangle while retaining the projection horizon', () => {
  const sp = fixture('equirectangular').subplot();
  const frame = geoCoordinateFrame(sp);
  const output: [number, number] = [0, 0];
  const point = { lon: 175, lat: 0 };
  sp.view!.set({ scale: 1.5 });
  expect(frame.toContainer(point, output)).toBe(false);
  expect(frame.toContainer(point, output, false)).toBe(true);
  expect(sp.contains(...output)).toBe(false);

  const globe = geoCoordinateFrame(fixture('orthographic').subplot());
  expect(globe.toContainer({ lon: 170, lat: 0 }, output, false)).toBe(false);
});
