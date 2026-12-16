import { createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createChartRegistry, type AxisInfo, type HoverContext } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import {
  beeswarm,
  beeswarmDodge,
  beeswarmDodgeSlots,
  horizon,
  ridgeline,
  tracesDistributions,
} from './index.ts';
import type { BeeswarmCalc, HorizonCalc, RidgelineCalc } from './index.ts';
import { kdeAt } from './shared/stats.ts';
import { bandPolygons, foldedSeries } from './horizon/calc.ts';
import { heightAt, rowAt } from './ridgeline/hover.ts';
import { EXACT_KDE_LIMIT, rowDensity } from './ridgeline/calc.ts';
import { rowColors, rowPolygon } from './ridgeline/plot.ts';

const registry = createChartRegistry().register(...tracesDistributions);

function axis(id: string, type: 'linear' | 'category', categories?: string[]): AxisInfo {
  const scale = createScale({ type, range: [0, 1], ...(categories ? { categories } : {}) });
  return { id, scale, type, letter: id.charAt(0), full: { type } } as unknown as AxisInfo;
}

function full(trace: Record<string, unknown>): FullTrace {
  const { fullData } = supplyDefaults({ data: [trace] }, registry.core);
  return fullData[0] as FullTrace;
}

/** Deterministic normal-ish samples (sum of uniforms). */
function samples(n: number, center: number, seed = 1): number[] {
  let s = seed;
  const rand = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => center + (rand() + rand() + rand() - 1.5) * 2);
}

describe('ridgeline', () => {
  const rowsY = ['a', 'b', 'c'];
  const x = [...samples(200, 0), ...samples(200, 3, 7), ...samples(200, -2, 11)];
  const y = x.map((_, i) => rowsY[Math.floor(i / 200)]!);
  const xaxis = axis('x', 'linear');
  const yaxis = axis('y', 'category', rowsY);

  function calc(extra: Record<string, unknown> = {}) {
    const trace = full({ type: 'ridgeline', x, y, ...extra });
    const c = ridgeline.calc!(trace, {
      fullLayout: {} as never,
      index: 0,
      xaxis,
      yaxis,
    }) as RidgelineCalc;
    return { trace, c };
  }

  it('defaults: fill from the colorway, outline, overlap 1.5, all-rows scale', () => {
    const { trace } = calc();
    expect(trace['overlap']).toBe(1.5);
    expect(trace['normalize']).toBe('all');
    expect(trace['spanmode']).toBe('soft');
    expect(typeof trace['fillcolor']).toBe('string');
    expect(trace['_length']).toBe(600);
    expect(trace['colorscale']).toBeUndefined();
  });

  it('groups samples into rows by category, bottom first, one unit apart', () => {
    const { c } = calc();
    expect(c.rows.map((r) => r.label)).toEqual(['a', 'b', 'c']);
    expect(c.rows.map((r) => r.y)).toEqual([0, 1, 2]);
    expect(c.spacing).toBe(1);
    expect(c.length).toBe(600);
    for (const r of c.rows) {
      expect(r.samples.length).toBe(200);
      for (let k = 1; k < r.samples.length; k++)
        expect(r.samples[k]).toBeGreaterThanOrEqual(r.samples[k - 1]!);
    }
  });

  it('scales the tallest peak of all rows to `overlap` rows; `row` scales each row', () => {
    const all = calc({ overlap: 2 }).c;
    const peaks = all.rows.map((r) => Math.max(...r.height));
    expect(Math.max(...peaks)).toBeCloseTo(2, 10);
    const row = calc({ overlap: 2, normalize: 'row' }).c;
    for (const r of row.rows) expect(Math.max(...r.height)).toBeCloseTo(2, 10);
  });

  it('matches the exact kernel density, and the binned one stays within 1% of the peak', () => {
    const sorted = Float64Array.from(samples(EXACT_KDE_LIMIT * 3, 0, 5)).sort();
    const h = 0.3;
    const t = Float64Array.from({ length: 41 }, (_, k) => -4 + k * 0.2);
    const binned = rowDensity(sorted, h, t);
    const peak = Math.max(...binned);
    for (let k = 0; k < t.length; k++) {
      expect(Math.abs(binned[k]! - kdeAt(sorted, h, t[k]!))).toBeLessThan(peak * 0.01);
    }
    const small = sorted.slice(0, 50).sort();
    const exact = rowDensity(small, h, t);
    // Exact within the 5-bandwidth cutoff: e^-12.5 of a kernel's peak.
    const top = Math.max(...exact);
    for (let k = 0; k < t.length; k++) {
      expect(Math.abs(exact[k]! - kdeAt(small, h, t[k]!))).toBeLessThan(top * 1e-4);
    }
  });

  it('autoranges from the bottom baseline to the top peak', () => {
    const { c } = calc();
    const e = ridgeline.extremes!(c, {} as FullTrace, {} as never);
    const top = Math.max(...c.rows.map((r) => r.y + Math.max(...r.height)));
    expect(e.y?.min[0]?.l).toBe(0);
    expect(e.y?.max[0]?.l).toBeCloseTo(top, 10);
  });

  it('builds one closed polygon per row and colors rows along a colorscale', () => {
    const { c, trace } = calc({
      colorscale: [
        [0, '#000000'],
        [1, '#ffffff'],
      ],
    });
    const p = rowPolygon(c.rows[1]!);
    expect(p.x.length).toBe(c.rows[1]!.t.length + 2);
    expect(p.y[p.y.length - 1]).toBe(1);
    const colors = rowColors(c, trace);
    expect(colors[0]![0]).toBeCloseTo(0, 5);
    expect(colors[2]![0]).toBeCloseTo(1, 5);
  });

  it('hovers the frontmost row under the pointer and reports the density', () => {
    const { c, trace } = calc();
    const row = c.rows[0]!;
    const k = row.height.indexOf(Math.max(...row.height));
    const xPeak = row.t[k]!;
    // Just above row 0's baseline (also inside row 1? no: row 1 starts at y = 1).
    expect(rowAt(c, xPeak, 0.2)).toBe(0);
    // Off every curve but under row 1's baseline: the row below the pointer.
    expect(rowAt(c, -10, 0.5)).toBe(0);
    // Hover still reports nothing outside that row's curve.
    expect(
      ridgeline.hoverPoints!(
        c,
        trace,
        { px: -10, py: 0.5, xl: -10, yl: 0.5, mode: 'closest', distance: 20 },
        {
          transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
          xaxis,
          yaxis,
        } as unknown as HoverContext,
      ),
    ).toEqual([]);
    const hover = ridgeline.hoverPoints!(
      c,
      trace,
      { px: xPeak, py: 0.2, xl: xPeak, yl: 0.2, mode: 'closest', distance: 20 },
      {
        transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
        xaxis,
        yaxis,
      } as unknown as HoverContext,
    );
    expect(hover).toHaveLength(1);
    expect(hover[0]!.y).toBe('a');
    expect(hover[0]!.py).toBeCloseTo(heightAt(row, xPeak), 10);
    expect(Number(hover[0]!.fields!['density'])).toBeCloseTo(row.peak, 1);
  });

  it('describes rows and their medians', async () => {
    const { c, trace } = calc({ name: 'Temps' });
    const d = ridgeline.describe!({
      trace,
      calc: c,
      index: 0,
      fullLayout: {} as never,
      xaxis,
      yaxis,
      maxRows: 100,
    });
    const desc = await d;
    expect(desc!.summary).toMatch(/^Ridgeline "Temps": 3 rows, 600 samples\. Highest median/);
    expect(desc!.table?.rows).toHaveLength(3);
  });
});

