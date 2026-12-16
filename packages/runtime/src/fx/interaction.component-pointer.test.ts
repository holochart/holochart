// @vitest-environment jsdom
import {
  installInteractionHarness,
  useSetup,
  chart,
  DOTS,
  record,
  fire,
  cx,
  cy,
  frame,
  canvas,
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';
import type { ComponentModule } from '../contracts.ts';
import { setup } from '../__testing__/fakes.ts';

installInteractionHarness();

describe('component pointer hook', () => {
  it('lets a component handle clicks in its region before the chart', async () => {
    const seen: string[] = [];
    const legend: ComponentModule = {
      name: 'legend-test',
      draw: {
        create: () => ({
          update: () => undefined,
          handlePointer(e) {
            const inside = e.x > 560 && e.y < 60;
            if (inside) {
              seen.push(e.type);
              if (e.type === 'move') e.cursor = 'pointer';
            }
            return inside;
          },
        }),
      },
    };
    const s = setup({ width: 640, height: 400, components: [legend] });
    useSetup(s);
    const c = await chart([{ ...DOTS, x: [9.8], y: [96] }], {}, {}, s);
    const log = record(c, 'click', 'hover');
    fire(c, 'pointermove', cx(9.8), cy(96));
    frame();
    fire(c, 'pointerdown', cx(9.8), cy(96));
    fire(c, 'pointerup', cx(9.8), cy(96));
    expect(seen).toEqual(['move', 'down', 'up', 'click']);
    expect(log).toHaveLength(0);
    expect(canvas(c).style.cursor).toBe('pointer');
  });

  it('captures the pointer for component drags and ends them on pointercancel', async () => {
    const seen: string[] = [];
    const handle: ComponentModule = {
      name: 'handle-test',
      draw: {
        create: () => ({
          update: () => undefined,
          handlePointer(e) {
            seen.push(e.type);
            return e.type !== 'leave';
          },
        }),
      },
    };
    const s = setup({ width: 640, height: 400, components: [handle] });
    useSetup(s);
    const c = await chart([DOTS], {}, {}, s);
    const el = canvas(c);
    const captured: number[] = [];
    el.setPointerCapture = (id: number) => void captured.push(id);
    fire(c, 'pointerdown', cx(5), cy(50));
    // Without capture, a release outside the chart would never reach the component.
    expect(captured).toEqual([1]);
    fire(c, 'pointermove', cx(6), cy(50));
    fire(c, 'pointercancel', cx(6), cy(50));
    expect(seen).toEqual(['down', 'move', 'leave']);
    // The gesture is over: the next down starts a new one.
    fire(c, 'pointerdown', cx(5), cy(50));
    expect(seen.at(-1)).toBe('down');
  });
});
