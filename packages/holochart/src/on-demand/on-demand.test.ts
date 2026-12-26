import {
  supplyDefaults,
  getColorway,
  hasTimeZones,
  isColorscaleName,
  type AnyFigure,
} from '@mk7s/holochart-core';
import { axesComponent, builtinComponents, titleComponent } from '@mk7s/holochart-components';
import { createChartRegistry, defineTemplate, type ChartRegistry } from '@mk7s/holochart-runtime';
import { THEME_NAMES } from '@mk7s/holochart-themes';
import { candlestick } from '@mk7s/holochart-traces-finance';
import { bar, pie, scatter } from '@mk7s/holochart-traces-basic';
import { heatmap } from '@mk7s/holochart-traces-sci';
import { describe, expect, it, vi } from 'vitest';
import { onDemand, THEMES_ON_DEMAND } from './index.ts';

const BASE = ['axes', 'title'];

function coreRegistry(): ChartRegistry {
  const registry = createChartRegistry().register(
    axesComponent,
    titleComponent,
    scatter,
    bar,
    pie,
    heatmap,
    candlestick,
    defineTemplate('holochart', {}, { default: true }),
    defineTemplate('plotly-classic', {}),
    defineTemplate('none', {}),
  );
  registry.onDemand = onDemand;
  return registry;
}

/** What the pipeline does up to the defaults; returns the components that were fetched. */
async function run(figure: AnyFigure, registry = coreRegistry()): Promise<string[]> {
  await onDemand.forFigure(registry, figure);
  await onDemand.forDefaults(registry, supplyDefaults(figure, registry.core));
  return registry
    .components()
    .map((c) => c.name)
    .filter((name) => !BASE.includes(name))
    .sort();
}

const line = { type: 'scatter', y: [1, 3, 2] };

