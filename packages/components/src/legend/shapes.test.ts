import type { Chart } from '@mk7s/holochart-runtime';
import { describe, expect, it, vi } from 'vitest';
import { defaults, measure, testRegistry } from '../__testing__/fixtures.ts';
import { shapesComponent } from '../shapes/shapes.ts';
import { buildLegendScene, legendComponent } from './legend.ts';
import { entryExtras } from './layout.ts';
import { legendIds, usesLegend } from './schema.ts';
import { shapesOf } from '../shared/shapes.ts';
import { shapeToggleItems, toggleShapeVisibility } from './shape-actions.ts';
import { legendToggle } from './toggle.ts';

const registry = testRegistry([legendComponent, shapesComponent]);
const size = { width: 640, height: 400 };
const area = { x: 40, y: 40, width: 490, height: 305 };

describe('shape legends', () => {
  it('ranks shapes beside traces, preserves legend-only entries, and creates a secondary legend', () => {
    const { fullLayout, fullData } = defaults(
      {
        shapes: [
          { name: 'First shape', showlegend: true, legendrank: 1, type: 'line' },
          { showlegend: true, label: { text: 'Restored band' }, visible: 'legendonly' },
          { showlegend: true, legend: 'legend2', name: 'Variance' },
          { showlegend: true, visible: false, name: 'Never shown' },
        ],
      },
      [{ name: 'Trace', showlegend: true }],
      registry,
    );
    expect(fullLayout.showlegend).toBe(true);
    expect(legendIds(fullLayout)).toEqual(['legend', 'legend2']);
    const main = buildLegendScene(fullLayout, fullData, size, area, measure);
    expect(main.hits.map(({ label, hidden }) => [label, hidden])).toEqual([
      ['First shape', false],
      ['Trace', false],
      ['Restored band', true],
    ]);
    expect(
      buildLegendScene(fullLayout, fullData, size, area, measure, undefined, {
        id: 'legend2',
      }).hits.map(({ label }) => label),
    ).toEqual(['Variance']);
  });

  it('shows a single explicitly requested shape legend and groups it with a trace', () => {
    const { fullLayout } = defaults(
      {
        shapes: [
          { name: 'Threshold', showlegend: true, legendgroup: 'forecast' },
          { legendgroup: 'forecast' },
        ],
      },
      [],
      registry,
    );
    expect(fullLayout.showlegend).toBe(true);
    const items = [
      { index: 0, visible: true as const, legendgroup: 'forecast', inLegend: true },
      ...shapeToggleItems(fullLayout),
    ];
    expect([...legendToggle(items, -1, 'toggle', 'togglegroup')]).toEqual([
      [0, 'legendonly'],
      [-1, 'legendonly'],
      [-2, 'legendonly'],
    ]);
  });

  it('keeps an explicit showlegend=false and handles two template-only shapes by name', () => {
    const layout = {
      showlegend: false,
      template: {
        layout: {
          shapes: [
            { name: 'upper', showlegend: true },
            { name: 'lower', showlegend: true },
          ],
        },
      },
    };
    const { fullLayout } = defaults(layout, [], registry);
    expect(fullLayout.showlegend).toBe(false);
    const relayout = vi.fn().mockResolvedValue(undefined);
    const chart = { layout, relayout } as unknown as Chart;
    toggleShapeVisibility(chart, fullLayout, [], -2, 'toggle', 'toggleitem');
    expect(relayout).toHaveBeenCalledWith(
      {
        'shapes[0]': { templateitemname: 'lower', visible: 'legendonly' },
      },
      { gui: true },
    );
  });

  it('heads a group with the title of a shape and keeps its opacity and width', () => {
    const { fullLayout } = defaults(
      {
        shapes: [
          {
            name: 'Band',
            showlegend: true,
            legendgroup: 'g',
            legendgrouptitle: { text: 'Limits' },
            legendwidth: 90,
            opacity: 0.4,
          },
        ],
      },
      [],
      registry,
    );
    const { hits } = buildLegendScene(fullLayout, [], size, area, measure);
    expect(hits.map(({ label }) => label)).toContain('Band');
    expect(entryExtras(shapesOf(fullLayout)[0] as never)).toMatchObject({
      legendwidth: 90,
      opacity: 0.4,
      title: { text: 'Limits' },
    });
  });

  it('lists a trace in every legend its slices name', () => {
    const pie = { legend: ['legend2', 'legend3'] };
    expect(['legend', 'legend2', 'legend3'].map((id) => usesLegend(pie, id))).toEqual([
      // A list has no legend of its own, so the first one still belongs to the trace.
      usesLegend({}, 'legend'),
      true,
      true,
    ]);
  });
});
