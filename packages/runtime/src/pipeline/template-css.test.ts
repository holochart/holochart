// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { resolveTemplate, type Template } from '@mk7s/holochart-core';
import { createChart, exportChartState } from '../chart.ts';
import { setup } from '../__testing__/fakes.ts';
import { captureExport } from './export-snapshot.ts';
import type { ChartState } from './state.ts';
import { hasVariables } from './template-candidates.ts';
import { readCssTemplate } from './template-css.ts';

afterEach(() => vi.unstubAllGlobals());

it('detects references in inline, registered and composed templates', () => {
  const { container, registry } = setup();
  try {
    const ordinary = { layout: { paper_bgcolor: '#fff' } };
    const responsive = { layout: { colorway: [' var(--accent)'] } };
    registry.core
      .registerTemplate('ordinary', ordinary)
      .registerTemplate('responsive', responsive)
      .setDefaultTemplate('ordinary');
    const needs = (template?: unknown) =>
      hasVariables(resolveTemplate(template, registry.core).template);
    expect(needs()).toBe(false);
    expect(needs('ordinary')).toBe(false);
    expect(needs(null)).toBe(false);
    expect(needs('ordinary + responsive')).toBe(true);
    expect(needs(responsive)).toBe(true);
    registry.core.setDefaultTemplate('responsive');
    expect(needs()).toBe(true);
    const cyclic: Record<string, unknown> = {};
    cyclic['layout'] = cyclic;
    expect(needs(cyclic)).toBe(false);
  } finally {
    container.remove();
  }
});

it('resolves a strict inline template and captures its colors for offscreen export', async () => {
  const { container, options } = setup({ width: 640, height: 400 });
  container.style.setProperty('--surface', '#223344');
  const input = {
    layout: {
      paper_bgcolor: 'var(--surface, #cccccc)',
      plot_bgcolor: 'var(--unknown, var(--surface))',
      font: { color: 'var(--unset)' },
      colorway: ['var(--accent, rgb(70, 80, 90))'],
    },
  };
  const chart = createChart(
    container,
    { data: [], layout: { template: input }, config: { strict: true } },
    options,
  );
  try {
    await chart.ready;
    expect(chart.fullLayout).toMatchObject({
      paper_bgcolor: 'rgb(34, 51, 68)',
      plot_bgcolor: 'rgb(34, 51, 68)',
      colorway: ['rgb(70, 80, 90)'],
    });
    expect(chart.layout.template).toEqual(input);
    const exported = captureExport(exportChartState(chart)!)[0];
    expect(exported.layout?.template).toMatchObject({
      layout: {
        paper_bgcolor: '#223344',
        plot_bgcolor: '#223344',
        colorway: ['rgb(70, 80, 90)'],
        font: {},
      },
    });
    expect(exported.layout?.template).not.toHaveProperty('layout.font.color');
  } finally {
    chart.destroy();
    container.remove();
  }
});

it('updates when the host style changes and disconnects when the chart opts out', async () => {
  const { container, options } = setup({ width: 640, height: 400 });
  const host = document.createElement('div');
  document.body.append(host);
  host.attachShadow({ mode: 'open' }).append(container);
  const media = new EventTarget();
  vi.stubGlobal('matchMedia', () => media);
  const remove = vi.spyOn(media, 'removeEventListener');
  const chart = createChart(
    container,
    { data: [], layout: { template: { layout: { paper_bgcolor: 'var(--paper, #112233)' } } } },
    options,
  );
  try {
    await chart.ready;
    expect(chart.fullLayout?.paper_bgcolor).toBe('rgb(17, 34, 51)');
    window.dispatchEvent(new Event('resize'));
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    document.head.append(stylesheet);
    stylesheet.dispatchEvent(new Event('load'));
    stylesheet.remove();
    container.dispatchEvent(new Event('load'));
    container.style.setProperty('--paper', '#345678');
    await vi.waitFor(() => expect(chart.fullLayout?.paper_bgcolor).toBe('rgb(52, 86, 120)'));
    await chart.relayout({ template: 'none' });
    expect(remove).toHaveBeenCalledWith('change', expect.any(Function));
    expect(exportChartState(chart)?.cssTemplate).toBeUndefined();
  } finally {
    chart.destroy();
    host.remove();
  }
});

it('checks an image URL again after resolving a host variable in an untrusted template', async () => {
  const { container, options } = setup({ width: 640, height: 400 });
  container.style.setProperty('--image', 'https://assets.example.test/mark.png');
  const chart = createChart(
    container,
    {
      data: [],
      layout: { template: { layout: { images: [{ source: 'var(--image)' }] } } },
      config: { untrusted: true, allowedOrigins: ['self'] },
    },
    options,
  );
  try {
    await chart.ready;
    expect(chart.fullLayout?.template?.layout?.['images']).toEqual([{}]);
  } finally {
    chart.destroy();
    container.remove();
  }
});

it('skips browser resolution without a window', () => {
  const runtime = {
    chart: { element: document.implementation.createHTMLDocument().body },
  } as unknown as ChartState;
  expect(readCssTemplate(runtime, {})).toBeUndefined();
});

it('resolves a shared template container once and leaves static templates alone', () => {
  const { container, registry } = setup();
  const runtime = { chart: { element: container }, registry } as unknown as ChartState;
  const font = { color: 'var(--ink, #123456)' };
  const layout = { font, title: { font } };
  try {
    expect(readCssTemplate(runtime, {})).toBeUndefined();
    expect(readCssTemplate(runtime, null)).toBeUndefined();
    expect(readCssTemplate(runtime, { layout: {} })).toBeUndefined();
    const result = readCssTemplate(runtime, { layout } satisfies Template);
    const resolved = result?.template.layout as typeof layout;
    expect(resolved.font).toBe(resolved.title.font);
    expect(resolved.font.color).toBe('#123456');
    expect(font.color).toBe('var(--ink, #123456)');
  } finally {
    container.remove();
  }
});
