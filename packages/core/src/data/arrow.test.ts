import { Float16, Table, tableFromArrays, vectorFromArray } from 'apache-arrow';
import { describe, expect, it, vi } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { supplyDefaults } from '../defaults/supply-defaults.ts';
import type { FigureInput } from '../defaults/types.ts';
import { diffFigures } from '../diff/diff.ts';
import { decodeFigure, encodeFigure } from '../serialize/serialize.ts';

const registry = fixtureRegistry();
const trace = { type: 'scatter', dataset: 'samples', x: '@time', y: '@value' };

function figure(samples: Table, revision?: number): FigureInput {
  return { datasets: { samples }, data: [trace], layout: { datarevision: revision } };
}

describe('Apache Arrow figure datasets', () => {
  it('uses sliced primitive buffers by reference and resolves only requested columns', () => {
    const time = new Float64Array([1, 2, 3, 4]);
    const value = new Float32Array([4, 9, 16, 25]);
    const table = tableFromArrays({ time, value, unused: [true, false, true, false] }).slice(1, 3);
    const getChild = vi.spyOn(table, 'getChild');
    const fig = { ...figure(table), data: [trace, trace] };
    const out = supplyDefaults(fig, registry);
    const [a, b] = out.fullData;
    expect(getChild.mock.calls).toEqual([['time'], ['value']]);
    expect(a?.['x']).toEqual(time.subarray(1, 3));
    expect(a?.['y']).toEqual(value.subarray(1, 3));
    expect((a?.['x'] as Float64Array).buffer).toBe(time.buffer);
    expect((a?.['y'] as Float32Array).buffer).toBe(value.buffer);
    expect(b?.['x']).toBe(a?.['x']);
  });

  it('joins chunked numeric values and decodes validity, dictionary, Float16 and wide integers', () => {
    const left = tableFromArrays({ time: new Int32Array([1, 2]), value: [6, null] });
    const right = tableFromArrays({ time: new Int32Array([3]), value: [7] });
    const [a] = supplyDefaults(figure(left.concat(right)), registry).fullData;
    expect(a?.['x']).toEqual(Int32Array.of(1, 2, 3));
    expect(a?.['y']).toEqual([6, null, 7]);

    const categories = tableFromArrays({ time: ['Jan', 'Feb'], value: BigInt64Array.of(4n, 5n) });
    const [b] = supplyDefaults(figure(categories), registry).fullData;
    expect(b?.['x']).toEqual(['Jan', 'Feb']);
    expect(b?.['y']).toEqual(Float64Array.of(4, 5));

    const half = new Table({ time: vectorFromArray([1.5, 2.5], new Float16()) });
    const [c] = supplyDefaults(figure(half), registry, { validate: false }).fullData;
    expect(c?.['x']).toEqual([1.5, 2.5]);
  });

  it('reports unknown Arrow column names and refreshes cached columns on a datarevision', () => {
    const table = tableFromArrays({ time: ['Jan', 'Feb'], value: [6, 7] });
    const getChild = vi.spyOn(table, 'getChild');
    const fig = figure(table, 0);
    const bad = { ...fig, data: [{ ...trace, x: '@tim' }] };
    const report = vi.fn();
    supplyDefaults(bad, registry, { onIssue: report });
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ suggestion: '@time' }));
    const [original] = supplyDefaults(fig, registry).fullData;
    const next = figure(table, 1);
    const [changed] = supplyDefaults(next, registry).fullData;
    expect(changed?.['x']).not.toBe(original?.['x']);
    expect(getChild.mock.calls).toEqual([['value'], ['time'], ['time'], ['value']]);
    const replacement = figure(tableFromArrays({ time: ['Mar'], value: [11] }), 0);
    expect(diffFigures(fig, replacement, registry).datasetsChanged).toEqual(['samples']);
    expect(diffFigures(fig, figure(table, 0), registry).empty).toBe(true);
  });

  it('round-trips through JSON with portable columns and keeps the trace references', () => {
    const table = tableFromArrays({ time: ['Jan', 'Feb'], value: Float64Array.of(1, 2) });
    const json = encodeFigure(figure(table), { registry });
    expect(json.data).toEqual([trace]);
    expect(json.datasets).toEqual({
      samples: { time: ['Jan', 'Feb'], value: { dtype: 'f8', bdata: expect.any(String) } },
    });
    const [out] = supplyDefaults(decodeFigure(JSON.stringify(json)), registry).fullData;
    expect(out?.['x']).toEqual(['Jan', 'Feb']);
    expect(out?.['y']).toEqual(Float64Array.of(1, 2));
  });
});
