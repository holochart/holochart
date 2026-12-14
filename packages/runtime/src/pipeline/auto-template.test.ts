// @vitest-environment jsdom
import { holochartTemplate, plotlyClassicTemplate } from '@mk7s/holochart-core';
import { afterEach, expect, it, vi } from 'vitest';
import { createChart } from '../chart.ts';
import { setup } from '../__testing__/fakes.ts';
import { syncAutoTemplate, withAutoTemplate } from './auto-template.ts';
import type { ChartState } from './state.ts';

afterEach(() => vi.unstubAllGlobals());

it('leaves ordinary layouts alone and uses the dark fallback without browser preference', () => {
  const state = {
    chart: { element: document.implementation.createHTMLDocument().body },
  } as unknown as ChartState;
  const fixed = { layout: { template: 'plotly-classic' } };
  const empty = {};
  expect(withAutoTemplate(state, fixed)).toBe(fixed);
  expect(withAutoTemplate(state, empty)).toBe(empty);
  expect(withAutoTemplate(state, { layout: { template: 'auto' } })).toEqual({
    layout: { template: 'holochart' },
  });
  syncAutoTemplate(state, true, vi.fn());
  expect(state.autoTemplate).toBeUndefined();
  syncAutoTemplate(state, false, vi.fn());
});

it('redraws through the scheduler and disposes exactly one media listener on opt-out', async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  const listen = vi.spyOn(media, 'addEventListener');
  const release = vi.spyOn(media, 'removeEventListener');
  const other = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', (query: string) =>
    query === '(prefers-color-scheme: dark)' ? media : other,
  );
  const s = setup({ width: 640, height: 400 });
  s.registry.core
    .registerTemplate('holochart', holochartTemplate)
    .registerTemplate('plotly-classic', plotlyClassicTemplate);
  const chart = createChart(s.container, { data: [], layout: { template: 'auto' } }, s.options);
  try {
    await chart.ready;
    expect(chart.fullLayout?.paper_bgcolor).toBe('rgb(255, 255, 255)');
    expect(listen).toHaveBeenCalledTimes(1);
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    await chart.ready;
    expect(chart.fullLayout?.paper_bgcolor).toBe('rgb(10, 10, 15)');
    expect(chart.layout.template).toBe('auto');
    expect(listen).toHaveBeenCalledTimes(1);
    await chart.relayout({ template: 'plotly-classic' });
    expect(release).toHaveBeenCalledWith('change', listen.mock.calls[0]?.[1]);
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    chart.destroy();
    s.container.remove();
  }
});