describe('horizon', () => {
  const xaxis = axis('x', 'linear');
  const yaxis = axis('y', 'linear');
  function calc(trace: Record<string, unknown>): { trace: FullTrace; c: HorizonCalc } {
    const t = full({ type: 'horizon', ...trace });
    return {
      trace: t,
      c: horizon.calc!(t, { fullLayout: {} as never, index: 0, xaxis, yaxis }) as HorizonCalc,
    };
  }

  it('shares one band size across rows: the largest reach over `bands`', () => {
    const { c, trace } = calc({
      z: [
        [0, 3, -6],
        [1, 2, 1],
      ],
    });
    expect(trace['bands']).toBe(3);
    expect(c.bandsize).toBe(2);
    expect(c.rows.map((r) => r.y)).toEqual([0, 1]);
    expect(Array.from(c.x)).toEqual([0, 1, 2]);
    expect(c.length).toBe(6);
  });

  it('inserts the crossings of the origin and every band edge', () => {
    const f = foldedSeries(Float64Array.of(0, 1), Float64Array.of(-1, 5), 2, 3);
    // Crossings at 0, 2, 4 between -1 and 5.
    expect(Array.from(f.v)).toEqual([-1, 0, 2, 4, 5]);
    expect(f.x[1]).toBeCloseTo(1 / 6, 12);
    expect(f.x[3]).toBeCloseTo(5 / 6, 12);
  });

  it('slices each band: band k holds the part between k and k+1 band sizes, full height', () => {
    const { c } = calc({ z: [[0, 6, 0]], bands: 3, rowgap: 0 });
    const folded = c.rows.map((r) => foldedSeries(c.x, r.values, c.bandsize, c.bands));
    const top = bandPolygons(c, folded, 1, 2);
    // Band 2 starts at value 4 (x = 2/3) and ends at x = 4/3, peaking at full height at x = 1.
    expect(top.rings.length).toBe(1);
    expect(Math.min(...top.x)).toBeCloseTo(2 / 3, 12);
    expect(Math.max(...top.x)).toBeCloseTo(4 / 3, 12);
    expect(Math.max(...top.y)).toBeCloseTo(0.5, 12);
    expect(Math.min(...top.y)).toBeCloseTo(-0.5, 12);
    const neg = bandPolygons(c, folded, -1, 0);
    expect(neg.rings.length).toBe(0);
  });

  it('hangs negative bands from the top of the row in offset mode', () => {
    const { c } = calc({ z: [[0, -2, 0]], bands: 1, mode: 'offset', rowgap: 0 });
    const folded = c.rows.map((r) => foldedSeries(c.x, r.values, c.bandsize, c.bands));
    const neg = bandPolygons(c, folded, -1, 0);
    expect(Math.max(...neg.y)).toBeCloseTo(0.5, 12);
    expect(Math.min(...neg.y)).toBeCloseTo(-0.5, 12);
  });

  it('hovers the cell under the pointer with its value as given', () => {
    const { c, trace } = calc({
      z: [
        [1, 2, 3],
        [4, 5, 6],
      ],
      origin: 2,
      y: [10, 20],
    });
    const hover = horizon.hoverPoints!(
      c,
      trace,
      { px: 1.1, py: 20, xl: 1.1, yl: 20.2, mode: 'closest', distance: 20 },
      {
        transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
        xaxis,
        yaxis,
      } as unknown as HoverContext,
    );
    expect(hover[0]?.cell).toEqual([1, 1]);
    expect(hover[0]?.fields?.['z']).toBe(5);
  });
});

