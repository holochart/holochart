// @vitest-environment jsdom
/** A lazy chunk that fails to download once must not stay broken for the page's lifetime. */
import { Object3D } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createChart } from '../chart.ts';
import { setup } from '../__testing__/fakes.ts';
import { loadObjects } from './objects.ts';

afterEach(() => {
  vi.doUnmock('../anim/animation.ts');
  vi.doUnmock('./objects-place.ts');
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const offline = () => {
  throw new Error('offline');
};

it('loads the animation code again after a failed download', async () => {
  const t = setup();
  const chart = createChart(t.container, { config: { staticPlot: true } }, t.options);
  await chart.ready;
  vi.doMock('../anim/animation.ts', offline);
  await expect(chart.addFrames([{ name: 'a' }])).rejects.toThrow();
  vi.doUnmock('../anim/animation.ts');
  await chart.addFrames([{ name: 'a' }]);
  expect(chart.frames).toHaveLength(1);
  chart.destroy();
});

it('loads object placement again after a failed download, and reports the failure', async () => {
  const t = setup();
  const chart = createChart(t.container, { config: { staticPlot: true } }, t.options);
  await chart.ready;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.doMock('./objects-place.ts', offline);
  chart.addObject(new Object3D());
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  vi.doUnmock('./objects-place.ts');
  await loadObjects();
  chart.destroy();
});
