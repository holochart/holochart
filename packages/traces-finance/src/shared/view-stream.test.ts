import {
  LinePrimitive,
  RectPrimitive,
  type Primitive,
  type VectorEmitter,
} from '@mk7s/holochart-render';
import type { TraceAppend, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import fc from 'fast-check';
import type { InterleavedBufferAttribute } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { calcOf, plotCtx } from '../__testing__/figure.ts';
import { candlestick } from '../candlestick/index.ts';
import { candlestickRenderer } from '../candlestick/renderer.ts';
import { ohlc } from '../ohlc/index.ts';
import { ohlcRenderer } from '../ohlc/renderer.ts';

beforeAll(() => Promise.all([candlestickRenderer.preload(), ohlcRenderer.preload()]));

type Row = readonly [open: number, close: number, wick: number, missing: boolean];
const row: fc.Arbitrary<Row> = fc.tuple(
  fc.integer({ min: 0, max: 4 }),
  fc.integer({ min: 0, max: 4 }),
  fc.integer({ min: 0, max: 2 }),
  fc.boolean(),
);

const input = (type: string, rows: readonly Row[], extra: Record<string, unknown>) => ({
  type,
  x: rows.map((_, i) => i),
  open: rows.map((r) => r[0]),
  close: rows.map((r) => r[1]),
  high: rows.map((r) => (r[3] ? NaN : Math.max(r[0], r[1]) + r[2])),
  low: rows.map((r) => Math.min(r[0], r[1]) - r[2]),
  ...extra,
});

const plan = (append?: TraceAppend): TraceUpdatePlan => ({
  calc: true,
  plot: true,
  style: true,
  transform: false,
  selection: false,
  ...(append ? { append } : {}),
});
const appended = (previous: number, length: number): TraceAppend => ({
  at: 'end',
  start: previous,
  count: length - previous,
  trimmed: 0,
  previous,
  length,
  keys: ['x', 'open', 'high', 'low', 'close'],
});

const round = (v: number): number => Math.round(v * 1e4) / 1e4 + 0;

/** The arrays a vector export (SVG, PDF) reads from a primitive. */
function vector(p: LinePrimitive | RectPrimitive): unknown {
  let out: unknown;
  const record = (data: object) => {
    out = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, ArrayBuffer.isView(v) ? Array.from(v as never) : v]),
    );
    return true;
  };
  p.emitVector({ line: record, rect: record } as unknown as VectorEmitter);
  return out;
}