describe('beeswarm', () => {
  it('dodge keeps every pair of markers at least a diameter apart, nearest the row first', () => {
    const px = Float64Array.from(samples(400, 50, 3).map((v) => v * 10)).sort();
    for (const side of ['both', 'positive', 'negative'] as const) {
      const y = beeswarmDodge(px, 6, side);
      for (let i = 0; i < px.length; i++) {
        if (side === 'positive') expect(y[i]).toBeGreaterThanOrEqual(0);
        if (side === 'negative') expect(y[i]).toBeLessThanOrEqual(0);
        for (let j = i + 1; j < px.length && px[j]! - px[i]! < 6; j++) {
          expect(Math.hypot(px[j]! - px[i]!, y[j]! - y[i]!)).toBeGreaterThanOrEqual(6 - 1e-9);
        }
      }
    }
    // Slotted placement (big rows): no overlaps either, offsets on half-diameter steps.
    const slots = beeswarmDodgeSlots(px, 6);
    for (let i = 0; i < px.length; i++) {
      expect(Number.isInteger(slots[i]! / 3)).toBe(true);
      for (let j = i + 1; j < px.length && px[j]! - px[i]! < 6; j++) {
        expect(Math.hypot(px[j]! - px[i]!, slots[j]! - slots[i]!)).toBeGreaterThanOrEqual(6 - 1e-9);
      }
    }
    // A band too small for the pile: nobody leaves it.
    for (const v of beeswarmDodge(px, 6, 'both', 9)) expect(Math.abs(v)).toBeLessThanOrEqual(9);
    for (const v of beeswarmDodgeSlots(px, 6, 'both', 9))
      expect(Math.abs(v)).toBeLessThanOrEqual(9);
    // Spread-out points all stay on the row.
    expect(Array.from(beeswarmDodge(Float64Array.of(0, 10, 20), 6))).toEqual([0, 0, 0]);
    // Two at the same x: the second goes one diameter off the row.
    expect(Math.abs(beeswarmDodge(Float64Array.of(5, 5), 6)[1]!)).toBe(6);
  });

  it('groups rows, places markers per x scale and hovers the placed marker', () => {
    const xaxis = axis('x', 'linear');
    const yaxis = axis('y', 'category', ['p', 'q']);
    const trace = full({
      type: 'beeswarm',
      x: [1, 1, 1, 5],
      y: ['p', 'p', 'p', 'q'],
      marker: { size: 10 },
      gap: 0,
    });
    const c = beeswarm.calc!(trace, {
      fullLayout: {} as never,
      index: 0,
      xaxis,
      yaxis,
    }) as BeeswarmCalc;
    expect(c.rows.map((r) => r.indices.length)).toEqual([3, 1]);
    const transform = { scaleX: 10, scaleY: 100, offsetX: 0, offsetY: 0 };
    const ctx = { transform, xaxis, yaxis } as unknown as HoverContext;
    // Markers of row p at y offsets 0, +10, -10 px (or −10, +10).
    const hover = beeswarm.hoverPoints!(
      c,
      trace,
      { px: 10, py: 10, xl: 1, yl: 0.1, mode: 'closest', distance: 20 },
      ctx,
    );
    expect(hover).toHaveLength(1);
    expect(Math.abs(hover[0]!.py)).toBe(10);
    const sel = beeswarm.selectPoints!(c, trace, { kind: 'rect', x: [0, 2], y: [-0.5, 0.5] }, ctx);
    expect(sel).toEqual([0, 1, 2]);
  });
});
