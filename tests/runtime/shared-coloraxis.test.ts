import { createScale, supplyDefaults, type FullAxis } from '../../packages/core/src/index.ts';
import { createChartRegistry, type AxisInfo } from '../../packages/runtime/src/index.ts';
import { resolveColorMapping, scatter } from '../../packages/traces-basic/src/index.ts';
import { zColorMapping } from '../../packages/traces-stats/src/index.ts';
import { bandColors } from '../../packages/traces-stats/src/shared/contour/style.ts';
import { describe, expect, it } from 'vitest';
import { colorbarEntries } from '../../packages/components/src/colorbar/layout.ts';
import { calcContour } from '../../packages/traces-sci/src/contour/calc.ts';
import { contour } from '../../packages/traces-sci/src/contour/index.ts';
import { calcHeatmap } from '../../packages/traces-sci/src/heatmap/calc.ts';
import { heatmap } from '../../packages/traces-sci/src/heatmap/index.ts';

const modules = [heatmap, contour, scatter];
const registry = createChartRegistry().register(...modules);
const axis = 'coloraxis2';
const colorscale = [
  [0, '#000'],
  [1, '#fff'],
];

const tiles = {
  type: 'heatmap',
  z: [
    [0, 5],
    [2, 3],
  ],
  coloraxis: axis,
};
const bands = {
  type: 'contour',
  z: [
    [7, 8],
    [9, 11],
  ],
  coloraxis: axis,
  autocontour: false,
  contours: { coloring: 'fill', start: 7, end: 10, size: 1 },
};
const points = {
  type: 'scatter',
  x: [0, 1],
  y: [0, 1],
  marker: { color: [18, 21], coloraxis: axis },
};

function figure(data: Record<string, unknown>[], options: Record<string, unknown> = {}) {
  const supplied = supplyDefaults(
    { data, layout: { [axis]: { colorscale, ...options } } },
    registry.core,
  );
  const { fullData, fullLayout } = supplied;
  const axisInfo = (letter: 'x' | 'y'): AxisInfo =>
    ({
      id: letter,
      name: `${letter}axis`,
      letter,
      type: 'linear',
      scale: createScale({ type: 'linear', range: [0, 2] }),
      full: fullLayout[`${letter}axis`] as FullAxis,
    }) as AxisInfo;
  const xaxis = axisInfo('x');
  const yaxis = axisInfo('y');
  fullData.forEach((trace, index) => {
    const ctx = { fullLayout, index, xaxis, yaxis };
    if (trace.type === 'heatmap') calcHeatmap(trace, ctx);
    if (trace.type === 'contour') calcContour(trace, ctx);
  });
  return supplied;
}

describe('the shared color axis of a heatmap, contour and scatter', () => {
  it.each([
    [tiles, bands, points],
    [bands, points, tiles],
    [points, tiles, bands],
  ])('uses the same domain and a single continuous bar in every trace order', (...data) => {
    const { fullData, fullLayout } = figure(data);
    for (const trace of fullData) {
      if (trace.type === 'scatter') {
        const marker = trace['marker'] as Record<string, unknown>;
        expect(resolveColorMapping(marker, fullLayout)).toMatchObject({ cmin: 0, cmax: 21 });
      } else {
        expect(zColorMapping(trace, fullLayout)).toMatchObject({ zmin: 0, zmax: 21 });
      }
    }
    expect(
      colorbarEntries(fullData, fullLayout, (trace) => modules.find((m) => m.type === trace.type)),
    ).toMatchObject([
      {
        key: axis,
        spec: {
          cmin: 0,
          cmax: 21,
          colorscale: [
            [0, 'rgb(0, 0, 0)'],
            [1, 'rgb(255, 255, 255)'],
          ],
        },
      },
    ]);
  });

  it('honors manual color limits and suppresses the bar at the axis', () => {
    const { fullData, fullLayout } = figure([bands, tiles, points], {
      cmin: 2,
      cmax: 9,
      showscale: false,
    });
    expect(zColorMapping(fullData[0]!, fullLayout)).toMatchObject({ zmin: 2, zmax: 9 });
    expect(
      colorbarEntries(fullData, fullLayout, (trace) => modules.find((m) => m.type === trace.type)),
    ).toEqual([]);
  });

  it('colors a contour band by its value on the shared domain, not its local level range', () => {
    const { fullData, fullLayout } = figure([bands, tiles, points]);
    const mapping = zColorMapping(fullData[0]!, fullLayout);
    const colors = bandColors({ start: 7, end: 10, size: 1, levels: [7, 8, 9, 10] }, mapping);
    expect(colors[0]).toBeCloseTo(6.5 / 21);
    expect(colors[4]).toBeCloseTo(7.5 / 21);
  });

  it('restores the grid extents when layout is defaulted again without recalculating traces', () => {
    const data = [bands, tiles, points];
    figure(data);
    const { fullData, fullLayout } = supplyDefaults(
      { data, layout: { [axis]: { colorscale } } },
      registry.core,
    );
    expect(zColorMapping(fullData[0]!, fullLayout)).toMatchObject({ zmin: 0, zmax: 21 });
  });
});
