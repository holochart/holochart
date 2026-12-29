import { createRegistry, createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createResourceManager } from '@mk7s/holochart-render';
import type {
  AxisInfo,
  CrossTraceEntry,
  HoverContext,
  HoverQuery,
  TracePlotContext,
} from '@mk7s/holochart-runtime';
import { describe, expect, it, vi } from 'vitest';
import { calcCarpet, type CarpetCalc } from '../carpet/calc.ts';
import { carpet } from '../carpet/index.ts';
import { placeOnCarpets } from '../carpet/place.ts';
import { calcScattercarpet, type ScattercarpetCalc } from './calc.ts';
import { clipToCarpet } from './clip.ts';
import { describeScattercarpet, scattercarpetHoverPoints } from './hover.ts';
import { scattercarpet } from './index.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(carpet, scattercarpet);

/** A square: `a` from 0 to 4 along x, `b` from 0 to 2 along y. */
const square = {
  type: 'carpet',
  a: [0, 2, 4],
  b: [0, 1, 2],
  x: [0, 1, 2].map(() => [0, 2, 4]),
  y: [0, 1, 2].map((v) => [v, v, v]),
};

const axis = (): AxisInfo => {
  const scale = createScale({ type: 'linear', range: [0, 10] });
  return { id: 'y', type: 'linear', scale, full: { _id: 'y' } } as unknown as AxisInfo;
};

/** Defaults and calc of a figure's carpets and the traces on them. */
function make(...data: Container[]) {
  const { fullData, fullLayout } = supplyDefaults(
    { data, layout: { template: 'none' } } as never,
    registry,
    { validate: false },
  );
  const entries = fullData.map((trace, index) => {
    const ctx = { fullLayout, index, xaxis: axis(), yaxis: axis() };
    const calc = trace.type === 'carpet' ? calcCarpet(trace, ctx) : calcScattercarpet(trace, ctx);
    return { trace, index, calc } as CrossTraceEntry<ScattercarpetCalc>;
  });
  return { fullData, fullLayout, entries, changed: placeOnCarpets(entries) };
}

const on = (more: Container = {}): Container => ({
  type: 'scattercarpet',
  a: [1, 2],
  b: [0.5, 1.5],
  ...more,
});

describe('scattercarpet and its carpet', () => {
  it('takes the carpet it names, wherever that is listed', () => {
    const { entries, fullData } = make(
      on({ carpet: 'second' }),
      { ...square, carpet: 'first' },
      { ...square, carpet: 'second', y: square.y.map((r) => r.map((v) => v + 5)), yaxis: 'y2' },
    );
    expect([...entries[0]!.calc.y]).toEqual([5.5, 6.5]);
    expect(fullData[0]).toMatchObject({ xaxis: 'x', yaxis: 'y2' });
  });

  it('takes the first carpet when none has its name', () => {
    const { entries } = make({ ...square, carpet: 'first' }, on({ carpet: 'other' }));
    expect([...entries[1]!.calc.x]).toEqual([1, 2]);
  });

  it('leaves the x axis of a cheater plot hidden', () => {
    const { x: _, ...cheater } = square;
    const hidden = make(cheater, on()).fullLayout['xaxis'] as Container;
    const shown = make(square, on()).fullLayout['xaxis'] as Container;
    expect([hidden['visible'], shown['visible']]).toEqual([false, true]);
  });

  it('draws nothing without a carpet or without points', () => {
    const { entries, fullData } = make(on(), on({ b: [] }));
    expect([...entries[0]!.calc.x]).toEqual([NaN, NaN]);
    expect(fullData[1]!.visible).toBe(false);
  });

  it('reads dates and names on the scale of the carpet', () => {
    const named = { ...square, a: ['p', 'q', 'r'], b: ['2024-01-01', '2025-01-01', '2026-01-01'] };
    const { entries } = make(named, on({ a: ['r', 'q', 'none'], b: ['2026-01-01', '2024-07-01'] }));
    const { x, y } = entries[1]!.calc;
    expect([...x]).toEqual([4, 2]);
    expect(y[0]).toBeCloseTo(2);
    expect(y[1]).toBeCloseTo(182 / 366);
  });
});

describe('scattercarpet points outside the carpet', () => {
  it('hides them, but keeps them for lines and fills', () => {
    const { calc } = make(square, on({ a: [-1, 2, null], b: [1, 1, 1] })).entries[1]!;
    expect([...calc.x]).toEqual([NaN, 2, NaN]);
    expect([...calc.every!.x]).toEqual([-1, 2, NaN]);
  });

  it('cuts lines at the edge and keeps those along it whole', () => {
    const carpet = make(square).entries[0]!.calc as unknown as CarpetCalc;
    const cut = (x: number[], y: number[], reach = 1) => {
      const path = { x: Float64Array.from(x), y: Float64Array.from(y) };
      const out = clipToCarpet(path, carpet, { scaleX: 100, scaleY: 100 }, reach);
      return (
        out && Array.from(out.x, (v, i) => [Number(v.toFixed(6)), Number(out.y[i]!.toFixed(6))])
      );
    };
    expect(cut([-1, 5], [1, 1])!.map(([x]) => x)).toEqual([0, 4]);
    expect(cut([1, 3], [0.5, 1.5])).toBeUndefined();
    // Half a pixel outside, and three.
    expect(cut([0, 4], [2.005, 2.005])).toBeUndefined();
    expect(cut([0, 4], [2.03, 2.03])).toEqual([]);
    expect(cut([1, 1, 2, 2], [1, 3, 3, 1])).toEqual([[1, 1], [1, 2], [NaN, NaN], [2, 2], [2, 1]]); // prettier-ignore
  });
});

