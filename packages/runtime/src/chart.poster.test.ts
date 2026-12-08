// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createChart, type Chart } from './chart.ts';
import { setup, type TestSetup } from './__testing__/fakes.ts';

let t: TestSetup;
let chart: Chart | undefined;
const DOTS = { type: 'dots', x: [0, 1], y: [1, 2] };
const CONFIG = { staticPlot: true, strict: true, ariaLabel: 'Live chart of measurements' };
const PENDING = 'data-holochart-poster-pending';

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
});

afterEach(() => {
  chart?.destroy();
  chart = undefined;
  t.container.remove();
});

it('leaves the image and its alternative text in place up to the first complete frame', async () => {
  t.container.innerHTML =
    '<picture data-holochart-poster><img alt="Static chart of measurements"></picture>';
  const poster = t.container.firstElementChild;
  chart = createChart(t.container, { data: [DOTS], config: CONFIG }, t.options);
  expect(t.container).toHaveProperty('firstElementChild', poster);
  expect(t.container.hasAttribute(PENDING)).toBe(true);
  expect(t.container.hasAttribute('role')).toBe(false);
  await chart.ready;
  expect(t.frames()).toBeGreaterThan(0);
  expect(poster?.isConnected).toBe(false);
  expect(t.container.hasAttribute(PENDING)).toBe(false);
  expect(t.container.getAttribute('role')).toBe('img');
  expect(t.container.getAttribute('aria-label')).toBe(CONFIG.ariaLabel);
});

it('waits for presentation when the pipeline settles while rendering is paused', async () => {
  t.container.innerHTML = '<svg data-holochart-poster role="img"><title>Static chart</title></svg>';
  const poster = t.container.firstElementChild;
  chart = createChart(t.container, { data: [DOTS], config: CONFIG }, t.options);
  const { root } = chart.three;
  root.loop.setPaused(true);
  await chart.ready;
  expect(t.frames()).toBe(0);
  expect(poster?.isConnected).toBe(true);
  root.loop.setPaused(false);
  root.flush();
  expect(t.frames()).toBeGreaterThan(0);
  expect(poster?.isConnected).toBe(false);
});

it('keeps the poster after a rejected draw and hands off after a successful retry', async () => {
  t.container.innerHTML = '<img data-holochart-poster alt="Static chart">';
  const poster = t.container.firstElementChild;
  chart = createChart(t.container, { data: [{ ...DOTS, x: false }], config: CONFIG }, t.options);
  await expect(chart.ready).rejects.toThrow();
  expect(poster?.isConnected).toBe(true);
  expect(t.container.getAttribute('role')).toBeNull();
  await chart.react({ data: [DOTS], config: CONFIG });
  expect(poster?.isConnected).toBe(false);
});

it('leaves an unplayed poster with no pending state when its chart is destroyed', async () => {
  t.container.innerHTML = '<img data-holochart-poster alt="Static chart">';
  chart = createChart(t.container, { data: [DOTS], config: CONFIG }, t.options);
  chart.destroy();
  await chart.ready;
  expect(t.container.querySelector('img')?.alt).toBe('Static chart');
  expect(t.container.hasAttribute(PENDING)).toBe(false);
});
