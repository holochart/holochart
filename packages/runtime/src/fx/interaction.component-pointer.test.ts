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
  labels,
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

  it('shows the hover label a component asks for, until the pointer moves off it', async () => {
    const label = {
      text: 'a <b>note</b>',
      color: 'rgba(255,0,0,0.5)',
      hoverlabel: { bordercolor: '#00ff00' },
      x0: 0,
      x1: 40,
      y: 30,
    };
    const note: ComponentModule = {
      name: 'note-test',
      draw: {
        create: () => ({
          update: () => undefined,
          handlePointer(e) {
            if (e.x > 40) return false;
            if (e.type === 'move') e.hoverLabel = label;
            return true;
          },
        }),
      },
    };
    const s = setup({ width: 640, height: 400, components: [note] });
    useSetup(s);
    const c = await chart([DOTS], { hoverlabel: { font: { size: 20 } } }, {}, s);
    const log = record(c, 'hover', 'unhover');
    const body = () => c.element.querySelector<HTMLElement>('.holochart-hoverlabel-text')!;
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    expect(labels(c)).toEqual(['(5, 50)']);
    fire(c, 'pointermove', 20, 30);
    expect(labels(c)).toEqual(['a note']);
    expect(body().style.background).toBe('rgb(255, 0, 0)');
    expect(body().style.borderColor).toBe('rgb(0, 255, 0)');
    expect(body().style.fontSize).toBe('20px');
    expect(log.map((l) => l.name)).toEqual(['hover', 'unhover']);
    // Empty plot area: no point to hover, and the label goes.
    fire(c, 'pointermove', cx(5) + 40, cy(50) + 40);
    frame();
    expect(labels(c)).toEqual([]);
    // A color that can't be made opaque falls back to Plotly's dark gray.
    for (const color of ['rgba(255,0,0,0)', 'not a color']) {
      label.color = color;
      fire(c, 'pointermove', 20, 30);
      expect(body().style.background).toBe('rgb(68, 68, 68)');
    }
    fire(c, 'pointerleave', -5, 30);
    expect(labels(c)).toEqual([]);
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
