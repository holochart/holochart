import { supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createChartRegistry } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { parcats } from '../parcats/index.ts';
import { parcoords } from '../parcoords/index.ts';
import { lineColorMapping } from './parallel.ts';

const registry = createChartRegistry();
registry.register(parcoords, parcats);

describe.each([
  ['parcoords', parcoords],
  ['parcats', parcats],
] as const)('%s on a shared color axis', (type, module) => {
  const figure = (line: Record<string, unknown>, other: number[]) =>
    supplyDefaults(
      {
        data: [line, { color: other, coloraxis: 'coloraxis' }].map((l) => ({
          type,
          dimensions: [{ values: [1, 2, 3] }],
          line: l,
        })),
        layout: {
          coloraxis: {
            colorscale: [
              [0, '#000000'],
              [1, '#ff0000'],
            ],
          },
        },
      },
      registry.core,
    );

  it("takes the axis' colorscale, its domain across traces and its colorbar", () => {
    const { fullData, fullLayout } = figure(
      { color: [1, 2, 3], coloraxis: 'coloraxis', colorscale: 'Blues', cmin: 0, cmax: 1 },
      [5, 9, 7],
    );
    const trace = fullData[0] as FullTrace;
    expect(trace['line']).not.toHaveProperty('cmin');
    const mapping = lineColorMapping(trace, fullLayout)!;
    expect([mapping.cmin, mapping.cmax]).toEqual([1, 9]);
    expect(mapping.colorscale.at(-1)![1].slice(0, 3)).toEqual([1, 0, 0]);
    expect(module.colorbar!(trace, { fullLayout } as never)).toMatchObject({
      coloraxis: 'coloraxis',
      cmin: 1,
      cmax: 9,
    });
  });

  it('reads numeric strings as numbers', () => {
    const { fullData, fullLayout } = figure({ color: ['1', '2.5', 'red'] }, [1]);
    const trace = fullData[0] as FullTrace;
    expect((trace['line'] as { color: unknown }).color).toEqual([1, 2.5, NaN]);
    expect(lineColorMapping(trace, fullLayout)).toMatchObject({ cmin: 1, cmax: 2.5 });
  });

  it('keeps its own colorscale without one, and has no bar for a plain color', () => {
    const own = figure({ color: [1, 2, 3], showscale: true }, [5, 9, 7]);
    const trace = own.fullData[0] as FullTrace;
    expect(lineColorMapping(trace, own.fullLayout)).toMatchObject({ cmin: 1, cmax: 3 });
    expect(module.colorbar!(trace, { fullLayout: own.fullLayout } as never)).not.toHaveProperty(
      'coloraxis',
    );
    const plain = figure({ color: 'red' }, [1]);
    expect(lineColorMapping(plain.fullData[0] as FullTrace, plain.fullLayout)).toBeUndefined();
    expect(
      module.colorbar!(plain.fullData[0] as FullTrace, { fullLayout: plain.fullLayout } as never),
    ).toBeNull();
  });
});
