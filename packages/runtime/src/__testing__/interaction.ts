import { type TestSetup, setup } from './fakes.ts';
import { type Chart, createChart } from '../chart.ts';
import { loadInteractions } from '../fx/lazy-interaction.ts';
import type { FigureInput } from '@mk7s/holochart-core';
import type { ChartEventName } from '../events.ts';
import { beforeAll, beforeEach, vi, afterEach } from 'vitest';

export const MARGIN = { l: 40, r: 20, t: 30, b: 50 };

export const RANGES = { xaxis: { range: [0, 10] }, yaxis: { range: [0, 100] } };

export const DOTS = { type: 'dots', x: [0, 5, 10], y: [0, 50, 100] };

export const cx = (x: number): number => 40 + 58 * x;

export const cy = (y: number): number => 350 - 3.2 * y;

export let t: TestSetup;

export let charts: Chart[] = [];

export async function chart(
  data: unknown[],
  layout: Record<string, unknown> = {},
  config: Record<string, unknown> = {},
  s: TestSetup = t,
): Promise<Chart> {
  const c = createChart(
    s.container,
    { data, layout: { margin: MARGIN, ...RANGES, ...layout }, config } as FigureInput,
    s.options,
  );
  charts.push(c);
  await c.ready;
  return c;
}

export function canvas(c: Chart): HTMLCanvasElement {
  return c.three.root.canvas;
}

export function fire(
  c: Chart,
  type: string,
  x: number,
  y: number,
  init: Partial<PointerEventInit> = {},
): void {
  canvas(c).dispatchEvent(
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      bubbles: true,
      ...init,
    }),
  );
}

/** Deliver pending animation frames (hover and drag work runs once per frame). */
export function frame(): void {
  t.scheduler.step();
}

export function record(c: Chart, ...names: ChartEventName[]): { name: string; payload: unknown }[] {
  const log: { name: string; payload: unknown }[] = [];
  for (const name of names) c.on(name, (payload: unknown) => void log.push({ name, payload }));
  return log;
}

export async function drag(
  c: Chart,
  from: [number, number],
  to: [number, number],
  init: Partial<PointerEventInit> = {},
): Promise<void> {
  fire(c, 'pointerdown', from[0], from[1], init);
  fire(c, 'pointermove', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, init);
  frame();
  fire(c, 'pointermove', to[0], to[1], init);
  frame();
  fire(c, 'pointerup', to[0], to[1], init);
  await c.relayout({});
}

export function labels(c: Chart): string[] {
  return [...c.element.querySelectorAll<HTMLElement>('.holochart-hoverlabel')]
    .filter((el) => el.style.display !== 'none')
    .map((el) => el.textContent ?? '');
}

export function useSetup(next: TestSetup): void {
  t = next;
}

/**
 * Handle events at once, as every chart does after the first one on a page has fetched the code.
 * `fx/lazy-interaction.test.ts` covers what happens before that.
 */
export function preloadInteractions(): void {
  beforeAll(async () => void (await loadInteractions()));
}

export function installInteractionHarness(): void {
  preloadInteractions();
  beforeEach(() => {
    t = setup({ width: 640, height: 400 });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    for (const c of charts) c.destroy();
    charts = [];
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
}
