import { Viewport } from '@mk7s/holochart-render';
import { PointIndex } from '@mk7s/holochart-render/picking';
import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { nearestGroundPoint } from './ground-hover.ts';

function pitchedViewport() {
  const viewport = new Viewport(
    { canvasWidth: 300, canvasHeight: 200, pixelRatio: 1, invalidate: () => undefined },
    { rect: { x: 40, y: 30, width: 200, height: 120 } },
  );
  const camera = new PerspectiveCamera();
  // A ground plane with clip W = 1 + 4y and a horizon at the viewport's local y = 90.
  camera.projectionMatrix.set(2, 0, 0, -1, 0, -2, 0, 1, 0, 0, 1, 0, 0, 4, 0, 1);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  viewport.projector = {
    camera,
    layout: () => undefined,
    project: () => [NaN, NaN],
    unproject: () => [NaN, NaN],
  };
  return viewport;
}

describe('density map picking', () => {
  it('uses the index and ranks candidates by projected distance under pitch', () => {
    const viewport = pitchedViewport();
    const x = Float64Array.of(NaN, 0.51, 0.5);
    const y = Float64Array.of(NaN, 0.4, 0.412);
    const index = new PointIndex(x, y);
    const search = vi.spyOn(index, 'withinRect');
    const cy = 30 + 60 * (1 - 0.2 / 2.6);
    // Point 1 is closer in Mercator coordinates. Point 2 is closer in CSS pixels.
    const hit = nearestGroundPoint(viewport, { cx: 140, cy, distance: 2 }, { x, y }, index);
    expect(search).toHaveBeenCalledOnce();
    expect(hit).toMatchObject({ pointIndex: 2, cx: 140 });
    expect(hit?.distance).toBeCloseTo(0.6275, 3);
    expect(nearestGroundPoint(viewport, { cx: 140, cy, distance: 0.5 }, { x, y }, index)).toBe(
      undefined,
    );
  });

  it('keeps points in range when the search crosses the horizon', () => {
    const viewport = pitchedViewport();
    const x = Float64Array.of(0.5);
    const y = Float64Array.of(1);
    const index = new PointIndex(x, y);
    // The search extends past the horizon, so no finite Mercator rectangle bounds it.
    const hit = nearestGroundPoint(viewport, { cx: 140, cy: 114, distance: 20 }, { x, y }, index);
    expect(index.built).toBe(false);
    expect(hit).toEqual({ pointIndex: 0, cx: 140, cy: 102, distance: 12 });
  });
});