describe('parts of /core that load on demand', () => {
  it('fetches nothing for a plain chart, without a suspension', () => {
    const registry = coreRegistry();
    const figure = { data: [line], layout: { title: { text: 'Plain' }, xaxis: { title: 'x' } } };
    expect(onDemand.forFigure(registry, figure)).toBeUndefined();
    const full = supplyDefaults(figure, registry.core);
    expect(onDemand.forDefaults(registry, full)).toBeUndefined();
  });

  it.each<[string, AnyFigure, string[]]>([
    ['two traces', { data: [line, line] }, ['legend']],
    ['one trace with showlegend', { data: [line], layout: { showlegend: true } }, ['legend']],
    ['a pie', { data: [{ type: 'pie', values: [1, 2] }] }, ['legend']],
    ['a legend turned off', { data: [line, line], layout: { showlegend: false } }, []],
    [
      'a legend entry of a shape',
      { data: [line], layout: { shapes: [{ type: 'rect', showlegend: true }] } },
      ['legend', 'shapes'],
    ],
    ['a heatmap', { data: [{ type: 'heatmap', z: [[1, 2]] }] }, ['colorbar']],
    ['no scale', { data: [{ type: 'heatmap', z: [[1, 2]], showscale: false }] }, []],
    [
      'a color axis',
      { data: [{ ...line, marker: { color: [1, 2, 3], coloraxis: 'coloraxis' } }] },
      ['colorbar'],
    ],
    [
      'a marker scale',
      { data: [{ ...line, marker: { color: [1, 2, 3], showscale: true } }] },
      ['colorbar'],
    ],
    [
      'candlesticks',
      { data: [{ type: 'candlestick', open: [1], high: [3], low: [0], close: [2] }] },
      ['rangeslider'],
    ],
    [
      'a range selector',
      {
        data: [{ ...line, x: ['2026-01-01', '2026-02-01', '2026-03-01'] }],
        layout: { xaxis: { rangeselector: { buttons: [{ step: 'all' }] } } },
      },
      ['rangeselector'],
    ],
    ['drawing', { data: [line], layout: { dragmode: 'drawrect' } }, ['shapes']],
    ['a new-shape style', { data: [line], layout: { newshape: { opacity: 1 } } }, ['shapes']],
    [
      'lists of the layout',
      { data: [line], layout: { annotations: [], images: [], sliders: [], updatemenus: [] } },
      ['annotations', 'images', 'sliders', 'updatemenus'],
    ],
    ['a selection', { data: [line], layout: { selections: [{}] } }, ['selections']],
    [
      'a frame',
      { data: [line], frames: [{ name: 'a', layout: { annotations: [{ text: 'a' }] } }] },
      ['annotations'],
    ],
    [
      'a template with a watermark',
      { data: [line], layout: { template: { layout: { annotations: [{ text: 'draft' }] } } } },
      ['annotations'],
    ],
    [
      'a template with defaults for annotations only',
      { data: [line], layout: { template: { layout: { annotationdefaults: { opacity: 1 } } } } },
      [],
    ],
  ])('%s', async (_name, figure, parts) => {
    expect(await run(figure)).toEqual(parts);
  });

  it('knows every built-in component', async () => {
    const registry = coreRegistry();
    const layout = Object.fromEntries(
      ['images', 'shapes', 'annotations', 'selections', 'updatemenus', 'sliders'].map((k) => [
        k,
        [],
      ]),
    );
    await run({ data: [line, line], layout }, registry);
    await run({ data: [{ type: 'heatmap', z: [[1]] }] }, registry);
    await run(
      { data: [{ type: 'candlestick', open: [1], high: [1], low: [1], close: [1] }] },
      registry,
    );
    const names = await run(
      {
        data: [{ ...line, x: ['2026-01-01', '2026-02-01', '2026-03-01'] }],
        layout: { xaxis: { rangeselector: { buttons: [{ step: 'all' }] } } },
      },
      registry,
    );
    // The modebar is in the first download.
    const all = builtinComponents.map((c) => (c as { name: string }).name);
    expect(names).toEqual(all.filter((n) => ![...BASE, 'modebar'].includes(n)).sort());
  });

  it('keeps a component the page registered under a built-in name', async () => {
    const registry = coreRegistry();
    const own = { name: 'legend' };
    registry.register(own);
    await run({ data: [line, line] }, registry);
    expect(registry.getComponent('legend')).toBe(own);
  });

  it("fetches the themes for a theme name, and keeps the page's own", async () => {
    const own = defineTemplate('neon', { layout: { width: 123 } });
    const registry = coreRegistry().register(own);
    await run({ data: [line], layout: { template: 'none' } }, registry);
    expect(registry.core.getTemplate('plotly_dark')).toBeUndefined();
    await run({ data: [line], layout: { template: 'plotly_dark+presentation' } }, registry);
    expect(registry.core.getTemplate('plotly_dark')).toBeDefined();
    expect(registry.core.getTemplate('neon')).toBe(own.template);
    expect([...THEMES_ON_DEMAND].sort()).toEqual(
      THEME_NAMES.filter((n) => !['holochart', 'plotly-classic', 'none'].includes(n)).sort(),
    );
  });

  it('accepts a theme on demand as the default template', async () => {
    const warn = vi.fn();
    const registry = createChartRegistry({ warn }).register(scatter);
    registry.onDemand = onDemand;
    registry.setDefaultTemplate('neon');
    expect(warn).not.toHaveBeenCalled();
    await run({ data: [line] }, registry);
    expect(registry.core.getTemplate('neon')).toBeDefined();
    registry.setDefaultTemplate('nope');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('fetches time zones when a layout, a frame or a template names one', async () => {
    expect(hasTimeZones()).toBe(false);
    await run({ data: [line], layout: { xaxis: {} } });
    expect(hasTimeZones()).toBe(false);
    await run({ data: [line], layout: { template: { layout: { timezone: 'Asia/Tokyo' } } } });
    expect(hasTimeZones()).toBe(true);
  });

  // Last: the named colors belong to core, so they stay registered in this file.
  it('fetches the named colors for a name core does not have', async () => {
    await run({ data: [{ ...line, marker: { color: [1], colorscale: 'Viridis' } }] });
    await run({ data: [line], layout: { colorway: ['red', 'blue'] } });
    expect(isColorscaleName('Thermal')).toBe(false);
    await run({ data: [line], layout: { colorscale: { sequential: 'Thermal' } } });
    expect(isColorscaleName('Thermal')).toBe(true);
    expect(getColorway('Dark24')).toBeDefined();
  });
});