/** What the primitives have in their buffers: line streams in data space, and rect styles. */
function pixels(added: readonly Primitive<unknown>[]): unknown[] {
  return added
    .map((p) => {
      if (p instanceof LinePrimitive) {
        const { head, vertexCount, origin } = p.stream;
        const read = (name: string) =>
          (p.object.geometry.getAttribute(name) as InterleavedBufferAttribute | undefined)?.data
            .array;
        const points = read('aA')!;
        const colors = read('aColorA')!;
        const out: number[][] = [];
        for (let v = head; v < head + vertexCount; v++) {
          const valid = points[4 * v + 3]!;
          out.push([
            valid && round(points[4 * v]! + origin[0]),
            valid && round(points[4 * v + 1]! + origin[1]),
            valid,
            read('aWidth')![v]!,
            ...colors.slice(4 * v, 4 * v + 4),
          ]);
        }
        const opacity = p.object.material.uniforms['uOpacity']!.value as number;
        return { kind: 'line', order: p.object.renderOrder, opacity, out, vector: vector(p) };
      }
      const rects = p as RectPrimitive;
      const n = rects.instanceCount;
      const read = (name: string, size: number) =>
        Array.from(rects.object.geometry.getAttribute(name).array.slice(0, size * n));
      return {
        kind: 'rect',
        vector: vector(rects),
        order: rects.object.renderOrder,
        n,
        fill: read('iFill', 4),
        border: read('iBorderColor', 4),
        style: read('iStyle', 2),
      };
    })
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe.each([
  ['candlestick', candlestick],
  ['ohlc', ohlc],
] as const)('%s view appends', (type, module) => {
  const at = (rows: readonly Row[], extra: Record<string, unknown> = {}) =>
    calcOf(input(type, rows, extra));
  const fresh = (rows: readonly Row[], extra: Record<string, unknown>, selected?: number[]) => {
    const s = at(rows, extra);
    const { ctx, added } = plotCtx(s.trace, s.calc, s.fullLayout, { selectedPoints: selected });
    module.plot!.create(ctx);
    return pixels(added);
  };

  it('leaves the same buffers as a fresh view, through restyles and selections', () => {
    const step = fc.record({
      rows: fc.array(row, { minLength: 1, maxLength: 5 }),
      width: fc.constantFrom(undefined, undefined, undefined, 1, 0),
      whiskerwidth: fc.constantFrom(undefined, undefined, undefined, 0, 0.5),
      then: fc.constantFrom('nothing', 'nothing', 'nothing', 'select', 'restyle'),
    });
    fc.assert(
      fc.property(
        fc.array(row, { maxLength: 4 }),
        fc.array(step, { minLength: 1, maxLength: 12 }),
        (first, steps) => {
          let rows: Row[] = [...first];
          let extra: Record<string, unknown> = {};
          let s = at(rows, extra);
          const { ctx, added } = plotCtx(s.trace, s.calc, s.fullLayout);
          const view = module.plot!.create(ctx);
          for (const { rows: more, width, whiskerwidth, then } of steps) {
            const previous = rows.length;
            rows = [...rows, ...more];
            // A restyle in the same frame reaches the view with the append.
            if (width !== undefined) extra = { ...extra, line: { width } };
            if (whiskerwidth !== undefined && type === 'candlestick')
              extra = { ...extra, whiskerwidth };
            s = at(rows, extra);
            const next = { ...ctx, trace: s.trace, calc: s.calc };
            view.update(next, plan(appended(previous, rows.length)));
            expect(pixels(added)).toEqual(fresh(rows, extra));
            if (then === 'nothing') continue;
            const style = { ...plan(), calc: false, plot: false, selection: true };
            if (then === 'restyle') {
              extra = { ...extra, opacity: 0.5, increasing: { line: { color: '#00f' } } };
              view.update({ ...next, trace: at(rows, extra).trace }, style);
              expect(pixels(added)).toEqual(fresh(rows, extra));
            } else {
              view.update({ ...next, selectedPoints: [0] }, style);
              expect(pixels(added)).toEqual(fresh(rows, extra, [0]));
              // Left selected: the next append must not keep the dimmed colors.
            }
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  it('uploads only the new bars', () => {
    const bars = (n: number): Row[] => Array.from({ length: n }, (_, i) => [i % 3, 1, 1, false]);
    let s = at(bars(500));
    const { ctx, added } = plotCtx(s.trace, s.calc, s.fullLayout);
    const view = module.plot!.create(ctx);
    const lines = added.filter((p) => p instanceof LinePrimitive);
    const stream = (line: LinePrimitive) =>
      (line.object.geometry.getAttribute('aA') as InterleavedBufferAttribute).data;
    for (const n of [501, 502, 510]) {
      for (const line of lines) stream(line).clearUpdateRanges();
      const previous = s.calc.length;
      s = at(bars(n));
      view.update({ ...ctx, trace: s.trace, calc: s.calc }, plan(appended(previous, n)));
      let vertices = 0;
      for (const line of lines)
        for (const range of stream(line).updateRanges) vertices += range.count / 4;
      expect(vertices).toBeGreaterThan(0);
      // At most three segments per bar here, of two vertices and a sentinel each.
      expect(vertices).toBeLessThanOrEqual(9 * (n - previous));
    }
  });
});