describe('scattercarpet cross-trace calc', () => {
  it('reports what a rerun changes', () => {
    const { entries, changed } = make(
      square,
      on(),
      on({ fill: 'tonext' }),
      on({ fill: 'tonext', a: [-1, 2] }),
    );
    expect(changed).toEqual([1, 2, 3]);
    expect(placeOnCarpets(entries)).toEqual([]);
    expect(entries[3]!.calc.every!.link!.previous!.calc).toBe(entries[2]!.calc);
    // A new calc of the first moves the fill of the second.
    const fresh = calcScattercarpet(entries[1]!.trace, {} as never);
    expect(placeOnCarpets([entries[0]!, { ...entries[1]!, calc: fresh }, ...entries.slice(2)])).toEqual([1, 2]); // prettier-ignore
    // A new grid moves all.
    const calc = { ...(entries[0]!.calc as object) } as ScattercarpetCalc;
    expect(placeOnCarpets([{ ...entries[0]!, calc }, ...entries.slice(1)])).toEqual([1, 2, 3]);
  });
});

describe('scattercarpet hover', () => {
  const hover = (carpet: Container, trace: Container, at: readonly [number, number]) => {
    const { entries, fullLayout } = make({ ...square, ...carpet }, on(trace));
    const transform = { scaleX: 100, scaleY: 100, offsetX: 0, offsetY: 0 };
    const query = { mode: 'closest', distance: 20, xl: at[0], yl: at[1], px: at[0] * 100, py: at[1] * 100 }; // prettier-ignore
    const ctx = { fullLayout, xaxis: axis(), yaxis: axis(), transform };
    const { calc, trace: full } = entries[1]!;
    return scattercarpetHoverPoints(
      calc,
      full,
      query as HoverQuery,
      ctx as unknown as HoverContext,
    );
  };

  it('names the axes as their labels do', () => {
    const [point] = hover({}, { text: ['one', 'two'] }, [1, 0.5]);
    expect(point!.hoverText).toBe('a: 1<br>b: 0.5<br>y: 0.5<br>one');
    expect(point!.fields).toMatchObject({ a: 1, b: 0.5 });
    expect(point).toMatchObject({ y: 0.5, labels: { a: '1', b: '0.5' } });
    expect(point).not.toHaveProperty('x');
  });

  it('uses prefixes, titles and suffixes, and `hoverinfo`', () => {
    const carpet = {
      aaxis: { labelprefix: 'speed = ', labelsuffix: ' km/h' },
      baxis: { labelprefix: '', title: { text: 'Load' } },
    };
    expect(hover(carpet, {}, [1, 0.5])[0]!.hoverText).toBe('speed: 1 km/h<br>Load: 0.5<br>y: 0.5');
    expect(hover(carpet, { hoverinfo: 'b' }, [1, 0.5])[0]!.hoverText).toBe('Load: 0.5<br>y: 0.5');
  });

  it('finds no point outside the carpet', () => {
    expect(hover({}, { a: [5, 2] }, [5, 0.5])).toEqual([]);
  });
});

describe('scattercarpet views', () => {
  /** What the trace adds to the scene, and what is left after an update. */
  const draw = (trace: Container, then?: Container) => {
    const added = new Set<unknown>();
    const contextOf = (input: Container) => {
      const { entries, fullLayout } = make(square, on(input));
      return {
        ...entries[1]!,
        fullLayout,
        transform: { scaleX: 100, scaleY: 100, offsetX: 0, offsetY: 0 },
        primitives: { resources: createResourceManager(), invalidate: vi.fn() },
        add: (p: unknown) => (added.add(p), p),
        remove: (p: unknown) => added.delete(p),
        invalidate: vi.fn(),
      } as unknown as TracePlotContext<ScattercarpetCalc>;
    };
    const view = scattercarpet.plot!.create(contextOf(trace));
    const counts = [added.size];
    if (then) {
      view.update(contextOf(then), { calc: true, plot: true, style: true, transform: true });
      counts.push(added.size);
    }
    view.dispose?.();
    return counts;
  };

  it('draws a line and markers, also where they leave the carpet and come back', () => {
    const inside = { mode: 'lines+markers' };
    const outside = { ...inside, a: [-1, 2] };
    expect(draw(inside, outside)).toEqual([2, 2]);
    expect(draw(outside, inside)).toEqual([2, 2]);
    expect(draw(outside, { mode: 'markers' })).toEqual([2, 1]);
  });
});

describe('scattercarpet description', () => {
  const text = (...data: Container[]) => {
    const { entries, fullLayout } = make(...data);
    const { trace, calc, index } = entries.at(-1)!;
    return describeScattercarpet({
      trace: trace as FullTrace,
      calc,
      index,
      fullLayout,
      maxRows: 10,
      yaxis: axis(),
    } as unknown as Parameters<typeof describeScattercarpet>[0]);
  };

  it('gives the ranges of the values', () => {
    const { summary, table } = text(
      { ...square, aaxis: { title: { text: 'Speed' } } },
      on({ name: 'Trips', a: [3, 1, 9], b: [0.5, 1.5, 1], mode: 'markers' }),
    );
    expect(summary).toBe(
      'Carpet scatter "Trips": 3 points. Speed 1 to 3, b 0.5 to 1.5, y 0.5 to 1.5. 1 point outside the carpet or without a value.',
    );
    expect(table!.columns).toEqual(['Speed', 'b', 'y']);
    expect(table!.rows[0]).toEqual(['3', '0.5', '0.5']);
  });

  it('says when there is no carpet', () => {
    expect(text(on({ name: 'Trips' })).summary).toBe('Carpet line "Trips": no carpet to be on.');
  });
});
