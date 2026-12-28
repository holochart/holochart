import { getIn, setIn, type FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { clusterLevel, drawClusters, shortCount, stepped } from './clusters.ts';
import { latitude, mercator } from './layout.ts';
import { scattermap } from './scattermap.ts';

const project = (lonLat: readonly (readonly [number, number])[]) => {
  const at = lonLat.map(([lon, lat]) => mercator(lon, lat));
  return { x: Float64Array.from(at, (p) => p[0]), y: Float64Array.from(at, (p) => p[1]) };
};
const draw = (points: ReturnType<typeof project>, cluster: Record<string, unknown>, zoom: number) =>
  drawClusters(points, zoom, {
    cluster,
    opacity: 0.5,
    color: (value) => [value === 'red' ? 1 : 0, 0, 0, 1],
    latitude,
    contrast: ([r]) => [1 - r, 1, 1, 1],
  })!;
const texts = (drawing: ReturnType<typeof draw>) => drawing.counts.map(({ label }) => label.text);
const single = (shown: Float64Array) => [...shown.keys()].filter((i) => !Number.isNaN(shown[i]));

describe('map clusters', () => {
  /** 1,500 points around four places. */
  const crowd = () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spread = () => random() + random() + random() - 1.5;
    const places = [
      [-90, 40],
      [10, 50],
      [100, 30],
      [-60, -15],
    ] as const;
    return project(
      Array.from({ length: 1500 }, (_, i) => {
        const [lon, lat] = places[i % 4]!;
        return [+(lon + spread() * 12).toFixed(4), +(lat + spread() * 8).toFixed(4)] as const;
      }),
    );
  };

  it('groups as MapLibre 6 does', () => {
    const points = crowd();
    const sizes = (zoom: number) => {
      const drawing = draw(points, {}, zoom);
      return [...texts(drawing).map(Number), ...single(drawing.shown).map(() => 1)].sort(
        (a, b) => b - a,
      );
    };
    // Read back from a MapLibre GeoJSON source with `cluster: true` and `clusterMaxZoom: 24`.
    expect(sizes(0)).toEqual([375, 375, 375, 375]);
    expect(sizes(1)).toEqual([375, 375, 374, 366, 9, 1]);
    expect(sizes(2)).toHaveLength(27);
    expect(sizes(2).slice(0, 8)).toEqual([313, 238, 200, 178, 169, 82, 81, 37]);
    for (const zoom of [3, 5, 9, 18])
      expect(sizes(zoom).reduce((sum, count) => sum + count)).toBe(1500);
  });

  it('keeps gaps out, puts a cluster at the mean of its points, and joins equal places', () => {
    const points = project([
      [0, 0],
      [NaN, NaN],
      [1, 0],
      [90, 0],
      [90, 0],
      [-90, 0],
    ]);
    const drawing = draw(points, {}, 3.9);
    expect(texts(drawing)).toEqual(['2', '2']);
    expect(drawing.counts[1]).toMatchObject({ lon: 90, lat: 0 });
    expect(drawing.markers.x[0]).toBeCloseTo((points.x[0]! + points.x[2]!) / 2, 12);
    expect(single(drawing.shown)).toEqual([5]);
    // Two points in one place never come apart below `maxzoom`.
    expect(texts(draw(points, {}, 24))).toEqual(['2']);
  });

  it('stops above `maxzoom`', () => {
    const points = project([
      [0, 0],
      [0, 0],
    ]);
    expect(texts(draw(points, { maxzoom: 4 }, 4.9))).toEqual(['2']);
    expect(draw(points, { maxzoom: 4 }, 5)).toBeUndefined();
    expect(texts(draw(points, { maxzoom: 0 }, 0))).toEqual(['2']);
    expect([0.4, 7.99, 18, 23].map(clusterLevel)).toEqual([0, 7, 18, 18]);
  });

  it('steps color, size and opacity by the count', () => {
    const size = [10, 20, 30];
    expect([2, 9, 10, 99, 100, 5000].map((n) => stepped(size, [10, 100], n))).toEqual([
      10, 10, 20, 20, 30, 30,
    ]);
    expect([2, 50, 99, 100, 900].map((n) => stepped(size, 50, n))).toEqual([10, 20, 20, 30, 30]);
    expect(stepped(size, -1, 900)).toBe(10);
    expect(stepped(12, [10], 900)).toBe(12);

    const { markers, counts } = draw(
      project([
        [0, 0],
        [0, 0],
        [90, 0],
        [90, 0],
        [90, 0],
      ]),
      { step: [3], size: [10, 25], color: ['blue', 'red'], opacity: 0.5 },
      3,
    );
    expect([...markers.size]).toEqual([20, 50]);
    expect([...markers.color]).toEqual([0, 0, 0, 1, 1, 0, 0, 1]);
    expect([...markers.opacity]).toEqual([0.25, 0.25]);
    expect(counts.map(({ label }) => label.color)).toEqual([
      [1, 1, 1, 0.5],
      [0, 1, 1, 0.5],
    ]);
  });

  it('shortens counts', () => {
    expect([2, 999, 1000, 1249, 9999, 12345].map(shortCount)).toEqual([
      '2',
      '999',
      '1k',
      '1.2k',
      '10k',
      '12k',
    ]);
  });
});

describe('cluster defaults', () => {
  const defaults = (input: Record<string, unknown>) => {
    const trace: Record<string, unknown> = { type: 'scattermap' };
    scattermap.supplyDefaults(
      input,
      trace as FullTrace,
      {
        coerce: (path: string, fallback?: unknown) => {
          const value = getIn(input, path) ?? fallback ?? (path === 'mode' ? 'markers' : undefined);
          if (value !== undefined) setIn(trace, path, value);
          return value;
        },
        fullLayout: { font: { color: '#444', size: 12 } },
        defaultColor: '#123456',
      } as never,
    );
    return trace;
  };

  it('turn clusters on when an attribute asks for them', () => {
    expect(getIn(defaults({}), 'cluster.enabled')).toBe(false);
    expect(getIn(defaults({ cluster: { size: 10 } }), 'cluster.enabled')).toBe(true);
    expect(defaults({ cluster: { size: 10, enabled: false } })['cluster']).toEqual({
      enabled: false,
    });
    const on = defaults({ cluster: { enabled: true }, marker: { color: 'red' } });
    expect(on['cluster']).toEqual({ enabled: true, color: 'red' });
    expect(on['textfont']).toMatchObject({ color: '#444', size: 12 });
    const colors = { cluster: { enabled: true }, marker: { color: [1, 2] } };
    expect(getIn(defaults(colors), 'cluster.color')).toBe('#123456');
  });

  it('leave them out without markers and with density', () => {
    expect(defaults({ mode: 'lines', cluster: { size: 10 } })['cluster']).toBeUndefined();
    const density = { marker: { aggregate: 'auto' }, cluster: { size: 10 } };
    expect(defaults(density)['cluster']).toBeUndefined();
  });
});
