// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canvas,
  chart,
  cx,
  cy,
  DOTS,
  fire,
  frame,
  labels,
  record,
  useSetup,
} from '../__testing__/interaction.ts';
import { setup } from '../__testing__/fakes.ts';
import type { Chart } from '../chart.ts';

// Holds the interaction code back until a test opens the gate.
const gate = vi.hoisted(() => ({ open: () => {}, wait: Promise.resolve() }));
vi.mock('../pipeline/interaction-host.ts', async (original) => {
  await gate.wait;
  return original();
});

let made: Chart[] = [];
const loader = await import('./lazy-interaction.ts');

beforeEach(() => {
  useSetup(setup({ width: 640, height: 400 }));
});
afterEach(() => {
  for (const c of made) c.destroy();
  made = [];
});

async function make(config: Record<string, unknown> = {}): Promise<Chart> {
  const c = await chart([DOTS], {}, config);
  made.push(c);
  return c;
}

describe('before the interaction code has loaded', () => {
  it('is drawn and ready, and handles in order what happened meanwhile once it arrives', async () => {
    gate.wait = new Promise((resolve) => (gate.open = resolve));
    const c = await make({ scrollZoom: true });
    // The label layer keeps its place in the page.
    expect(c.element.querySelectorAll('.holochart-fx')).toHaveLength(1);
    // The browser reads this when a finger lands.
    expect(canvas(c).style.touchAction).toBe('pan-y');
    const log = record(c, 'hover', 'click');
    fire(c, 'pointermove', cx(0), cy(0));
    fire(c, 'pointermove', cx(5), cy(50));
    fire(c, 'pointerdown', cx(5), cy(50));
    fire(c, 'pointerup', cx(5), cy(50));
    const wheel = new WheelEvent('wheel', { deltaY: 10, cancelable: true });
    canvas(c).dispatchEvent(wheel);
    // The page must not scroll under a chart that zooms.
    expect(wheel.defaultPrevented).toBe(true);
    c.hover([{ curveNumber: 0, pointNumber: 2 }]);
    expect(log).toEqual([]);

    // Both fingers of a pinch move: about their middle, so the center of the view stays.
    const pinched = await chart([DOTS], {}, {}, setup({ width: 640, height: 400 }));
    made.push(pinched);
    const range = (): [number, number] => [...pinched.axes.get('x')!.scale.range] as never;
    const [lo, hi] = range();
    const finger = (type: string, id: number, x: number): void =>
      fire(pinched, type, cx(x), cy(50), { pointerId: id, pointerType: 'touch' });
    const middle = (lo + hi) / 2;
    finger('pointerdown', 1, middle - 1);
    finger('pointerdown', 2, middle + 1);
    finger('pointermove', 1, middle - 2);
    finger('pointermove', 2, middle + 2);
    finger('pointerup', 1, middle - 2);
    finger('pointerup', 2, middle + 2);

    // A chart destroyed meanwhile gets no controller.
    const other = setup({ width: 640, height: 400 });
    const gone = await chart([DOTS], {}, {}, other);
    gone.hover([{ curveNumber: 0, pointNumber: 0 }]);
    gone.destroy();

    gate.open();
    await loader.loadInteractions();
    await vi.waitFor(() => expect(labels(c)).toEqual(['(10, 100)']));
    frame();
    expect(log.map((l) => l.name)).toEqual(['click', 'hover']);
    expect(log[0]?.payload).toMatchObject({ points: [{ pointNumber: 1 }] });
    expect(gone.element.querySelector('.holochart-fx')).toBeNull();
    await vi.waitFor(() => expect(range()[1] - range()[0]).toBeCloseTo((hi - lo) / 2, 5));
    expect((range()[0] + range()[1]) / 2).toBeCloseTo(middle, 5);
  });

  it('gives later charts their controller at once', async () => {
    const c = await make();
    c.hover([{ curveNumber: 0, pointNumber: 1 }]);
    expect(labels(c)).toEqual(['(5, 50)']);
    c.unhover();
    expect(labels(c)).toEqual([]);
  });
});
