/**
 * `line.flow` on a 3D globe (backlog V3-C2): particles with trails streaming along the arcs of a
 * `scattergeo` line, in one 3D marker set under the globe.
 */
import { loadLinesMarkers3D, type Markers3D, type Viewport } from '@mk7s/holochart-render';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadGlobe } from '../geo/globe-loader.ts';
import { layoutFigure, plotContext, type LaidOutFigure } from './__testing__/figure.ts';
import { flowStyle, measureRuns, pointAlong, type FlowRuns } from './globe-flow.ts';
import { scattergeo } from './index.ts';

type Trace = Record<string, unknown>;

beforeAll(async () => {
  await loadGlobe();
});

const GLOBE = { projection: { type: 'globe3d' }, fitbounds: false };

/** Two routes: New York → London, Dakar → São Paulo. */
const LON = [-74, 0, null, -17, -46];
const LAT = [41, 51, null, 15, -23];

function figure(trace: Trace): LaidOutFigure {
  return layoutFigure({
    data: [{ type: 'scattergeo', lon: LON, lat: LAT, mode: 'lines', ...trace }],
    layout: { geo: GLOBE },
  } as never);
}

describe('line.flow defaults', () => {
  it('stays off unless given, and takes the line color', () => {
    const off = figure({}).fullData[0]!;
    expect((off['line'] as Trace)['flow']).toBeUndefined();
    const on = figure({ line: { color: '#ff0000', flow: {} } }).fullData[0]!;
    const flow = (on['line'] as Trace)['flow'] as Trace;
    expect(flow).toMatchObject({ count: 3, speed: 30, size: 4, trail: 6, opacity: 1 });
    expect(flow['color']).toBe('rgb(255, 0, 0)');
    expect(flow['time']).toBeUndefined();
    const markers = figure({ mode: 'markers', line: { flow: {} } }).fullData[0]!;
    expect((markers['line'] as Trace | undefined)?.['flow']).toBeUndefined();
  });

  it('is off with count 0', () => {
    const t = figure({ line: { flow: { count: 0 } } }).fullData[0]!;
    expect(flowStyle(t, undefined, () => [1, 1, 1, 1])).toBeUndefined();
  });
});

describe('flow geometry', () => {
  // Two runs: a unit step along x, then an L of two unit steps.
  const runs: FlowRuns = {
    x: Float32Array.of(0, 1, 0, 0, 1),
    y: Float32Array.of(0, 0, 0, 1, 1),
    z: Float32Array.of(0, 0, 0, 0, 0),
    starts: Uint32Array.of(2),
  };

  it('measures each run', () => {
    const m = measureRuns(runs);
    expect(Array.from(m.begin)).toEqual([0, 2]);
    expect(Array.from(m.end)).toEqual([2, 5]);
    expect(Array.from(m.length)).toEqual([1, 2]);
    expect(Array.from(m.along)).toEqual([0, 1, 0, 1, 2]);
  });

  it('places a point by length along its run', () => {
    const m = measureRuns(runs);
    const out = [new Float32Array(1), new Float32Array(1), new Float32Array(1)];
    pointAlong(runs, m, 1, 1.5, out, 0);
    expect([out[0]![0], out[1]![0]]).toEqual([0.5, 1]);
    pointAlong(runs, m, 1, 0.25, out, 0);
    expect([out[0]![0], out[1]![0]]).toEqual([0, 0.25]);
    pointAlong(runs, m, 0, 1, out, 0);
    expect(out[0]![0]).toBe(1);
  });
});

describe('line.flow on a globe', () => {
  it('draws every particle and trail dot in one marker set, in the globe viewport, on the arcs', async () => {
    const m3d = await loadLinesMarkers3D();
    const f = figure({ line: { flow: { count: 4, trail: 2, time: 1 } } });
    const h = plotContext(f, 0, { real: true });
    scattergeo.plot!.create(h.ctx);
    // Wait for the lazy chunks to load and the view to draw again: a fixed number of ticks was
    // not enough under a full parallel test run.
    const markersOf = () =>
      [...h.added.keys()].filter((p) => p instanceof m3d.Markers3D) as Markers3D[];
    await vi.waitFor(() => expect(markersOf()).toHaveLength(1), { timeout: 10_000 });
    const markers = markersOf();
    expect(markers).toHaveLength(1);
    const viewport = h.viewports.get('geo-globe') as unknown as Viewport;
    expect(h.added.get(markers[0]!)).toBe(viewport);
    // Parented under the globe, as the line is.
    expect(markers[0]!.object.parent).not.toBe(null);
    // 2 routes × 4 particles × (1 + 2 trail dots).
    expect(markers[0]!.count).toBe(24);
  });
});
